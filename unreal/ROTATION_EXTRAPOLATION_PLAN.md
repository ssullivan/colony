# Interception beyond the trained rotation range

**First test whether the fish can control the instant of contact on fast targets. In parallel, test whether it can retain a reliable estimate through a long gap and obtain a first sighting when none is available.** Keep the current combined controller frozen as the reference. Leave ordinary launches unchanged.

## Evidence and priorities

The [32-family validation](ROTATION_VALIDATION_32.md) found 31/48 moving hits inside the 2–10 second training range and 10/48 outside it. The previous controller scored 9/48 and 11/48 respectively. A single aggregate hit rate would hide this difference.

| Moving target | Observed failure | First experiment |
|---|---|---|
| 1.8–1.9 seconds per revolution | All 24 swims had usable sightings. Five hit, 17 touched off-mark and two timed out. Of the 17 misses, 13 were estimated early and four late. | Measure timing bias at the nose and test delay compensation. |
| 10.8–11.9 seconds, last sighting at least eight seconds before the end | Two hits, seven off-mark touches and two timeouts in 11 swims. Signed memory expires at eight seconds. | Compare the existing cutoff against uncertainty-based retention. |
| Same slow band, no usable paint detection | Five swims, all off-mark. | Determine whether the paint was visible to the camera. Test acquisition and waiting separately. |

Counts come from [first-contact diagnostics](Local/general-validation-32/contact.csv). Early and late estimates hold the actual surface normal fixed. They are clues, not proof that braking would have produced a hit. The final gap can also reflect clipping, missed detections or the mark facing away. Keep these cases separate.

## 1. Lock the evaluation before development

- Extend [rotation_split.py](python/autonomous/rotation_split.py) to reserve whole speed bands and scenario families. Treat all previously inspected final cases as historical diagnostics. Never train on those recordings. Keep the original 2–10 second support for the primary experiment, including its existing exclusions.
- Use fresh development families at 1.5–1.6 and 12.2–12.5 seconds. Reserve new families at 1.7–1.9 and 10.5–12 seconds for comparison with the prior study. Add a blind stress panel at 1.2–1.4 and 13–15 seconds. Keep those bands out of fitting and checkpoint selection. Record exposure history for each model.
- Cross each spin with fixed, horizontal, vertical and diagonal motion. Balance initial phase, tilt, direction, translation amplitude and cycle, water and motor delay. Randomize occlusion separately from spin. Match controllers within each case and reset memory between swims.
- Keep a separate expanded-training comparison. If that model sees faster or slower examples, label those periods as trained and evaluate extrapolation beyond its new boundaries. Never pool expanded-training hits with the primary result.

## 2. Fast rotations — estimate the remaining time to first touch

At 1.8 seconds per revolution, one 50 ms decision advances the paint by 10°. A centered approach has about 129 ms of timing tolerance on either side of ideal contact. An oblique approach may have less. The current [phase estimator](python/autonomous/general_control.py) requires five sightings and rejects rates above 4.6 rad/s. A 1.2-second rotation reaches 5.24 rad/s. Test both limits explicitly.

1. **Measure the delay.** Log exposure time, estimate age, requested and applied thrust, measured acceleration, target bearing and the first physics substep with contact. At 0.15, 0.3, 0.5 and 1 second before contact, compare predicted and actual arrival time, mark direction and contact normal. Distinguish simulated actuator lag from wall-clock inference time in lockstep.
2. **Test short glimpses.** Compare the five-sample fit with a robust signed fit that can initialize from two to four consistent frames. Use timestamps, reject isolated outliers and retain competing rates when the arc is ambiguous. Track angular uncertainty through missed frames. Derive the maximum resolvable rate from sampling and detection quality. Test both spin directions, dropped frames and sudden rate changes.
3. **Coordinate speed with the contact window.** Feed estimated time to nose contact, time to the next reachable paint window, window width and uncertainty into a bounded speed correction. Evaluate phase continuously at the predicted instant. Include current motor state, queued commands, lateral motion and braking distance. Preserve existing pursuit and emergency limits. Test a short, controlled delay if the current window is unreachable and a later one fits the deadline.
4. **Separate the causes.** Run timing compensation alone, short-arc estimation alone and both together against the frozen controller. Keep steering fixed initially. If accurate arrival still misses because the approach normal is wrong, test a bounded steering correction in a separate run.

Primary measures are painted first touches, signed arrival bias in milliseconds, absolute timing error as a fraction of a turn, early versus late misses, and timeouts. A fixed braking offset is inappropriate for the observed mix of early and late errors.

## 3. Long gaps — remember, reacquire and decide when to wait

1. **Identify the missing evidence.** From saved stereo frames and offline geometry, classify each gap as never acquired, hidden by rotation, outside the image, clipped near contact, detector failure or explicit masking. Separate loss of the paint from loss of the entire target. Keep true pose and visibility labels outside policy inputs.
2. **Isolate memory.** On the same recordings, mask only the paint measurement for 1, 3, 6, 8, 10 and 12 seconds after a verified sighting. Preserve the outline and inertial measurements. Compare the current eight-second cutoff, a longer fixed cutoff and a phase/rate filter with uncertainty. Use observation-only runs long enough to score two full slow revolutions. Retain the 16.75-second live deadline.
3. **Propagate uncertainty.** Maintain phase as sine and cosine, angular rate and their joint uncertainty. Integrate elapsed time through occlusion. Account for camera rotation and motion of the approach direction. Reduce reliance on the estimate as the predicted contact window becomes uncertain. On reacquisition, test the new evidence against alternate turn counts and reset stale estimates after persistent disagreement. Include an unseen speed change during the gap.
4. **Handle first acquisition separately.** When the outline is reliable but paint has never been seen, compare normal pursuit with a bounded slowdown before the sphere fills the view. Test a small gaze adjustment only for off-screen or clipped targets. A mark on the far side needs time or a changed viewpoint. Cap waiting by remaining time, crossing motion and safe stopping distance. Score misses and timeouts even if the mark never appears.

Report hit rate by controlled gap duration, phase error at reappearance, uncertainty coverage, time to reacquire and the share of swims with no detection. Use assigned gap conditions for causal comparisons. Observed gap length also changes with the fish's actions.

## 4. Train and validate in stages

| Stage | Deliverable | Decision |
|---|---|---|
| Instrumentation | Per-swim timelines, split tests, signed-rate and motor-delay tests, exact baseline replay | Resolve discrepancies before training. |
| Offline screening | Same-frame comparisons for short arcs, long gaps, reacquisition and confidence | Reject overconfident forecasts and changes that hurt familiar speeds. Replay cannot establish a new hit. |
| Live development | Eight independent families per condition, paired and order-balanced. Compare the best fast-only, memory-only, acquisition-only and combined variants. | Select one candidate and freeze weights, manifests and sample sizes using pilot disagreement. |
| Fresh confirmation | Locked fast and slow panels, blind stress cases, familiar and in-range regressions | Report every band and motion axis, including failures. Keep inconclusive candidates opt-in. |

Use the existing [trial runner](python/autonomous/general_trial.py) and [paired scorer](python/autonomous/general_report.py). Extend pairing keys with the assigned mask condition and resample whole families. Use 10,000 paired bootstrap draws. Count timeouts as misses. Verify deterministic replay after restart, no target-state leakage, reset isolation and rollback. Keep all learning disabled during confirmation.

### Proposed release criteria

- Gain at least **10 percentage points** over the current combined controller on fast moving targets and slow moving targets separately, with each paired 95% lower bound above zero. Report fixed results independently.
- Demonstrate a gain on assigned gaps of eight seconds or longer. Report never-acquired cases separately. Do not accept a gain from excluding difficult swims.
- Rule out losses larger than five percentage points on familiar and previously successful in-range panels. Track the original controller as a secondary reference.
- Keep control p95 below 50 ms. Report p99, worst tick and deadline overruns. Require no increase in emergency overrides and investigate any increase in timeouts before promotion.

**First milestone** is a reproducible diagnostic that checks the counts above against the logs and measures actual exposure-to-contact delay. Run the delay-only and controlled-mask comparisons before changing network weights.
