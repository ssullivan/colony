# Improving interception on slow rotations

**First determine when the fish loses the chance to reach a painted window. Then protect the approach when the outline disappears.** Keep the current opt-in `adaptive` controller frozen as the primary comparator and `reference` as the secondary comparator. Leave normal launches, learned weights, fast control and the 16.75 s deadline unchanged during development.

## Evidence and priorities

In [fresh confirmation](ROTATION_EXTRAPOLATION_RESULTS.md), adaptive hit 12/24 slow moving targets versus 8/24 for reference. The paired gain was 16.7 percentage points with a 95% interval of −25 to +62.5. All 24 adaptive swims acquired the mark. Nine touched off-mark and three timed out. Horizontal paths scored 3/8, vertical 5/8 and diagonal 4/8.

1. **Late arrival.** Seven of nine off-mark touches were estimated late. Five were 2.1–2.9 s late in families with seeds `965714033` and `619938243`. Those five first saw paint at 5.30–5.45 s after roughly 1.8–2.0 s of acquisition slowdown. Another family, `1459348295`, hit on all three axes after about 4.5 s of slowdown. Preserve that success as a counterexample. The signed timing estimate holds the final normal fixed, so it cannot establish what a faster approach would have done.
2. **Lost pursuit.** The three timeouts came from two families. All lost the outline for the final 6.1–6.75 s, had no usable paint for 11.6–13 s and spent zero time on first-acquisition slowdown. One successful approach lost the outline for 5.2 s. Diagnose loss using motion and uncertainty alongside elapsed time.
3. **Overconfident memory.** At a stable 12.5 s rotation, 12 s of paint masking reduced alignment error from .309 to .075 with adaptive memory. After a hidden speed change, error increased from .406 to .582 and nominal 95% coverage fell to 39.6%. All extra live mask hits came from one family with only .55 s of actual masking.

Sources include [per-swim scores](Local/outer-confirm-1/swims.csv), [control traces](Local/outer-confirm-1/audit/timeline.csv), [mask assignments](Local/outer-masked-1/swims.csv) and [same-frame comparisons](Local/outer-watch-1/mask.csv). Treat every inspected family as historical. Never fit on it or reuse it for confirmation.

## 1. Identify the first missed opportunity

Extend [the audit](python/autonomous/outer_audit.py) with a per-swim timeline of first usable sighting, first reliable signed fit, first slowdown, loss of outline, closest approach and terminal event. At each decision record estimated range, relative velocity, motor queue, arrival interval, uncertainty, current and next painted windows, selected window and remaining deadline margin.

- Estimate earliest and latest achievable contact by rolling out bounded drive commands from measured motor state, including delay, braking distance, lateral crossing and a recovery margin. Validate these bounds on fresh paired acceleration and braking probes.
- In scoring only, reconstruct the true mark and target path at exposure and contact substeps. Compare the estimated and true windows under the same projected approach. Flag when the current window first becomes unreachable, whether another fits before the deadline and whether the controller changed its selection. A fixed-normal projection alone is insufficient evidence of reachability.
- Classify each failure as too late before first sighting, wrong window selection, inaccurate arrival estimate, inaccurate phase, lateral near pass or unresolved. Retain ambiguous cases. Reconcile the historical 12 hits, nine misses and three timeouts, including the early miss and the geometrically unreachable contact.

**First milestone** — produce a table for all 24 slow moving approaches showing which window was feasible at first sighting and when feasibility changed. Use this to decide whether acquisition speed or post-sighting control deserves the first live test.

## 2. Choose a reachable contact window

Implement separate opt-in experiments in [arrival control](python/autonomous/outer_control.py).

- **Before sighting**, compare current slowdown, no slowdown and a bounded approach that keeps the disk in view while maintaining enough closing speed to accelerate into the first visible window. Cap waiting using stopping distance, predicted crossing and remaining travel time. No true spin rate is available here. Test this change on fast and familiar cases too.
- **After sighting**, intersect the achievable contact interval with uncertainty-adjusted windows for this turn and each later turn before the deadline. Use the predicted approach normal at each candidate time. Prefer the earliest robust overlap. Avoid switching windows on a single noisy estimate. If no overlap exists, select the safest feasible approach with the smallest expected alignment error and log the conflict.
- Compare acquisition alone, window selection alone and both together. Keep steering and memory fixed. Measure late misses, missed feasible windows, switches, timeouts and first painted touches. Preserve cases that need extended waiting.

## 3. Maintain pursuit through loss of the outline

Track paint visibility and outline visibility independently in [pursuit](python/autonomous/pursuit.py). Propagate target-center position and relative velocity with uncertainty through short outline gaps. Check predicted lateral miss distance, range trend and time to closest approach. Do not interpret a stale zero range estimate as contact.

When the projected intercept becomes unreliable, compare continued pursuit with bounded speed reduction and a brief steering correction toward the last reliable predicted center. Reacquire using stereo evidence and reset inconsistent velocity estimates. Stop recovery early enough to complete a final approach. Preserve emergency limits. Test speed and steering separately on horizontal and diagonal motion before combining them. Report closest range, receding passes, reacquisition time, timeouts and overrides.

## 4. Calibrate long-gap predictions

Compare [current angular memory](python/autonomous/outer_memory.py), a fixed cutoff and a model that allows rate drift. Keep stable and changing-rate hypotheses while paint is hidden. Widen uncertainty with elapsed time, initial fit quality and conflicting evidence. Reduce reliance on narrow timing windows when predictions diverge. Update or reset on returning evidence. A hidden change cannot be directly observed during total loss.

Use new observation traces spanning at least two full turns at the slowest speed. Cross stable rates, accelerations and hidden speed changes with 1, 3, 6, 8, 10 and 12 s paint-only masks. Separately mask the outline or the whole image. Measure angular error at return, 95% coverage, interval width and time to recover. Reject improvements achieved only by widening intervals.

For live masks, preassign matched early-view starts so long exposures can fit the deadline. Retain a separate natural-start panel. Report assignment, trigger, completion and actual duration for both arms. Count all assigned swims in the primary comparison. If exposure is insufficient, report the result as inconclusive. Test memory alone against the same acquisition and pursuit behavior.

## 5. Lock evaluation and decide on release

1. Extend [the split](python/autonomous/outer_split.py) before tuning. Use fresh 12.2–12.5 s development families, 10.5–12 s confirmation and 13–15 s stress. Cross fixed, horizontal, vertical and diagonal paths with balanced phase, spin direction, tilt, water, motor delay and translation. Include familiar, fast and near-boundary controls. Keep scenario metadata and physical truth out of policy inputs.
2. Screen each isolated change on at least eight independent development families per condition. Pair identical scenarios, alternate controller order and reset state. Combine only changes with evidence of benefit. Freeze the candidate, controller hashes, manifest, endpoints and sample sizes before confirmation.
3. Size confirmation using new paired disagreement against adaptive. The prior estimate of 680 slow families used a different comparator. Use 10,000 paired family bootstrap draws, keeping axes and masks together. Count timeouts as misses. Report fixed targets, each moving axis, natural starts, assigned masks and stress separately.
4. Require at least **10 percentage points more slow moving hits** than adaptive with the paired 95% lower bound above zero. Require no increase in timeouts or emergency overrides and rule out losses above five points on fixed, fast and familiar panels. Require a separately supported gain on assigned long masks before claiming better occlusion handling. Keep control p95 below 50 ms, report p99, worst tick and overruns, and verify exact replay after restart.

Keep any inconclusive candidate opt-in. Defer wider training until the audit identifies a residual learned prediction error. The earlier widened model tied adaptive on both stress bands.
