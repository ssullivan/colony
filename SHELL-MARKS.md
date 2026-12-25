# Shell marks · v93

## What the fish can do

New Combined seas scatter three loose shells around each reef bed where space allows. Other habitats use the existing shelves. The older nest and tank experiments remain selectable. Only those controlled lessons use the row and triangle vocabulary.

A grazer sees settled shells through its usual range and obstruction checks. A visual sample starts a 36-tick window. The first meal scores +1, perceived danger or strong pain scores −1, and an uneventful window scores zero. A meal means swallowing, even if digestion later goes badly. A normalized vector describes distances to the bed centre and between visible shells, softly distributed across 24 bins. It loses absolute orientation and cannot distinguish mirror images. Each grazer learns its own linear readout by prediction error. The weights live in its social brain. Its offspring start blank.

The opportunity to write is built in. For 100 ticks after a meal or scare the fish may approach the closest loose piece. When it can lift one, it evaluates twelve continuously sampled positions with the same weights it uses to read. It favours a layout associated with its recent experience. An inexperienced writer takes the first sample. The mouth has to reach the shell and then swim to the chosen spot. Carrying slows the fish and costs energy. A release sinks under existing shell physics. Danger, exhaustion of the carrying window or a basin crossing can cause a spill. Free marks give no shelter or construction reward.

The observer records ownership only to count encounters. There is no reward for another fish understanding a message. The writer has to assume its own associations generalize. A reader can also learn from the unmoved arrangement, the food at the site or its own previous work. The overhead inspector scores a complete layout and a copy with one shell rotated 90° around the bed. A moving fish has a partial, rounded view and safety reflexes. The inspector never trains the fish.

## Smaller, longer-lived schools

Extended lives starts with 36 fish across three or five basins. With predators enabled, six are hunters. The v93 study protected grazers to age 320. [v94](ENERGY.md) removed age protection in new and restored worlds. Both roles enter old age at 8,000 ticks and reach their limit at 12,000. Body expense falls from 60% to 32% of the original setting. Neural, breathing and carrying expenses still apply.

Both roles must reach age 600 and 180 energy to conceive. Gestation takes 75 ticks. The next conception must wait at least 750 ticks after delivery. Conception pauses when residents plus expected births reach the basin’s starting count plus two. Migration and births already in progress continue.

Lifetimes counts energy depletion, capture and reaching the age limit across all basins, including offspring. If age and energy limits coincide, depletion gets the count. A food shortage, an expensive brood or respiratory stress can all leave a swimmer out of energy. The counters cannot distinguish each contribution. Old saves begin counting after the update.

## First five-basin comparison

One seed, delta, through tick 1,500. Each row uses the same 36 founding individuals for the two survival columns. Deaths include everyone in that run, including offspring. Timing is wall time without rendering, with other processes running. These runs are a check of the mechanics and give no estimate of uncertainty across seeds.

| Setting | Matched survivors | Mean ticks alive through 1,500 | Energy depleted | Caught | Age limit | ms per tick |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Long lives, 108 fish | 17 | 1,063 | 74 | 14 | 0 | 136.67 |
| Extended lives, 36 fish | 18 | 1,148 | 23 | 3 | 0 | 57.62 |
| Extended lives with shells, 36 fish | 18 | 1,096 | 20 | 4 | 0 | 57.70 |

The 36-fish shell run had 82 pickups, 71 deliberate releases, nine spills and two fish still carrying shells. Of 425 observation windows, 125 opened with a shell previously released by a different fish. The same shell can appear in many windows. No fish could reach either age limit during this trial. The shell run had fewer births and fewer ticks alive than its 36-fish control. A useful next test would hold the food and fish fixed and scramble only shell positions after the writer leaves, then compare subsequent foraging and avoidance with learning frozen.

Run from the repository root with Node. In [the records](coast-results.json), matched and through refer to the 36 shared founders. Alive and meanThrough cover the entire founding school. Drops includes spills. Changed counts pickups where the learned ranking selected a later sample. Steers counts strokes requesting a layout response before reflexes.

```sh
node free-marks-check.cjs
node coast-study.cjs delta long no 1500
node coast-study.cjs delta coast no 1500
node coast-study.cjs delta coast yes 1500
```
