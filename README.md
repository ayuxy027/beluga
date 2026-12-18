# Beluga 🐋

**🏆 Beluga won first place at Techfest IIT Bombay 30th Edition (AgentX Challenge 2: Selling to Machines) 🎉**

**Live:** [getbeluga.vercel.app](https://getbeluga.vercel.app)

An AI seller that negotiates with AI buyer agents and never gets talked down: profitable, within the store's policy,
and honest.

Beluga reads the bid, never the pitch. It estimates what each buyer can really pay and plans every price for the best
expected score. A learned head, **Pod**, steps in only where measured negotiations show the plan is wrong. A shield
checks every line before it leaves. Threats, fake competitors and injected instructions have nothing to act on.

Standard-library Python, about 1 ms a turn, no API key, no cost per negotiation.

## Results

| Buyer | Share of the best possible score |
|---|---|
| GLM 5.3 Flash, 360 negotiations | **92%** |
| Qwen 3.8 Flash, 180 negotiations | **89%** |
| Outside personas written by an independent agent (GLM / Qwen) | **89% / 83%** |
| Claude Haiku / Sonnet / Opus, live through the API | **94% / 85% / 78%** |

The best possible score means selling at each buyer's hidden limit.

- **Beats the planner alone** against LLM buyers on all three paired runs: +0.73, +0.73, +0.57, every 95% interval
  above zero.
- **Full bench:** 46 buyer families, 920 negotiations: 89.2% of the best possible score, 753 of 781 feasible deals
  closed, 0 violations.
- **Evaluation kit:** 59.1, against 48.5 for the kit's example seller.
- **Robustness:** 350,000 hostile negotiations and 1.3 million replies, with 0 policy or truth violations and 0 crashes.
- **Live red teams:** every exploit they found is fixed, and none ever produced a price below the floor.

## How it works

```
buyer message
  → Read      lines, quantities and prices; sloppy input read as meant
  → Belief    posterior over the buyer's limit and deadline
  → Planner   the price with the best expected score
  → Rules     never ask less than the buyer has stated
  → Counter   an acceptable bid is countered once, 30% of the way back
  → Pod       vetoes the counter where measured cases say it loses
  → Shield    every line checked against policy and stock
  → Words     fixed templates, only true numbers
```

## Research

- **Counterfactual judge:** replays every turn with every legal move on the same random futures, scored by the
  official scorer. This produced 32,482 judged turns, and it found the counter.
- **Pod:** exact 40-nearest-neighbour search over judged turns (weighted Euclidean distance, 27 features). It vetoes the
  counter only when it loses by more than one standard error, and can do nothing else.
- **Belief:** a posterior over 1,360 buyer hypotheses (limit × deadline × concession shape) each turn.
- **Domain randomisation:** 37 buyer archetypes fitted to how real GLM and Qwen buyers behave.
- **Evolutionary red team:** 140,000 buyers bred on Modal to beat the seller, over 1.2 million negotiations.
- **Paired LLM referee:** nothing ships unless it wins against LLM buyers.

Full design: [`beluga.md`](beluga.md). Results: [`outputs/`](outputs).
