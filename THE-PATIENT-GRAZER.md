# The Patient Grazer · v50

[Meet the twins](https://ssullivan.github.io/colony/#patience) · [The Curious Fin](THE-CURIOUS-FIN.md)

Only 52 of 272 deliberate investigations reached a matching target in v49. What if a fish could make an affordable check on its ordinary route to a meal?

## An opportunity that can disappear

In the optional v50 reef, a light touch retracts an anemone’s tentacles for ten ticks. It costs the grazer one energy even if the touch hurts. The colony sends a ripple. Other swimmers can notice the recoil. A full visit still gives ten energy or costs ten and shuts the colony for 120 ticks. Testing leaves the meal available. No fish owns it.

After a quiet test the swimmer can aim at a nearby folded crown of that color and cut thrust. Momentum, vertical drift, current, competition and escape responses still apply. The animal must make a second real contact. After a sting the localized withdrawal and pain memories still work. A slow swimmer can also get stung again.

The standard Combined sea remains unchanged. To try the experiment choose **Learn from touch** under **In the live sea**, then **Apply to all basins**. This enables recognition, wake sensing, two-stroke observations and learning by tail. A sea without anemones gets 12 seasonal gardens per basin. An existing investigation rule stays in place. If there was none, the fish also get matching-color investigations. **Original reef** removes the new ordinary choices and restores the 120-tick rule for future touches.

## Can a memory of waiting change a choice?

The lab makes two fresh copies of a grazer in still water. Each makes a light touch on safe Honey. In the first tank it gets the meal when the crown reopens after ten ticks. In the second, another grazer gets there first. The second twin eventually eats at a different Honey colony at tick 38. Both later receive a sting from Violet. We clear immediate pain and match pose, velocity, hunger and inherited patience.

With the initial sliders the two copies assign the same sting chance to unfamiliar Rose, about 37%. One expects an 83% chance of a timely meal after a quiet test. The other expects 50%. The first tests. The second eats directly.

| Rose | First twin | Second twin |
| --- | --- | --- |
| Safe | Tests, then eats at tick 10 for +9 | Eats at once for +10 |
| Stinging | Tests for −1 and a 0.56 pulse | Eats for −10 and a 0.94 pulse |

**Swap memories** exchanges only the two counters for timely and missed meals. The choices reverse. **Make Rose sting** changes the outcome without changing the choice. Raise hunger and the first twin can stop waiting too. The probe ends at first pain or a full contact. Net energy here counts only anemone transfers in the probe. Open-water totals include later encounters.

The second twin learned that food often failed to follow a quiet test quickly. This test gives no evidence it learned the rival’s identity or why the meal went missing.

## What evolution and experience can change

Only a grazer already approaching an ordinary anemone can opt for this extra test. The prior approach controller, including its 0.18 predicted-pain veto, still chooses what to approach. Deliberate social investigations use their own rule. An ordinary test requires a rounded approach range of at most 24, and must survive safety and reflex checks until contact within 13 units. A recent test of this color covers a follow-up for 32 ticks.

The [feeding policy](patience.js) uses a scalar patience trait, hunger, its own history of touches and a short memory of color. A newborn’s trait differs from its parent’s by at most 0.14, bounded to [0, 1]. It inherits no training counts. The seed stream for mutation is separate from motion and births. This allows selection on temperament. The comparison does not establish that sustained selection has occurred.

* **Sting chance.** The initial estimate is 0.40. Each readable skin pulse above 0.15 counts as harmful. The pooled estimate is (1.2 + harmful touches) / (3 + touches). A previous touch of the same color pulls that estimate toward its outcome with weight 0.94 × exp(−elapsed ticks / 260).
* **Timely meal.** The estimate starts at 0.75 and becomes (1.5 + timely meals) / (2 + timely meals + misses). After a quiet test the grazer counts a quiet full contact of the same color within 32 ticks as a success. A harmful return, a timeout or replacement by a new quiet test counts as a miss. A disabled learner discards pending credit. An unfinished attempt at death or study end receives no fabricated outcome.
* **Cost of waiting.** In meal units the cost is max(0, 0.05 + 0.32 × hunger + 0.32 × (0.5 − patience)). The fish compares eating now, 1 − 2 × sting chance, with testing, (1 − sting chance) × timely meal estimate − 0.1 − wait cost. It tests only when that estimate is higher. The model omits some consequences including repeat stings, so this is an approximate decision rule.

The comparison rule and starting values were designed. Each fish learns the estimates from personal experience. Neither an anemone’s identity nor its chemical polarity enters this calculation. The observer in [the study](patience-study.cjs) can check whether the same colony actually fed the fish.

## Open-water experiment

Five rules start from copies of each of 16 new seas, `crown-0` through `crown-15`. Each runs for 900 ticks with 93 founding grazers, hunters, three basins and a change in two colors at tick 451. All five have the same short tap closures and the v49 matching-color social investigations. The rules below vary ordinary feeding only.

| Rule | Decision |
| --- | --- |
| Eat directly | Never add a test to an ordinary approach |
| Always test | Test every eligible ordinary approach |
| Inherited choice | Use fixed starting estimates with inherited patience and current hunger |
| Misplace colors | Learn both estimates but look up the color two positions away |
| Learn from touch | Learn both estimates with the observed color |

All five keep the original contact learning, pain avoidance and social recognition. The color control moves only the new estimate’s color lookup. The follow-up rule still sees the original color. The study tracks founders through death and migration. Their children also inhabit the sea.

## What happened

[All 80 runs](patience-results.json) cover 1,488 founding grazers per rule. Energy is the sum of anemone transfers, including test fees, per founder. Stings include tests. Full stings count only the higher-force contacts. Neither captures all exposure to discomfort.

| Rule | Ordinary tests / choices | Energy | Stings | Full stings | Survived |
| --- | ---: | ---: | ---: | ---: | ---: |
| Eat directly | 0 / 2,063 | +13.21 | 1.74 | 1.71 | 34.74% |
| Always test | 2,323 / 2,323 | +13.07 | 1.97 | 1.41 | 37.43% |
| Inherited choice | 982 / 2,196 | +13.32 | 1.85 | 1.59 | 34.61% |
| Misplace colors | 942 / 2,200 | +13.38 | 1.84 | 1.65 | 35.55% |
| Learn from touch | 463 / 2,184 | +13.64 | 1.83 | 1.67 | 38.10% |

**Experience changed 625 of 2,184 ordinary decisions.** Recomputing the inherited choice at each of those same moments, 551 changes favored eating directly and 74 favored testing. These counts reflect eligible contacts with readable feedback, excluding deliberate social investigations and the immediate follow-up meal. On the learned rule’s own contacts, mean squared error for a pain pulse fell from 0.22748 with a fixed estimate of 0.40 to 0.20506. The paired change was −0.02242 (95% interval −0.02932 to −0.01553). The outcome is sensed pain after the chosen contact. This comparison cannot predict the outcome of a different movement.

**Waiting usually worked.** Of 520 light touches by the learning group, including social checks, 277 were at safe colonies. In 266 cases the same fish subsequently got a meal there. In two cases another fish fed there first. The observer tracked the actual site for 32 ticks or until another tap. The fish’s own counts were 262 timely meals and six misses. These can differ from the observer’s tally because the swimmer matches color, can lose a pending memory, and needs a readable pulse. The rival in the twin test was much more common by design than in free swimming.

**Light contact still had a cost.** Of 243 touches on harmful colonies, 93 led to another full visit by that fish at the same site within 32 ticks. Learning incurred 0.26 more full stings per founder than always testing (0.19 to 0.33), even though total stings fell by 0.13 (−0.20 to −0.07). The existing pain reflex sometimes failed to clear the reopening crown.

**Survival depended on the comparison.** Learning ended with 567 surviving founders against 515 on inherited choice. It led in 12 seas, tied in one and trailed in three. Paired differences in percentage points were as follows.

| Learning compared with | Mean difference | 95% interval |
| --- | ---: | ---: |
| Eat directly | +3.36 | −0.50 to +7.22 |
| Always test | +0.67 | −2.48 to +3.82 |
| Inherited choice | +3.49 | +0.88 to +6.11 |
| Misplace colors | +2.55 | +0.22 to +4.89 |

These are exploratory intervals using the 16 paired sea differences and a Student t multiplier of 2.131. They do not adjust for the number of outcomes and comparisons. Different actions expose fish to different hazards and opportunities. Neither energy nor survival showed a clear advantage over always testing. The low number of rivals makes it difficult to attribute the result to competition. Patience averaged 0.500 in the learning founders and 0.497 in their direct offspring.

## Reproduction

```sh
node patience.cjs
node patience-report.cjs
node patience-study.cjs crown-0 learn
node patience-study.cjs > /tmp/colony-patience.json
node patience-browser.cjs
```

The browser check uses Playwright and Chromium. Pass a served site URL to include the study table and sparse comparison.
