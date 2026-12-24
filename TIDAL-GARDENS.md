# The Tidal Gardens · v36

[Drive a copy](https://ssullivan.github.io/colony/#gardens) · [Compare the automatic pilots](https://ssullivan.github.io/colony/#arches) · [Research plan](LEARNING-LIFETIME-PLAN.md)

## A reason to cross

Four filter feeders grow on the lips of each basin’s two arches. Each stores up to 0.072 nutrient units from the same water as the kelp. Opposing faces flower half a cycle apart. Each bloom spends 0.018 units per bud on up to four buds. They last 58 ticks, then become debris. A swallowed bud provides 26 energy through ordinary delayed digestion. It counts as a kelp bud and supplies no label for plankton, amber or pearl.

The gardens start releasing scent before each bloom. A rival can take all the food while the scent remains strong. The field uses smooth, shifting lobes and six nearby samples. It approximates odor in moving water and can penetrate solid rock. The grazer gets a rounded intensity and three differences relative to its body. These feed the deep network and a fixed steering response. Evasion, sleep, low oxygen and close meals take priority.

When a meal coincides with a strong scent, a grazer can remember the direction back by integrating its movement, checking familiar kelp and comparing felt pressure. It can associate an unrelated meal with the scent by mistake. It keeps four records, starts with a 160-tick guess and adjusts the interval from later meals nearby. It can act on a memory when the local gradient is weak and the expected travel time would bring it back near the estimated bloom. Migration clears the local records. Offspring start with none. Neither steering nor learning reads stock counts, patch IDs, positions or the bloom schedule.

The pilot panel uses the same motion and contact code as a swimming fish. It starts a copy at rest near an opening, with neutral vertical fins, no current, no competition and a limited local nutrient supply. Sliders replace the motor commands. The upper projection shows pitch and the lower shows heading. Positive pitch is nose down. Reverse thrust can brake motion before the body actually moves backward. The experiment ends at the edge of the view. Real residents and their memories stay untouched.

## What happened in free swimming?

We followed 94 founding grazers per sea through 600 ticks in each of eight paired seeds. All four treatments included the gardens, standard food senses and the earlier reef memory. Rows are totals across 752 founders per treatment. Births and deaths affect the pond. Descendants are excluded from these counts.

| Garden steering | Crossings | Buds eaten | Return visits | Returns with ≥2 crossings | Survived |
|---|---:|---:|---:|---:|---:|
| Scent and return memory | 156 | 253 | 17 | 10 | 362 |
| Scent alone | 151 | 252 | 9 | 6 | 365 |
| No new scent | 21 | 88 | 2 | 1 | 347 |
| Randomized direction | 34 | 108 | 5 | 1 | 360 |

A crossing requires entering the opening and clearing its opposite face. A return requires feeding, moving more than 60 units from the same bed, and feeding there again during a later bloom. The fourth column of counts requires at least two passages through that arch between those visits. These are observations. They cannot establish a fish’s intent.

The randomized control keeps the sensory input and extra thrust command, then independently randomizes the signs of the garden’s contributions to turn and dive before motor clipping and reef avoidance. The resulting paths and energy costs can differ. It tests directed movement against an alternative movement policy. The scent-only comparison isolates the effect of using the additional return memory.

**Scent changed routes.** The full policy added 15.25 crossings per sea over randomized steering (paired 95% interval 7.66 to 22.85). **The value of return memory is uncertain.** Adding it to scent alone produced one extra return per sea (−0.10 to 2.10), a survival difference of −0.40 percentage points (−2.36 to 1.56) and a net energy change of −0.93 per founder (−2.31 to 0.46). Net energy credits the 55 units set aside at each conception. The separate retained-energy measure includes undigested food in survivors and zeroes dead bodies. Intervals are exploratory paired Student t intervals across eight seeds with no adjustment for multiple comparisons.

## How many ordinary meals teach a lesson?

A separate 3,000-tick check on one seed tracked each swallowed ordinary food through its first absorption. It counted an unambiguous match only when one packet arrived, the response was nonzero and exactly one eligible trace remained, belonging to that packet. The observer uses an external lookup. Nothing about packet identity reaches the fish.

| Founders on seed `ebb-audit` | Median reactions | Reactions | Unambiguous matches | Bites following a related reaction |
|---|---:|---:|---:|---:|
| v35 | 3 | 740 | 232 | 355 / 807 |
| v36 | 3 | 714 | 238 | 331 / 764 |

The last column matches flavor after the site offset and the bloom at the fish’s location, with a prior reaction strictly before this tick. Food can drift. These categories may differ from what the fish can recognize or what it will actually digest. Overlapping memories can still get the right answer. [Pilot data](lifetime-pilot.json) separate the founders, all observed lives, deaths and survivors. Longer follow-up and more seeds are needed.

## Reproduce

Run with Node.js. The study uses six concurrent processes. The browser checks are optional and require Playwright with Chromium.

```sh
node orchard.cjs
node orchard-study.cjs > orchard-results.json
node orchard-report.cjs
node lifetime-audit.cjs ebb-audit v35
node lifetime-audit.cjs ebb-audit v36
node orchard-browser.cjs
node reef-browser.cjs
node aquarium.cjs
```
