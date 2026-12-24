# Colony

[Open the pond](https://ssullivan.github.io/colony/) or open index.html directly in a browser. No build step, dependencies, or network access required.

Select a swimmer to inspect it, tap open water to feed the pond, or change the food supply. The field guide explains the traits. The browser saves one pond locally every five seconds and when you leave. Keep the tab visible to let it run. Restart replaces your save.

## Model

Each tick, swimmers turn toward the nearest visible morsel and spend energy on movement and sensing. All three traits incur quadratic costs. Food gives 23 energy. At 118 energy a swimmer pays 8 and splits the remainder equally with a descendant. Each trait mutates independently by the difference of two uniform samples scaled by 0.18 and clipped to the unit interval. Age is capped at 1,300 ticks.

A day is 100 ticks. The chart retains the last 150 days. The seed determines the starting state and random sequence. For a repeatable comparison, use the same seed and leave manual feeding off. This is a toy model of selection with fixed steering rules, without learned behavior.

Run `node test.cjs` to check replay, save restoration, starvation and five long simulations.
