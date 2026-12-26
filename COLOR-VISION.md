# Evolving color vision

[Open the live lab](color.html) or add `?cones=1#eyes` to the local pond URL. For the open ocean use `index.html?ocean=1&cones=1#eyes`. Leave off `cones=1` for the eight-bit grayscale cameras. These two settings write to separate storage keys. A preview shows what the camera would see before the first committed stroke is available.

## Reading the two images

Select an eye’s dropdown to see the binary plane for one receptor. White pixels reached that receptor’s light threshold. All planes in one eye share the same focus, while left and right keep their independent focus controls. The combined view uses **false color**. Each active plane contributes a tint based on the receptor’s peak. This is one way to display the signals for humans. The fish learns how to interpret them.

**Save planes** writes JSON with `format` set to `cones-256-v1`. The `cones` array contains left then right gene lists. Each gene holds a peak wavelength, tuning width and low-light gain. The `left` and `right` fields are Base64 strings. After decoding, consecutive 8,192-byte planes follow the receptor order. Each plane contains 256 rows of 32 bytes, top to bottom, highest bit first. The original one-bit training files use a different format.

## From the water to a decision

- **Heredity.** Each eye starts with one to four receptors. Each receptor has a peak from 420 to 660 model nanometers, a tuning width and a low-light gain. Mutations can alter tuning, duplicate a receptor or remove one. A child inherits starting genes with mutations and starts with private learning state.
- **Light.** The rasterizer draws geometry once per eye and retains a surface tint only at visible pixels. Three RGB anchors approximate the available spectrum. A Gaussian tuning curve sets a receptor’s response to the anchors. Its transmission declines with distance through water and approximate depth. The long-wave anchor attenuates fastest. This optical model is a simulation choice. It does not resolve real spectra, ultraviolet sensitivity or illumination variations along every light path.
- **Learning.** Each plane uses the same 8 × 8 pooling as the historical one-bit baseline. Twelve spatial projections per eye cycle over the available planes. For a three-receptor eye, outputs 1, 4, 7 and 10 read the first plane. Both eyes contribute to training the same private visual weights from the next observation’s prediction error. The brain receives the resulting 24 features. No color name, wavelength, food label or payoff is supplied by the image encoder.
- **Cost.** Each extra receptor per eye costs 0.00045 energy per stroke. Each receptor costs an additional 0.00012 times its squared low-light gain. These are experimental coefficients. More channels also cost real time because blur and thresholding run separately for each plane. The existing chemical, acoustic and light communication system remains separate.

## Checks and limits

Run `node color-check.cjs` for inherited variation, energy balance, a hidden-payoff control, light absorption, channel isolation and visual learning. Run `COLONY_CONES=1 node unified-check.cjs` and `COLONY_CONES=1 node frontier-check.cjs` for the combined brain and ocean. The original monochrome `node vision-check.cjs` and `node brain-record.cjs --check` remain useful controls.

In the first basin of the practice seed `prism-01`, five of eight visual encoders changed during 16 strokes. That establishes that learning can take place. Testing whether color helps would require matched seas with one versus several receptors, equalized luminance and randomized color associations. Evaluate useful choices, survival and reproduction separately from weight changes.

## Food shape trial

[Watch a pond with ten food shapes](color-shapes.html) or open `index.html?ocean=1&cones=1&shapes=1#eyes` for the ocean. This experiment has its own save. The `shapes=1` setting also works on its own with the original monochrome eyes.

The trial combines Claude’s food meshes with the shared pond and ocean initialization. Each ordinary particle keeps its own shape, scale and pose. The sensor uses the shape’s actual triangle colors. In the observer’s aquarium, zoom in past 1.35× to see the meshes. Junk stays disabled. The four reserved foods and two reserved junk shapes stay outside the spawning lists. Look and payoff remain independent. A fixed hue per shape is a possible shortcut in the color trial. Evaluate shape recognition separately with matched brightness and shuffled palettes.

Run `COLONY_CONES=1 node food-look-check.cjs` to check the ten images, energy, eligibility and hidden payoff. With Playwright installed, `node cones-browser.cjs` checks exported planes against rendered pixels and opens both habitats.
