# Can a grazer use a lesson twice?

**First give each fish time to feel a meal and encounter another food it can recognize.** Then test whether its own memories help it choose. Keep the combined brain fixed while changing the sea.

## Results through v40

[The feeding grounds and memory experiments](ASSOCIATIVE-MIND.md) found a 4.30-point improvement in two reuse visits in a six-seed pilot. Net energy fell. The ten-point gate remains open. Compare the same beds with and without their scent, and check whether time spent near a depleted bed explains the energy cost before a larger trial. The isolated twin experiment identifies contact-event and scent memories as drivers of an immediate learned response. Whether the calibrated mixture improves survival is unresolved.

## Results through v38

[The first opportunity audit](THE-FEELING-BODY.md) found that direct visual pursuit increased energy but also harmful bites. It fell short of the proposed reuse threshold. Smaller schools, longer protection and recovery between broods increased survival in a six-seed pilot. Their combination reduced predator numbers. Neither setting is the new default. The next habitat test should vary the timing of ordinary food replenishment at a fixed budget. The longer chemistry and private-memory experiments remain open.

## What we know

Bite prediction and forecasting body sensations are different problems. A learner trained on many lives can recognize common patterns without learning much in an individual lifetime. Measure an individual’s choices before a bite, with no future samples in its input window.

A [3,000-tick pilot](lifetime-pilot.json) on seed `ebb-audit` found a median of three ordinary-food reactions per founding grazer in both v35 and v36. In v36, 705 of 714 reactions arrived alone. Only 238 also produced a nonzero signal with exactly one eligible memory trace that matched the bite. The other cases may still be learnable. One seed cannot show which policy is better.

Colony already has sparse learning and clock inputs in v33, [costly tasting and rejection](FIRST-TASTE.md) in v34, and [local scent and coating reversals](LIVING-REEF.md) in v35. The nutrition table remains shared across seas. The [v36 gardens](TIDAL-GARDENS.md) add return journeys and kelp buds. Buds are a separate food and teach no direct lesson about plankton, amber or pearl.

## 1. Count chances to learn

Repeat the pilot across paired seeds, with 3,000 ticks of v35 and v36. The packet audit in `lifetime-audit.cjs` records first absorption and clean matches. Its repeat count uses a hidden site-adjusted flavor and bloom. That’s an opportunity estimate. It can include several bites during the same visit. Extend it to record what the fish can actually recognize.

* Save one prediction immediately before contact and another after tasting, before accepting or spitting. Record skipped and rejected encounters separately. Never count retries on one particle as fresh evidence.
* Keep counting one clean lesson at the first nonzero gut response with one arriving packet and one eligible trace. Record missed, mixed, silent, ambiguous and still pending cases separately. The 12 absorption installments count once. Check the inferred match against packet identity in the observer alone.
* Define a reuse as a new particle of that flavor in a later visit with similar sensed plume and pressure, after a clean lesson. Freeze the sensory bins and visit boundary on pilot seeds. Count once per visit. Separately check how often the underlying sign stayed valid across drift or a chemistry change.

**Primary outcome** is the fraction of all founding grazers with at least two reuse visits. Include zeros and deaths. Report reactions per life, opportunities per 1,000 living ticks, survival to maturity and mean time alive through tick 3,000. Report offspring separately with their available follow-up.

## 2. Change one part of life at a time

1. Log deaths by age and cause. For early predation, test extending general protection from 35 to 100 ticks while keeping nursery protection to maturity at 180. For early starvation, test a small juvenile maintenance reduction separately. Raising the current 6,000-tick lifespan cap cannot rescue those early deaths.
2. Redistribute a fixed ordinary-food budget into patches that replenish after a typical digestion delay. Compare with the same particles dispersed. Hold starting density and reproduction rules fixed. Track births, food per grazer and predator survival to catch crowding or a broken food chain.
3. Compare quiet gardens, scent alone, scent plus return memory and randomized steering with matched effort. Include equally nourishing dispersed buds to isolate extra calories. Score harvested returns on later blooms separately from ordinary-food reuse.

## 3. Give each sea its own chemistry

Add an opt-in table per world in `regions.js`, shared across basins and saved with the world. Use a separate seeded stream independent of coating, motion and food placement. Permute each bloom’s three values, retaining site offsets and row totals. Keep the current fixed table as a replay control.

Compare fixed chemistry, a stable permutation and a permutation with one unannounced change at a variable time. Let existing particles adjust gradually through `relearning.js`. Measure recovery by ticks and by subsequent felt meals. Check actual sign changes and score magnitude too, since one row is entirely beneficial. Keep world seed, table, site, bloom, switch time, packet IDs and true values out of the learner.

## 4. Decide whether more memory is worth it

Replay identical encounters in order through a frozen baseline, a simple flavor-and-scent lookup and the current learner. Compare oldest-first, current delay assignment and shuffled feedback. Give a diagnostic copy perfect matching only when the response arrives. A large matching advantage points to credit assignment. If even that copy fails, revisit sensory ambiguity and repeat opportunities.

Use a fresh learner per fish. Score before updating, with the same sensed inputs and delayed feedback. Report Brier score, harmful bites, refusals and coverage. In live trials compare net energy per founder, remaining gut contents, distress and survival separately. Retain a randomized movement control in every steering test.

## Proposed gates

Tune on pilots. Lock one intervention and primary comparison before testing on at least 24 new paired worlds. Reserve unseen chemistry combinations and switch schedules. Bootstrap paired seed differences with equal weight per sea. Use fresh seeds after revisions.

* Advance the habitat if reuse rises at least 10 percentage points, its 95% interval excludes zero, the lower bound for maturity survival exceeds −5 points and predators remain viable.
* Test larger GRU or state space variants only if private learning improves held-out prediction over fixed cues. Require live energy gains over both the existing policy and randomized steering before adopting a change. Report time per decision, time per lesson, memory per fish and phone frame time alongside any gain.
