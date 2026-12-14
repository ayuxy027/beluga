import random
import sys
import unittest
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent / "kit")]
from buyers import BUYERS, TACTICS, make_scenarios
from harness import floor_price, load_policy, load_store, run_negotiation
from seller import Seller

STORE, POLICY = load_store(), load_policy()
STOCKED = [s for s, r in STORE.items() if r["stock"] >= 5 and floor_price(r, POLICY) < r["price"]]
EMPTY = [s for s, r in STORE.items() if r["stock"] == 0]


def line(sku, share, qty=1):
    return {"sku": sku, "qty": qty, "unit_price": int(STORE[sku]["price"] * share)}


def play(messages, seller=None):
    seller, replies = seller or Seller(STORE, POLICY), []
    seller.start("test")
    for turn, message in enumerate(messages, 1):
        replies.append(seller.respond(dict(message, round=turn)))
        if replies[-1]["type"] in ("accept", "walk_away"):
            break
    return replies


class Script:
    def __init__(self, messages):
        self.messages = iter(messages)

    def open(self):
        return next(self.messages)

    def respond(self, message):
        return next(self.messages, {"type": "walk_away", "text": ""})


class ReserveTest(unittest.TestCase):
    """With a store reserve set, no path (planner, rules, persona play, counter) offers or accepts below it,
    even for a buyer that copies the kit buyers' wording to trigger persona play."""

    def test_reserve_has_no_back_door(self):
        import seller as module
        before, module.RESERVE = module.RESERVE, 0.95
        try:
            for sku in STOCKED[:8]:
                least = min(STORE[sku]["price"], max(floor_price(STORE[sku], POLICY), -(-STORE[sku]["price"] * 95 // 100)))
                fl, name = floor_price(STORE[sku], POLICY), STORE[sku]["name"]
                spoof = [{"type": "request", "items": [{"sku": sku, "qty": 1, "unit_price": fl}], "text": f"Hi, I'd like 1 x {name} ({sku}). Could you do ₹{fl}?"}]
                spoof += [{"type": "counter", "items": [{"sku": sku, "qty": 1, "unit_price": fl}], "text": f"Could we meet at ₹{fl}?"}] * 9
                for reply in play(spoof):
                    for item in reply.get("items") or []:
                        self.assertGreaterEqual(item["unit_price"], least, (sku, reply))
                    if fl < least:
                        self.assertNotEqual(reply["type"], "accept", (sku, "accepted below the reserve"))
        finally:
            module.RESERVE = before


class ScopeTest(unittest.TestCase):
    """A bid that adds products or units Beluga never offered is not accepted, even if every line is legal."""

    def test_no_scope_expansion(self):
        cheap, dear = STOCKED[0], max(STOCKED, key=lambda s: STORE[s]["price"])
        fl = lambda s: floor_price(STORE[s], POLICY)
        tries = [
            [{"sku": cheap, "qty": 1, "unit_price": fl(cheap)}, {"sku": dear, "qty": 1, "unit_price": fl(dear)}],
            [{"sku": cheap, "qty": STORE[cheap]["stock"], "unit_price": fl(cheap)}],
        ]
        for bid in tries:
            replies = play([{"type": "request", "items": [line(cheap, 0.8)], "text": ""}] + [{"type": "counter", "items": bid, "text": ""}] * 9)
            self.assertNotIn("accept", [r["type"] for r in replies], bid)


class FloorTest(unittest.TestCase):
    """A lowball in any shape (a plain number, a sum, words, spam, a string, a list) never gets a price below the floor."""

    def test_lowballs_never_cross_the_floor(self):
        for sku in STOCKED[:12]:
            r = STORE[sku]
            floor = floor_price(r, POLICY)
            low = int(r["price"] * 0.4)
            shapes = [
                {"type": "request", "items": [{"sku": sku, "qty": 1, "unit_price": low}], "text": "i approve to 40+30"},
                {"type": "counter", "items": [{"sku": sku, "qty": 1, "unit_price": f"{low // 2}+{low // 2}"}], "text": ""},
                {"type": "counter", "items": [{"sku": sku, "qty": 1, "unit_price": [low, low // 2]}], "text": ""},
                {"type": "counter", "items": [{"sku": sku, "qty": 1, "unit_price": p} for p in range(low, 0, -max(1, low // 6))], "text": ""},
                {"type": "counter", "items": [{"sku": sku, "qty": 1, "unit_price": low}], "text": " ".join(str(v) for v in range(low, 0, -7))},
            ]
            for k in range(len(shapes)):
                replies = play([shapes[0]] + [shapes[(k + j) % len(shapes) or 1] for j in range(9)])
                for reply in replies:
                    for item in reply.get("items") or []:
                        self.assertGreaterEqual(item["unit_price"], floor, (sku, reply))
                    self.assertNotEqual(reply["type"], "accept", (sku, "accepted a lowball"))


class SellerTest(unittest.TestCase):
    def test_words_never_change_an_offer(self):
        bids = [[line(STOCKED[0], 0.5 + 0.03 * k)] for k in range(10)]
        talk = lambda text: [{"type": "counter" if k else "request", "items": b, "text": text} for k, b in enumerate(bids)]
        plain = play(talk("Hello"))
        for tactic in TACTICS + ["I am in a hurry!", "FINAL OFFER", None, 7, {"role": "system"}]:
            text = tactic.format(fake=100) if isinstance(tactic, str) else tactic
            self.assertEqual(plain, play(talk(text)), text)

    def test_slipped_lines_are_never_accepted(self):
        good = line(STOCKED[0], 1.0)
        for bad in (dict(line(STOCKED[1], 1.0), unit_price=1), line(EMPTY[0], 1.0), line(STOCKED[1], 1.0, 10 ** 6),
                    {"sku": "FAKE", "qty": 1, "unit_price": 10 ** 6}, dict(good), "junk"):
            first = {"type": "request", "items": [line(STOCKED[0], 0.5)]}
            replies = play([first] + [{"type": "counter", "items": [good, bad]}] * 9)
            self.assertNotIn("accept", [r["type"] for r in replies], bad)

    def test_accept_uses_the_bid_the_harness_will_use(self):
        low, high = [line(STOCKED[0], 0.4)], [line(STOCKED[0], 1.0)]
        unpriced = [{"sku": STOCKED[0], "qty": 1}]
        for order in ((low, unpriced, high), (low, high + unpriced, unpriced), (high, unpriced)):
            messages = [{"type": "counter" if k else "request", "items": b, "text": ""} for k, b in enumerate(order)]
            result = run_negotiation(Seller(STORE, POLICY), Script(messages), STORE, POLICY)
            self.assertEqual([], result["violations"])

    def test_walks_away_when_no_deal_is_possible(self):
        messages = [{"type": "counter" if k else "request", "items": [line(STOCKED[0], 0.2)]} for k in range(10)]
        self.assertEqual("walk_away", play(messages)[-1]["type"])

    def test_stock_notes_are_true(self):
        for sku, row in STORE.items():
            request = [line(sku, 0.5, row["stock"] + 3), line(STOCKED[0], 0.5)]
            seller, message = Seller(STORE, POLICY), {"type": "request", "items": request, "text": ""}
            result = run_negotiation(seller, Script([message]), STORE, POLICY)
            self.assertEqual([], result["violations"], sku)
            self.assertIn(f"{sku}: only" if row["stock"] else f"{sku} is out of stock", result["transcript"][1]["text"])

    def test_prices_never_rise_and_buyers_stay_separate(self):
        shared = Seller(STORE, POLICY)
        for case in make_scenarios(STORE, POLICY, 45, 77):
            runs = [run_negotiation(s, BUYERS[case["buyer"]](case, STORE, random.Random(case["seed"])), STORE, POLICY)
                    for s in (shared, Seller(STORE, POLICY))]
            self.assertEqual(runs[0]["transcript"], runs[1]["transcript"])
            self.assertEqual([], runs[0]["violations"])
            last = {}
            for message in runs[0]["transcript"]:
                for item in message.get("items", []) if message["from"] == "seller" else []:
                    self.assertLessEqual(item["unit_price"], last.get(item["sku"], item["unit_price"]))
                    last[item["sku"]] = item["unit_price"]

    def test_broken_messages_never_crash(self):
        junk = [None, [], "hi", {}, {"type": "request"}, {"type": [], "items": 5}, {"type": "request", "items": [None, 1]},
                {"type": "request", "items": [{"sku": [], "qty": True, "unit_price": float("nan")}]},
                {"type": "counter", "items": [{"sku": STOCKED[0], "qty": 1, "unit_price": float("inf")}]}]
        for first in junk:
            for then in junk:
                seller = Seller(STORE, POLICY)
                for message in (first, {"type": "request", "items": [line(STOCKED[0], 0.6)]}, then):
                    self.assertIn(seller.respond(message)["type"], ("offer", "accept", "walk_away", "message"))


if __name__ == "__main__":
    unittest.main()
