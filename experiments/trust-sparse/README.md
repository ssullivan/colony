# When should a grazer trust a sparse prediction?

[Interactive comparison](https://ssullivan.github.io/colony/#shared) · [Width pilot](../shared-sparse/README.md)

The pilot found a small gain for danger and a loss on most other tasks. A second experiment asks if an individual can discover when to listen to that extra prediction. Each output gets one private coefficient between zero and one. The existing forecast is the starting point. A coefficient of zero ignores the correction. One takes it in full.

## Held-out seas

These six seeds (`trust-reef-0` through `trust-reef-5`) were separate from the pilot. We ran 93 founding grazers for 200 ticks per sea under the same conditions. The original 512-cell code with its 26 winners corrects the seven existing predictions. No grazer sees another’s weights, future records, locations or chemical labels. We score only windows with a completed observation. The additional predictors run offline on identical histories, so this measures forecasting and gives no evidence of survival or steering gains.

## Learning one weight at a time

Each prediction stores the original forecast and the change proposed by a sparse readout. Once the outcome is known, the fish gets an example of how large a change was needed.

Let **d** be the proposed change after clipping the corrected prediction to [0, 1], and **r** the observed outcome minus the original prediction. The fraction of the correction to use next is

```text
weight = clamp((0.25 × 0.04 + sum(d × r)) / (0.04 + sum(d²)), 0, 1)
```

The sums include only outcomes settled strictly before the new prediction tick. This is a regularized least-squares fit through the origin. The initial weight is 25%, with a prior equivalent in scale to one correction of 0.20. Both numbers are design choices. A fish starts fresh for each output. The weight estimates how useful this correction has been for this grazer.

* **Current brain** supplies the unmodified forecast.
* **Personal bias** learns one offset per animal and output without an expansion.
* **Full correction** takes the 512-cell correction unchanged.
* **Fixed 25%** tests whether simply reducing the correction is enough.
* **Learned weight** estimates a separate trust coefficient from each fish’s own settled outcomes.
* **Learned + transfer** changes the forecast of danger after a call. It borrows 25% of the eight-tick danger correction and keeps 75% of the call correction before fitting a separate trust weight for this blend.

## Discrimination

A fish can improve average squared error by being more cautious everywhere. To test discrimination, we compare intervals that begin with no current danger signal. Each pair contains one window with a subsequent alarm and one that stays quiet in the same animal. We count how often that fish warned more strongly before the alarm, with half credit for ties. Only animals with both outcomes contribute. We average within each grazer, then within each sea, then across seas. This ranking can be influenced by timing, hunger or prior experience. It does not establish predator identity recognition.

## Results

Over 12,708 completed body forecasts and 3,520 completed call forecasts, the learned coefficient usually stayed close to its initial value. Mean squared errors below give equal weight to each sea. [All scores](scores.json) include the raw totals.

| Target | Current | Bias | Full 512 | Fixed 25% | Learned | Mean weight |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Danger | .015600 | .015274 | .015276 | .015444 | .015674 | 25.5% |
| Skin | .011565 | .012448 | .011968 | .011563 | .011753 | 25.1% |
| Gill effort | .007572 | .008929 | .008155 | .007675 | .007664 | 18.1% |
| Pressure | .000714 | .000881 | .000806 | .000731 | .000730 | 24.1% |
| Meal after call | .189689 | .209177 | .196551 | .190931 | .192599 | 25.1% |
| Danger after call | .049279 | .049954 | .048919 | .049063 | .049376 | 25.5% |
| Caller reward | .026787 | .027215 | .026445 | .026616 | .026684 | 25.9% |

**Short danger.** The full correction and simple bias produced nearly identical error. Full minus bias was +0.0000013, with a paired 95% interval from −0.000183 to +0.000185. In 199 windows with a new threat, errors averaged 0.9205 for the original, 0.8638 for the full correction and 0.8427 for bias. In 12,106 quiet windows the respective errors were 0.00058, 0.00124 and 0.00163. More concern reduced some large misses but also increased error during calm periods.

**Recognition.** Only 105 of 558 grazers contributed both kinds of interval. Across 2,934 within-animal pairs, ranking scores averaged 50.1% for the current brain, 49.2% for bias, 48.9% for the full correction and 48.7% for learned trust. The interval for full correction was 42.5% to 55.3%. These results provide no evidence of advance discrimination in the absence of an active alarm. A shift in general caution is consistent with the findings.

**Transfer.** For danger after a call, learning a weight for the blend of long and short corrections lowered error to 0.049145. Against learned trust without transfer the difference was −0.000231 (−0.000318 to −0.000144). Simply taking the full call correction scored 0.048919, slightly better on average. Transfer has yet to demonstrate a clear advantage over the simpler choices.

Intervals use six paired sea differences and a Student t multiplier of 2.571. These are exploratory comparisons without a multiple-testing adjustment. Short records limit what a personal estimator can learn. The run only compares one regularizer and one initial weight.

## Reproduce

From this folder, use Node 22. The scratch directory contains the recordings for the second set of seeds.

```sh
dir=$(mktemp -d)
node record.cjs "$dir"
node run.cjs "$dir" > "$dir/result.json"
cmp scores.json "$dir/result.json"
node report.cjs
node check.cjs
```
