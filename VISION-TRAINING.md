# Learning to see

For the next vision training experiment, use **one 256 × 256 binary image per eye**. Each exposure contains 65,536 bits per eye, or 16 KiB for both eyes packed. This is a proposed training interface. The image renderer, learned encoder and lens outputs are still to be built.

| Version | What the network receives | What the simulator provides |
| --- | --- | --- |
| [Unified pond at 65dca22](https://github.com/ssullivan/colony/blob/65dca22/pond.js) | Up to four contacts from one viewpoint | Relative range, direction, width and brightness cues |
| Stereo prototype | Four 8-byte records per eye, 256 bits total per eye | Object selection, pairing and optical features |
| Image experiment | Two independent binary pictures per stroke | Light reaching each eye after occlusion and optics |

## Proposed checkpoint contract

- Use the identifier `stereo-b1-256-v1`. Store a batch as `[batch, 2, 256, 256]` when unpacked. Order eyes left then right and rows top to bottom. Pack left to right with the first pixel in the most significant bit of each byte. A set bit means luminance meets or exceeds the threshold.
- Render both views at the same instant from their own positions. Apply occlusion, light attenuation and any [lens blur](FOCUS-PLAN.md) before thresholding. A one-bit exposure discards color. Two surfaces of equal luminance may be indistinguishable.
- Freeze the camera geometry, field of view, exposure and threshold before training. Record these settings, layout, encoder version and downstream feature dimensions with the weights. Reject mismatches at load time. Keep the object-based weights in a separate checkpoint.
- Start with one small encoder applied to each eye with identical weights. Fuse the spatial features before feeding the unified brain. Leave correspondence, distance and identity for the network to learn. Exclude object lists, exact ranges, labels, visual shortcuts through other inputs and hidden payoff from the policy. Each newborn gets a private copy of its trained weights and empty lifetime state.

## Before the long run

Check identical bytes between training and simulation on known poses. Test a one-eye occlusion, identical silhouettes with different hidden values and targets with equal angular size at different distances. Compare the stereo prototype, binary stereo, one covered eye and shuffled stereo pairs on matched practice seas. Measure steering, distance judgments, bites, survival, memory use and time per stroke. Keep the held-out visibility swims and sealed school seas out of training.
