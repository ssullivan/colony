# Independent focus for Colony's two eyes

**Proposed experiment.** Can a fish learn where to focus from the next image it receives? Start with one continuous motor neuron per eye. For [the next training experiment](VISION-TRAINING.md), use an independent 256 × 256 one-bit image per eye. Reserve the 256-bit records per eye for the object-based comparison. No extra Transformer passes, extra observations per stroke, or instructions about which objects deserve attention.

## Starting point

The local stereo prototype has two offset eyes with overlapping fields. Each can register up to four contacts in eight bytes each. A contact has horizontal and vertical bearing, apparent width and height, two color differences, brightness and contrast. Missing views have zero contrast. The simulator pairs projections of a surface across eyes, so the fish does not yet have to solve stereo correspondence. Rock occlusion is independent for each eye. This is a sparse optical model, not a pixel camera.

Local vision checks distinguish six head-on distances from 16 to 128 units for an adult in clear water. These are readings reconstructed by the test from angular disparity. They are **not** distances reported by a trained fish. In one matched test with wakefulness held fixed, swapping plankton for a shell changed the turn in 40 of 40 founders. At commit `65dca22` it changed none. The test establishes sensitivity to appearance. It cannot establish recognition or good hunting.

## 1. Two motor outputs

Add two rows of 17 inherited, mutable parameters after the final 16-unit motor state in [PlasticMind](plastic-mind.js). Each row produces one tanh value. Give the two eyes separate, initially symmetric outputs and private lens states. A newborn starts focused at 32 units. The controller may converge on a shared focus or make the two lenses diverge.

Use a continuous logarithmic range. For output u between −1 and +1, the target focus distance is 32 × 4ᵘ simulation units. The labels below are for the inspector only.

| Inspector band | Lens setting | Useful test |
| --- | --- | --- |
| Near | 8 to under 24 | Two loose objects near the mouth |
| Medium | 24 to under 56 | Approach a moving object |
| Far | 56 to 128 | Detect a faint contact beyond a foreground distractor |

These are starting settings. At birth, 160 founders from `eyes-open-01` through `eyes-open-04` had a median center sight radius of 67.6 units, using `Column.sight(p,c,32+128*c.g[1],0)`. The middle half spanned about 47–92 units. Only 29 reached 96 units. Focusing farther never overrides low light, haze, rock or the current sight limit.

## 2. Close the sensory loop

1. Sample both eyes with their current lenses. Use the ordinary body position, pitch, yaw and roll. Keep left and right occlusion separate.
2. In the optical simulation, blur according to the difference between reciprocal object distance and reciprocal lens setting. Tune blur with a sweep over known distances. For images, blur luminance before applying the one-bit threshold. For the object-based comparison, reduce edge contrast, color precision and angular accuracy before quantization and contact selection. Use the same calculation for every material. Keep true range, defocus error and target type outside the controller.
3. Let the unified brain choose both lens commands with its other actions. Repeated thought uses a single fixed observation. Do not refocus or resample inside the Transformer loop.
4. Settle each lens partway toward its command after the stroke. Start by closing one third of the gap in optical power each tick. Charge only for actual change in lens power. Calibrate the fee against measured swimming costs and include it in the food-web ledger.
5. Feed back the two realized lens positions through internal body sensation on the next stroke. Carry the realized commands into action-conditioned prediction. Give the predictor actual visual outcomes such as next contrast and binocular visibility. Do not reward sharpness, looking at food, or using both eyes.

The current evaluator scores five-axis swimming proposals. First test the lens outputs through inherited weights and ordinary mutation. For lifetime improvement, test separate private adjustments to the two output rows using the existing internal reward and the sampled lens command. Log the command and its probability before applying it. Only a real completed transition may update the weights. Pass on the inherited rows alone. Measure the frozen-head control before claiming that the animal learned to focus.

## 3. Experiments and promotion

- **Optical bench.** Vary depth and apparent size independently. Verify that each lens has a sharpness peak, swapping the eyes mirrors the view, a rock can hide a contact from one eye, and a covered eye supplies no stereo cue. Changing an object's hidden payoff must leave both images identical.
- **Is it worth learning?** In the same near/far task, compare a fixed medium lens, a fixed lens tuned on practice seeds, and a test-only oracle that can set the focus for the relevant target. Keep swimming, targets and lens latency matched. If even the oracle cannot improve discrimination or contact rate, revisit the optics before training.
- **Do independent eyes help?** Compare a learned shared command, two learned commands, shuffled commands and one covered eye. Match initial brains and seeds. In the mixed-depth task, vary the distractor side and swap the relevant distance. Compare the same fish before and after a lesson. Test with private updates frozen as a control.
- **Open sea.** Use at least 24 new matched practice seas. Report differences per seed in successful bites per contact, harmful bites, net energy, survival, offspring reaching adulthood and time per tick. Keep school evaluation seeds sealed. A more active focus trace is not a success criterion.
- **Inspect.** Under Brains show actual and commanded focus for each eye, disparity, and the last few lens changes. Confirm worker replay, save/reload, birth, migration, frozen learning and phone-width display.

Keep the simpler shared lens if two independent outputs do not earn the extra cost. The first milestone is a controlled optical test, before a long evolutionary run.
