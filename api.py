"""HTTP API for Beluga: play a negotiation live, or watch Beluga negotiate with a scripted buyer.

    python3 api.py [port]          # default 8787; standard library only

GET  /api/catalog                      sellable products (sku, name, category, price, stock)
GET  /api/buyers                       scripted buyers that can be watched
POST /api/session                      start a live negotiation; returns {"id"}
POST /api/session/<id>/message         a buyer message {"type", "items", "text"}; returns Beluga's reply. Add ?explain=1
                                       for its reasoning (the demo's own view; never give a real buyer the seller's floor)
POST /api/watch                        {"buyer", "seed"}: a whole negotiation with a scripted buyer, turn by turn
POST /api/bench                        {"buyers": [...], "seeds": n}: many negotiations in parallel, as price paths and scores
GET  /api/reader                       the reader's models and spend
POST /api/explain                      {"facts"}: a plain-language explanation of a move Beluga has already made
POST /api/read                         {"text", "on_table": {sku: qty}}: a typed bid as order lines, for the person to confirm

Live play follows the evaluation harness: the buyer opens, the seller gets at most max_rounds replies, a buyer
accept closes on the seller's last offer, a seller accept closes on the buyer's last bid, and the store's policy
and stock are checked on every line.
"""
import hashlib
import json
import random
import sqlite3
from concurrent.futures import ProcessPoolExecutor
import sys
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT), str(ROOT / "kit"), str(ROOT / "learn")]
import judge
import reader
import seller as beluga
from bench import ceiling
from evaluate import score_one
from harness import load_policy, load_store, run_negotiation

STORE, POLICY = load_store(), load_policy()
SHOP = beluga.Seller(STORE, POLICY).shop
SESSIONS, LOCK = {}, threading.Lock()
WATCHABLE = [n for n in judge.families() if n.startswith(("kit.", "crowd.", "domain."))]


def catalog():
    return [{"sku": s, "name": r["name"], "category": r["category"], "price": r["price"], "stock": r["stock"]}
            for s, r in sorted(STORE.items()) if r["stock"] > 0 and SHOP.floors[s] <= r["price"]]


def total(items):
    return sum(i["qty"] * i["unit_price"] for i in items or [] if isinstance(i, dict) and isinstance(i.get("qty"), int)
               and isinstance(i.get("unit_price"), (int, float)))


def view(seller, turn):
    """What Beluga thought on this turn: the deciding layer and reason, and its belief about the buyer's limit."""
    notes = [e for e in seller.ledger if e["turn"] == turn]
    out = {"layer": notes[-1]["layer"] if notes else "planner", "why": [e["why"] for e in notes]}
    b = seller.belief
    if b is not None and b.bids:
        try:
            guesses = sorted(seller.belief.guesses(), key=lambda g: g.limit)
        except ValueError:
            guesses = []
        if guesses:
            cum, low, high = 0.0, None, None
            for g in guesses:
                cum += g.weight
                low = g.limit if low is None and cum >= 0.1 else low
                high = g.limit if high is None and cum >= 0.9 else high
            out["belief"] = {"mean": round(sum(g.weight * g.limit for g in guesses), 4), "low": round(low, 4),
                             "high": round(high, 4), "floor": round(b.floor, 4), "best_bid": round(b.best, 4)}
    return out


def share(items):
    rows = [i for i in items or [] if isinstance(i, dict) and i.get("sku") in STORE and isinstance(i.get("qty"), int)]
    listed = sum(STORE[i["sku"]]["price"] * i["qty"] for i in rows)
    return round(total(rows) / listed, 4) if listed else None


def outcome(deal, basket):
    """Deal summary: total, and the share of the list-price profit kept."""
    if not deal:
        return None
    profit = sum(i["qty"] * (i["unit_price"] - STORE[i["sku"]]["cost"]) for i in deal)
    potential = sum(i["qty"] * (STORE[i["sku"]]["price"] - STORE[i["sku"]]["cost"]) for i in deal)
    return {"total": total(deal), "margin_kept": round(profit / potential, 4) if potential > 0 else 0.0,
            "share_of_list": share(deal)}


class Session:
    def __init__(self):
        self.seller, self.round, self.offer, self.bid, self.done = beluga.Seller(STORE, POLICY), 0, None, None, None
        self.seller.start(str(uuid.uuid4()))

    def message(self, msg, explain=False):
        out = self._message(msg)
        if explain:
            return out
        done = out.get("done")
        if done and done.get("deal"):
            done = {"ended": done["ended"], "deal": {"total": done["deal"]["total"]}}  # the margin is the store's business
        return {k: v for k, v in {"round": out.get("round"), "max_rounds": out.get("max_rounds"), "reply": out.get("reply"), "done": done}.items()
                if v is not None or k == "done"}

    def _message(self, msg):
        if self.done:
            return {"done": self.done}
        kind = msg.get("type")
        self.round += 1
        if kind == "walk_away":
            self.done = {"ended": "buyer_walked"}
            return {"done": self.done}
        if kind == "accept" and self.offer:
            self.done = {"ended": "deal", "deal": outcome(self.offer, self.offer)}
            return {"done": self.done}
        if kind in ("request", "counter") and isinstance(msg.get("items"), list) and msg["items"] and \
                all(isinstance(i, dict) and "unit_price" in i for i in msg["items"]):
            self.bid = msg["items"]
        if self.round > POLICY["max_rounds"]:
            self.done = {"ended": "deadlock"}
            return {"done": self.done}
        reply = self.seller.respond(json.loads(json.dumps(dict(msg, round=self.round))))
        out = {"round": self.round, "max_rounds": POLICY["max_rounds"], "reply": reply, "offer_share": share(reply.get("items")),
               "bid_share": share(msg.get("items")), **view(self.seller, self.seller.turn)}
        if reply["type"] == "offer":
            self.offer = reply["items"]
        elif reply["type"] == "accept":
            self.done = {"ended": "deal", "deal": outcome(self.bid, self.bid)}
        elif reply["type"] == "walk_away":
            self.done = {"ended": "seller_walked"}
        out["done"] = self.done
        return out


class Recorder:
    """Wraps the seller during a watched negotiation and keeps what it thought on every turn."""

    def __init__(self, seller):
        self.seller, self.turns = seller, []

    def start(self, negotiation_id):
        self.seller.start(negotiation_id)

    def respond(self, message):
        reply = self.seller.respond(message)
        self.turns.append({"round": message.get("round"), "bid_share": share(message.get("items")),
                           "offer_share": share(reply.get("items")), **view(self.seller, self.seller.turn)})
        return reply


def play(buyer, seed):
    if buyer not in WATCHABLE:
        raise ValueError(f"unknown buyer {buyer!r}")
    cls, cases = judge.cases(buyer, seed, 1)
    case = cases[0]
    rec = Recorder(beluga.Seller(STORE, POLICY))
    result = run_negotiation(rec, cls(case, STORE, random.Random(case["seed"])), STORE, POLICY, case["id"])
    s = score_one(result, case, STORE, POLICY)
    return {"buyer": buyer, "seed": seed, "transcript": result["transcript"], "turns": rec.turns, "ended": result["ended"],
            "deal": outcome(result["deal"], result["deal"]), "score": round(100 * s["score"], 2),
            "best": round(100 * ceiling(case, STORE, POLICY), 2), "limit": case["reservation"],
            "violations": len(result["violations"])}


# Every watched negotiation is cached in SQLite, keyed by the seller's own code, so a changed seller is replayed.
VERSION = hashlib.sha1(b"".join((ROOT / f).read_bytes() for f in
                                ("seller.py", "shop.py", "belief.py", "plan.py", "persona.py", "head.py", "learn/head.json"))).hexdigest()[:12]
DB = ROOT / ".cache" / "bench.db"
DB.parent.mkdir(exist_ok=True)
with sqlite3.connect(DB) as db:
    db.execute("create table if not exists runs (version text, buyer text, seed int, body text, primary key (version, buyer, seed))")
POOL = None


def cached(pairs):
    with sqlite3.connect(DB) as db:
        rows = db.execute(f"select buyer, seed, body from runs where version = ? and (buyer, seed) in "
                          f"(values {','.join('(?, ?)' for _ in pairs)})", [VERSION, *[v for p in pairs for v in p]]).fetchall()
    return {(b, s): json.loads(body) for b, s, body in rows}


def store(runs):
    with sqlite3.connect(DB) as db:
        db.executemany("insert or replace into runs values (?, ?, ?, ?)", [(VERSION, r["buyer"], r["seed"], json.dumps(r)) for r in runs])


def watch(buyer, seed):
    hit = cached([(buyer, seed)]).get((buyer, seed))
    if hit:
        return hit
    run = play(buyer, seed)
    store([run])
    return run


def summary(run):
    """What the bench view plots: the price path by round, and the result."""
    return {"buyer": run["buyer"], "seed": run["seed"], "ended": run["ended"], "score": run["score"], "best": run["best"],
            "limit": run["limit"], "violations": run["violations"],
            "offers": [t["offer_share"] for t in run["turns"]], "bids": [t["bid_share"] for t in run["turns"]],
            "deal": run["deal"]["share_of_list"] if run["deal"] else None}


def bench(buyers, seeds):
    global POOL
    buyers = [b for b in dict.fromkeys(buyers) if b in WATCHABLE][:46]
    if not buyers or not 1 <= seeds <= 20:
        raise ValueError("pick at least one known buyer and 1 to 20 scenarios")
    pairs = [(b, s) for b in buyers for s in range(1, seeds + 1)]
    have = cached(pairs)
    todo = [p for p in pairs if p not in have]
    if todo:
        POOL = POOL or ProcessPoolExecutor(max_workers=6)
        fresh = list(POOL.map(play, *zip(*todo), chunksize=4))
        store(fresh)
        have.update({(r["buyer"], r["seed"]): r for r in fresh})
    return {"version": VERSION, "cached": len(pairs) - len(todo), "played": len(todo), "runs": [summary(have[p]) for p in pairs]}


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        for k, v in (("Access-Control-Allow-Origin", "*"), ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"),
                     ("Access-Control-Allow-Headers", "Content-Type")):
            self.send_header(k, v)
        self.end_headers()

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 1_000_000:
            raise ValueError("body too large")
        return json.loads(self.rfile.read(n) or b"{}")

    def do_GET(self):
        if self.path == "/api/catalog":
            return self._send(200, catalog())
        if self.path == "/api/buyers":
            return self._send(200, WATCHABLE)
        if self.path == "/api/reader":
            return self._send(200, reader.status())
        self._send(404, {"error": "not found"})

    def do_POST(self):
        try:
            body = self._body()
            if self.path == "/api/session":
                with LOCK:
                    if len(SESSIONS) > 1000:
                        SESSIONS.pop(next(iter(SESSIONS)))
                    sid = uuid.uuid4().hex
                    SESSIONS[sid] = Session()
                return self._send(200, {"id": sid})
            path, _, query = self.path.partition("?")
            parts = path.strip("/").split("/")
            if len(parts) == 4 and parts[:2] == ["api", "session"] and parts[3] == "message":
                session = SESSIONS.get(parts[2])
                if session is None:
                    return self._send(404, {"error": "no such session"})
                if not isinstance(body, dict):
                    raise ValueError("message must be an object")
                return self._send(200, session.message(body, explain="explain=1" in query))
            if self.path == "/api/explain":
                facts = body.get("facts") if isinstance(body, dict) else None
                if not isinstance(facts, dict) or len(json.dumps(facts)) > 4000:
                    raise ValueError("facts must be a small object")
                return self._send(200, reader.explain(facts))
            if self.path == "/api/read":
                text = str(body.get("text", ""))[:300] if isinstance(body, dict) else ""
                table = body.get("on_table") if isinstance(body.get("on_table"), dict) else {}
                table = {str(k): v for k, v in table.items() if isinstance(v, int) and 0 < v <= 1000}
                if not text.strip():
                    raise ValueError("text is empty")
                return self._send(200, reader.read_bid(text, catalog(), table))
            if self.path == "/api/bench":
                return self._send(200, bench([str(b) for b in body.get("buyers", [])], int(body.get("seeds", 5))))
            if self.path == "/api/watch":
                return self._send(200, watch(str(body.get("buyer")), int(body.get("seed", 1))))
            self._send(404, {"error": "not found"})
        except (ValueError, TypeError) as e:
            self._send(400, {"error": str(e)})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8787
    print(f"Beluga API on http://127.0.0.1:{port}", flush=True)
    ThreadingHTTPServer.request_queue_size, ThreadingHTTPServer.daemon_threads = 256, True  # default backlog of 5 drops bursts
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
