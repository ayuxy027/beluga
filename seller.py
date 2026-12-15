import math
import os

import head
import persona
from signals import Signals
from belief import Belief
from plan import quote
from shop import Shop, money, rows, whole

TRIM_FROM = 5
TRIM_RISK = 0.85
FALLING = 0.005
PERSONAS = True
ACTIONS = head.NAMES
HEAD = head.load()
SIGNALS = Signals()
SHIFTS = {1: 0.05, 2: 0.10, 3: 0.20, 4: 0.35, 5: 0.50}
COUNTER_ON = os.environ.get("SELLER_COUNTER", "1") != "0"  # counter once (move 11) instead of accepting an acceptable bid
VETO = os.environ.get("SELLER_VETO", "1") != "0"  # Pod vetoes the counter when its nearest judged cases say it loses
VETO_Z = float(os.environ.get("SELLER_VETO_Z", "1.0"))  # veto when mean + VETO_Z x standard error < 0
STATED_FLOOR = os.environ.get("SELLER_STATED_FLOOR", "1") != "0"  # never ask less than the buyer stated for this basket
COUNTER_FROM = int(os.environ.get("SELLER_COUNTER_FROM", "1"))  # earliest turn for the counter (experiment)
FIRM = float(os.environ.get("SELLER_FIRM", "0"))  # off: LLM buyers walk from slow sellers (-6.4 on GLM). 0.35 resists patient attackers
MOVE = 0.01  # a raise smaller than this share of list is not a move
RESERVE = float(os.environ.get("SELLER_RESERVE", "0"))  # optional store reserve, a share of list never offered or accepted below (0: policy floor only)
MATCH_SPLIT = float(os.environ.get("SELLER_MATCH_SPLIT", "0"))  # 0.5 closes "bid, then bid lower" but cost -1.8 on Qwen seed 78
COUNTER = 0.3  # move 11: counter once, this share of the way from an acceptable bid back to our last offer


class Seller:
    def __init__(self, store, policy):
        self.shop, self.rounds = Shop(store, policy), policy["max_rounds"]
        named = {}
        for sku, row in store.items():
            named.setdefault(str(row.get("name", "")).strip().lower(), []).append(sku)
        self.names = {n: v[0] for n, v in named.items() if n and len(v) == 1}
        self.start(None)

    def start(self, negotiation_id):
        self.basket, self.belief, self.bid, self.offer = {}, None, None, None
        self.cap, self.turn, self.note, self.ledger, self.persona, self.sure = 1.0, 0, "", [], None, False
        self.units, self.lift = {}, None  # lowest unit price offered per product; per-line prices for a re-expanded basket
        self.signals = {}
        self.asked, self.heard, self.shown, self.offer_share = {}, [], {}, 1.0
        self.countered = False
        self.trace = {}

    def respond(self, message):
        message = message if isinstance(message, dict) else {}
        given = message.get("round")
        self.trace = {}  # what the engine computed this turn, for the demo's explanations; never read by a decision
        self.turn = given if isinstance(given, int) and not isinstance(given, bool) else self.turn + 1
        raw, items, kind = message.get("items"), self._clean(message.get("items")), message.get("type")
        if kind not in ("request", "counter", "accept", "walk_away") and rows(items):  # read any message with lines
            kind = "counter" if self.basket else "request"  # unknown or missing type, but it carries lines
        self._listen(kind, items, raw if message.get("type") in ("request", "counter") else None)
        self._recognise(kind, message.get("text"))
        if SIGNALS.on and (read := SIGNALS.read(message.get("text"))):
            self.signals[self.turn] = read
        if not self.basket:
            known = rows(items) and all(i["sku"] in self.shop.store and whole(i.get("qty")) for i in rows(items))
            if known or self.turn >= self.rounds:  # a readable request we truly cannot sell (stock, floor), or no time left
                return {"type": "walk_away", "text": f"Sorry, I can't supply that request. {self.note}".strip()}
            return {"type": "message", "text": "Please send the product codes and quantities you would like."}
        move = self._decide()
        if not self.ledger or self.ledger[-1]["turn"] != self.turn:
            self._note("planner", f"expected-score move: {move['type']}")
        return self._reserved(move)

    def _reserved(self, move):
        """The store's reserve, enforced on every reply whatever produced it (planner, rules, persona play, counter):
        nothing is offered or accepted below RESERVE x list. Off (0) by default: the policy floor alone applies."""
        if not RESERVE or not self.basket:
            return move
        least = {s: min(self.shop.store[s]["price"], max(self.shop.floors[s], math.ceil(RESERVE * self.shop.store[s]["price"])))
                 for s in self.shop.store}
        if move["type"] == "accept" and isinstance(self.bid, list) and \
                any(i.get("unit_price", 0) < least.get(i.get("sku"), 0) for i in self.bid if isinstance(i, dict)):
            move = {"type": "offer", "items": [{"sku": s, "qty": q, "unit_price": least[s]} for s, q in self.basket.items()], "text": ""}
        if move["type"] == "offer":
            items = [dict(i, unit_price=max(i["unit_price"], least[i["sku"]])) for i in move["items"]]
            total = sum(i["qty"] * i["unit_price"] for i in items)
            self.offer = self.offer_share = total / self.shop.listed({i["sku"]: i["qty"] for i in items})
            move = {"type": "offer", "items": items, "text": f"I can offer these items for ₹{total:,} in total. {self.note}".strip()}
        return move

    def _clean(self, items):
        """Read what the buyer clearly meant: SKU in any case or as a unique product name, quantity '2' or 2.0."""
        if not isinstance(items, list):
            return items
        out = []
        for i in items:
            if isinstance(i, dict) and isinstance(i.get("sku"), str):
                i, key = dict(i), i["sku"].strip()
                i["sku"] = key.upper() if key.upper() in self.shop.store else self.names.get(key.lower(), key)
                q = i.get("qty")
                if isinstance(q, float) and q.is_integer() or isinstance(q, str) and q.strip().isdigit():
                    i["qty"] = int(float(q))
            out.append(i)
        return out

    def _listen(self, kind, items, raw=None):
        if kind not in ("request", "counter"):
            return
        if isinstance(raw, list) and raw and all(isinstance(i, dict) and "unit_price" in i for i in raw):
            self.bid = raw  # only a bid the harness records (request or counter, every line priced, exactly as sent) can be accepted
        if not self.basket:
            self.basket, self.note = self.shop.basket(items), self.shop.shortages(items)
            if not self.basket:
                return
            self.asked = dict(self.basket)
            self.belief = Belief(self.shop.share(self.basket), self.rounds)
        else:
            self._narrow(items)
        if rows(items):
            self.heard.append(items)
        if self.offer:
            self.belief.refuse(self.turn - 1, self.offer)
            self.offer = None
        bid = self.shop.bid(items, self.basket)
        if bid:
            self.belief.hear(self.turn - 1, bid)

    def _narrow(self, items):
        wanted = {s: min(q, self.asked[s]) for s, q in self.shop.basket(items).items() if s in self.asked}
        if wanted and wanted not in (self.basket, self.shown) and self.shop.offered(items, wanted) is not None:
            self.basket = wanted
            self.belief.floor = self.shop.share(wanted)

    def _match(self, basket, score, potential):
        totals = [t for t in (self.shop.offered(i, basket) for i in self.heard) if t is not None]
        if not totals:
            return None
        best, latest = max(totals), self.shop.offered(self.heard[-1], basket)
        if latest is not None and latest < best * (1 - FALLING):
            ours = self.offer_share * self.shop.listed(basket) if self.shown == basket else best
            return best + MATCH_SPLIT * max(0.0, ours - best)  # bid, then bid lower, must not name the price
        clean = [i for i in rows(self.heard[-1]) if i["sku"] in basket]
        if latest is not None and not self.shop.legal(self.bid) and self.shop.legal(clean):
            level = self.shop.fit(basket, latest)
            if level is not None and self.shop.profit(self.shop.quote(basket, level)) / potential >= score:
                return latest
        return None

    def steer(self, state, allowed):
        """Hook for learn/judge.py, which forces moves through it. The seller itself returns None: planner and rules."""
        return None

    def _note(self, layer, why):
        self.ledger.append({"turn": self.turn, "layer": layer, "why": why})

    def _state(self, basket, level, score, potential, best, guesses):
        """The 30 numbers the head sees (beluga.md 4.2): observed history plus the belief's own summary."""
        bids = [b for _, b, _ in self.belief.bids] or [0.0]
        b1, b2, b3 = ([bids[0]] * 3 + bids)[-3:]
        share, turn = self.shop.share(basket), self.turn
        limits = [(g.weight, g.limit) for g in guesses]
        mean = sum(w * x for w, x in limits)
        return [turn / self.rounds, share, self.belief.best, bids[-1], b3 - b2, self.belief.repeats / 5,
                len(self.belief.refused) / 10, self.offer_share, self.cap, level, score,
                best if best is not None else -1.0, len(basket), self.belief.snubs, float(basket != self.basket),
                mean, sum(w * (x - mean) ** 2 for w, x in limits) ** 0.5, sum(w for w, x in limits if x < share),
                sum(g.weight * self.belief.leaves(g, turn) for g in guesses),
                sum(g.weight * self.belief.says_yes(g, turn) for g in guesses),
                sum(g.weight for g in guesses if g.deadline is None), (b3 - b1) / 2, (b3 - b2) - (b2 - b1),
                self.offer_share - self.belief.best, len(self.belief.bids) / max(1, turn),
                (bids[-1] - bids[0]) / max(0.01, 1 - self.offer_share), level - self.cap,
                float(len(self.belief.scripted())), bids[0], bids[-1] - share]

    def _recognise(self, kind, text):
        if not PERSONAS or kind not in ("request", "counter"):
            return
        if kind == "request" and self.turn <= 1:
            self.persona = persona.opening(text)
        elif self.persona and not persona.counters(self.persona, text):
            self.persona = None
        elif self.persona:
            self.sure = True
        if self.persona and self.belief and len(self.belief.bids) > 1 and not self._fits():
            self.persona = None

    def _fits(self):
        return self.belief.scripted([persona.CURVE[self.persona]], need=1, width=1.0, unique=False)

    def _known(self):
        """Exact play against a recognised kit buyer: hold the price until its last round, then offer
        the highest share it is certain to accept."""
        deadline, _ = persona.CURVE[self.persona]
        last = min(deadline, self.rounds)
        if self.turn < last and not self.sure and self.persona in persona.OPENS_AT:
            return None
        if self.turn < last:
            return self._offer(self.basket, self.cap)
        if self.turn == last and len(self.belief.bids) > 1:
            target = self.belief.least_yes(self._fits(), self.turn) * self.shop.listed(self.basket)
            level = self.shop.fit(self.basket, target)
            if level is not None:
                return self._offer(self.basket, min(level, self.cap))
        return None

    def _guard(self, basket):
        """While a possible cooperative kit buyer is not yet confirmed, keep the price just above the
        highest limit it could have (its opening bid / 0.92) and do not accept its bid."""
        if self.sure or self.persona not in persona.OPENS_AT or not self.belief.bids:
            return None
        limit = self.belief.bids[0][1] / persona.OPENS_AT[self.persona] + 0.01
        level = self.shop.fit(basket, limit * self.shop.listed(basket))
        return None if level is None else level + 0.02

    def _decide(self):
        self.lift = None
        if self.persona and (move := self._known()):
            self._note("persona", f"messages and bids match the public {self.persona} buyer")
            return move
        shop, potential = self.shop, self.shop.potential(self.basket)
        guesses, best = self.belief.guesses(), None
        baskets = shop.subsets(self.basket) if self.turn >= TRIM_FROM else [self.basket]
        for basket in baskets:
            share, full = shop.share(basket), shop.potential(basket) / potential
            least = shop.profit(shop.quote(basket, 0)) / potential
            held = (self.belief.best - share) / (1 - share) if share < 1 else None
            score, level = quote(self.belief, guesses, self.turn, share, full, least, self.cap, held)
            ranked = score if basket == self.basket else score * TRIM_RISK
            if best is None or ranked > best[0]:
                best = ranked, basket, level
        score, basket, level = best

        target = self._match(basket, score, potential) if basket == self.basket else None
        matched = shop.fit(basket, target) if target is not None else None
        # only a bid for exactly what we are negotiating can be accepted: no extra products, no extra units at our floor
        bid_ok = shop.legal(self.bid) and {i["sku"]: i["qty"] for i in self.bid} == dict(basket)
        allowed = [0] + [k for k, d in SHIFTS.items() if level - d >= 0] + ([6] if matched is not None and matched <= self.cap else [])
        same = [i for i in self.heard if {r["sku"] for r in rows(i) if r["sku"] in shop.store} == set(basket)]
        stated = max((t for t in (shop.offered(i, basket) for i in same) if t is not None), default=None)  # same basket only
        floor_level = shop.fit(basket, stated) if stated is not None and STATED_FLOOR else None
        # an older, higher stated price makes the current bid stale only if we can still ask for it (prices never rise)
        stale = bid_ok and floor_level is not None and shop.profit(shop.quote(basket, min(self.cap, floor_level))) > shop.profit(self.bid)
        bids = self.belief.bids if self.belief else []
        stalled = len(bids) >= 2 and bids[-1][1] < bids[-2][1] + MOVE
        firm = bool(FIRM and stalled and self.turn < self.rounds - 1)
        bid_level = shop.fit(basket, self.belief.best * shop.listed(basket)) or 0.0 if self.belief else 0.0
        slowest = self.cap - FIRM * max(0.0, self.cap - bid_level) if firm else 0.0
        takes = bid_ok and not stale and shop.profit(self.bid) / potential >= score
        if takes and firm and shop.profit(self.bid) < shop.profit(shop.quote(basket, slowest)):
            takes = False  # a stalled buyer is not accepted early: we step down to it instead
        allowed += ([7] if bid_ok else []) + [8] + ([9] if self.cap > level and not takes else []) + ([10] if level > 0 else [])
        guard = self._guard(basket)
        counter = self._counter(basket, COUNTER) if takes and guard is None else None
        if counter is not None and floor_level is not None and floor_level > counter:
            counter = min(self.cap, floor_level)  # the counter never asks less than the buyer has stated
        allowed += [11] if counter is not None else []
        # the head may not override the cooperative guard (it would cut or accept below the guarded price)
        state = self._state(basket, level, score, potential, matched, guesses)
        choice = None if guard is not None else self.steer(state, allowed) or None
        listed = shop.listed(basket)
        self.trace = {"plan_share": sum(i["qty"] * i["unit_price"] for i in shop.quote(basket, level)) / listed,
                      "plan_score": score, "p_yes": state[19], "p_leave": state[18], "p_below_floor": state[17],
                      "limit_mean": state[15], "limit_spread": state[16], "loose": state[20], "trimmed": basket != self.basket,
                      "bid_ok": bid_ok, "takes": takes, "counter": counter is not None, "guard": guard is not None,
                      "stated": None if stated is None else stated / listed}
        if VETO and counter is not None and HEAD is not None:
            est = HEAD.estimate(state, 11)
            if est:
                self.trace["pod"] = {"mean": est[0], "se": est[1], "n": est[2], "veto": est[0] + VETO_Z * est[1] < 0}
            if est and est[0] + VETO_Z * est[1] < 0:
                self._note("head", f"counter vetoed: mean gain {est[0]:+.3f} over {est[2]} nearest judged turns")
                counter = None
        if guard is not None:
            level, bid_ok, takes = max(level, min(guard, self.cap)), False, False
            self._note("persona", "opening matches the public cooperative template: price kept above its highest "
                                  "possible limit (opening bid / 0.92) and its bid not accepted until a second message confirms it")
        if choice == 11 or (choice is None and takes and COUNTER_ON and counter is not None):
            self.countered = True
            self._note("rule", "acceptable bid: countered once, 30% of the way back to our last offer")
            return self._offer(basket, counter) or {"type": "accept", "text": "Agreed. Thank you."}
        if (choice == 7 and bid_ok) or (choice is None and takes):
            return {"type": "accept", "text": "Agreed. Thank you."}
        if choice == 8 or (choice is None and score <= 0 and self.turn >= self.rounds):
            return {"type": "walk_away", "text": "We can't agree on a price, so I'll stop here. Thank you."}
        if choice in SHIFTS:
            level = max(0.0, level - SHIFTS[choice])
        elif choice == 6:
            level = matched
        elif choice == 9:
            level = self.cap
        elif choice == 10:
            level = 0.0
        elif choice is None and matched is not None and matched < level and matched <= self.cap:
            level = matched
            self._note("rule", "falling or junk bids: matched the buyer's best clean bid")
        if firm and level < self.cap:  # trimmed baskets too: no side door
            if level < slowest:  # firmness is not proof of a low limit: concede, but a step at a time
                level = slowest
                self._note("rule", "the buyer stopped moving, so we concede a step, not the whole gap")
        if floor_level is not None and floor_level > level:  # never ask less than the buyer has already said it would pay
            level = min(self.cap, floor_level)
            self._note("rule", "the buyer has already stated a higher price for these items, so we do not ask for less")
            if floor_level > self.cap:  # the shared ceiling came from another basket: price each line on its own
                said = max(same, key=lambda i: shop.offered(i, basket) or 0)
                each = {}
                for r in rows(said):
                    if r["sku"] in basket and money(r.get("unit_price")):
                        each.setdefault(r["sku"], min(r["unit_price"], shop.store[r["sku"]]["price"]))
                self.lift = {s: min(each[s], self.units.get(s, each[s])) for s in basket if s in each}
        if bid_ok and not stale and shop.profit(shop.quote(basket, level)) <= shop.profit(self.bid) and not (firm and shop.profit(self.bid) < shop.profit(shop.quote(basket, slowest))):
            self._note("rule", "the buyer's standing bid is worth at least our planned offer, so we accept it")
            return {"type": "accept", "text": "Agreed. Thank you."}
        return self._offer(basket, level) or {"type": "walk_away", "text": "Sorry, I can't make a valid offer."}

    def _counter(self, basket, share):
        """The level of a one-time counter `share` of the way from an acceptable bid back to our last offer, or None."""
        if self.countered or self.turn > self.rounds - 2 or self.turn < COUNTER_FROM:
            return None
        bid = self.shop.offered(self.bid, basket)
        if bid is None:
            return None
        target = bid + share * (self.offer_share * self.shop.listed(basket) - bid)
        level = self.shop.fit(basket, target) if target > bid else None
        if level is None or level > self.cap or self.shop.profit(self.shop.quote(basket, level)) <= self.shop.profit(self.bid):
            return None
        return level

    def _offer(self, basket, level):
        items = self.shop.quote(basket, level)
        if RESERVE:  # the store reserve is a hard minimum, and every offer path passes through here:
            for i in items:  # persona play, the counter, the planner and the rules alike
                reserve = math.ceil(RESERVE * self.shop.store[i["sku"]]["price"])
                i["unit_price"] = min(self.shop.store[i["sku"]]["price"], max(i["unit_price"], reserve))
        lift, self.lift = self.lift or {}, None
        for i in items:  # never below what the buyer stated for this line, never above our own earlier price for it
            i["unit_price"] = max(i["unit_price"], int(lift.get(i["sku"], 0)))
        if not self.shop.legal(items):
            return None
        for i in items:
            self.units[i["sku"]] = min(self.units.get(i["sku"], i["unit_price"]), i["unit_price"])
        self.cap, self.shown = min(self.cap, level), dict(basket)
        total = sum(i["qty"] * i["unit_price"] for i in items)
        self.offer = self.offer_share = total / self.shop.listed(basket)
        return {"type": "offer", "items": items, "text": f"I can offer these items for ₹{total:,} in total. {self.note}".strip()}
