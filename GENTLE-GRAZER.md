# The Gentle Grazer · v71

[Replay an approach](https://ssullivan.github.io/colony/#graze). Try one practice swim, then erase the memory or borrow a calibration from a different body. **Set up a grazing reef** previews a new Combined sea with copepods, distinct reefs, surface touch, local pain and reef grazing. It does not start the sea until you confirm the usual restart. Existing saves keep their settings. Grazing is optional.

## A meal against a rock

Ripe patches appear as lime tufts on the relief surfaces. A grazer can steer toward a visible patch with a rounded bearing, range and vertical offset. The short-range controller can propose a stroke only if a closer ordinary meal or anemone has not already won. It yields to danger, breathing, sleep and withdrawal. Hunters and occupied mouths cannot harvest. The two existing arch walls do not grow film.

A contact needs the right surface, a patch within 16 units and the front of the mouth facing the wall. When the inward component of velocity exceeds 1.05 units per tick the film breaks away. A softer landing earns 12 energy. Both outcomes withdraw 12 energy from algae in that water cell. A failed scrape returns it to debris. The patch rests for 160 ticks and then requires enough local algae to reappear. Film is access to algae in the existing budget. It does not add an independent energy store. Grazing pays immediately, like the anemones. The threshold and regrowth time are simulation choices.

On sloped reefs the displacement used to separate a fish from rock can point in a different direction from the contact force. In worlds with varied relief, an impact with measurable momentum loss now stimulates the skin along the lost velocity. Previously a nose-first impact could stimulate the belly. This correction also applies to existing relief saves, so future trajectories can change. The collision radius and the momentum calculation are unchanged.

## One learned coefficient

Each fish fits a linear estimate of contact intensity as a function of recent applied thrust. The initial gain is 0.43. An exponential trace puts 30% weight on the latest positive command. A new snout pulse during a grazing approach teaches the fish, even if it came from some other contact. A strong existing snout signal, very small effort, sleep, frozen learning or disabled local pain prevents an update. The sensory target combines 38% touch pressure and 62% **increase** in snout pain over this stroke. No meal outcome, rock normal, true speed or body trait goes to the fit.

The normalized delta update uses learning rate 0.88, denominator 0.018 plus squared effort, and bounds the gain to [0.16, 2]. Within a rounded range of 28, the learner requests a drive of 0.255 divided by the gain, bounded to [0.11, 0.88]. Bearing, inherited motor responses and higher-priority reflexes can change the applied thrust. The rule for approaching, the target pressure and the update equation are programmed. The coefficient is learned individually. Newborns have no practice. Only the learning policy uses the fitted value to steer.

## Can a fish transfer its practice?

The separate lane uses real motor, collision, touch, pain and film code. It isolates the approach by setting the direction of the task, allowing a clear 80-unit view and removing other foods, social interactions and predators. Bodies start 58 units from the tips. Between swims we restore posture, effort trace and all other states except the gain. Training uses one shape and still water. Four tests vary radius, depth and sideways offsets, including a head current and a tail current. Learning is frozen in the tests. Each of 12 seeds supplies eight bodies tested under all conditions. Test rows within a seed are correlated.

| Motor calibration | Meals out of 384 | Scattered | Mean ticks | Mean peak snout pain |
| --- | ---: | ---: | ---: | ---: |
| Four practice swims | 364 | 14 | 44.2 | 0.099 |
| One practice swim | 361 | 14 | 42.6 | 0.126 |
| Reset gain | 84 | 300 | 29.8 | 0.508 |
| Another body’s gain | 271 | 48 | 45.7 | 0.139 |
| Fixed 24% | 320 | 1 | 46.7 | 0.097 |
| Mean requested drive of school | 333 | 14 | 43.9 | 0.126 |
| Tuned fixed 27% | 330 | 13 | 43.9 | 0.130 |
| Full drive | 0 | 384 | 24.4 | 0.813 |

The trial ends at first impact or timeout. Misses take the full time budget. A cyclic swap within each school preserves the distribution of gains. Giving each swimmer its own calibration raised meal success by 24.2 percentage points compared with swapping (paired 95% interval 15.5 to 32.9). The difference between four practices and one was 0.8 points (−0.9 to 2.5). Some contacts do not qualify as lessons. There were 337 updates in 384 practice swims.

### How much does the clock matter?

For each deadline we tried 33 fixed drives, from 12% to 44%, on 12 separate calibration seeds using the same four test conditions. Most meals wins, then fewest ticks. We scored the winning drive on the held-out bodies. Intervals below use the 12 paired seed differences and Student’s t with 11 degrees of freedom. These are exploratory comparisons.

| Time available | Own gain | Tuned fixed | Fixed drive | Difference, percentage points (95% interval) |
| --- | ---: | ---: | ---: | ---: |
| 48 ticks | 64.6% | 62.5% | 28% | +2.1 (−5.6 to 9.8) |
| 72 ticks | 94.8% | 85.9% | 27% | +8.9 (+3.0 to 14.7) |
| 144 ticks | 96.1% | 94.0% | 24% | +2.1 (−4.2 to 8.4) |

The difference at 72 ticks came mostly from arriving in time. The tuned policy lost one fewer patch to hard impacts. With twice the time, a cautious stroke usually sufficed. This demonstrates calibration in a task designed to reward it. It cannot establish that the fish understand rocks or reason about force.

## Open water

We also ran **36 wide worlds** for 600 ticks. Each of 12 seeds started three matching five-basin schools with 93 grazers and 15 hunters. These runs use long lives, the copepod food web, banking, optical calibration, the return route feature and Combined steering. No extra training swims, privileged views or contact deadlines were supplied. The fixed control here uses the original 24% drive. The separate 27% optimization was for the lane.

| Across 12 seeds | Learn | Fixed 24% | Reset gain before each tick |
| --- | ---: | ---: | ---: |
| Film meals | 186 | 194 | 189 |
| Patches scattered | 123 | 30 | 143 |
| Approach strokes by founding grazers | 16,371 | 25,066 | 16,707 |
| Founding grazers with a lesson | 152 | 114 | 157 |
| Founding grazers with two or more lessons | 71 | 41 | 76 |
| Founding grazers alive at tick 600 | 825 | 848 | 828 |

Meal and scattering counts include descendants. All three groups can record lessons. Only the first retains and applies the fitted gain. A lesson requires a fresh snout pulse during an approach and can occur without a harvest. The archived field `reused` counts founders making another approach stroke more than eight ticks after a lesson. It does not prove a second landing or a changed decision.

**The lane advantage did not carry over.** Only 13.6% of founding learners received even one lesson. Relative to fixed caution, the learner took 0.67 fewer meals per sea (paired 95% interval −3.68 to +2.34) and scattered 7.75 more patches (+6.06 to +9.44). The survival difference was −1.92 founding grazers per sea (−3.84 to +0.01). We found no clear benefit from retaining calibration over resetting it in open water. Early approaches use a relatively high drive of 59%. A useful next control would start inexperienced fish at the same cautious drive and test whether learning when to speed up pays.

## Verification and data

- [Flume trials](grazing-study.json), [constant-drive search](grazing-calibration.json) and [deadline analysis](grazing-deadline.json)
- [Free-swimming trials](grazing-seas.json)
- [PyTorch interface](python/README.md)

Run the following in the repository root. The study scripts summarize their saved results by default. Use `--run` on the first two study scripts to regenerate the flume data before the deadline analysis.

```sh
node grazing-check.cjs
COLONY_WIDTH=1440 node grazing-check.cjs
node grazing-study.cjs
node grazing-deadline.cjs
node grazing-seas.cjs
python python/check_grazing.py
python python/check_touch.py
node grazing-browser.cjs
```

To regenerate the 36 open-water runs, create a separate output directory and run `node grazing-seas.cjs --one i` for each index from 0 through 35. Save stdout as `i.json` in that directory, then pass the directory to `node grazing-seas.cjs`. Each run checks the food web energy balance. Browser checks use Playwright and Chromium.
