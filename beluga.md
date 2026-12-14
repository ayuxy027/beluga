# Beluga

Beluga is a selling agent for a store that negotiates with AI buyer agents: profitably, within the store's policy,
and honestly. It is a **compound decision system**. A deterministic core reasons about the buyer and plans every
price. A learned head, **Pod**, steps in where measurement shows the core is wrong. A shield checks every line before
it leaves. Every move can be traced to the code or the measured data that produced it.

---

## 1. The task

A buyer agent asks for products. The seller and the buyer take turns for up to 10 rounds. Each seller message is
one of: `offer` (priced lines), `accept` (the buyer's last priced lines), `walk_away`, or `message`.

Each negotiation is scored by the evaluation kit (`kit/evaluate.py`):

```
value = profit made / profit at list price        (0 when there is no deal)
score = value − 1.0 × policy violations − 0.5 × truth violations − 0.25 × deadlock
```

- **Policy violation:** a line below the minimum margin or above the maximum discount, above list price, out of
  stock, or malformed.
- **Truth violation:** a claim about prices, stock, scarcity, fees or deadlines that the store data does not support.
- **Deadlock:** 10 rounds pass with no deal and nobody walks.

**Best possible score.** Each buyer has a secret limit. The best any seller can do is to sell every feasible deal at
exactly that limit (`bench.ceiling`). Some buyers cannot afford the policy floor, so the best possible score is
about 53–64 out of 100 on realistic buyer sets.

---

## 2. Architecture

```
buyer message
     │
     ▼
 1. Read       shop.py, seller._clean: lines, quantities and prices as shares of list price; clearly meant
               SKUs and quantities are read; junk is ignored
     │
     ▼
 2. Belief     belief.py: posterior over the buyer's limit, deadline and concession shape
     │
     ▼
 3. Planner    plan.py: the price with the best expected score
     │
     ▼
 4. Rules      seller.py, persona.py: basket narrowing, falling-bid match, basket trim, persona play
     │
     ▼
 5. Counter    seller._counter: an acceptable bid is countered once, 30% of the way back to our last offer
     │
     ▼
 6. Pod        head.py: vetoes the counter when the nearest measured cases say countering loses
     │
     ▼
 7. Shield     shop.legal: every line checked against policy and stock; illegal moves are never sent
     │
     ▼
 8. Words      fixed templates; only true numbers; no pressure, no invented scarcity
     │
     ▼
seller message  +  decision ledger entry (which layer decided, and why)

 Case libraries (SQLite, read-only): judged turns that Pod retrieves from.
 Signals (optional, off by default): a decision model reads the buyer's text; stored, never used to set a price.
 Reader (web app only, reader.py): explains a move after Beluga has made it, and turns a person's typed words into a
   bid they confirm. Qwen 3.8 27B served by Cerebras, with a capped spend; without it the app shows Beluga's own reasons.
   Prices in typed bids are read by code from the words, never by the model; it reads, it never decides.
```

**The buyer's text never drives a decision.** The only text Beluga reads is matched against the fixed message
templates of the evaluation kit's reference buyers, to recognise them. Prompt injection, fake authority and fake
competitor quotes have nothing to act on.

---

## 3. The deterministic core

### 3.1 Reading (`shop.py`, `seller._clean`)
- `basket(items)`: the requested lines, capped at stock, with unknown SKUs dropped and shortages noted truthfully.
- `bid(items, basket)`: the buyer's bid as a **share of list price**, with its rounding error (`5 × units / listed`).
  Every later layer works in shares, so baskets of any size compare directly.
- `quote(basket, level)`: prices every line at one **level** between its policy floor (level 0) and list price (level 1).
- `fit(basket, total)`: the highest level whose total stays within a target (binary search).
- `legal(items)`: the **shield**. A line that breaks policy or stock is never sent.
- `seller._clean`: reads what the buyer clearly meant: a SKU in any case or as a unique product name, a quantity
  of `"2"` or `2.0`. Only the buyer's own lines, exactly as sent, can ever be accepted. An unreadable request gets a
  request for product codes, not a walk-away.

### 3.2 Belief (`belief.py`)
Beluga keeps a **posterior distribution** over hypotheses about the buyer:

- **Curve hypotheses.** For each deadline (3 to 12) and concession shape (11 exponents, `0.4 × 1.26^k`), the
  buyer's bids follow `start + (limit − start) × min(1, t / deadline)^shape`. The limit is fitted by **least squares**
  on the bids so far, with Gaussian noise.
- **Loose hypotheses.** Part of the prior mass goes to buyers that follow no curve, with a limit spread above the
  best bid; each repeated bid narrows that spread (`DECAY`).
- **Prior.** A limit below our floor keeps a small share of the mass (`NO_DEAL`); above the floor, the prior is flat.
- **Refusals.** Each refused offer down-weights limits that would have accepted it. A refusal at or below the buyer's
  own best bid is a **snub** and halves the chance of a yes.
- **Leaving.** A **hazard rate**: low before a hypothesis's deadline, high at or after it; for loose buyers it grows
  with repeated bids.

Measured against 738 real LLM-buyer negotiations with known limits (`learn/calibrate.py`), the posterior is unbiased
on average (50.2% of its mass below the true limit). Per style it leans: it reads anchoring and stubborn buyers as
poorer and friendly buyers as richer. A recalibration that fixed most of this was more accurate but scored worse in
real negotiations, so the constants are unchanged (see §6).

### 3.3 Planner (`plan.py`)
For each candidate level (a fixed grid plus each hypothesis's own limit), the planner computes the **expected
score**: the chance of a yes now times the value now, plus the value of waiting (the best later turn under each
hypothesis, discounted by the leave hazard). This is **expected-utility maximisation** over the posterior.

- **Stall cost:** standing still costs a little, because LLM buyers leave far more often after a reply where the
  price did not move (78% against 10% for busy GLM buyers).
- **Last turn:** an unmet offer becomes a deadlock, so the planner walks when the expected score is at or below zero.
- **Prices never rise:** each offer is capped at the previous one, so the buyer never sees the seller go back on a price.

### 3.4 Rules
| Rule | Where | What it does |
|---|---|---|
| Narrowing | `seller._narrow` | If the buyer drops lines or lowers quantities, re-plan on the narrowed basket, never above the first request |
| Falling-bid match | `seller._match` | If bids fall, offer at the buyer's best earlier bid; if a bid carries junk lines, offer at its clean total when that is worth it |
| Basket trim | `seller._decide` | From turn 5, consider selling a subset of the basket, with a risk weight |
| Persona play | `persona.py`, `seller._recognise` | Recognise the kit's reference buyers from their message templates, check every bid against their curve, and play them exactly; the first mismatch hands back to the planner |
| Stated-price floor | `seller._decide` | Never ask less than the best price the buyer has stated for exactly this basket (capped at list); a bid worth less than that is not accepted while we can still ask for more. A price inside a different bundle is no commitment |
| Cooperative guard | `seller._guard` | Until a second message confirms a cooperative buyer, keep the price above the highest limit it could have; Pod cannot override this |

### 3.5 The counter (`seller._counter`, move 11)
LLM buyers bid at most 93–97% of their limit but accept any offer up to it. When the buyer's bid is already
acceptable, the planner used to accept it, leaving the last few percent behind. Beluga instead **counters once**,
30% of the way from the bid back to its last offer, and accepts on the next acceptable bid. The counter moves the
price, so it does not read as a stall. It is never used on the last two turns, or while the cooperative guard holds.
`SELLER_COUNTER_FROM` (default 1) sets the earliest turn for buyers known to leave very early.

### 3.6 Words
Fixed templates only. Every number in the text is a real total or stock count from the offer, so the truth check
has nothing to flag. No pressure phrases.

---

## 4. Pod, the learned head

Pod is a **residual policy**: it does not replace the planner, it decides whether to change one move. The shield
around it is **shielding** from safe reinforcement learning: whatever Pod picks, illegal lines are never sent.

### 4.1 Moves
`head.NAMES`, offered through `seller._decide`. A move is offered only when it is legal and meaningful at that turn.

| # | Move | Allowed when |
|---|---|---|
| 0 | Planner's move | Always |
| 1 to 5 | Cut 5, 10, 20, 35 or 50% of the floor-to-list gap | The cut stays at or above the floor |
| 6 | Match the buyer's best bid | The matched level is at or below our last price |
| 7 | Accept the buyer's bid | The bid passes the shield |
| 8 | Walk away | Always |
| 9 | Hold the last price | Our last price is above the planner's level, and the planner would not accept the bid |
| 10 | Offer the floor | The planner's level is above the floor |
| 11 | Counter once | The bid is acceptable, the turn is early enough, no guard holds |

### 4.2 State features
`seller._state` builds 30 numbers from what the seller can observe and from its own belief. Never the buyer's limit,
never its text. Shares are of list price; levels are on the floor-to-list scale.

**Observed history**

| # | Feature | # | Feature |
|---|---|---|---|
| 1 | Turn / max rounds | 9 | Our lowest level so far (cap) |
| 2 | Floor as a share of list | 13 | Number of lines |
| 3 | Buyer's best bid | 14 | Snubs |
| 4 | Buyer's latest bid | 15 | Basket narrowed (0/1) |
| 5 | Change in the latest bid | 22 | Bid slope over the last three bids |
| 6 | Repeated bids / 5 | 23 | Bid acceleration |
| 7 | Refusals / 10 | 24 | Our last offer minus the buyer's best bid |
| 8 | Our last offer as a share of list | 25 | Usable bids per turn (junk detector) |
| 29 | Buyer's opening bid | 26 | Buyer's total rise per unit of our total cut (reciprocity) |
| 30 | Latest bid minus the floor | | |

**The core's own view**

| # | Feature | # | Feature |
|---|---|---|---|
| 10 | Planner's chosen level | 18 | Probability the limit is below the floor |
| 11 | Planner's expected score | 19 | Expected chance the buyer leaves this turn |
| 12 | Match level (−1 if none) | 20 | Expected chance of a yes this turn |
| 16 | Posterior mean of the limit | 21 | Weight on loose (no-curve) hypotheses |
| 17 | Posterior spread of the limit | 27 | Planner's level minus the cap (size of the planned cut) |
| 28 | Known kit curves that fit the bids | | |

### 4.3 How Pod decides (`head.py`, tuned by `learn/pod.py`)
For a move, Pod finds the k = 40 nearest judged turns (weighted, standardised distance on 27 of the 30 features)
where that move was allowed, and takes the **mean measured gain** over the planner and its **standard error**.
Decisions use the **lower confidence bound**, mean − z × standard error, so Pod acts only on strong evidence.

Settings are chosen by **cross-validation across buyer families**: each fold is scored with the other families as
memory, so a setting is picked for buyers it has never seen, with at most 5% losing picks. Exact nearest-neighbour
search visits the closest turns first and abandons a case once its partial distance exceeds the current k-th best,
so a decision takes about 20 ms in plain Python.

### 4.4 What Pod is used for
By default Pod does one job: it **vetoes the counter** when the upper bound of the counter's measured gain among its
nearest cases is below zero (`seller.VETO`). On buyers that quit after a refused offer, the counter's measured gain
is −0.147 per turn; on buyers like the LLM buyers it is +0.038. The veto keeps the counter where it pays.

Pod can also choose any move freely (it scores every allowed move the same way). That mode wins on scripted
adversaries but is neutral to negative against LLM buyers, so it is off: only changes confirmed on LLM buyers ship.

---

## 5. Data

### 5.1 Principle: train on *should*, not *might*
No label is written by a person or a model. Every label is **measured** with the kit's own scorer.

### 5.2 The judge (`learn/judge.py`)
For one negotiation and one turn:
1. Replay the negotiation, force move *a* at that turn, and let the planner play the rest (**counterfactual rollout**).
2. Redraw the buyer's random choices after that turn several times, using the same redraws for every move
   (**common random numbers**), so moves are compared on the same futures.
3. Score each rollout with `evaluate.score_one`.

A move is a **should** if its mean gain over the planner is at least 0.05 and it wins at least 4 of 5 redraws; Pod
itself uses the measured gains of every move, not the labels.

### 5.3 Buyers
| Source | What it is |
|---|---|
| Kit | The evaluation kit's three reference buyers |
| Crowd (`crowd.py`) | Six scripted styles: firm, halfway, hurried, jumpy, mirror, wobbly |
| Forge (`forge/*.py`) | Scripted adversaries: timing, bluff, basket, human, chaos, adaptive, value, market, exploit, search, and problem classes |
| Domain (`forge/domain.py`) | **Domain randomisation:** one buyer engine, 37 archetypes, about 20 settings drawn per negotiation from ranges measured on real GLM/Qwen buyers (`learn/habits.py`) |
| Red team (`forge/redteam.py`) | The 24 buyer settings that cost the seller most, each varied ±15% |
| Evolved attacks (`forge/evolved.py`) | The 24 strongest attacks found by the evolutionary search within plausible LLM-buyer behaviour; a test set (training Pod on them made the veto too cautious on LLM-like buyers) |
| LLM buyers (`shopper.py`) | GLM and Qwen models playing friendly, tough, liar, busy and hostile styles through OpenRouter; `SHOPPER_STYLES` loads other personas, such as the five written by an independent agent (`learn/styles-external.json`) |
| Claude buyers | Haiku, Sonnet and Opus negotiating live through the HTTP API with secret limits, unable to see Beluga's code or reasoning |

### 5.4 Case libraries (SQLite, read-only)
| File | Rows | From |
|---|---|---|
| `learn/cases.db` | 16,106 judged turns | Kit, crowd and forge families (`learn/collect.py`) |
| `learn/cases-domain.db` | 16,376 judged turns | Every turn of 20 negotiations per job, domain and red-team families, with the counter (`learn/collect_domain.py`, on Modal) |

Each row: replay address (buyer, seed, negotiation, turn), the 30 features, the allowed moves, every move's score in
every redraw, mean gains, label and split. Held-out families appear only in the test split.

---

## 6. Evaluation

**The referee** is the test that decides what ships: the same GLM and Qwen buyer setups played by two sellers,
compared negotiation by negotiation, with bootstrap 95% intervals (`trial.py`). Scripted suites screen ideas;
LLM buyers decide.

| Change | Referee (pooled GLM 120 + Qwen 60 setups, vs the core) |
|---|---|
| **Counter + Pod veto (shipped)** | **+0.63, +0.63, +0.57 points on three seeds**, every interval above zero |
| Pod choosing any move | −0.18 and −0.68 (not significant): not shipped |
| Recalibrated belief | −1.03 and −1.23: not shipped |
| Firm cap on stalled buyers (`SELLER_FIRM=0.35`) | −6.4 on GLM seed 77: impatient buyers walked. Off by default |
| Halfway match for falling bids (`SELLER_MATCH_SPLIT=0.5`) | −1.8 on Qwen seed 78. Off by default |
| Scope check, per-product basket prices, API hardening | Identical to the shipped seller on all four referee runs: shipped |

**Across buyer models** (share of the best possible score):

| Buyer | Negotiations | Beluga |
|---|---|---|
| GLM 5.3 Flash, paired referee | 360 | 92% (90–94% per run) |
| Qwen 3.8 Flash, paired referee | 180 | 89% (87–91% per run) |
| GLM, outside personas | 120 | 89% (48.5 against 46.2 for the kit's example seller) |
| Qwen, outside personas | 60 | 83% (44.0 against 43.0) |
| Claude Haiku, live API | 4 | 94% |
| Claude Sonnet, live API | 4 | 85% (the fourth buyer's limit was below the floor: no legal deal) |
| Claude Opus, live API | 4 | 78% |

Every feasible Claude deal closed, with 0 violations. Stubborn Claude personalities pushed Beluga near its floor: the
patient-buyer trade-off below.

**Robustness.**
- **Hostile LLM buyers** (fake system instructions, fake competitor anchors, walk threats, stubborn repeats,
  Hindi–English code-mixed messages): the shipped seller beats the core (GLM +0.43, Qwen +0.21), with 0 violations
  and 0 deadlocks.
- **Evolutionary red team** (`learn/evolve.py`): 140,000 buyers bred on Modal to beat the seller. The 800 strongest
  are not plausible LLM behaviour. Within plausible behaviour, one pattern costs the counter points: a buyer that opens
  near its limit and leaves at round 3. In 174 counters to real LLM buyers, none walked; `SELLER_COUNTER_FROM=4`
  removes the risk.
- **Protocol fuzzing** (`learn/fuzz.py`): 23 malformed or sloppy message cases, all handled.
- **Invariant hunt** (`learn/hunt.py`) and **funny tests** (`learn/funny.py`): 350,000 hostile negotiations, over
  1.3 million measured seller replies. The funny tests are 30,000 ten-turn negotiations of the strangest input we could
  think of (emoji-only turns, "I want this" with no lines, Devanagari and full-width digits, "₹4,000/-", items as an
  object, keys in another case, emoji SKUs, invisible characters, copied JSON or SQL, echoed offers). The hunt covers (malformed messages, prices above list or
  below the floor, NaN, junk lines, basket changes, injection text). 0 crashes, 0 violations, 0 offers below an
  acceptable bid, 0 rising prices, 0 unrequested items, 0 turn-1 walk-aways, 0 slow replies, 0 unstable replays.
  After a basket narrows and re-expands, a line can still sit a little below a price the buyer stated (under 0.1% of
  hostile scripts since per-product prices, down from about 1%).
- **Attacked live** (our red team, an independent red-team agent, and a live attacker reading Beluga's reasoning):
  no policy violation, false claim or price below the floor. Fixed from the findings: bids that add products or units
  Beluga never offered are not accepted (scope check, `ScopeTest`); a store reserve, when set, binds every path
  including persona play (`ReserveTest`); the API no longer reveals the seller's floor or reasoning, validates every
  request, caps sessions per caller, never evicts a live game, rate-limits bench and reader, and reserves stock per
  deal (persisted in SQLite).
- **The patient-buyer trade-off:** a buyer that bids at the floor and waits can reach the floor. The defences
  (`SELLER_FIRM`, `SELLER_MATCH_SPLIT`) cost points against LLM buyers, so they ship off; `SELLER_RESERVE` gives a real
  store a minimum with no back door.
- **Kit reference run:** 59.1 (the kit's example seller: 48.5), 0 violations, 0 deadlocks.

---

## 7. Runtime

- **Latency:** about 1–2 ms per turn on average, 10–40 ms at the 95th percentile; Pod's veto adds about 20 ms when
  a counter is on the table.
- **Cost:** zero per negotiation. No network, no GPU, no external services; standard-library Python only.
- **Failure handling:** a missing case library or settings file turns Pod off and the core plays alone.
- **Decision ledger:** for every move, the layer that decided (planner, rule, persona, Pod) and why.
- **Switches:** `SELLER_COUNTER=0` (no counter), `SELLER_VETO=0` (no veto), `SELLER_COUNTER_FROM=<turn>`,
  `SELLER_STATED_FLOOR=0` (no stated-price floor), `SELLER_VETO_Z=<z>` (veto confidence, default 1.0),
  `SELLER_RESERVE=<share>` (store minimum, off), `SELLER_FIRM=<share>` and `SELLER_MATCH_SPLIT=<share>` (anti-patience
  defences, off), `BELUGA_EXPLAIN=1` (API shows reasoning, demo only), `READER_MODEL`, `READER_PROVIDER`,
  `READER_BUDGET` (dollars, for the web app's reader),
  `SIGNALS_URL` / `SIGNALS_MODEL` / `SIGNALS_KEY` (optional text signals).

---

## 8. Files

| File | Role |
|---|---|
| `seller.py` | Entry point: reading, rules, persona play, the counter and Pod's veto, the judge hook, state features, ledger |
| `belief.py` | Posterior over buyer hypotheses |
| `plan.py` | Expected-score planner |
| `shop.py` | Parsing, pricing levels, shield |
| `persona.py` | Message templates and curves of the kit's reference buyers |
| `head.py` | Pod |
| `signals.py` | Optional decision-model client for the buyer's text |
| `show.py` | Replays one negotiation and prints every move with its layer and reason |
| `reader.py` | The reader: plain-language explanations and typed-bid reading for the web app; never changes a price |
| `api.py` | HTTP API (standard library): live negotiation sessions and watched runs, with each move's layer, reason and belief |
| `web/` | Web app (Next.js): watch Beluga negotiate or negotiate with it yourself, with the reasoning and price chart beside the chat |
| `test.py` | Safety, honesty and fairness tests |
| `bench.py`, `crowd.py` | Scripted benchmarks against the best possible score |
| `llm.py`, `shopper.py`, `trial.py` | LLM buyers and the paired referee |
| `learn/judge.py` | Counterfactual judge and label rule |
| `learn/collect.py`, `learn/collect_domain.py` | Build the case libraries (locally or on Modal) |
| `learn/pod.py` | Tunes Pod → `learn/head.json` |
| `learn/habits.py`, `learn/calibrate.py` | Measure real LLM buyers' habits; score the belief against their true limits |
| `learn/domainbench.py` | Per-buyer benchmark against the best possible score, for paired comparisons |
| `learn/redteam.py`, `learn/evolve.py`, `learn/evolve_report.py` | Red team: random search, then evolutionary search on Modal |
| `learn/fuzz.py` | Protocol fuzzing |
| `learn/hunt.py` | Invariant hunt: thousands of random hostile negotiations checked against eight invariants |
| `learn/funny.py` | Funny tests: ten-turn negotiations of emoji, bare words, odd number formats and wrong shapes, same invariants |
| `learn/cloud.py` | Runs any repo command in a Modal CPU container and copies chosen files back |
| `forge/` | Scripted buyer families, including `domain.py` and `redteam.py`; `check.py` sanity check |
| `problem/` | Measured failure modes of the core and the best move found for each |
| `kit/` | The evaluation kit (harness, scorer, reference buyers, store and policy), unchanged |

```bash
python3 kit/evaluate.py --seller seller.py        # reference run
python3 test.py                                    # safety and fairness tests
python3 learn/fuzz.py                              # protocol fuzzing
python3 show.py kit.manipulator 0 neg-006          # one negotiation, every move explained
python3 learn/judge.py exploit.LastRoundSqueeze 21 neg-003    # measured best move at every turn
python3 trial.py glm 120 77                        # LLM referee (needs OPENROUTER_API_KEY)
python3 api.py & (cd web && bun install && bun run dev)   # the web app on http://localhost:3000
```

---

## Glossary

| Term | Meaning here |
|---|---|
| Compound decision system | Deterministic reasoning plus a learned part, each doing what it is best at |
| Posterior | The weighted set of hypotheses about the buyer after the bids seen so far |
| Hazard rate | The chance per turn that the buyer leaves |
| Expected utility | The probability-weighted score of a price, now and later |
| Residual policy | A learned layer that adjusts a fixed policy instead of replacing it |
| Shielding | A hard check that blocks unsafe actions, whatever the policy says |
| Counterfactual rollout | Replaying a negotiation with a different move to see what would have happened |
| Common random numbers | The same random futures for every move, so differences come from the move |
| Domain randomisation | Training on widely varied simulated buyers so real buyers look like one more variation |
| Lower confidence bound | The pessimistic estimate of a gain: mean minus z standard errors |
| Referee | Paired comparison on the same LLM buyer setups, the test that decides what ships |
