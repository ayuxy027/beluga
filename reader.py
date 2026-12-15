"""Beluga's reader: it reads, it never decides.

  explain(facts)        one or two plain sentences about a move Beluga has already made, from the ledger's facts
  read_bid(text, ...)   a buyer's typed message ("two dresses for 4000") as order lines, for the person to confirm

The model is Qwen 3.8 27B served by Cerebras through OpenRouter (READER_MODEL, READER_PROVIDER), within a spending
cap (READER_BUDGET dollars, default 1.00, tracked in .cache/reader-spent). If it is unavailable or fails a check,
the caller keeps its built-in text. A narration is dropped if it states a number that is not in the facts. Nothing here can change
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
HOSTED = os.environ.get("READER_MODEL", "qwen/qwen3.8-27b")
PROVIDER = os.environ.get("READER_PROVIDER", "Cerebras")
BUDGET = float(os.environ.get("READER_BUDGET", "1.0"))
TIMEOUT = float(os.environ.get("READER_TIMEOUT", "8"))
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


EACH = re.compile(r"\b(each|per|apiece|piece|pc|pcs|ka|ki|har)\b|@|/\s*pc", re.I)
TOTAL = re.compile(r"\b(total|both|all|together|mein|me|dono|for the two|for two|for all)\b", re.I)
COUNT = {"one": 1, "ek": 1, "a": 1, "an": 1, "two": 2, "do": 2, "both": 2, "dono": 2, "pair": 2, "three": 3, "teen": 3, "four": 4,
         "char": 4, "chaar": 4, "five": 5, "paanch": 5, "panch": 5}


ENGLISH_DO = {"can", "you", "will", "could", "would", "i", "we", "please", "to", "let", "don", "should", "pls",
              "de", "kar", "le", "bata", "dikha", "bhej", "rakh", "chala", "dena", "karo"}  # Hindi "de do" = give, not two


def quantity(text):
    """A quantity written in words: 'two', 'teen', Hindi 'do' (but not English 'can you do')."""
    words = re.findall(r"[a-z]+", text.lower())
    for k, w in enumerate(words):
        if w not in COUNT or w in ("a", "an"):
            continue
        if k + 1 < len(words) and (words[k + 1] in SCALES or WORDS.get(words[k + 1], 0) >= 10):  # "paanch sau", "five ninety": an amount
            continue
        if w == "do" and ((k and words[k - 1] in ENGLISH_DO) or (k + 1 < len(words) and words[k + 1] in {"the", "it", "this", "that", "me", "us", "a", "an"})):
            continue
        return COUNT[w]
    return None


def _said(text, q):
    """True when the count q is written in the message ('3 caps', 'teen', 'a pair'), not just guessed by the model ('2k' is not 2)."""
    if q == 1:
        return True
    digits = re.findall(r"(?<![\d.,₹])\b(\d{1,2})\b(?![\d.,])(?!\s*(?:k|hundred|thousand|lakh|lac|sau|hazaar|hazar|rs|inr|rupees?)\b)", text.lower())
    return str(q) in digits or q in {COUNT[w] for w in re.findall(r"[a-z]+", text.lower()) if w in COUNT and w not in ("a", "an")}


def price_from_words(text, qty, list_price, count=None):
    """(unit price, how it was read) from the amounts written in the message, or (None, reason). Code reads numbers, not the model."""
    every = amounts(text)
    found = sorted(a for a in every if a >= list_price * 0.02 and not (a in (qty, count) and len(every) > 1))  # stray digits and the count are not prices
    if not found:
        return None, "no price in the message"
    if len(found) == 2 and qty > 1 and found[1] == found[0] * qty:
        return found[0], "per unit"  # "4000 for both, 2000 each": one bid, said twice
    if len(found) > 1:
        return None, f"several prices ({', '.join(f'₹{v:,}' for v in found)}); which is your bid?"
    value = found[0]
    if EACH.search(text) or qty == 1:
        return value, "per unit"
    if TOTAL.search(text) or value > list_price * 1.2:
        return value / qty, "a total for all units"
    return value, "per unit"


# Number words: English, Hindi/Hinglish and hybrids ("eight hundred and 21", "dedh hazaar", "twelve hundred").
WORDS = {w: k for k, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
                                    "fifteen sixteen seventeen eighteen nineteen".split())}
WORDS.update({w: 10 * k for k, w in enumerate("twenty thirty forty fifty sixty seventy eighty ninety".split(), 2)})
WORDS.update({"ek": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4, "paanch": 5, "panch": 5, "chhe": 6, "chhah": 6, "saat": 7,
              "aath": 8, "nau": 9, "das": 10, "gyarah": 11, "barah": 12, "baarah": 12, "terah": 13, "chaudah": 14, "pandrah": 15,
              "solah": 16, "satrah": 17, "atharah": 18, "unnis": 19, "bees": 20, "pachees": 25, "pachchees": 25, "tees": 30,
              "chalees": 40, "chaalis": 40, "pachaas": 50, "pachas": 50, "sattar": 70, "assi": 80, "nabbe": 90,
              "dedh": 1.5, "dhai": 2.5, "dhaai": 2.5})
SCALES = {"hundred": 100, "sau": 100, "thousand": 1000, "hazaar": 1000, "hazar": 1000, "k": 1000, "grand": 1000,
          "lakh": 100000, "lac": 100000}
MODS = {"saade": 0.5, "sade": 0.5, "sava": 0.25, "sawa": 0.25, "paune": -0.25}
TOKEN = re.compile(r"(?<![a-z\d])(?<!\d\.)\d[\d,]*(?:\.\d+)?(?![\d]*\s*(?:%|percent))|[a-z]+", re.I)


NUM = r"\d[\d,]*(?:\.\d+)?"
SUM = re.compile(rf"({NUM})(?:\s*\+\s*({NUM}))+")
HALF = re.compile(rf"\b(half|aadha|adha)\s+(?:of\s+)?({NUM})", re.I)
RANGE = re.compile(r"\b([a-z]+|\d+)\s*(?:to|or|-|se)\s*([a-z]+|\d+)\s+(hundred|sau|thousand|hazaar|hazar|k|grand|lakh)\b", re.I)


def arithmetic(text):
    """Simple sums and halves as one amount ("40+30" is 70, "half of 1200" is 600), and spoken ranges as two amounts
    ("five to six hundred" is 500 and 600, so the reader asks which)."""
    text = re.sub(r"\ba\s+grand\b", "one grand", text, flags=re.I)
    text = SUM.sub(lambda m: str(sum(float(x.replace(",", "")) for x in re.findall(NUM, m.group(0)))), text)
    text = HALF.sub(lambda m: str(float(m.group(2).replace(",", "")) / 2), text)
    def spread(m):
        a, b, scale = m.groups()
        ok = lambda w: w.isdigit() or w.lower() in WORDS
        return f"{a} {scale} to {b} {scale}" if ok(a) and ok(b) else m.group(0)
    return RANGE.sub(spread, text)


def amounts(text):
    """Every amount written in the message: 4000, 4,000, ₹3,999/-, 4k, 1.2k, eight hundred and twenty one, eight
    hundred and 21, twelve hundred, paanch hazaar, dedh hazaar, saade teen sau. Product codes and percentages are not
    amounts, and a lone small number word ("one", "do") is a count, not a price."""
    out = set()
    total = current = 0.0
    seen = digit = scaled = after_scale = False
    mod = 0.0
    prev = ""

    def close(keep_mod=False):
        nonlocal total, current, seen, digit, scaled, after_scale, mod
        value = total + current
        if seen and (digit or scaled or value >= 20):
            out.add(round(value))
        total = current = 0.0
        seen = digit = scaled = after_scale = False
        mod = mod if keep_mod else 0.0

    for tok in TOKEN.findall(re.sub(r"\b(rs|inr)(?=\d)", r"\1 ", arithmetic(text.lower()))):
        if tok[0].isdigit():
            v = float(tok.replace(",", ""))
            if seen and after_scale and v < (100 if current == 0 and total == 0 else 1000) and (current % 100 == 0):
                current += v  # "eight hundred and 21", "1 thousand 200"
            else:
                close(keep_mod=True)
                current = v
            seen, digit, after_scale = True, True, False
        elif tok in WORDS:
            v = WORDS[tok]
            if seen and not after_scale and not digit and prev in WORDS and v >= 10 and (10 <= current <= 99 or 1 <= current <= 9):
                current = current * 100 + v  # "eighteen fifty" = 1850, "six fifty" = 650, "nine ninety nine" = 999
            elif seen and (after_scale or prev == "and" or (current % 10 == 0 and current >= 20 and v < 10 and prev in WORDS)):
                current += v  # "hundred and twenty one", "twenty one"
            else:
                close(keep_mod=True)
                current = v
            seen, after_scale = True, False
        elif tok in SCALES:
            n = (current or 1) + mod
            mod = 0.0
            if SCALES[tok] == 100:
                current = n * 100
            else:
                total += n * SCALES[tok]
                current = 0
            seen = scaled = after_scale = True
        elif tok in MODS:
            close()
            mod, seen = MODS[tok], False
        elif tok == "and" and seen:
            pass
        else:
            close()
        prev = tok
    close()
    return out


# ------------------------------------------------------------------ models

def _post(url, body, headers, timeout):
    req = urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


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
    """(text, source, seconds) if the model's answer passes `check`, else (None, None, seconds)."""
    start = time.monotonic()
    try:
        text = _hosted(messages, schema)
        if text and check(text):
            return text.strip(), f"{HOSTED.split('/')[-1]} on {PROVIDER}", round(time.monotonic() - start, 2)
    except Exception:
        pass
    return None, None, round(time.monotonic() - start, 2)


def status():
    try:
        ready = bool(_key())
    except Exception:
        ready = False
    return {"model": f"{HOSTED} on {PROVIDER}", "ready": ready, "spent": round(spent(), 4), "budget": BUDGET}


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


def _lines(text, skus, by_sku, on_table, said_qty, count=None):
    """Order lines for these products, with prices read from the words; one amount for several lines is split by list price."""
    qty = {s: (said_qty if said_qty and len(skus) == 1 else on_table.get(s, said_qty or 1)) for s in skus}
    qty = {s: min(q, max(1, by_sku[s]["stock"])) for s, q in qty.items()}
    listed = sum(by_sku[s]["price"] * q for s, q in qty.items())
    if len(skus) == 1:
        unit, how = price_from_words(text, qty[skus[0]], by_sku[skus[0]]["price"], count)
        return ([{"sku": skus[0], "qty": qty[skus[0]], "unit_price": int(unit), "read_as": how}] if unit else []), how
    every = amounts(text)
    found = sorted(a for a in every if a >= listed * 0.02 and not (a == count and len(every) > 1))
    if not found:
        return [], "no price in the message"
    if len(found) > 1:
        return [], f"several prices ({', '.join(f'₹{v:,}' for v in found)}); which is your bid?"
    share = found[0] / listed
    lines = [{"sku": s, "qty": q, "unit_price": int(round(by_sku[s]["price"] * share)), "read_as": "a total for the basket"}
             for s, q in qty.items()]
    left = found[0] - sum(l["qty"] * l["unit_price"] for l in lines)  # rounding: the last line takes what is left over
    lines[-1]["unit_price"] = max(1, lines[-1]["unit_price"] + left // lines[-1]["qty"])
    return lines, "a total for the basket"


def prices_in(text, how):
    """The amounts to offer as one-tap choices when the message held several."""
    return sorted(amounts(text), reverse=True)[:6] if how.startswith("several") else []


def read_bid(text, catalog, on_table=None):
    """{'items', 'understood', 'note', 'source', 'seconds'}: the buyer's words as order lines, for the person to confirm."""
    on_table = on_table or {}
    by_sku = {p["sku"]: p for p in catalog}
    said_qty = quantity(text)
    # "2 dresses", "3x caps": a small count before a word; never part of an amount ("2k", "1.8k", "18 hundred", "4 lakh")
    digits = re.search(r"(?<![\d.,₹])\b(\d{1,2})(?![\d.,])\s*(?:x\s*)?(?!(?:k|hundred|thousand|lakh|lac|sau|hazaar|hazar|rs|inr|rupees?)\b)[a-z]",
                       text.lower())
    count = int(digits.group(1)) if digits else None  # the written count, even a large one, is never a price
    said_qty = said_qty or (count if count and count <= 20 else None)
    table = [s for s in on_table if s in by_sku]
    best_table = max((_score(text, by_sku[s]) for s in table), default=-1)
    best_other = max((_score(text, p) for p in catalog if p["sku"] not in on_table), default=0)
    if table and best_table >= best_other:  # a bid on what is already on the table: no model needed
        items, how = _lines(text, table, by_sku, on_table, said_qty, count)
        note = "" if items else (how[0].upper() + how[1:] if how.startswith("several") else "Add a price, for example '4000 for both' or '1900 each'.")
        return {"items": items, "understood": bool(items), "note": note, "prices": prices_in(text, how),
                "source": "read from your words", "seconds": 0}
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
    named = list(dict.fromkeys(l.get("sku") for l in data.get("lines") or [] if l.get("sku") in by_sku))
    if len(named) > 1:  # several products, one amount: a total for the basket, split by list price (never one price per line)
        qty = {s: next((l["qty"] for l in data["lines"] if l.get("sku") == s and isinstance(l.get("qty"), int) and l["qty"] > 0
                        and _said(text, l["qty"])),
                       on_table.get(s, 1)) for s in named}
        items, how = _lines(text, named, by_sku, qty, None, count)
        note = "" if items else (how[0].upper() + how[1:] if how.startswith("several") else "Add a price, for example '4000 for both'.")
        return {"items": items, "understood": bool(items), "note": note, "options": [], "prices": prices_in(text, how),
                "source": source, "seconds": seconds}
    for line in data.get("lines") or []:
        sku = line.get("sku")
        if sku not in by_sku:
            continue
        model_qty = line.get("qty") if isinstance(line.get("qty"), int) and 0 < line["qty"] <= 99 and _said(text, line["qty"]) else None
        wanted = said_qty or (count if count and count <= 99 else None) or model_qty or on_table.get(sku, 1)
        qty = min(wanted, max(1, by_sku[sku]["stock"]))
        unit, how = price_from_words(text, wanted, by_sku[sku]["price"], count)  # the price comes from the words, never the model
        if unit and qty < wanted:
            notes.append(f"only {qty} in stock, so the bid is for {qty} at the same price each")
        if unit is None or unit <= 0:
            notes.append(how if how.startswith("several") else f"no price was given for {by_sku[sku]['name']}")
            continue
        items.append({"sku": sku, "qty": qty, "unit_price": int(unit), "read_as": how})
    understood = bool(items) and data.get("understood", True) is not False
    options = [] if items else [{"sku": p["sku"], "name": p["name"], "price": p["price"]}
                                for p in ranked if _score(text, p) > 0][:4]
    note = "; ".join(notes) if notes else ("" if understood else ("Which one do you mean?" if options else "Not sure which product you mean."))
    several = next((n for n in notes if n.startswith("several")), "")
    return {"items": items, "understood": understood, "note": note, "options": [] if several else options,
            "prices": prices_in(text, several), "source": source, "seconds": seconds}
