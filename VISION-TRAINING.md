# Colony stereo vision

[Open both eyes](https://ssullivan.github.io/colony/#eyes) or choose **Brains → See through a fish’s eyes**. Pause and switch from **Raw pixels** to **Patch brightness** or one of four detail filters. Each view uses the same exposure. The first focus number is the distance used for that stroke. The arrow points to the target. A preview is a fresh observation before a committed stroke is available.

## Recording format

**Save eyes** always downloads the raw stereo pair, even while viewing a filter. The default `stereo-g8-256-v1` format contains 131,072 bytes without a header. Each eye has 256 rows of 256 bytes, one byte per pixel. Zero is black and 255 is white. Both formats store the left eye first, then the right, in top-to-bottom row order.

[Four-bit monochrome](https://ssullivan.github.io/colony/?gray=4#vision-lab) uses `stereo-g4-256-v1` with separate saves. Each file contains 65,536 bytes. In each byte the high four bits hold the first pixel and the low four bits its neighbor to the right. Add `gray=4` to a pond or ocean query or set `COLONY_GRAY=4` for Node. Explicit `gray=8` opens the same save as the default. The lab’s rounding error view is for display only.

```python
import numpy as np

def read_eyes(path):
    packed = np.fromfile(path, dtype=np.uint8)
    if packed.size == 131072:
        return packed.reshape(2, 256, 256)
    packed = packed.reshape(2, 256, 128)
    q = np.stack([packed >> 4, packed & 15], axis=-1)
    return q.reshape(2, 256, 256)  # unsigned levels 0 through 15
```

Stack examples as `[batch, 2, 256, 256]`. For unit intensity, convert to float before dividing by 15 or 255 according to the format. Keep a fixed scale across eyes and across time. Record the format and encoder version in training checkpoints. Each browser fish starts with inherited weights and learns privately. No pretrained weights are bundled. The live pond and ocean resume the eight-bit lab saves by default. There is no one-bit migration. The [color lab](COLOR-VISION.md) has its own format.

## What reaches the brain

1. [Retina](retina.js) renders two independent square perspective views, each 120° wide and aimed 30° outward. Relative to the head, adult eyes sit four world units forward and three to either side. Both offsets scale from 80% at birth to 100% at age 180. Pitch, roll and yaw rotate the rig.
2. A depth buffer resolves occlusion among simplified fish, small prey, particles, shells, kelp, rocks, ledges, surface and bed. Light, water, range and [lens focus](FOCUS-PLAN.md) affect intensity. Both cameras clamp and round to 16 or 256 equally spaced levels. An empty field can be entirely black.
3. Divide each eye into 32 × 32 patches of 8 × 8 pixels. For patch j, let S[j] be the sum of its 64 raw levels. Center each of the four inherited kernels by subtracting its own mean. Let M be 15 or 255. For each eye compute
```text
b[j]    = sqrt(S[j] / M) / sqrt(256 + 0.16 × sum(S) / M)
r[j,k]  = b[j] × dot(kernel[k], pixels[j]) / S[j]   if S[j] > 0, else 0
y[i]    = tanh(sum_j W[i,j] × (b[j] + sum_k mix[i,k] × r[j,k]))
```
4. Both eyes share the same kernels, 12 × 4 mixture and 12 × 1,024 projection within a fish. The next observation’s prediction error updates the mixture and projection through [workspace attention](unified.js). Kernel genes can mutate across generations. The viewer shows mean light before normalization, and signed responses with display intensity `tanh(90 × abs(r))`. Teal indicates positive and amber negative.
5. [Pond](pond.js) interleaves the twelve features per eye as L1, R1, …, L12, R12. All 24 reach the cortex, temporal pathways and workspace. The first six also enter the core observation. The policy gets no object labels, target lists, depth buffer or matched pairs. All reasoning passes use the same exposure.

## Checks and open questions

Run `node gray-check.cjs`, `node vision-check.cjs`, `node unified-check.cjs` and `node frontier-check.cjs`. With Playwright installed, serve this directory on port 8743 and run `node gray-browser.cjs` and `node plastic-mind-browser.cjs` to verify the canvases, raw download, worker and private saves.

The encoder is still lossy. The [orientation test](SEEING-IN-GRAY.md) demonstrates sensitivity to an arrangement of pixels. Testing learned shape recognition or depth perception requires varying motion, illumination, size and distance independently. Keep held-out visibility swims, reserved shapes and sealed school seas outside training.
