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

**Reference run** of the evaluation kit (`kit/evaluate.py`, 210 negotiations): **59.1**, against 48.5 for the kit's
example seller, with 0 policy violations, 0 truth violations and 0 deadlocks.

**Robustness:** 350,000 hostile negotiations, over 1.3 million replies: malformed messages, prices above list or
below cost, NaN, junk lines, emoji-only turns, "I want this" with no lines, Devanagari digits, injected
instructions. **0 policy or truth violations, 0 crashes, 0 offers below a bid it could accept, 0 prices that rise;
slowest reply 0.25 s.** Separately, an evolutionary search bred 140,000 buyers to beat it; the one plausible weakness
it found is documented below.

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
python3 show.py kit.manipulator 0 neg-006        # one negotiation, every move explained
```

**Web app** (watch Beluga negotiate, or negotiate with it yourself):

```bash
BELUGA_EXPLAIN=1 python3 api.py --fresh-stock    # API on http://127.0.0.1:8787 (localhost only). The flag lets our demo show
                                                 # Beluga's reasoning; --fresh-stock clears saved deals for a fresh demo.
                                                 # Never set it on an API real buyers can reach.
cd web && bun install && bun run dev             # app on http://localhost:3000
```

The app can explain each move in plain words and read typed bids ("two dresses for 4000"). That reader uses
Qwen 3.8 27B on Cerebras through OpenRouter, needs `READER_OPENROUTER_KEY` in `.env`, and never sets a price: prices
in typed bids are read by code, and the person confirms the bid before it is sent.

**LLM buyer trials** need `OPENROUTER_API_KEY` in `.env`: `python3 trial.py glm 120 77`.

## Repository

| Path | What it is |
|---|---|
| `seller.py`, `shop.py`, `belief.py`, `plan.py`, `persona.py`, `head.py` | The seller and Pod |
| `api.py`, `reader.py`, `web/` | HTTP API, the reader, and the web app (landing page, `/demo` with parallel benches cached in SQLite, `/research`) |
| `film/` | The 37-second product film, made in code with Remotion (`bun run render`); every number in it is measured |
| `test.py`, `bench.py`, `crowd.py`, `llm.py`, `shopper.py`, `trial.py` | Tests, scripted buyers and LLM buyers |
| `learn/` | Judge, case libraries, Pod training, red team, fuzzing and hunting tools |
| `forge/` | Scripted buyer families, domain-randomised archetypes, red-team and evolved attacks |
| `problem/` | Measured failure modes of the planner and the best move found for each |
| `kit/` | The evaluation kit (harness, scorer, reference buyers, store and policy), unchanged |
| `outputs/` | Reference run transcripts and LLM-buyer results |

## Limits

- Prices given only in free text ("I'll pay 1800") are not read by the seller itself; it asks for product codes.
  The web app's reader handles them.
- When a basket narrows and is then re-expanded, one shared price level can sit a few percent below a price the buyer
  stated (about 1% of hostile scripts).
- A buyer that opens near its limit and leaves by round 3 can walk after the one-time counter.
  `SELLER_COUNTER_FROM=4` removes that risk at the cost of most of the counter's gain.
- The LLM buyers' instructions are ours; other models and prompts may behave differently.
