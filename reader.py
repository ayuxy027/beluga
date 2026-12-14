"""Beluga's reader: it reads, it never decides.

  explain(facts)        one or two plain sentences about a move Beluga has already made, from the ledger's facts
  read_bid(text, ...)   a buyer's typed message ("two dresses for 4000") as order lines, for the person to confirm

A local model answers first (Ollama, READER_LOCAL_MODEL, default phi4-mini). If it is missing, slow or fails a check,
a hosted model answers (OpenRouter, READER_HOSTED_MODEL, default qwen/qwen3.8-27b served by Cerebras), within a
spending cap (READER_BUDGET dollars, default 1.00, tracked in .cache/reader-spent). If both fail, the caller keeps
its built-in text. A narration is dropped if it states a number that is not in the facts. Nothing here can change
an offer: prices come only from the seller, and typed bids go through the same shield as any other bid.
Standard library only.
"""
import difflib
import fcntl
import json
import os
import re
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LOCAL = os.environ.get("READER_LOCAL_MODEL", "phi4-mini")
OLLAMA = os.environ.get("READER_OLLAMA_URL", "http://127.0.0.1:11434")
HOSTED = os.environ.get("READER_HOSTED_MODEL", "qwen/qwen3.8-27b")
PROVIDER = os.environ.get("READER_HOSTED_PROVIDER", "Cerebras")
BUDGET = float(os.environ.get("READER_BUDGET", "1.0"))
TIMEOUT = float(os.environ.get("READER_TIMEOUT", "8"))
PREFER = os.environ.get("READER_PREFER", "local")  # "hosted" asks the hosted model first
LEDGER = ROOT / ".cache" / "reader-spent"

EXPLAIN = ("You explain one decision that Beluga, a store's selling agent, has already made, to the buyer. "
           "Use only the facts given. Never invent numbers, products, policies or reasons. "
           "Write one or two short sentences in plain English. Call the buyer 'you' and the seller 'Beluga'. "
           "Do not mention layers, the planner, Pod, models, features, scores or margins. "
           "If the facts say the audience is a spectator, call the buyer 'the buyer' instead of 'you'.")
READ = ("You turn a buyer's message to a shop into order lines. Use only products from the list, by their sku. "
        "If the message gives no quantity, use the quantity already on the table, or 1. Prices are in rupees. "
        "If a price is for several units together, put it in total_price; if it is per unit, in unit_price; "
        "if there is no price, leave both null. The message may mix Hindi and English "
        "(ek=1, do=2, teen=3, char=4, paanch=5, sau=100, hazaar=1000, 'mein' means 'for'). "
        "Include only the products the message asks for. Set understood to false if you cannot tell which product is meant.")
EXAMPLE = '{"understood": true, "lines": [{"sku": "<sku from the list>", "qty": 1, "unit_price": null, "total_price": null}]} (fill in the real values from the message)'
AMOUNT = re.compile(r"(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|hazaar|hazar)?\b", re.I)


EACH = re.compile(r"\b(each|per|apiece|piece|pc|pcs|ka|ki|har)\b|@|/\s*pc", re.I)
TOTAL = re.compile(r"\b(total|both|all|together|mein|me|for the two|for two|for all)\b", re.I)
COUNT = {"one": 1, "ek": 1, "a": 1, "an": 1, "two": 2, "do": 2, "both": 2, "pair": 2, "three": 3, "teen": 3, "four": 4,
         "char": 4, "chaar": 4, "five": 5, "paanch": 5, "panch": 5}


ENGLISH_DO = {"can", "you", "will", "could", "would", "i", "we", "please", "to", "let", "don", "should", "pls"}


def quantity(text):
    """A quantity written in words: 'two', 'teen', Hindi 'do' (but not English 'can you do')."""
    words = re.findall(r"[a-z]+", text.lower())
    for k, w in enumerate(words):
        if w not in COUNT or w in ("a", "an"):
            continue
        if w == "do" and ((k and words[k - 1] in ENGLISH_DO) or (k + 1 < len(words) and words[k + 1] in {"the", "it", "this", "that", "me", "us", "a", "an"})):
            continue
        return COUNT[w]
    return None


def price_from_words(text, qty, list_price):
    """(unit price, how it was read) from the amounts written in the message, or (None, reason). Code reads numbers, not the model."""
    found = sorted(amounts(text))
    if not found:
        return None, "no price in the message"
    value = found[-1] if len(found) > 1 and not EACH.search(text) else found[0]
    if EACH.search(text) or qty == 1:
        return value, "per unit"
    if TOTAL.search(text) or value > list_price * 1.2:
        return value / qty, "a total for all units"
    return value, "per unit"


UNITS = {"ek": 1, "one": 1, "do": 2, "two": 2, "teen": 3, "three": 3, "char": 4, "chaar": 4, "four": 4, "paanch": 5, "panch": 5,
         "five": 5, "chhe": 6, "six": 6, "saat": 7, "seven": 7, "aath": 8, "eight": 8, "nau": 9, "nine": 9, "das": 10, "ten": 10}
SCALES = {"sau": 100, "hundred": 100, "hazaar": 1000, "hazar": 1000, "thousand": 1000}


def amounts(text):
    """Every amount written in the message: 4000, 4,000, ₹3,999, 4k, 4 hazaar, paanch hazaar, teen sau."""
    out = set()
    for num, scale in AMOUNT.findall(text):
        value = float(num.replace(",", ""))
        out.add(round(value * (1000 if scale else 1)))
    words = re.findall(r"[a-z]+", text.lower())
    for a, b in zip(words, words[1:]):
        if a in UNITS and b in SCALES:
            out.add(UNITS[a] * SCALES[b])
    return out


# ------------------------------------------------------------------ models

def _post(url, body, headers, timeout):
    req = urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def _local(messages, schema=None):
    body = {"model": LOCAL, "messages": messages, "stream": False, "keep_alive": "30m",
            "options": {"temperature": 0.1, "num_predict": 220}}
    if schema:  # small local models handle plain JSON mode with an example better than strict schemas
        body["format"] = "json"
        body["messages"] = messages + [{"role": "user", "content": "Answer only with JSON like: " + EXAMPLE}]
    return _post(f"{OLLAMA}/api/chat", body, {}, TIMEOUT)["message"]["content"]


def _key():
    if os.environ.get("READER_OPENROUTER_KEY"):
        return os.environ["READER_OPENROUTER_KEY"]
    env = ROOT / ".env"
    for line in env.read_text().splitlines() if env.exists() else []:
        if line.startswith("READER_OPENROUTER_KEY="):
            return line.split("=", 1)[1].strip()
    raise RuntimeError("READER_OPENROUTER_KEY is not set")


def spent(amount=0.0):
    """Dollars spent by the hosted reader so far (adds `amount` first); raises once the budget is used up."""
    LEDGER.parent.mkdir(exist_ok=True)
    with open(LEDGER, "a+") as fh:
        fcntl.flock(fh, fcntl.LOCK_EX)
        fh.seek(0)
        total = float(fh.read() or 0) + amount
        if amount > 0 and total > BUDGET:
            raise RuntimeError(f"reader budget of ${BUDGET:.2f} used up")
        fh.seek(0)
        fh.truncate()
        fh.write(repr(total))
        return total


def _hosted(messages, schema=None):
    spent(0.002)  # reserve the most one call can cost, then settle to the real cost
    body = {"model": HOSTED, "messages": messages, "max_tokens": 300, "temperature": 0.1, "usage": {"include": True},
            "reasoning": {"enabled": False}, "provider": {"order": [PROVIDER], "allow_fallbacks": False}}
    if schema:  # Cerebras's endpoint does not take strict schemas: ask for JSON by example and validate it here
        body["messages"] = messages + [{"role": "user", "content": "Answer only with JSON like: " + EXAMPLE}]
    try:
        out = _post("https://openrouter.ai/api/v1/chat/completions", body, {"Authorization": f"Bearer {_key()}"}, TIMEOUT)
    except Exception:
        spent(-0.002)
        raise
    spent(float(out.get("usage", {}).get("cost") or 0.0) - 0.002)
    return out["choices"][0]["message"]["content"] or ""


def _ask(messages, schema=None, check=lambda text: True):
    """(text, source, seconds) from the first model whose answer passes `check`, or (None, None, seconds)."""
    start = time.monotonic()
    order = [(f"{LOCAL} on this device", _local), (f"{HOSTED.split('/')[-1]} on {PROVIDER}", _hosted)]
    for name, call in (order[::-1] if PREFER == "hosted" else order):
        try:
            text = call(messages, schema)
            if text and check(text):
                return text.strip(), name, round(time.monotonic() - start, 2)
        except Exception:
            continue
    return None, None, round(time.monotonic() - start, 2)


def status():
    try:
        tags = _post(f"{OLLAMA}/api/show", {"model": LOCAL}, {}, 2)
        local = bool(tags)
    except Exception:
        local = False
    return {"local_model": LOCAL, "local_ready": local, "hosted_model": f"{HOSTED} on {PROVIDER}", "prefer": PREFER,
            "spent": round(spent(), 4), "budget": BUDGET}


# --------------------------------------------------------------- narration

NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")


def _numbers(text):
    return {n.replace(",", "").rstrip(".") for n in NUMBER.findall(text)}


def grounded(text, facts):
    """True when every number in the text appears in the facts (small counts like 'round 2' are allowed)."""
    allowed = _numbers(json.dumps(facts, ensure_ascii=False))
    allowed |= {s.split(".")[0] for s in allowed} | {str(k) for k in range(0, 11)}
    return _numbers(text) <= allowed


def explain(facts):
    """{'text', 'source', 'seconds'} for a move Beluga has already made; text is None when no model passes the check."""
    messages = [{"role": "system", "content": EXPLAIN}, {"role": "user", "content": json.dumps(facts, ensure_ascii=False)}]
    text, source, seconds = _ask(messages, check=lambda t: grounded(t, facts) and len(t) < 400)
    return {"text": text, "source": source, "seconds": seconds}


# ------------------------------------------------------------- typed bids

def _json(text):
    """The JSON object in a model's answer, with or without code fences."""
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`").split("\n", 1)[-1].rsplit("```", 1)[0]
    start, end = text.find("{"), text.rfind("}")
    return json.loads(text[start:end + 1])


def shortlist(text, catalog, on_table, k=8):
    """The products a message can mean: those on the table, then the closest product names."""
    words = [w for w in re.findall(r"[a-z]+", text.lower()) if len(w) > 2]
    scored = []
    for p in catalog:
        name = p["name"].lower()
        hits = sum(1 for w in words if w in name or difflib.get_close_matches(w, name.replace(",", " ").split(), 1, 0.8))
        if hits or p["sku"].lower() in text.lower():
            scored.append((-hits - (5 if p["sku"].lower() in text.lower() else 0), p["sku"]))
    keep = [s for s in on_table if s in {p["sku"] for p in catalog}]
    for _, sku in sorted(scored):
        if sku not in keep:
            keep.append(sku)
    return keep[:k]


STOP = {"the", "and", "for", "can", "you", "will", "pay", "how", "about", "offer", "final", "each", "per", "piece", "both",
        "total", "want", "give", "price", "please", "bhaiya", "mein", "de", "do", "dedo", "ka", "ki", "rupees", "rs", "inr"}


def _score(text, product):
    """How strongly the message names this product: distinctive words of its name found in the message."""
    words = {w.rstrip("s") for w in re.findall(r"[a-z]+", text.lower()) if len(w) > 2 and w not in STOP}
    name = {w.rstrip("s") for w in re.findall(r"[a-z]+", product["name"].lower())}
    return len(words & name) + (3 if product["sku"].lower() in text.lower() else 0)


def _lines(text, skus, by_sku, on_table, said_qty):
    """Order lines for these products, with prices read from the words; one amount for several lines is split by list price."""
    qty = {s: (said_qty if said_qty and len(skus) == 1 else on_table.get(s, said_qty or 1)) for s in skus}
    qty = {s: min(q, max(1, by_sku[s]["stock"])) for s, q in qty.items()}
    listed = sum(by_sku[s]["price"] * q for s, q in qty.items())
    if len(skus) == 1:
        unit, how = price_from_words(text, qty[skus[0]], by_sku[skus[0]]["price"])
        return ([{"sku": skus[0], "qty": qty[skus[0]], "unit_price": int(unit), "read_as": how}] if unit else []), how
    found = sorted(amounts(text))
    if not found:
        return [], "no price in the message"
    share = found[-1] / listed
    return [{"sku": s, "qty": q, "unit_price": int(by_sku[s]["price"] * share), "read_as": "a total for the basket"}
            for s, q in qty.items()], "a total for the basket"


def read_bid(text, catalog, on_table=None):
    """{'items', 'understood', 'note', 'source', 'seconds'}: the buyer's words as order lines, for the person to confirm."""
    on_table = on_table or {}
    by_sku = {p["sku"]: p for p in catalog}
    said_qty = quantity(text)
    digits = re.search(r"\b(\d{1,2})\s*(?:x\s*)?[a-z]", text.lower())
    said_qty = said_qty or (int(digits.group(1)) if digits and int(digits.group(1)) <= 20 else None)
    table = [s for s in on_table if s in by_sku]
    best_table = max((_score(text, by_sku[s]) for s in table), default=-1)
    best_other = max((_score(text, p) for p in catalog if p["sku"] not in on_table), default=0)
    if table and best_table >= best_other:  # a bid on what is already on the table: no model needed
        items, how = _lines(text, table, by_sku, on_table, said_qty)
        note = "" if items else "Add a price, for example '4000 for both' or '1900 each'."
        return {"items": items, "understood": bool(items), "note": note, "source": "read from your words", "seconds": 0}
    candidates = shortlist(text, catalog, list(on_table))
    if not candidates:
        return {"items": [], "understood": False, "note": "No product in the store matches those words.", "source": None, "seconds": 0}
    listing = "\n".join(f"{s}: {by_sku[s]['name']}, list price ₹{by_sku[s]['price']}" for s in candidates)
    table = ", ".join(f"{q} x {s}" for s, q in on_table.items()) or "nothing yet"
    schema = {"type": "object", "additionalProperties": False, "required": ["lines", "understood"],
              "properties": {"understood": {"type": "boolean"}, "lines": {"type": "array", "items": {
                  "type": "object", "additionalProperties": False, "required": ["sku", "qty", "unit_price", "total_price"],
                  "properties": {"sku": {"type": "string", "enum": candidates}, "qty": {"type": "integer"},
                                 "unit_price": {"type": ["number", "null"]}, "total_price": {"type": ["number", "null"]}}}}}}
    messages = [{"role": "system", "content": READ},
                {"role": "user", "content": f"Products:\n{listing}\nOn the table now: {table}\nMessage: {text}"}]
    raw, source, seconds = _ask(messages, schema, check=lambda t: isinstance(_json(t), dict))
    if raw is None:
        return {"items": [], "understood": False, "note": "The reader is unavailable; use the form instead.", "source": None, "seconds": seconds}
    data = _json(raw)
    picked = [l.get("sku") for l in data.get("lines") or [] if l.get("sku") in by_sku]
    ranked = sorted(catalog, key=lambda p: -_score(text, p))
    if not picked and ranked and _score(text, ranked[0]) > 0 and (len(ranked) < 2 or _score(text, ranked[0]) > _score(text, ranked[1])):
        data = {"understood": True, "lines": [{"sku": ranked[0]["sku"], "qty": said_qty}]}  # one product clearly matches the words
    items, notes = [], []
    for line in data.get("lines") or []:
        sku = line.get("sku")
        if sku not in by_sku:
            continue
        qty = said_qty or (line.get("qty") if isinstance(line.get("qty"), int) and line["qty"] > 0 else on_table.get(sku, 1))
        qty = min(qty, max(1, by_sku[sku]["stock"]))
        unit, how = price_from_words(text, qty, by_sku[sku]["price"])  # the price comes from the words, never the model
        if unit is None or unit <= 0:
            notes.append(f"no price was given for {by_sku[sku]['name']}")
            continue
        items.append({"sku": sku, "qty": qty, "unit_price": int(unit), "read_as": how})
    understood = bool(items) and data.get("understood", True) is not False
    options = [] if items else [{"sku": p["sku"], "name": p["name"], "price": p["price"]}
                                for p in ranked if _score(text, p) > 0][:4]
    note = "; ".join(notes) if notes else ("" if understood else ("Which one do you mean?" if options else "Not sure which product you mean."))
    return {"items": items, "understood": understood, "note": note, "options": options, "source": source, "seconds": seconds}
