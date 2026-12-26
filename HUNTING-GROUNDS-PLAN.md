# Colony proposal — The Hunting Grounds

This is a separate habitat proposal. The released v109 is the Neural Bus.

Can a hunter find a productive place, come back when prey are likely to pass, and abandon it when conditions change?

Start from local v108.1, commit `aa46c30`. Keep the ten hunters, 30 grazers, food budget, bite mechanics, sensory ranges and ocean population cap fixed. Ship the deliberation repair independently. Test learning in today's water before changing the habitat.

## 1. Repair deliberation first

**Reproduction.** Give a grazer a learned danger call directly behind it, clear water and no visible target. In the current build, `Communication.orient` requests forward thrust 1. Both Deliberate and Planning switch to Coast at 0.05. Continue, Veer and Coast all predict zero progress. The default two-pass brain preserves the escape. This isolates steering after recognition. The school still needs to test recognition and response together.

**Cause.** In `deliberation.js`, the sensory filter excludes routes and cues. Without a target, the forecast zeros progress. With a visible target, Continue can be judged against an unrelated meal. The movement update also needs an aim to measure actual progress. `planning.js` already handles some remembered meal routes, subject to visibility, motion and geometry checks.

**Change.**

1. Turn the reproduction into a failing test in `deliberation-check.cjs`. Add opposite call directions, food calls, shell marks, expired cues, an occluded meal, a distracting visible meal and an empty-water control.
2. Preserve the active goal through proposal, forecast, judgment and learning. Use the fish's existing relative bearing, vertical cue, strength and remaining validity. A warning's `wordGoal` already points away. Reversing it again would steer into danger. Direction-only calls carry no invented distance.
3. Score each candidate's movement against the same active goal, including turns needed to align. Keep actual food contact, effort, pain and breathing as separate outcomes. A remembered goal cannot generate a fictional bite or a penalty for losing sight. Preserve legitimate multi-stroke detours and compare alternate destinations explicitly.
4. Measure the executed stroke using sensed motion in the original goal frame. Separate turning from translation. Pushing into a wall earns no forward progress. Clear stale intentions and credit on expiry, interruption or crossing. Keep breathing, immediate danger and physical contact protections intact.
5. Log proposed goal, chosen move, predicted and measured progress in the inspector. Check that both optional modes actually review the lesson. A blanket skip is a diagnostic control only.

**Gate before hunter work.** Run the local deliberation, planning and rival checks. On the same practice seeds, compare the two-pass baseline, current and repaired modes, and the temporary skip control. Include Learn a word, A stranger's accent, deep Tide race, Mazes and Blocked route. Report by mode and seed. Proposed acceptance margin is 0.05 on the school's raw score scale. Recover call and tide scores to within that margin of the non-deliberating control and preserve maze and blocked-route scores within that margin of each mode's pre-fix performance. Verify the default two-pass replay is unchanged. Keep sealed and held-out swims closed.

## 2. Teach hunters where prey pass

**First test the opportunity.** Give a diagnostic copy an estimate from the simulator of which reachable patch will see prey next. Compare with shuffled patch predictions using identical movement, sensory limits and energy costs. If good timing and location cannot improve encounters or net intake, revisit habitat design before growing the brain. Exclude this oracle from normal fish and training.

**Private weights.** Reuse the 160 competitive place cells in `place-cells.js`. Start with a few bounded outputs per recruited cell for recent encounter rate, slower encounter rate, realized feeding value and risk. Use the hunter's own integrated motion and pressure. The memory represents a place the hunter occupied while seeing prey. It never contains a prey coordinate, species label, true size, identity or a prescribed waiting spot.

- Train on a new visible approach once, with a short refractory period so a hovering silhouette cannot generate a lesson every stroke. Base the signal on observable motion, angular span and contrast. The existing prey pipeline filters targets and exposes `prey100` in some paths. Audit those inputs separately and keep those labels out of the new weights. Include harmless and ambiguous silhouettes in controls.
- Treat a well-observed empty wait as negative evidence. Weight it by visibility and time spent looking. Darkness, occlusion, sleep and a brief transit provide little evidence of absence. A failed strike updates technique separately from the evidence that prey visit this place.
- Trace the decision to wait or return through the approach, catch and delayed digestion. Credit the relevant place for realized benefit, effort and injury. Clear credit when a cell is recycled or its local frame is discarded. Keep learned associations private, bounded and empty at birth. Test saving, reloading, migration, memory erasure and frozen weights.
- Offer a remembered return alongside waiting, pulsing, relocating and pursuing. In `patient.js`, relocation currently turns according to ID parity. Give anglers a learned destination option and retain exploration for unfamiliar water. Active angler actions bypass deliberation today. Wire the choice directly into their search policy, then expose the same goal to the other styles through their own search paths. Keep each style's strike mechanics. The default two-pass brain must benefit without enabling an experimental planner.
- Compare fast and slow evidence before adding time-of-day weights. If phases help, use sensed light and the animal's own clock. Keep forecast time and patch schedules private to the simulator.

**Gate.** In a two-site tank with matched travel costs, give identical hunters opposite histories. Remove visible prey and measure which place each revisits. Swap only the new readout weights between copies sharing the same place-cell basis, then erase them. Reverse which site is productive and measure recovery. Check that useful waiting survives occasional misses and that a hunter leaves after repeated clear, empty waits. A return preference should follow the learned weights and reverse with experience.

## 3. Create feeding grounds through the food web

In the six scattered pilot seas, 234 of 253 hunter meals were copepods or mysids. The existing Living Reef pulses exclude both. The ten-hunter pilot recorded 19 repeat meetings but only four new pairs after the opening stroke. Close starts account for most exposure.

Start with one pair of inland kelp margins per study basin, with quieter water between them. Keep the open-water basin as a contrast. Let a local current or nutrient pulse redistribute existing algae and debris toward alternating margins. Start with one prey pathway at a time. Copepods graze algae, mysids use debris, and silvers can follow copepods. Use bounded drift and local feeding. Check the energy ledger, prey depletion, visibility and travel time. Never move hunters to an active bed or tell them the productive phase.

Vary phase between seas and occasionally shift the productive edge. Include a timing-shuffled control with the same total supply. Avoid border sites until rival vision handles neighboring basins. Leave stronger bites, extra species and an apex predator for separate experiments.

## 4. Decide whether the change earns a place in the ocean

Run a small pilot, then lock parameters before using at least 24 fresh paired practice seeds for 3,000 strokes each. Use the sea as the independent unit and report paired differences and 95% intervals. Compare four conditions.

| Water | Existing search | Learned search |
| --- | --- | --- |
| Current drift | Baseline | Value of memory today |
| Recurring feeding grounds | Value of clustering alone | Added value of learning the grounds |

Repeat the key comparison with shuffled place values and scattered founding positions. Retain normal shared starts as a separate comparison. Match founders, original prey stocks, weather and energy budgets.

- **Primary outcome** is net feeding energy per founding hunter over the fixed window, including hunters that die. Account separately for digestive contents, reproduction transfers and death. Report survival and energy per living stroke alongside it.
- **Mechanism** measures new prey encounters per 1,000 search strokes, time to first return, empty waits, catches per approach and adaptation after a phase change. Report each hunting style separately.
- **Rivals** measures new pairs after the opening stroke, repeat meetings after 50 strokes without either observer seeing the other, and subsequent choices changed by learned weights. Record safe passes, retreats and strikes separately. Keep identity matching observer-only.
- **Ecology and cost** cover grazer and hunter survival, adult offspring, generations reached, forage depletion, ledger error, worker time and mobile frame pacing. Record variation across seeds.

Promote learned search only if it improves net return over existing search in the same water and beats shuffled memory, with a positive paired interval for the primary gain. Investigate any increase in extinction, a decline of more than five percentage points in founding grazer survival, or over 10% extra worker time before changing defaults. These are proposed release criteria. If clustering alone explains the result, report that and leave the memory experimental.

## What the user can watch

Add a selected-hunter view under Diet. Show the hunter's estimated nearby places, recent sightings, empty waits, risk and current choice. Distinguish observations from predictions. Offer a small replay of the two-site reversal with learned and erased weights side by side. Render on demand and keep event history outside the brain. Preserve existing saves and the six-hunter comparison preset.
