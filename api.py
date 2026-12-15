"""HTTP API for Beluga: play a negotiation live, or watch Beluga negotiate with a scripted buyer.

    python3 api.py [port]          # default 8787; standard library only. Precomputes every bench in the background
    python3 api.py --warm          # precompute every bench and the landing page's chart, then exit
    Flags: --fresh-stock (clear saved deals), --no-warm (skip the background precompute)

GET  /api/catalog                      sellable products (sku, name, category, price, stock)
GET  /api/prices                       list price of every product, in stock or not
GET  /api/buyers                       scripted buyers that can be watched
POST /api/session                      start a live negotiation; returns {"id"}
POST /api/session/<id>/message         a buyer message {"type", "items", "text"}; returns Beluga's reply. Add ?explain=1
                                       for its reasoning (the demo's own view; never give a real buyer the seller's floor)
POST /api/watch                        {"buyer", "seed"}: a whole negotiation with a scripted buyer, turn by turn
POST /api/bench                        {"buyers": [...], "seeds": n}: many negotiations in parallel, as price paths and scores
GET  /api/reader                       the reader's models and spend
GET  /api/status                       the seller version and how far the start-up precompute has got
POST /api/explain                      {"facts"}: a plain-language explanation of a move Beluga has already made
POST /api/read                         {"text", "on_table": {sku: qty}}: a typed bid as order lines, for the person to confirm

Live play follows the evaluation harness: the buyer opens, the seller gets at most max_rounds replies, a buyer
accept closes on the seller's last offer, a seller accept closes on the buyer's last bid, and the store's policy
and stock are checked on every line.
"""
import hashlib
import os
import json
import random
import sqlite3
import time
from collections import defaultdict, deque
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
    return [{"sku": s, "name": r["name"], "category": r["category"], "price": r["price"], "stock": LIVE_STOCK[s]}
            for s, r in sorted(STORE.items()) if LIVE_STOCK[s] > 0 and SHOP.floors[s] <= r["price"]]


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
    t = getattr(seller, "trace", None) or {}
    if t:  # what the planner and Pod computed on this turn (seller.trace), rounded for display
        out["engine"] = {k: (round(v, 4) if isinstance(v, float) else v) for k, v in t.items() if k != "pod"}
        if t.get("pod"):
            out["engine"]["pod"] = {k: (round(v, 4) if isinstance(v, float) else v) for k, v in t["pod"].items()}
    return out


def check(msg):
    """Raise ValueError for a message the seller should never see: an unknown type, or lines that are not real order lines."""
    if msg.get("type") not in ("request", "counter", "accept", "walk_away"):
        raise ValueError("type must be request, counter, accept or walk_away")
    if not isinstance(msg.get("text", ""), (str, type(None))) or len(msg.get("text") or "") > 2000:
        raise ValueError("text must be a string of at most 2000 characters")
    if msg["type"] in ("request", "counter"):
        items = msg.get("items")
        if not isinstance(items, list) or not 1 <= len(items) <= 20:
            raise ValueError("items must be a list of 1 to 20 lines")
        for i in items:
            if not (isinstance(i, dict) and isinstance(i.get("sku"), str) and i["sku"] in STORE):
                raise ValueError("every line needs a known sku")
            if not (isinstance(i.get("qty"), int) and not isinstance(i["qty"], bool) and 1 <= i["qty"] <= 1000):
                raise ValueError("qty must be a whole number from 1 to 1000")
            u = i.get("unit_price")
            if u is None and msg["type"] == "request":
                continue  # asking about a product before naming a price
            if not (isinstance(u, (int, float)) and not isinstance(u, bool) and u == u and 0 <= u <= 10_000_000):
                raise ValueError("unit_price must be a number from 0 to 10,000,000")


def share(items):
    rows = [i for i in items or [] if isinstance(i, dict) and isinstance(i.get("sku"), str) and i["sku"] in STORE and isinstance(i.get("qty"), int)]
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
    def __init__(self, sid=""):
        store = {s: dict(r, stock=LIVE_STOCK[s]) for s, r in STORE.items()}  # what is actually left to sell
        self.seller, self.round, self.offer, self.bid, self.done = beluga.Seller(store, POLICY), 0, None, None, None
        self.sid, self.lock, self.seen = sid, threading.Lock(), time.time()
        self.seller.start(str(uuid.uuid4()))

    def message(self, msg, explain=False):
        check(msg)  # a malformed message is refused before it costs a round
        with self.lock:  # one message at a time per session
            self.seen = time.time()
            out = self._message(msg)
            if out.get("done") and out["done"].get("deal") and not getattr(self, "booked", False):
                deal = self.offer if out["done"]["ended"] == "deal" and msg.get("type") == "accept" else self.bid
                if not reserve(self.sid, deal):
                    self.done = out["done"] = {"ended": "out_of_stock"}
                self.booked = True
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


# Every watched negotiation is cached in SQLite, keyed by everything that can change its outcome: the seller and Pod
# (code, settings and case libraries), the buyers, the kit, and the shape of a cached run. A change replays it.
FORMAT = b"runs-v2"
SOURCES = sorted({*("seller.py", "shop.py", "belief.py", "plan.py", "persona.py", "head.py", "signals.py", "bench.py",
                    "crowd.py", "learn/judge.py", "learn/head.json", "kit/store.csv", "kit/policy.json"),
                  *(str(p.relative_to(ROOT)) for p in (ROOT / "kit").glob("*.py")),
                  *(str(p.relative_to(ROOT)) for p in (ROOT / "forge").glob("*.py")),
                  *(str(p.relative_to(ROOT)) for p in (ROOT / "forge").glob("*.json")),
                  *json.loads((ROOT / "learn" / "head.json").read_text()).get("dbs", [])})
SOURCES.append("api.py")  # play(), view(), outcome() and summary() shape every cached run
SWITCHES = "".join(f"{k}={v};" for k, v in sorted(os.environ.items()) if k.startswith("SELLER_"))  # behaviour switches
VERSION = hashlib.sha1(FORMAT + SWITCHES.encode() + b"".join(f.encode() + (ROOT / f).read_bytes()
                                                              for f in SOURCES if (ROOT / f).exists())).hexdigest()[:12]
DB = ROOT / ".cache" / "bench.db"
DB.parent.mkdir(exist_ok=True)
with sqlite3.connect(DB) as db:
    db.execute("create table if not exists runs (version text, buyer text, seed int, body text, primary key (version, buyer, seed))")
    db.execute("create table if not exists deals (at real, session text, items text, total int)")
SEEDS = 20  # the bench offers 1 to SEEDS scenarios per buyer; all of them are precomputed at start-up


def live_stock():
    """Store stock minus every saved deal, so a restart cannot re-sell what a live session already sold."""
    stock = {s: r["stock"] for s, r in STORE.items()}
    with sqlite3.connect(DB) as db:
        for (items,) in db.execute("select items from deals"):
            for i in json.loads(items):
                stock[i["sku"]] = max(0, stock.get(i["sku"], 0) - i["qty"])
    return stock


# Bench workers are spawned processes that import this file again, so nothing at import time may write: clearing
# deals (--fresh-stock) and pruning the cache happen in startup() only, in the server process.
LIVE_STOCK = live_stock()
STOCK_LOCK = threading.Lock()


def reserve(session_id, items):
    """Take the deal's units out of live stock and record the deal; False if the stock is gone."""
    with STOCK_LOCK:
        need = defaultdict(int)
        for i in items:
            need[i["sku"]] += i["qty"]
        if any(LIVE_STOCK.get(s, 0) < q for s, q in need.items()):
            return False
        for s, q in need.items():
            LIVE_STOCK[s] -= q
    with sqlite3.connect(DB) as db:
        db.execute("insert into deals values (?, ?, ?, ?)", (time.time(), session_id, json.dumps(items), total(items)))
    return True
POOL = None
# The seller's reasoning (its floor, its estimate of the buyer) is only for our own demo: off unless BELUGA_EXPLAIN=1.
EXPLAIN = os.environ.get("BELUGA_EXPLAIN") == "1"
ORIGINS = set(os.environ.get("BELUGA_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(","))
MAX_SESSIONS, PER_CALLER, IDLE, LIVE = 1000, 20, 30 * 60, 5 * 60  # LIVE: a game touched in the last 5 minutes is never evicted
CALLS, BENCH = defaultdict(deque), threading.Lock()


def cached(pairs):
    out = {}
    with sqlite3.connect(DB) as db:
        for k in range(0, len(pairs), 400):  # stay under SQLite's limit on bound variables
            part = pairs[k:k + 400]
            rows = db.execute(f"select buyer, seed, body from runs where version = ? and (buyer, seed) in "
                              f"(values {','.join('(?, ?)' for _ in part)})", [VERSION, *[v for p in part for v in p]]).fetchall()
            out.update({(b, s): json.loads(body) for b, s, body in rows})
    return out


def missing(pairs):
    """The pairs not cached for this seller version (keys only, nothing decoded)."""
    with sqlite3.connect(DB) as db:
        have = set(db.execute("select buyer, seed from runs where version = ?", (VERSION,)).fetchall())
    return [p for p in pairs if p not in have]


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


class Busy(Exception):
    pass


WARM = {"done": 0, "total": 0, "ready": False}


def fill(pairs, progress=False):
    """Play every pair not yet cached, in parallel, and cache it. The caller holds BENCH."""
    global POOL
    todo = missing(pairs)
    if todo:
        POOL = POOL or ProcessPoolExecutor(max_workers=max(2, min(8, (os.cpu_count() or 4) - 1)))
        batch = []
        for run in POOL.map(play, *zip(*todo), chunksize=4):
            batch.append(run)
            if len(batch) >= 50:
                store(batch)
                WARM["done"] += len(batch) if progress else 0
                batch = []
        store(batch)
        WARM["done"] += len(batch) if progress else 0
    return len(todo)


def bench(buyers, seeds):
    if not isinstance(buyers, list) or not isinstance(seeds, int) or isinstance(seeds, bool):
        raise ValueError("buyers must be a list and seeds a whole number")
    buyers = [b for b in dict.fromkeys(str(b) for b in buyers) if b in WATCHABLE]
    if not buyers or not 1 <= seeds <= SEEDS:
        raise ValueError(f"pick at least one known buyer and 1 to {SEEDS} scenarios")
    pairs = [(b, s) for b in buyers for s in range(1, seeds + 1)]
    played = 0
    if missing(pairs):
        # Cached runs never wait. Missing runs wait for any bench already playing (it is usually filling the same
        # runs, e.g. the start-up warm-up), then play only what is still missing.
        if not BENCH.acquire(timeout=150):
            raise Busy("the seller is still precomputing benches; try again in a minute")
        try:
            played = fill(pairs)
        finally:
            BENCH.release()
    have = cached(pairs)
    return {"version": VERSION, "cached": len(pairs) - played, "played": played, "runs": [summary(have[p]) for p in pairs]}


def warm():
    """Precompute every bench the demo can ask for (every buyer, scenarios 1 to SEEDS) for this seller version."""
    pairs = [(b, s) for b in WATCHABLE for s in range(1, SEEDS + 1)]
    WARM.update(total=len(pairs), done=len(pairs) - len(missing(pairs)), ready=False)
    with BENCH:
        played = fill(pairs, progress=True)
    WARM["ready"] = True
    return played


def snapshot(path=ROOT / "web" / "app" / "buyers.json"):
    """The landing page's static chart: the four LLM-style buyers, all scenarios, from the cache."""
    names = [b for b in WATCHABLE if b.startswith("domain.Llm")]
    names.sort(key=lambda b: ["domain.LlmTough", "domain.LlmLiar", "domain.LlmFriendly", "domain.LlmBusy"].index(b)
               if b in ("domain.LlmTough", "domain.LlmLiar", "domain.LlmFriendly", "domain.LlmBusy") else 9)
    pairs = [(b, s) for b in names for s in range(1, SEEDS + 1)]
    have = cached(pairs)
    runs = [summary(have[p]) for p in pairs if p in have]
    path.write_text(json.dumps(runs, separators=(",", ":")) + "\n")
    return len(runs)


def startup(fresh_stock=False):
    """Server-process start-up: optional fresh stock, drop cached runs of other seller versions."""
    with sqlite3.connect(DB) as db:
        if fresh_stock:
            db.execute("delete from deals")
        gone = db.execute("delete from runs where version != ?", (VERSION,)).rowcount
    if gone:
        with sqlite3.connect(DB) as db:
            db.execute("vacuum")
    LIVE_STOCK.clear()
    LIVE_STOCK.update(live_stock())
    return gone


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        origin = self.headers.get("Origin")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        if self.headers.get("Origin") in ORIGINS:
            for k, v in (("Access-Control-Allow-Origin", self.headers["Origin"]), ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"),
                         ("Access-Control-Allow-Headers", "Content-Type")):
                self.send_header(k, v)
        self.end_headers()

    def _body(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            raise ValueError("bad Content-Length") from None
        if n < 0 or n > 100_000:
            raise ValueError("body must be 0 to 100 kB")
        body = json.loads(self.rfile.read(n) or b"{}")
        if not isinstance(body, dict):
            raise ValueError("body must be a JSON object")
        return body

    def _caller(self):
        """Who is calling. Behind our own web app every request comes from the local proxy, so for a loopback caller the
        last X-Forwarded-For hop (the one the proxy saw) names the client; anyone else is identified by their address.
        The header is never trusted from a non-local caller, who could write anything in it."""
        addr = self.client_address[0]
        forwarded = self.headers.get("X-Forwarded-For", "")
        if addr in ("127.0.0.1", "::1") and forwarded:
            return forwarded.split(",")[-1].strip()[:64] or addr
        return addr

    def _limited(self, kind, per_minute):
        """A simple per-caller rate limit."""
        now, key = time.time(), (kind, self._caller())
        with LOCK:
            q = CALLS[key]
            while q and now - q[0] > 60:
                q.popleft()
            if len(q) >= per_minute:
                return True
            q.append(now)
        return False

    def do_GET(self):
        self.path = self.path.partition("?")[0]  # /api/status?x=1 is /api/status
        if self.path == "/api/catalog":
            return self._send(200, catalog())
        if self.path == "/api/prices":  # list price of every product, sold out or not (for replayed negotiations)
            return self._send(200, {s: r["price"] for s, r in STORE.items()})
        if self.path == "/api/buyers":
            return self._send(200, WATCHABLE)
        if self.path == "/api/reader":
            return self._send(200, reader.status())
        if self.path == "/api/status":
            return self._send(200, {"version": VERSION, "precomputed": WARM["ready"], "done": WARM["done"], "total": WARM["total"]})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        try:
            body = self._body()
            if self.path == "/api/session":
                with LOCK:
                    now = time.time()
                    for k in [k for k, v in SESSIONS.items() if now - v.seen > IDLE]:
                        SESSIONS.pop(k)  # idle for half an hour
                    caller = self._caller()
                    mine = [k for k, v in SESSIONS.items() if v.owner == caller]
                    if len(mine) >= PER_CALLER:  # a caller over its cap loses only its own idle or finished sessions
                        spare = [k for k in mine if SESSIONS[k].done or now - SESSIONS[k].seen > LIVE]
                        if not spare:
                            return self._send(429, {"error": "too many live negotiations from this address; finish one first"})
                        SESSIONS.pop(min(spare, key=lambda k: SESSIONS[k].seen))
                    if len(SESSIONS) >= MAX_SESSIONS:
                        done = [k for k, v in SESSIONS.items() if v.done]
                        if not done:
                            return self._send(429, {"error": "busy: every session is live, try again soon"})
                        SESSIONS.pop(min(done, key=lambda k: SESSIONS[k].seen))  # never evict a live game
                    sid = uuid.uuid4().hex
                    SESSIONS[sid] = Session(sid)
                    SESSIONS[sid].owner = caller
                return self._send(200, {"id": sid})
            path, _, query = self.path.partition("?")
            parts = path.strip("/").split("/")
            if len(parts) == 4 and parts[:2] == ["api", "session"] and parts[3] == "message":
                session = SESSIONS.get(parts[2])
                if session is None:
                    return self._send(404, {"error": "no such session"})
                if not isinstance(body, dict):
                    raise ValueError("message must be an object")
                return self._send(200, session.message(body, explain=EXPLAIN and "explain=1" in query))
            if self.path == "/api/explain" and self._limited("explain", 120):  # one per Beluga reply, plus clicks back
                return self._send(429, {"error": "too many explanations; try again in a minute"})
            if self.path == "/api/read" and self._limited("read", 30):
                return self._send(429, {"error": "too many reader calls; try again in a minute"})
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
                if self._limited("bench", 60):
                    return self._send(429, {"error": "too many benches from this address; try again in a minute"})
                return self._send(200, bench(body.get("buyers", []), int(body.get("seeds", 5))))
            if self.path == "/api/watch":
                seed, buyer = int(body.get("seed", 1)), str(body.get("buyer"))
                if not 1 <= seed <= 1_000_000:
                    raise ValueError("seed must be 1 to 1,000,000")
                if buyer not in WATCHABLE:
                    raise ValueError(f"unknown buyer {buyer[:60]!r}")
                if missing([(buyer, seed)]) and self._limited("watch", 30):  # cached runs are free; new ones are played
                    return self._send(429, {"error": "too many new negotiations from this address; try again in a minute"})
                run = watch(buyer, seed)
                return self._send(200, run if EXPLAIN else {k: v for k, v in run.items() if k != "turns"})
            self._send(404, {"error": "not found"})
        except Busy as e:
            self._send(503, {"error": str(e)})
        except (ValueError, TypeError, RecursionError, OverflowError) as e:
            self._send(400, {"error": str(e)[:200] or type(e).__name__})
        except Exception as e:  # never drop the connection without an answer
            self._send(500, {"error": type(e).__name__})

    def log_message(self, *args):
        pass


def _stop(*_):
    """Shut the bench workers down with the server, so restarts leave no orphan processes."""
    if POOL:
        POOL.shutdown(wait=False, cancel_futures=True)
    sys.exit(0)


if __name__ == "__main__":
    import signal
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    gone = startup(fresh_stock="--fresh-stock" in sys.argv)
    if gone:
        print(f"Dropped {gone} cached runs of older seller versions", flush=True)
    if "--warm" in sys.argv:  # precompute every bench, refresh the landing page's chart, and exit
        start = time.monotonic()
        played = warm()
        print(f"Precomputed {played} new runs ({WARM['total']} in all) in {time.monotonic() - start:.0f} s; "
              f"landing chart: {snapshot()} runs", flush=True)
        _stop()
    if "--no-warm" not in sys.argv:  # precompute in the background; a bench that needs a missing run waits for it
        threading.Thread(target=warm, daemon=True).start()
    port = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8787)
    print(f"Beluga API on http://127.0.0.1:{port} (seller {VERSION})", flush=True)
    ThreadingHTTPServer.request_queue_size, ThreadingHTTPServer.daemon_threads = 256, True  # default backlog of 5 drops bursts
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
