# Colony · Reef observatory

[Open the Reef Observatory](https://ssullivan.github.io/colony/) · [Desktop gallery](https://ssullivan.github.io/colony/unreal/)

One parrotfish explores a seeded 3D reef. Watch its two eyes and the spatial evidence it keeps as it swims. The previous [JavaScript ecology experiments](https://github.com/ssullivan/colony/tree/c4dcdda) remain in Git history. The [Unreal desktop project](unreal/README.md) and [standalone Python package](python/README.md) remain separate from the browser build.

## Run locally

Use Node 22, npm and Python 3. In this directory run `npm ci` followed by `npm start`. Visit [the local reef](http://127.0.0.1:8286/). The static build is in `dist/`. All models and textures are local. A browser with WebGL 2 and WebAssembly SIMD is required. No GPU training or Python inference service runs during a swim.

- Drag to orbit and scroll to zoom. Follow, Side and Overhead restore fixed views.
- Space toggles pause. The step button or period advances one 50 ms stroke and pauses. R restarts the same reef with blank memory. **New reef** advances the seed.
- Enlarge Stereo vision to inspect both camera buffers. The left and right images are independent rectilinear 256 × 256 observations. The cameras are 6 cm apart, 12 cm forward and 2 cm above the body centre, with an 85° field of view. The fish is hidden from both. Each byte is rounded from 60% green and 40% blue, matching [LabMode.cpp](unreal/Source/Colony/LabMode.cpp).
- Top shows a horizontal projection with the original forward axis up. Side projects along the current heading with forward to the right. Amber dots mark estimated surfaces, blue dots mark observed open space, the line traces the last 500 poses, and dark cells are unknown. A projected surface can be above or below the fish. The number counts 3D cells before projection.

## What controls the fish

The latest desktop checkpoint found at integration was `school-1798426065413559500/latest.pt` (161,228 steps, 39,865 updates). The [desktop log](unreal/PROGRESS.md) describes it as experimental. Its visual descriptor did not demonstrate a navigation gain on the desktop panel. The following inference weights are used on every stroke through ONNX Runtime Web's single-threaded WASM backend.

| File | Desktop source | Browser use |
| --- | --- | --- |
| assets/forecast.onnx | school world | Foveated stereo, four-stroke history, two transformer passes and GRU forecasts for nine paths over 24 strokes |
| assets/patch.onnx | school descriptor | Check the visual similarity of up to 24 stereo patch pairs |
| assets/motor.onnx | referenced body run 1798342014917905100 | Convert desired speed and rates into motor commands with feedback |

The browser task has no target sphere. The browser planner in [brain.js](src/brain.js) compares predicted progress and contact with clearance from the current spatial map and a turning cost. It replans after one action. The route generator, scoring and depth stabilisation are hand-designed. The trained model was built for a different goal and its forecasts may be inaccurate here. The target tracker, learned eye movements, curriculum, online training and full desktop navigation stack are omitted. Cameras stay fixed. The descriptor is repurposed to check simultaneous stereo matches instead of refining temporal matches.

[AssemblyScript](src/pilot.ts) compiles to a small WASM module. It matches image patches along scanlines, estimates depth from disparity, and integrates free rays and occupied endpoints into a rolling 12.5 cm voxel grid. Evidence fades with a 100-stroke half-life and expires at 300 strokes. The browser uses simulated body displacement and orientation to align scans. This avoids the visual odometry drift present on desktop. No mesh coordinates, collision shapes, object IDs or rendered depth buffers enter stereo matching or the neural networks.

WebGL draws the scene. The browser adapts [the desktop body equations](unreal/python/body.py), [fish profile](unreal/Source/Colony/Swimmer.cpp) and [reef](unreal/Source/Colony/Reef.cpp). Rock collisions use approximate ellipsoids. Coral branches and plants are visual detail. The contact count does not measure triangle-level coral contact. WebGL readback and rendering can limit the simulation rate, particularly under software rendering. The clock is simulation time.

## Reproduce and check

- `npm test` builds the site and compares all three WASM model outputs with fixed PyTorch references. It also tests known stereo disparity, missing evidence, persistence, expiry and reset.
- With the server running, install the Playwright Chromium binary or set `CHROMIUM` to a local executable. Run `npm run test:browser`. Set `INTERVALS=5` for 250 strokes on the second reef. The test exercises stereo, enlarged feeds, pause, single step, view changes, reset and mobile width. Screenshots are saved in `Local/`.
- To regenerate the inference models, place trusted desktop checkpoints in `Local/school.pt` and `Local/body.pt`. Run `export.py` with Python 3.12, PyTorch 2.14.1, NumPy, Gymnasium and ONNX. It reads tensors with `weights_only=True`. Raw checkpoints and optimizer state stay outside the static build.
- Desktop texture sources are [art/textures.py](unreal/art/textures.py). Run it from this directory with an existing `Local/` and NumPy. Encode the resulting T_Fish, T_Rock and T_Sand PNGs to the corresponding WebP files in assets with libwebp quality 87.

Input SHA-256 values

```
382628ed4a481b169e699073356850f35c16461fb585a5062b7fbcc30151b7b0  school.pt
df53c58edd82b6a391b67190fdbc6ea548b15cb9e97da15f5af3d27522b24ea1  body.pt
```
