# The Taste of a Place · v66

[Replay the experiment](https://ssullivan.github.io/colony/#homecoming) or [inspect a swimmer’s local memories](https://ssullivan.github.io/colony/#reef).

## What changed

Previously each swallowed bite gave its location the same starting quality, including a meal that would later cause nausea. New Combined seas let a meal site acquire a signed value from delayed digestion. The swimmer still has room for six current places. The association lives in the fish that had the experience. A new offspring starts empty. Old saves and the **Remember presence only** control keep the previous behavior.

1. Swallowing creates a taste trace. If the fish stores a meal site during that stroke, the trace points to that private memory. Two nearby visits can refer to the same site. No environmental site label or food value is used.
2. At digestive onset, the palate uses remembered timing to allocate credit among eligible bites. Timing can mislead the learner. The location gets the same fraction of that reaction. The estimate moves 75% of that fraction toward the signed sensation. The fish can update an offshore memory after leaving a basin. If the record is gone, the association is lost.
3. When the fish has no visible target, hunger, distance, confidence and site quality contribute to a route score. Multiplying it by one plus the learned estimate lets a good experience strengthen the cue and a bad one weaken it. Breathing memories keep their existing scores. The selected cue enters the existing sensory and motor pathways. The scoring rule and learning rate are programmed. The experience determines each site's value.

## Can a memory change a swim?

Twelve seeds each supplied the first 12 grazer founders in the first basin. Each donor received two isolated amber meals of opposite value, with 145 ticks of digestion after each. Reversing the signs provided a mirrored test. Each fresh copy kept the same body and starting brain, with two remembered sites 46 units ahead and 32 to either side at equal depth. We supplied positions and ages to isolate the effect of learned value. The second memory was more recent in both arrangements.

The hungry copies started in clear, empty water with currents off. Only the two learned estimates varied across copies. They used the Combined decision, movement, recurrent memory and route updates for up to 52 strokes. The test omits the rest of a population tick, including competition, food, births and deaths. Arrival required entering a 16-unit sphere in 3D. Each row uses the same 288 starts, including misses.

| Stored values | Helpful site first | Harmful site first | Neither |
| --- | ---: | ---: | ---: |
| As learned | 287 | 0 | 1 |
| Both erased | 143 | 143 | 2 |
| Exchanged | 0 | 287 | 1 |

The control's path stayed the same when the meal signs changed. Exchanging the values reproduced the opposite training condition. This shows how much influence the learned values can have under controlled conditions. These artificially precise memories leave open whether fish can discover, relocate and exploit profitable sites on their own.

The [archive](return-data.js) contains every outcome and the paths for the first tested grazer in each seed. Replay shows those recorded positions from above. Rings mark the full projected target radius. The signed numbers are learned estimates. The swimmer cannot see the rings.

## Does this help in the sea?

Twelve additional seeds each ran for 900 ticks with five basins, long lives, predators, a food web with copepods, moving water, learned appetites and nest building. The three runs per seed used the original route score, learned values and reversed digestive feedback limited to places. The latter leaves flavor learning intact. Each run started with 93 grazers and 15 hunters. The world can diverge after the first different decision. The paired unit is the seed.

| Site rule | Bites | Harmful bites | Grazer founders alive | Offspring reaching 180 ticks |
| --- | ---: | ---: | ---: | ---: |
| Original | 12,565 | 2,256 | 723 | 252 |
| Learned | 12,394 | 2,244 | 720 | 242 |
| Reversed | 12,469 | 2,215 | 717 | 245 |

Totals cover 12 seas per rule. The learned rule changed the suggested destination on 22,749 of 103,556 eligible checks (22.0%) compared with rescoring the same memories without the learned values. These are repeated checks within journeys. The reversed rule changed 48,724 of 108,173 checks (45.0%) on its own swims.

Compared with the original, the mean paired difference per sea was −0.25 surviving grazer founders (approximate 95% interval −2.13 to +1.63), −0.83 offspring reaching 180 ticks (−2.61 to +0.94) and −1 harmful bite (−9.33 to +7.33). Compared with reversed feedback, survival changed by +0.25 (−1.82 to +2.32). Intervals use paired seed differences and a t critical value of 2.201. There is no clear fitness benefit in these 900-tick trials. A memorable meal may drift away or be replaced by food of a different value before a return. Measuring how often a useful opportunity actually recurs would help separate that explanation from navigation error.

## Reproduce

```sh
node return-check.cjs
node return-study.cjs --run
node return-seas.cjs
node return-browser.cjs  # requires Playwright and Chromium
```

To regenerate [the free-swimming archive](return-seas.json), run these from the repository root.

```sh
out=$(mktemp -d)
for i in $(seq 0 35); do node return-seas.cjs --one "$i" > "$out/$i.json" || exit 1; done
node return-seas.cjs "$out"
```

In the archive, `lessons` counts fish-ticks with a credited local memory. `choices` counts recall probes with such a memory where either score suggested a route. `changed` counts a different recalled timestamp, including changes between a cue and no cue. Several probes can concern one journey.
