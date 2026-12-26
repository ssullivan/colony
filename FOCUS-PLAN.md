# Independent focus

The unified controller operates [two grayscale cameras](VISION-TRAINING.md). To watch a lens, open **Brains → See through a fish’s eyes**. Each readout shows the distance used for this exposure followed by the commanded target. Both use world units.

## One decision

- Each eye has one motor neuron with 16 input weights and a bias. The two rows read the final motor state in [PlasticMind](plastic-mind.js). Each pre-activation receives a small exploratory Gaussian sample with standard deviation 0.08. Sampling is repeatable for a given fish and age. An output u after tanh commands a focus distance of 32 × 4ᵘ, between 8 and 128 units.
- Lenses start at 32. After a decision, each lens covers one third of the remaining gap in optical power (the reciprocal of distance). The fish pays 0.008 energy per unit of absolute power change. The next exposure uses the realized position. Thinking again within a stroke keeps the observation fixed.
- [Retina](retina.js) uses a box approximation for defocus. The half-width in pixels is the rounded absolute difference in optical powers multiplied by 124 and capped at 13. A summed-area image averages brightness over the aperture before thresholding. This approximates lost detail at a surface. It does not simulate diffraction or optical scattering into empty water.
- Body sensation reports both realized lens positions. The [transition model](futures.js) receives each proposed command and the realized positions. After consecutive active strokes, the internal reward and prediction of value give a learning signal for the sampled commands. A small policy-gradient update adjusts each fish’s private focus weights. A newborn inherits mutated starting weights and empty learning state. There is no bonus for sharpness or choosing a particular distance.

## What still needs testing

The [camera checks](vision-check.cjs) change one lens at a time and verify that the other image stays identical. They also check that the command takes effect after the decision and that private weights change. Changes in weights alone cannot tell us whether a fish has learned to focus usefully.

1. Vary apparent size and distance independently in clear water. Verify that a test-only oracle can improve discrimination by refocusing. Hold swimming, range, target appearance and latency fixed.
2. Compare a fixed lens tuned on practice seeds, one shared neuron, independent neurons, shuffled commands and frozen private updates. Vary the side of a near distractor and compare the same fish before and after a lesson.
3. Across at least 24 new paired practice seas, report successful bites per contact, harmful bites, net energy, survival, offspring reaching adulthood and processing time. Keep the school evaluation seeds sealed.
