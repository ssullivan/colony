# The Nursery Shores · v95

[Visit Colony](https://ssullivan.github.io/colony/) and choose **Visit nursery → Next bed**. Change basin for another habitat. **Above** frames the whole basin. [Families](https://ssullivan.github.io/colony/#lifespan) shows current animal counts, time in shore cover, meals and captures across all basins.

New Combined seas use the learning silver school and copepods. The five-basin default starts with 30 grazers, six hunters, 30 silvers and 80 copepods on the default seed. Opening forage animals come from paid food particles. Existing saves retain their populations and plants. To start over, open Families and choose **Set up the new 3D ecosystem**. Starting the new sea replaces the saved one. Original draw and the separate nursery checkbox remain available. The detached association and voice experiments retain their control environments.

## How the shores work

The five basins reuse existing terrain and plant mass. Sunlit Reef has four stands on coral heads, Shaded Sound has two among hanging roots, Amber Reach has four on shelves, Violet Narrows has two on spurs and Jade Banks has four on broad banks. The three-basin setup uses the first three habitats. Bank radius follows the available footprint. Stems follow the curved bottom. Nutrient uptake and respiration stop at the planted floor. Kelp changes local drag and visibility. Existing digestion, taste, family recognition and learned steering still apply.

A young grazer counts toward the shore time measure when its age is below 180 and local shore cover is at least 0.12. This threshold is for observation only. The hunter's visual range changes continuously. A hunter at mouth range can still strike. Meals count at swallowing, before digestion. Founders begin at age zero. The counters do not establish why a fish visited or whether it learned to return.

## Six paired seas

The headless comparison uses [v94’s full-web family trial](ENERGY.md) as the baseline. Both sides start with silvers and copepods. We changed the plants, leaving the founding fish, food rules and brain settings in place. Each seed ran 1,500 ticks. [Per-sea results](shores-results.json)

| Measure | Previous plant layout | Nursery shores |
|---|---:|---:|
| Grazer founders surviving out of 180 | 108 | 112 |
| Hunter founders surviving out of 36 | 5 | 5 |
| Grazer births | 119 | 109 |
| Grazer offspring reaching age 180 | 73 | 66 |
| Grazers captured, all ages | 15 | 12 |
| Strokes choosing cover | 32 | 50 |
| Completed family learning updates | 11 | 8 |

Young grazers occupied shore cover for 1,963 of 46,450 observed strokes and swallowed 49 meals there. We observed no captures of young grazers inside the counted cover. A controlled close-range test still permits a strike. The results are mixed and the sample is small. There is no demonstrated learning or recruitment advantage. The hunter energy deficit remains unresolved.

## Reproduce

Run the following from the Colony directory. Browser checks require Playwright and a Chromium executable in the CHROMIUM environment variable.

```sh
node shores-check.cjs
node shores-browser.cjs
out=$(mktemp -d)
for seed in delta brine-1 brine-2 brine-3 brine-4 brine-5
do
  node energy-study.cjs "$seed" 1500 shores > "$out/$seed.json" || exit 1
done
node shores-study.cjs "$out"
```

The observer checks reserves every stroke. The report checks the end inventory in each basin against energy entering as sunlight and imports and leaving as heat and exports. Each absolute error must be below 0.00001.

[Plan for camera realism, performance and neural reflexes](AQUARIUM-AND-REFLEXES.md)
