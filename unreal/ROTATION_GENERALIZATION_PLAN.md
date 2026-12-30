# Intercepting moving targets at unseen rotation speeds

See the [implementation and pilot results](ROTATION_GENERALIZATION_RESULTS.md) and [interactive first-contact review](Local/general-final-1/review.html).

The goal is a painted first touch on a new target, on the first swim, with no knowledge of its speed or path. Keep the default controller unchanged. Use [spin-drive-01](Local/spin-drive-01.json) as the primary experimental baseline and the original frozen pursuit fish as a regression check.

## Why start with contact timing

The [previous experiment](ROTATION_ADAPTATION_RESULTS.md) hit two of three fixed spheres at periods included in speed training. The same weights missed all three [moving cases](Local/spin-moving-dev-01/spin.json) and all four [transfer cases](Local/spin-transfer-01/spin.json). The samples are small, but two observations point to useful tests.

- On the moving ten-second sphere, one-second alignment error fell from 0.48 to 0.37 while contact error grew from 88.96° to 99.23°. The [speed head](python/autonomous/paint.py) sees alignment, range, speed and the actor's preferred speed. It has no direct input for the predicted crossing motion used by [steering](python/autonomous/pursuit.py).
- On the moving 8.5-second sphere only 7% of frames supplied usable paint. The longest gap was 5.65 seconds. The [arc correction](python/autonomous/adaptation.py) expires after three seconds. Determine whether each long gap occurred before acquisition, during occlusion or near contact before changing memory.

## 1. Locate the first error in each miss

Build an offline diagnostic alongside [spin_report.py](python/autonomous/spin_report.py). Reconstruct the last three seconds of each approach from the recorded actions, predictions and worker logs. Start with the existing development swims. Keep transfer recordings out of fitting and model selection.

| Question | Measurement | Decision |
|---|---|---|
| Did the fish know where the paint would be? | At 0.5, 1, 2 and 3 seconds before contact, compare the forecast for the actual contact instant with the logged mark. Split by time since last visible paint. | If errors grow with occlusion, prioritize phase memory. |
| Did it anticipate the crossing? | Measure horizontal and vertical center error in centimeters at the same horizons and lateral velocity error at contact. | If center prediction fails before steering diverges, retrain pursuit first. |
| Did it arrive at the wrong time or place? | Compare the mark direction, actual first-touch surface normal and predicted approach direction in one coordinate frame. Measure early or late arrival relative to the nearest feasible paint window. | Accurate center and phase with a large contact angle points to steering or speed selection. |

For timeouts, report nearest approach and lost-track duration separately. Use worker truth only for offline scoring. Replay can compare forecasts on identical frames. Test any change to actions in live Unreal swims. Deliver a per-swim error table and representative timelines for a fast miss, a slow miss and a hit.

## 2. Define unseen speeds before training

Create a versioned scenario manifest shared by [spin_trial.py](python/autonomous/spin_trial.py), the synthetic trainers and the scorer. Record period bands, motion parameters, family IDs, splits and checkpoint hashes. Partition families first. Test for overlapping families, reserved periods and duplicate tasks after rounding to the worker's 0.1-second resolution.

- **Regression** covers 3 and 6 seconds, the previous five speed-training periods, and both 6↔4 changes. Preserve the original 2.5 and 8.5 second cases as historical checks. Their results have already been inspected.
- **Interpolation** withholds complete interior bands, provisionally 3.4–3.8 and 7.7–8.1 seconds. **Extrapolation** tests beyond the proposed 2–10 second training range, provisionally 1.7–1.9 and 10.5–12 seconds. Audit all inherited checkpoints first. If prior exposure cannot be ruled out, label the test as unseen by the new training stage only.
- **Motion** pairs the same spin and initial pose across stationary, horizontal and vertical paths. Hold out combinations of translation speed, amplitude and spin. Add diagonal paths and reversals only after validating worker positions and contact geometry. Vary translation independently of spin.
- **Robustness** balances tilt, direction, starting phase, water and delay. Include changes at randomized times, particularly while paint is hidden. Reserve separate development bands for tuning. Never tune on the final bands.

For matched variants sharing a family, extend the current single-case pairing logic to match by family and condition and resample whole families. Keep a locked test manifest outside the training loaders.

## 3. Run two independent experiments

### A. Learn rotation across a range of speeds

Replace the five-value sampler in [spin_drive.py](python/autonomous/spin_drive.py) with a mixture of continuous period and angular-speed sampling over allowed bands. Retain familiar examples. Train on partial arcs with the measured distribution of dropped frames, camera motion and detection noise. Compare this data change alone against the current network before adding capacity.

Next, compare the direct curve against a recurrent estimate of phase, angular rate and uncertainty. Preserve signed visual components in a separate observation channel where reliable. Predict phase as sine and cosine to avoid angle wrap. Propagate uncertainty through gaps, test longer optical histories against the existing three-second fallback, and reduce confidence when new sightings contradict the forecast. Include a no-sighting fallback and reset all state between targets.

Score full-cycle alignment, direction error, confidence calibration and recovery after a speed change. Measure long gaps from the last usable sighting. Separate never-seen paint from lost paint. Advance only changes that improve hidden forecasts on development data without worsening familiar first touches.

### B. Coordinate steering and arrival

Freeze the visual encoder, pursuit predictor and low-level motors initially. Pass predicted relative center displacement, closing velocity, sideways drift, turn rate and forecast confidence to a new speed head. Align the pursuit and rotation forecasts on their shared three-second horizon. Mask unavailable predictions. Keep the longer paint forecast for distant approaches.

Train on simulated approaches with lateral travel, delayed thrust, drag and turning limits. Score the earliest hull intersection with the moving surface. Reward the mark facing the predicted contact point, including off-axis approaches. Penalize timeouts and early unpainted touches. Include near misses and cases where slowing down lets the target cross out of reach. Keep future path, true period and collision labels out of inference.

Compare speed-only control against a small joint pitch, yaw and speed correction only if the diagnostic shows persistent lateral misses. Bound corrections using existing actuator limits. Retain emergency retreat. Test the old and new speed heads with identical steering weights first.

## 4. Verify the source of any improvement

Run paired development swims with the current adapter, broader training alone, improved rotation alone, motion-aware speed alone and both improvements together. Alternate controller order. Start with eight independent families per condition. Screen offline before spending live runs. Log first-touch angle, hit, timeout, overrides, arrival time and p95 control latency by motion axis and speed band.

Evaluate first encounters with frozen weights and empty memory. In a separate experiment, allow updates between training blocks and restart before testing on new families. Compare with identical weights trained without those blocks. Exclude final cases from all updates. This separates generalization from learning through repeated exposure.

## 5. Release decision

The proposed primary endpoint is a first physical touch within 25.71° by 16.75 seconds. Count timeouts and off-mark contacts as failures. Freeze sample sizes using pilot disagreement before opening the final panel. Use paired 95% intervals clustered by family. Treat all-tie pilots as inconclusive.

- Require at least a 10 percentage point hit-rate gain over spin-drive-01 on unseen fixed and unseen moving targets separately, with each lower confidence bound above zero. Report interpolation, extrapolation and each axis separately.
- Rule out a familiar-speed loss greater than five percentage points. Require p95 control below 50 ms, no increase in emergency overrides, exact replay, reset isolation and successful rollback.
- Preserve all candidate checkpoints and publish failures alongside gains. Keep the feature opt-in if any gate fails or the evidence is insufficient.

**First implementation milestone** is the diagnostic report and locked split tests. Follow with the broader-sampling baseline and the motion-aware speed head. Use the measured failure breakdown to decide whether longer memory or joint steering deserves the next training run.
