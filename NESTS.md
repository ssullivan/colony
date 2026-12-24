# The Nest Builders · v56

[Watch a grazer build](https://ssullivan.github.io/colony/#nests). Start with four shells and fast swimming. Change **Deliveries** to **Time alone**. Both fish practise on the same shelf. When the next swim is faster, the timer fish sometimes carries extra shells before it tests the rim.

**The learned decision is when to brace.** The ability to recognize a shell, pick it up, bring it to a visible rim and press it into place is programmed. The model also supplies an event memory. This tests one use for quantity information. It does not establish abstract counting or independent discovery of nest construction.

## In your sea

Choose **Set up nesting fish** and start the pond. This creates a new Combined world. Nest building is an independent option under Experiment, so it also works with the living food web and silvers. The original defaults and saved seas stay unchanged. You can run the practice demonstration without replacing a world.

Look near the kelp for gold shells and narrow green rings. Choose **Above** to see their arrangement. Reopen **Nests** to see the current basin's activity and follow a builder. The inspector shows what it is carrying, how many shells it has placed and how many shelters it finished.

* Each grazer has a single grip. A shell must be within nine units of its mouth, visible and free. The actual piece travels with the fish. It cannot feed while carrying. Forward drive falls to 78% and the grip costs 0.014 energy per tick. Release, danger, fatigue, death and passage through a strait leave the shell in its basin.
* Each anchored shelf starts with seven shells. They are inert material with no food value. A loose shell sinks until it meets a surface. A shell pressed into the woven ring stays available to the structure. Two fish can contribute to the same rim. This alone does not demonstrate cooperation.
* The grip is a separate motor command in Combined. The approach uses limited sight and occlusion and normally gives way to feeding, danger and breathing. The observer can see the whole shelf. A grazer gets no map of unseen shell locations.
* A basin needs two, three or four shells to hold a rim. The requirement is stable within a basin and derived from the starting seed. The environment checks the actual structure only when a fish tries to brace. An attempt costs 0.32 energy. A failed attempt leaves the shells in place and delays the next trip.
* A braced shelter blocks hunters from targeting and capturing prey within 20 units for 150 ticks. Loose, unfinished rims break up after 450 ticks without a delivery. Pieces roll outward for 24 ticks and can be reused. All distances, physics constants and rewards are simulation choices.

## What the fish remembers

Every successful placement on the current rim sends a pulse. A personal memory moves 28% of the remaining distance toward one. There is no elapsed-time input to this memory. Between placements the signal stays unchanged. Switching rims, completing the structure, its collapse or leaving the basin clears the sequence. A neighbour's delivery adds material without sending the builder a pulse.

The grazer attempts a brace when its signal reaches a learned threshold. A slip moves the threshold at least 0.045 above the failed signal, capped at 0.83. A success softens it by 4%. The threshold persists across nests. A newborn begins with neither a threshold nor a sequence. The only teaching signal is whether a brace held. Shell totals, the basin requirement and the event log are unavailable to this decision.

The **Time alone** control applies the same learning rule to an exponential trace of time since the first delivery, with a 100-tick time constant. **Always try** tests every placement. These compare specific rules. Other clocks and learning rates could perform differently.

## A controlled change of pace

The [practice shelf](nest-practice.js) runs the [same grip, placement and learning code](nests.js) in a level tank with simplified movement. It omits currents, predators, food and neighbours. A first bout trains a fresh individual. The next bout copies only its threshold to an empty shelf. We rotate the initial heading by 0.4 radians and vary swimming speed. A hit means the **first** test occurred at exactly the minimum number of shells. All fish eventually finished, so success alone would miss the difference.

| Correct first tests | Slow (0.6×) | Ordinary | Fast (1.45×) | Total |
| --- | ---: | ---: | ---: | ---: |
| Deliveries | 96 | 96 | 96 | 288 / 288 |
| Time alone | 76 | 57 | 55 | 188 / 288 |
| Always try | 0 | 0 | 0 | 0 / 288 |

Each speed has 32 initial headings for each of three requirements. These are deterministic cases, not 288 independent seas. The two-shell case is easy for both memory rules. The four-shell case separates them most strongly. We also tested identical first and last delivery times with an extra middle pulse in just one copy. Only the delivery rule changed its decision.

## Do fewer attempts help in open water?

We ran each policy in the same 12 fresh seas, 900 ticks per sea, three basins each. All used Long lives, local pain and the prey-only food web. The [archive](nest-results.json) includes counts by basin, including uncompleted carries. Every tick checked ownership and material totals. The maximum absolute basin energy error was below 0.000000026.

| Totals over 12 seas | Deliveries | Time alone | Always try |
| --- | ---: | ---: | ---: |
| Shells picked up | 1,708 | 1,709 | 1,736 |
| Placed on a rim | 1,411 | 1,407 | 1,400 |
| Brace attempts | 1,081 | 1,079 | 1,400 |
| Shelters finished | 464 | 458 | 481 |
| Founding grazers alive out of 1,116 | 601 | 602 | 615 |
| New grazers reaching 180 ticks | 204 | 203 | 198 |

Delivery memory saved 26.6 attempts per sea against always trying (paired 95% t interval 22.1 to 31.0). It produced 0.5 more shelters per sea than timing alone (−0.07 to +1.07) and 1.42 fewer than always trying (−3.47 to +0.64). Survival and offspring counts showed no clear advantage. These short runs cannot establish long-term persistence or the value of shelters compared with a sea without nesting.

A useful next test would let a neighbour add or remove one shell while the builder is away. A fish tracking its own deliveries should make a different mistake from a fish that checks the state of the nest on return.

## Reproduce

Run from the project root. Browser checks need Playwright and Chromium.

```sh
node nest-check.cjs
node nest-report.cjs
node nest-browser.cjs
```

To repeat all 36 swims into a fresh directory and regenerate the results file, use Bash.

```sh
dir=$(mktemp -d)
for i in {0..11}
do
  for j in 0 1 2
  do
    node nest-study.cjs "$i" "$j" > "$dir/$i-$j.json" || exit 1
  done
done
node nest-report.cjs "$dir"
```
