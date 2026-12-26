# Colony stereo vision

On the 3D pond or ocean, choose **Brains → See through a fish’s eyes**. Selecting a particular swimmer also opens a small camera panel with an **Enlarge** button. **Pause** stops the sea, **Next fish** changes the observer and **Save bits** downloads both exposures. The stroke number and focus values refer to the captured images. The arrow points to the lens target. A preview is a fresh observation before a committed frame is available, such as after restoring a paused sea.

## Binary format

The input identifier is `stereo-b1-256-v1`. Each file is 16,384 bytes without a header. The first 8,192 bytes encode the left eye and the remainder encode the right. Each eye has 256 rows of 32 bytes in top-to-bottom order. The highest bit of the first byte is the top-left pixel. A set bit means white. In Python, unpack one file with

```python
import numpy as np

def read_eyes(path):
    packed = np.fromfile(path, dtype=np.uint8).reshape(2, 256, 32)
    return np.unpackbits(packed, axis=-1, bitorder="big")
```

Stack examples as `[batch, 2, 256, 256]`. Keep the eye order intact. This is incompatible with weights trained on the four-object sensor. Use separate checkpoint metadata for the encoder shape, pose and exposure settings. The browser starts with inherited random weights. No pretrained model is bundled.

## What reaches the brain

1. [Retina](retina.js) renders two independent square perspective views, each 120° wide and aimed 30° outward. Relative to the head, adult eyes sit four world units forward and three to either side. Both offsets scale from 80% at birth to 100% at age 180. Pitch, roll and yaw rotate the rig.
2. A software depth buffer resolves geometry before one-bit exposure. This is a simplified optical scene with fish, small prey, particles, shells, kelp, rocks, ledges, surface and bed. Visual effects from the observer’s WebGL camera are excluded. Light, water, range and [lens focus](FOCUS-PLAN.md) affect visibility. A 4 × 4 ordered threshold pattern represents intermediate brightness as dots. Equal luminance can erase color differences. An empty field can be entirely black.
3. Each picture becomes 32 × 32 counts of lit pixels. For each 8 × 8 patch, the feature is the square root of the count divided by the square root of (256 + 0.16 × total lit pixels in that eye). This loses detail within a patch. A shared 12 × 1,024 weight matrix and tanh yield twelve features per eye, interleaved L1, R1, …, L12, R12. The two eyes use the same filters within an animal. Other fish have their own weights.
4. [Pond](pond.js) delivers the 24 features to the cortex, temporal pathways and workspace. The first six reach the core observation. No target lists, object identities, depth buffers or matched pairs cross that boundary. The jaw tests contact after the decision. The prediction error from the next real observation adjusts the private visual filters through [workspace attention](unified.js).
5. Repeated reasoning uses the same exposure. The [viewer](camera-view.js) unpacks the committed buffers. Frames stay out of saved worlds. Camera seas have separate storage keys.

## Checks and open questions

Run `node vision-check.cjs`, `node unified-check.cjs` and `node frontier-check.cjs`. With Playwright installed, serve this directory on port 8743 and run `node plastic-mind-browser.cjs` to compare every canvas pixel with its committed bit, check the download size and exercise the worker and private saves.

A stereo pair can contain useful depth information. Demonstrating that a fish learns depth requires matched trials with size and distance varied independently. Compare normal pairs, one eye covered and shuffled pairs. Report differences by practice sea in discrimination, steering, bites, survival and time per stroke. Keep the held-out visibility swims and sealed school seas outside training.
