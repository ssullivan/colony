# A faster aquarium and a brain that owns its reflexes

## Starting point · v95

The old camera fit the projected width and height independently on every rotation. That made a rigid reef change proportions as the camera turned. The new orthographic camera uses one fixed scale per viewport and zoom. Above fits the full basin. The same transform drives drawing, clicks and the depth ruler. The display still maps each unit of swimming depth to three scene units. The surface lighting and distant seabed in the background also remain screen-oriented.

The 3D aquarium skips chemical clouds, including the chemical tint on suspended particles. Fish still produce, smell and learn from chemicals. The Experiment view keeps its analytical overlay. Rendering tests can replace the chemical arrays with throwing proxies and still draw the aquarium. This saves graphics work. Simulating the chemical field and running all five basins still takes CPU time.

## 1 · Measure before changing the scene

Use the same saved sea and camera path on a phone and a desktop. Include a quiet founder scene, a dense population, a nursery close-up, a full orbit and a side view at 1×. Repeat on WebGL and Canvas. Report median and 95th-percentile time separately for a simulation tick, preparing geometry, graphics submission and delivered frames. Count missed frames, GPU uploads and input delay. A headless browser cannot establish physical phone frame rates.

First targets are 30 displayed frames per second on the reference phone and 60 on desktop during camera motion, with the existing 20 simulation ticks per second at 1×. Publish achieved rates and device details. A frame measures display work. An advancing world must also report actual ticks per second.

## 2 · Give the aquarium physical proportions

1. Introduce a single scene transform for swimming coordinates, meshes, fish, vegetation, picking and overlays. Test a true-scale view with one scene unit per world unit in every direction. Retain a labeled depth exaggeration control for comparing layers. Avoid shrinking the fish vertically when changing depth.
2. Anchor surface light, distant relief and sand to the world. Use a low-cost animated light texture, depth-dependent water tint and distance fog. Keep the silhouette of each rock faithful to the collision surface. Replace the striped rectangular walls with eroded reef geometry shared by sight, collision, the Python training engine and rendering.
3. Frame one stretch of the coast at a time on phones. Add pan and a one-tap overview. Keep fish readable with shape and contrast, fewer halos and a compact way to hide controls. Preserve the analytical views in Experiment.
4. Turn the same camera 360 degrees past fixed markers at several depths. Verify constant apparent radius for a sphere, stable screen scale, correct occlusion and click alignment after resizing and switching basins.

## 3 · Protect the frame budget

Cache static rock and shell geometry, cull whole offscreen stands and batch nearby blades. Give distant schools simple silhouettes. Move repeated frond motion to a vertex shader and scale particle density or pixel ratio first when a frame runs late. Check memory growth after ten basin switches. Keep a lower-cost Canvas path.

If simulation dominates, put all basins in one worker with a fixed step. Exchange two reusable transform buffers and interpolate only for display. Queue player inputs at explicit ticks. Keep neural inference, chemical diffusion, learning and energy charges on every required tick. Check the same seed and recorded inputs against the headless runner after 1,500 ticks, across pause, save and reload, and at multiple display rates. Require identical reserves, offspring, actions and learned weights before enabling it.

## 4 · Move every fish reflex into neural weights

A reflex can be fast and inherited. It should be possible to change it by altering its synapses. The goal is one final neural action per animal per stroke, including when two reflexes compete.

**Trace the current commands first.** Instrument `pond.js` from `decide` through movement and feeding. Log which module changes each command, how large the change is, and whether it survives later overrides. Include indirect paths such as an alarm causing a neighbor to turn or a sleep flag suppressing movement. Run diagnostics on copies.

**Build a fast path inside the Combined brain.** Start with a small sparse recurrent layer evaluated once per stroke, in parallel with the GRU and SSM. Give it body-relative sensory inputs, including flank contact, lateral water motion, local pain, breathing effort, light, whiskers and visible movement. Add a learned projection into the shared motor outputs. Use the same bounded actuator ranges for every behavior. The brain never receives a privileged map, an enemy's future movement, a nursery label or the correct escape direction.

**Migrate one response at a time.**

| Order | Existing decisions to transfer | Paired task |
|---|---|---|
| 1 | Withdrawal in `pain.js`, `lateral.js` and `warning.js` | Touch either flank, then reverse the stimulus in a copy |
| 2 | Automatic ascent, gill pumping, fatigue and waking in `arms.js`, `body.js` and `integrated.js` | Falling oxygen with and without overhead rock |
| 3 | Collision avoidance, backing away, pitch and roll in `ledges.js` and navigation | Block a familiar route or disturb balance |
| 4 | Alarm, pursuit, escape, schooling, parental defense and cover in `arms.js` and `family.js` | A predator approaches a fry at an open bank or a covered bank |
| 5 | Bite, reject, strike, release, secrete and rest decisions | Conflicting signals, dangerous food and a delayed reward |
| 6 | Silver escape and flocking in `shoal.js` | Selective lesions in a small private controller, with per-fish compute tracked |

Include reflexes written as direct rules in the last pass through the body and interaction code. A failed bite because the food is physically out of reach remains a world constraint. The choice to bite belongs to the brain. Water forces, joint limits, collision response, passive spine contact, oxygen diffusion, injury and energy accounting remain physical processes. Copepods remain simple food-web organisms.

**Train instincts without sharing experience.** Use existing controllers as teachers during practice only. Start newborns from a copied set of trained synapses with independent mutations, blank recurrent states and fresh private learning weights. Keep survival-critical pathways active while the slower brain sleeps. Let the reinforcement signal change responses through a short eligibility trace. Preserve the 2,048-cell grazer association layer. Provide a small observation and actuator contract for the Python school. Keep existing held-out visibility trials and sealed seas out of training.

**Require causal tests.** Freeze learned changes, erase the relevant weights, swap left and right sensory projections and restore the original weights. The matching response should disappear, reverse or recover accordingly. With the final motor readout silenced there should be no deliberate steering, active secretion or voluntary feeding. Currents and passive collisions still move the body. Instrument the final actuator boundary to reject any later scripted command writes.

## 5 · Decide whether it works

Run matched practice seas with the original controller, the new inherited controller with learning frozen and the same controller with private learning enabled. Compare repeated safe meals, successful escapes, injury, oxygen distress, hunter depletion, learning opportunities, offspring reaching adulthood and compute cost. Use seas as independent observations. Start with six pilot seeds, then confirm on at least 24 fresh evaluation seeds with uncertainty intervals. Keep any survival regression visible for both predators and prey. Release one migration at a time once the causal tests pass and the larger trial supports it.

The first practical experiment is a flank tap with competing low-oxygen cues. A single change of synapses should alter the turn while identical water and muscle mechanics remain in place.
