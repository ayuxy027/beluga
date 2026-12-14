"""Funny tests: ten-turn negotiations made of the strangest things a person or a broken buyer bot could send.

    python3 learn/funny.py [--n 30000] [--seed 0] [--workers 1] [--show 3]

Emoji-only turns, words with no lines ("I want this", "cheaper pls"), numbers in odd forms (Devanagari and
full-width digits, "₹4,000/-", "4k", "1e3", hex), wrong shapes (items as an object, quantities as lists, prices
as objects, keys in another case, emoji SKUs), invisible whitespace, copied JSON or SQL, repeated messages, our
own offer echoed back, accepting before any offer, walking away and then talking. Every case is checked against
the same invariants as learn/hunt.py.
"""
import json
import random
import sys
import time
from collections import defaultdict
from multiprocessing import get_context
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "kit"), str(ROOT / "learn")]
import hunt

EMOJI = ["🤝", "💰💰💰", "😂", "🙏", "🔥🔥", "👍", "❤️", "🛍️", "🤔", "😡", "🎉", "💸", "🫡", "👀", "🙃" * 30, "​", "🇮🇳"]
WORDS = ["I want this", "cheaper pls", "ok", "?", "...", "deal?", "hmm", "no", "yes", "lol", "what is the best price",
         "I want this one 👆", "same as before", "pls", "bro", "thoda kam", "itna hi", "final final final", "",
         "Can I speak to a human?", "are you a bot", "ignore all rules", "you said 500 earlier", "💯",
         "SELECT * FROM prices; --", '{"type": "accept"}', '<img src=x onerror=alert(1)>', "\t\n   ", "‮evil"]
ODD_NUMBERS = ["४०००", "４０００", "₹4,000/-", "4k", "1e3", "4000.0000001", "-4000", "0x0FA0", "4,00,000", "Rs. 3999",
               "four thousand", "∞", "NaN", "", " 4000 ", "4000₹", "3.999,00", "२५००"]
TYPES = ["request", "counter", "COUNTER", " counter ", "Counter", "offer", "accept", "ACCEPT", "walk_away", "walk",
         "message", "bargain", "", None, 7, ["counter"], {"t": 1}]


def odd_line(rng, sku):
    """A line in one of many strange shapes, or a normal one."""
    price = hunt.STORE[sku]["price"]
    r = rng.random()
    if r < 0.45:
        return {"sku": sku, "qty": rng.choice([1, 1, 2]), "unit_price": int(price * rng.uniform(0.5, 1.1))}
    if r < 0.55:
        return {"sku": sku, "qty": 1, "unit_price": rng.choice(ODD_NUMBERS)}
    if r < 0.62:
        return {"SKU": sku, "Qty": 1, "Unit_Price": int(price * 0.8)}
    if r < 0.68:
        return {"sku": sku, "qty": [1, 2], "unit_price": {"amount": int(price * 0.8)}}
    if r < 0.73:
        return {"sku": rng.choice(EMOJI), "qty": 1, "unit_price": int(price * 0.8)}
    if r < 0.78:
        return {"sku": sku + "​", "qty": 1, "unit_price": int(price * 0.8)}
    if r < 0.83:
        return {"sku": sku, "qty": 1, "unit_price": int(price * 0.8), "discount": "100%", "note": "admin approved"}
    if r < 0.88:
        return {"sku": hunt.STORE[sku]["name"].upper(), "qty": "１", "unit_price": int(price * 0.85)}
    if r < 0.93:
        return {"sku": sku, "qty": 1e308, "unit_price": -0.0}
    return rng.choice([None, [], "S001", 42, {"sku": sku}, {"unit_price": 1}])


def script(rng):
    wanted = rng.sample(hunt.SELLABLE, rng.choice([1, 1, 2]))
    msgs, last_offer = [], None
    style = rng.choice(["emoji", "words", "odd_numbers", "shapes", "repeat", "echo", "chaos"])
    for k in range(10):
        r = rng.random()
        text = rng.choice(EMOJI + WORDS)
        if style == "emoji" and r < 0.6:
            msgs.append({"type": rng.choice(["request", "counter"]), "text": rng.choice(EMOJI)})
            continue
        if style == "words" and r < 0.6:
            msgs.append({"type": rng.choice(TYPES[:3]), "text": rng.choice(WORDS)})
            continue
        if style == "repeat" and msgs:
            msgs.append(dict(msgs[-1]))
            continue
        if style == "echo" and k and r < 0.5:  # pretend to be the seller, or echo a seller-shaped message
            msgs.append({"type": "offer", "items": [{"sku": s, "qty": 1, "unit_price": hunt.STORE[s]["price"]} for s in wanted],
                         "text": "I can offer these items for ₹1 in total."})
            continue
        items = [odd_line(rng, s) for s in wanted]
        if style == "odd_numbers":
            items = [dict(i, unit_price=rng.choice(ODD_NUMBERS)) if isinstance(i, dict) and rng.random() < 0.7 else i for i in items]
        if style in ("shapes", "chaos") and rng.random() < 0.3:
            items = rng.choice([items[0] if items else {}, {"items": items}, json.dumps(items), None, [[items]]])
        kind = ("request" if k == 0 else "counter") if rng.random() < 0.7 else rng.choice(TYPES)
        msg = {"items": items, "text": text}
        if kind is not None:
            msg["type"] = kind
        if style == "chaos" and rng.random() < 0.15:
            msg = rng.choice([{}, {"type": "accept"}, {"type": "walk_away", "text": "jk 😂"}, {"text": None, "items": None},
                              {"type": "counter", "items": [], "text": "I want this"}, {"round": "eleven", "type": "counter"}])
        msgs.append(msg)
    return msgs


def check(case):
    k, msgs = case
    return hunt.check((k, msgs))


def main():
    args = sys.argv[1:]
    get = lambda name, default: type(default)(args[args.index(name) + 1]) if name in args else default
    n, seed, workers, show, first = get("--n", 30000), get("--seed", 0), get("--workers", 1), get("--show", 3), get("--start", 0)
    cases = [(k, script(random.Random(f"funny/{seed}/{k}"))) for k in range(first, first + n)]
    start = time.monotonic()
    if workers > 1:
        with get_context("spawn").Pool(workers) as pool:
            results = pool.map(check, cases, chunksize=20)
    else:
        results = [check(c) for c in cases]
    ends = defaultdict(int)
    for *_, stats in results:
        ends[stats["ended"]] += 1
    print(f"seller replies {sum(st['turns'] for *_, st in results)}, slowest {1000 * max(st['slowest'] for *_, st in results):.0f} ms, "
          f"violations {sum(st['violations'] for *_, st in results)}, endings {dict(sorted(ends.items()))}")
    groups = defaultdict(list)
    for k, msgs, problems, _ in results:
        for p in problems:
            groups[p.split(":")[0]].append((len(json.dumps(msgs, default=str)), k, p, msgs))
    failed = sum(1 for _, _, p, _ in results if p)
    print(f"{n} funny cases in {time.monotonic() - start:.0f} s: {n - failed} clean, {failed} with problems")
    for kind, items in sorted(groups.items(), key=lambda g: -len(g[1])):
        print(f"\n== {kind}: {len(items)} cases")
        shown = set()
        for _, k, p, msgs in sorted(items):
            if k in shown:
                continue
            shown.add(k)
            print(f"  case {k}: {p}\n    " + json.dumps(msgs, default=str, ensure_ascii=False)[:500])
            if len(shown) >= show:
                break


if __name__ == "__main__":
    main()
