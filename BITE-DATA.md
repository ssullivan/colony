# Matching bites for brain experiments

This v32 reference set contains **16,181 actual bites** from unchanged combined brains in 24 two-basin worlds. Each starts from 108 founders and runs for 600 ticks. Every ordinary grazer contributes, including offspring. Predators and unconsumed particles are excluded. The seed is the unit of replication.

[Download ordinary v32 bite observations](oracle-bites.json). Each row follows the top-level `columns` list. Join by **seed, swimmer ID and tick**. The observation file includes all grazers in each native world. The eight focal IDs and their stopping balances appear in `founders`. The simulator starts via `create(seed, 'replay')` from `foresight-study.cjs`.

| Field | Meaning |
|---|---|
| id, basin, tick | Individual, basin at ingestion and one-based world tick |
| age, kind | Age before the step increments it and digestion food class |
| first | First tick awake with the particle within physical sight, independent of learned aversion |
| now | True nutritional value at that first sight |
| eta | Estimated travel duration from that sighting |
| projected | Conditional value after eta ticks |
| arrival | Actual signed value swallowed |

Keep the last four fields on the scoring side. The animal’s ordinary observation excludes all four labels. A model predicting before a bite should be evaluated at the same decision time and on the same rows as its baseline. Code 0 is plankton, 1 amber, 2 pearl, 3 vent food and 5 a kelp bud. The timing comparison uses only 0–2 and a strictly positive elapsed time.

## How much could a perfect forecast recover?

There were 12,646 ordinary bites with time between first sight and ingestion. Of these, 252 went from safe to harmful and 227 changed from harmful to safe. A hypothetical decision to reject negative food at first sight would retain 13.31 energy per delayed bite. Using projected value at estimated arrival gives 13.46. Using the actual arrival label in hindsight gives 13.71. That last advantage over the first-sight decision is 0.40 per delayed bite, with a paired 95% t interval across the 24 seed means of 0.33 to 0.47.

These sums hold routes, encounters and all subsequent behavior fixed. They cannot measure the effect on survival. The recorded value at first sight may be available to the observer long before the animal attends to it.

## Reproduce

Use [the v32 simulator](https://github.com/ssullivan/colony/tree/16424516b8a8274eaeabd1e09cb2e20e4f711170) and the three observer scripts `oracle-sea.cjs`, `oracle-bites.cjs` and `oracle-check.cjs`. The ordinary replay uses the existing simulation and only records observations. To regenerate an individual seed, run the following from the project root.

```sh
node oracle-check.cjs
node oracle-bites.cjs offshore-01
```

Omit the seed for the full set and column headers. The replay checks every arrival against a separate projection using the actual elapsed time. Exogenous tides and chemical changes can be reproduced exactly given that time. The planned estimate uses current horizontal and vertical distance and swim speeds, and assumes the particle is still there on arrival.
