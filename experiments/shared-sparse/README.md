# Can a single sparse code help seven predictions?

**Keep 512 cells for now.** On six short seas the 512-cell food code reduced mean squared error for nearby danger by 2.6% when used to correct the existing forecast. A single learned bias recovered most of that gain. At the same active fraction, 2,048 cells cost about 4.7 times as much CPU time and delivered no consistent advantage. Neither width improved on the existing specialists across the board.

This is an offline pilot. The fish steered with their ordinary brains. The new predictions affected no actions, births or deaths.

## What already runs

[Combined](../../app.js) enables [Fanout](../../fanout.js) in full mode. [The production layer](../../mushroom.js) expands 48 channels into 512 sums of six signed connections, activates 26 winners and learns three private taste readouts. Its clock inputs also project into the main brain. A sparse code is computed on demand during taste evaluation, so additional forecasts at other times would still need new projections.

Running `node fanout-report.cjs` at the repository root reproduces the [earlier food results](../../fanout-results.json). Over 3,675 matched ordinary bites, the original, sparse and combined errors were 0.21575, 0.22690 and 0.21364. Of those bites, 2,064 preceded any credit for the flavor.

## Seven outputs from one observation

The [recorder](record.cjs) follows 93 founding grazers per sea for 200 ticks in each of six fresh seeds, using [the v49 matching-tap setup](../../inquiry-study.cjs). It records each animal’s own inputs at issue and the original forecast before its target matures. There were 16,677 distinct fish-tick observations with 13,201 body windows and 3,971 call windows. Of these, 12,632 and 3,447 respectively reached settlement. Incomplete windows contribute no fabricated targets.

* [Body forecasts](../../personal.js) use an eight-tick horizon. Danger means the grazer senses a nearby hunter on any of the next eight ticks. Skin is peak local skin sensation **at tick eight**. Gill effort and pressure are the body’s own signals then.
* [Call forecasts](../../social.js) cover the next 24 ticks following a received pulse. The targets are any meal, any sensed danger, and the receiver’s subsequent reward attributed to the caller. The latter and its prediction are mapped from [−1, 1] to [0, 1].
* The stock variant retains all 48 actual Fanout inputs. The richer variant keeps the first 26, trading 22 temporal channels for six skin signals, the danger receptor, three motor commands, nearby food strength, six received channel levels for the strongest contact, bearing, familiarity, caller value, anemone risk and wake strength. No coordinates, sender ID, hunter role, chemistry key or future label enter the code.
* Each fish uses its own frozen wiring. The 2,048-cell versions preserve the original 512 cells and append three deterministic banks. A heap selects the strongest sums with the same ties as production. The seven sets of learned weights start at zero and stay private. A frame shared by multiple outputs needs just one code.

The [readouts](model.cjs) learn to correct a specialist’s estimate. Score the clipped sum of the original prediction and mean active weight. Train only on outcomes settled **before** the next forecast tick. At update time add 0.2 times the remaining signed residual to each winning weight. This is a bounded-target regression experiment. The live food heads keep their original logistic rule. The bias control learns one offset per fish and task. A dense linear control uses the richer vector with a constant and unit normalization. Both use the same rate.

## Results

Each cell below averages the six within-sea mean squared errors equally. Lower is better. The last column holds the active count fixed at 26 while expanding to 2,048 cells. [Full seed scores](scores.json) include event counts and sums of squared errors.

| Forecast | Native | Bias | Linear | Stock 512 | Rich 512 | Rich 2048 | Fixed 26 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Danger | .017696 | .017332 | .017350 | .017231 | .017275 | .017289 | .017337 |
| Skin | .010928 | .011797 | .011566 | .011292 | .011211 | .011184 | .011096 |
| Gill effort | .007638 | .009060 | .008550 | .008267 | .008110 | .008098 | .007934 |
| Pressure | .000675 | .000836 | .000714 | .000765 | .000687 | .000685 | .000674 |
| Meal after call | .197976 | .217161 | .209056 | .205572 | .203088 | .203251 | .201555 |
| Danger after call | .043691 | .045958 | .044810 | .044376 | .044159 | .044161 | .044001 |
| Caller reward | .026793 | .028318 | .027383 | .027068 | .026908 | .026890 | .026819 |

**The cost of vigilance.** Stock 512 improved short danger forecasts over native in five seas. An exploratory breakdown pooled 236 windows with a new threat. Error fell from .833809 to .760664 there, while bias alone scored .730759. In 12,084 continuously calm windows, stock 512 raised error from .001011 to .001954. Bias raised it to .002641. The other 312 windows already began with a danger cue. The gain could reflect general caution. This test cannot establish recognition of a particular predator.

**Does experience transfer?** Separate readouts sharing fixed inputs cannot teach each other. An explicit transfer control blended 25% of the short danger correction into the longer danger-after-call correction. With rich 512, error went from .044159 to .043862, improving in all six seas. Simply reducing the long correction to 75% scored .044009. Borrowing beat that control in five seas. The native forecast still scored better at .043691. Different horizons, scarce contacts and correlated observations limit what six seeds can show.

## Cost and next tests

| Cells | Winners | Packed wiring and seven outputs per fish | CPU µs per code and seven reads |
|---:|---:|---:|---:|
| 512 | 26 | 31 KiB | 15.12 |
| 2,048 | 104 | 124 KiB | 70.47 |
| 2,048 | 26 | 124 KiB | 42.13 |

[Timings](costs.json) use Node 22.23.2 on a busy Ryzen 9 6900HX. The benchmark cycles through 512 recorded frames four times per round with one grazer’s wiring, rotates arm order, warms up three rounds and reports median CPU time over nine more. Storage counts six bytes per cell for signed sources and seven Float64 weights. Neither number includes the rest of the brain, scratch storage, simulation or rendering. Device speed and total frame cost remain untested.

The [follow-up](../trust-sparse/README.md) tests learned trust, a bias control and discrimination on fresh seas. For **resource location**, attach remembered landmark and pressure cues to the code, then score a later return when the resource is out of sight. A meal after a call measures food opportunity. Place memory remains untested. For **predator identity**, first supply observable appearance or wake cues, then compare unfamiliar individuals against matched harmless swimmers. Keep true roles outside the learner.

## Reproduce from the repository root

Node 22 is sufficient. The recorder runs six seas sequentially. The scratch directory holds the uncompressed observations. Scores should reproduce exactly. Timings vary.

```sh
cd experiments/shared-sparse
dir=$(mktemp -d)
node record.cjs "$dir"
node run.cjs "$dir" > "$dir/result.json"
cmp scores.json "$dir/result.json"
node report.cjs
node danger.cjs "$dir"
node bench.cjs "$dir"
node check.cjs
```

The checks compare heap winners with production and full sorting, including ties. They also verify delayed credit, independent outputs and animals, explicit transfer, score shapes, and equality of a recorded sea and an untouched copy after 28 ticks.
