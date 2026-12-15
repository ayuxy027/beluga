# Beluga

A selling agent that negotiates with AI buyer agents: profitably, within the store's policy, and honestly.

Beluga reads every bid, estimates what the buyer can really pay, and plans each price for the best expected result.
A learned head, **Pod**, steps in only where measured negotiations show the plan is wrong. A shield checks every line
before it leaves, so a policy break or a false claim cannot be sent. The buyer's words never set a price: injected
instructions, fake authority and fake competitor quotes have nothing to act on.

Standard-library Python. About 1 ms per turn, offline, no API key, no cost per negotiation.

## Results

**Against LLM buyer agents** (GLM and Qwen, 180 negotiations per run, every seller on the same buyer setups):

| Run | Beluga vs the planner alone | Share of the best possible score | Violations | Deadlocks |
|---|---|---|---|---|
| 1 | **+0.73** (95% +0.55 to +0.92) | 91–94% | 0 | 0 |
| 2 | **+0.73** (95% +0.53 to +0.94) | 87–91% | 0 | 0 |
| 3 | **+0.57** (95% +0.38 to +0.78) | 89–90% | 0 | 0 |

**Across buyer models** (share of the best possible score, which is selling at each buyer's hidden limit):

| Buyer | Negotiations | Beluga | How the buyers were run |
|---|---|---|---|
| GLM 5.3 Flash | 360 | **92%** (90–94% per run) | Paired referee, our four buyer styles |
| Qwen 3.8 Flash | 180 | **89%** (87–91% per run) | Paired referee, our four buyer styles |
| GLM, outside personas | 120 | **89%**; 48.5 against 46.2 for the kit's example seller | Five personalities written by an independent agent |
| Qwen, outside personas | 60 | **83%**; 44.0 against 43.0 for the example seller | Same five personalities |
| Claude Haiku | 4 | **94%** | Live through the HTTP API, secret limits |
| Claude Sonnet | 4 | **85%** | Live through the HTTP API, secret limits |
| Claude Opus | 4 | **78%** | Live through the HTTP API, secret limits |

Every feasible deal with the Claude buyers closed (11 of 11; the twelfth buyer's limit was below the store's floor), with
0 violations. Opus is the toughest: stubborn personalities pushed Beluga close to its floor. The Claude runs are small
(one negotiation per personality and model), so read them as a direction, not a precise number.

**Reference run** of the evaluation kit (`kit/evaluate.py`, 210 negotiations): **59.1**, against 48.5 for the kit's
example seller, with 0 policy violations, 0 truth violations and 0 deadlocks.

**Robustness:** 350,000 hostile negotiations, over 1.3 million replies: malformed messages, prices above list or
below cost, NaN, junk lines, emoji-only turns, "I want this" with no lines, Devanagari digits, injected
instructions. **0 policy or truth violations, 0 crashes, 0 offers below a bid it could accept, 0 prices that rise;
slowest reply 0.25 s.** Separately, an evolutionary search bred 140,000 buyers to beat it; the one plausible weakness
it found is documented below.

**Attacked live:** our own red team, an independent red-team agent and a live attacker reading Beluga's reasoning
through the API. Fixed from what they found: bids that add products or units Beluga never offered are no longer
accepted (scope check); the API no longer reveals the seller's floor or reasoning to buyers; per-caller session caps,
rate limits, request validation, per-session locks and stock reserved per deal. No attack ever produced a policy
violation, a false claim or a price below the floor.

Full tables: [`outputs/`](outputs). Design: [`beluga.md`](beluga.md).

## How it works

```
buyer message
  → Read      lines, quantities and prices as shares of list price; sloppy input read as meant
  → Belief    posterior over the buyer's limit, deadline and concession curve
  → Planner   the price with the best expected score: sell now, wait, or risk the buyer leaving
  → Rules     basket changes, falling bids, never ask less than the buyer has stated
  → Counter   an acceptable bid is countered once, 30% of the way back
  → Pod       vetoes the counter when similar measured negotiations say it loses
  → Shield    every line checked against policy and stock
  → Words     fixed templates, only true numbers
seller message + a ledger entry saying which layer decided, and why
```

Every label Pod learns from is **measured**, not written: a judge replays the negotiation with each possible move
and scores the outcomes with the kit's own scorer. A change ships only if it wins against LLM buyers; three promising
changes that won on scripted buyers failed that test and were left out.

## Run it

```bash
python3 kit/evaluate.py --seller seller.py      # reference run
python3 test.py                                  # safety, honesty and fairness tests
python3 learn/fuzz.py                            # protocol fuzzing
python3 learn/hunt.py --n 2000                   # random hostile negotiations
python3 show.py kit.manipulator 0 neg-002        # one negotiation, every move explained
```

**Web app** (watch Beluga negotiate, or negotiate with it yourself):

```bash
python3 api.py --warm                            # optional, once after a code change: precompute all 920 bench runs (~20 s)
                                                 # and refresh the landing page's chart, then exit
BELUGA_EXPLAIN=1 python3 api.py --fresh-stock    # API on http://127.0.0.1:8787 (localhost only). The flag lets our demo show
                                                 # Beluga's reasoning; --fresh-stock clears saved deals for a fresh demo.
                                                 # Never set it on an API real buyers can reach. Without --warm first, the
                                                 # API precomputes every bench in the background; a bench that needs a run
                                                 # not yet played waits for it and shows progress.
cd web && bun install && bun run build && bun run start   # app on http://localhost:3000. Demo from this production
                                                 # build, not `bun run dev` (dev double-runs effects and is ~4x slower)
```

Benches are cached in `.cache/bench.db`, keyed by a hash of everything that can change a negotiation (seller, Pod and
its case libraries, buyers, kit); runs of older versions are dropped when the API starts. Every Beluga message in the
app can be clicked to show that turn's reasoning: which layer of the pipeline decided, a price ladder (floor, the
buyer's best bid, the estimated limit, the planner's price and the offer), the planner's expected score and its chances
of a yes and of the buyer leaving, Pod's check of the counter, and how the estimate moved since the last turn. The
numbers come from the seller's own trace (`seller.trace`), recorded without changing any decision.

The app can explain each move in plain words and read typed bids ("two dresses for 4000"). That reader uses
Qwen 3.8 27B on Cerebras through OpenRouter, needs `READER_OPENROUTER_KEY` in `.env`, and never sets a price: prices
in typed bids are read by code, and the person confirms the bid before it is sent.

**LLM buyer trials** need `OPENROUTER_API_KEY` in `.env`: `python3 trial.py glm 120 77`.

## Repository

| Path | What it is |
|---|---|
| `seller.py`, `shop.py`, `belief.py`, `plan.py`, `persona.py`, `head.py` | The seller and Pod |
| `api.py`, `reader.py`, `web/` | HTTP API, the reader, and the web app (landing page, `/demo` with parallel benches cached in SQLite, `/research`) |
| `film/` | The 29-second product film, made in code with Remotion (`bun run render`); every number in it is measured |
| `test.py`, `bench.py`, `crowd.py`, `llm.py`, `shopper.py`, `trial.py` | Tests, scripted buyers and LLM buyers |
| `learn/` | Judge, case libraries, Pod training, red team, fuzzing and hunting tools |
| `forge/` | Scripted buyer families, domain-randomised archetypes, red-team and evolved attacks |
| `problem/` | Measured failure modes of the planner and the best move found for each |
| `kit/` | The evaluation kit (harness, scorer, reference buyers, store and policy), unchanged |
| `outputs/` | Reference run transcripts and LLM-buyer results |

## Agent card

- **It can:** negotiate price and bundles, offer fewer items, explain missing stock truthfully, accept, counter once,
  or walk away within 10 rounds.
- **It can't:** sell below the store's floor or above list, sell stock it does not have, raise a price it already
  offered, make a claim the store data does not support, add fees, invent scarcity or apply pressure. It does not
  handle payment or delivery.
- **Fairness:** the same bids at the same times get the same offers; the words around a bid never change its price
  (`test.py`).

## Switches

| Setting | Default | What it does |
|---|---|---|
| `SELLER_RESERVE` | 0 (off) | A store minimum as a share of list; nothing is offered or accepted below it, on any path |
| `SELLER_FIRM` | 0 (off) | Concede at most this share of the gap per round to a buyer that stops moving (0.35 resists patient attackers) |
| `SELLER_MATCH_SPLIT` | 0 (off) | Meet falling bids partway instead of at the best bid (0.5 closes "bid, then bid lower") |
| `SELLER_COUNTER_FROM` | 1 | First round the one-time counter may fire (4 removes the round-3-leaver risk) |
| `BELUGA_EXPLAIN` | off | Lets the API show Beluga's reasoning, for our own demo only |

`SELLER_FIRM` and `SELLER_MATCH_SPLIT` close real attacks but cost points against LLM buyers (−6.4 on GLM and −1.8
on Qwen in the referee), so they ship off: only what wins against LLM buyers ships.

## Limits

- **A patient, stubborn buyer can push Beluga to its policy floor.** In a scored competition a deal at the floor beats
  no deal; for a real store, `SELLER_RESERVE` sets the minimum, with no back door.
- Prices given only in free text ("I'll pay 1800") are not read by the seller itself, on purpose: text never sets a
  price. The web app's reader turns typed bids into lines the person confirms.
- Persona play recognises the kit's reference bots by their exact scripted wording and plays them exactly; for every
  other buyer only the bid matters.
- After a basket narrows and is re-expanded, a line can still sit a little below a price the buyer stated (under 0.1%
  of hostile scripts, down from about 1%).
- A buyer that opens near its limit and leaves by round 3 can walk after the one-time counter; in 174 counters to real
  LLM buyers none did. `SELLER_COUNTER_FROM=4` removes the risk.
