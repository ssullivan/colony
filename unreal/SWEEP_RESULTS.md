# Predicting when the paint returns

The [follow-up experiment](SURFACE_INTERCEPTION.md) revisits the two fresh misses and measures how accurately the fish can see paint on the torus and spiky sphere.

The fish hit **all three previously missed moving marks**. One previous hit became a miss, leaving **7/8** moving hits on the original paths. On eight new moving paths the previous model hit all eight and the new one hit six. The new forecast is available for experiments. The default controller is unchanged.

## What changed in the model

The [previous fish](PURSUIT_RESULTS.md) could predict the moving center but sometimes arrived after the paint had turned away. When the mark disappears behind the sphere, a small error in rotation speed accumulates for several seconds. On the three missed passes, the observed arcs suggested rotation about 6–8% slower than the recorded motion.

The previous network produced 29 independent estimates of how directly the paint would face the fish. [Sweep](python/autonomous/timing.py) learns three quantities from a short history of visible paint offsets and detection flags. They describe the angle at the latest sighting, the rotation rate and the strength of the prediction. A cosine turns these into a consistent set of 29 future alignments. An alignment of +1 means the mark faces the starting side of the tank, zero means it is side-on and −1 means it faces away.

That conversion assumes steady rotation. The model still has to infer the timing from the camera. It receives no true period, phase, target path, shape identifier or teacher commands. Before any reliable sighting it uses the earlier model's empty-history forecast. The existing World, recurrent actor, pursuit network, steering and speed weights stay fixed. The speed network reads the new curve to decide whether to slow down or accelerate. Vision, body-motion estimation and motor limits still run in code.

## Revisiting the misses

The [old](Local/pursuit-pairs-3/report.json) and [new](Local/sweep-dev-3/report.json) swims used the same initial conditions, water and paths. Only the first physical contact counts. The paint ends 25.71° from its center.

| Moving case | Previous error | New error | Arrival change |
|---|---:|---:|---:|
| Vertical, 495198348 | 28.64° | **17.06°** | 0.20 s earlier |
| Vertical, 508986796 | 37.87° | **24.34°** | 0.20 s earlier |
| Horizontal, 1245183947 | 25.88° | **10.47°** | 0.25 s earlier |
| Horizontal, 1343767018 | 14.15° | **27.10°** | 0.40 s earlier |

The last row is the lost hit. Across all eight moving cases, mean angular error fell from 20.85° to 14.41°. Both models hit three of four fixed marks, with a different miss. We used these cases for development, so their scores are optimistic estimates of performance elsewhere.

## Independent comparison

We froze [the candidate](python/runs/sweep-clock-3/timing.pt) and [the previous model](python/runs/intercept-clock-2/timing.pt) before running [12 new paired cases](Local/sweep-pairs-1/pursuit.json). Each pair had identical target and water settings. The order alternated and each fish began with empty memory. All 24 swims reached the surface. There were no overrides or teacher calls.

| New cases | Previous hits | Candidate hits |
|---|---:|---:|
| Moving, six-second rotation | 4/4 | 2/4 |
| Moving, varied periods | 4/4 | 4/4 |
| Fixed center | 3/4 | 4/4 |
| **Total** | **11/12** | **10/12** |

The two new moving misses had different causes. On 67245091 the mark was only 0.5° from facing forward, but the fish touched too far to the side. On 1700481981 it arrived about 0.34 seconds early. Their errors were 27.62° and 26.83°. Better timing alone cannot correct every miss.

## Torus and spiky sphere

The [shape trial](python/autonomous/shape_trial.py) reuses the eight original moving paths. Both models swam each of the 16 targets without shape-specific training. A torus has a painted sector around its open center. The spiky sphere has a 42.5 cm base radius and six rows of spikes rising up to 8.5 cm. The [worker](Source/Colony/Beacon.cpp) uses the rendered triangles for collisions. The [scorer](python/spiky.py) independently checks first contact on the spike slopes and tips. A pass through the torus hole earns no credit.

| Shape | Previous hits | New hits | New contacts | New timeouts | New swims without a detected mark |
|---|---:|---:|---:|---:|---:|
| Torus | 2/8 | 2/8 | 5/8 | 3 | 7 |
| Spiky sphere | 1/8 | 3/8 | 7/8 | 1 | 0 |

The [previous](Local/shape-transfer-1/shapes.json) and [new](Local/shape-transfer-2/shapes.json) fish each accepted only two paint measurements across all eight torus swims. Both torus hits occurred without a single detection. They do not establish anticipation. The spiky sphere produced 333 accepted measurements for the candidate, but its silhouette can distort estimates of range and mark direction. All three original problem paths still missed on the spiky version. Of those three torus cases only 495198348 hit.

## Six training runs in this round

Two exploratory [speed refinements](python/autonomous/refine_drive.py) used 400 updates of 112 simulated finishes each. The first changed cruising speed too much. The second rehearsed earlier decisions as well and scored [4/8 on moving targets](Local/approach-dev-2/pursuit.json). Neither change to speed weights was retained.

Four [forecast runs](python/autonomous/train_sweep.py) used 3,500 updates of 384 synthetic histories each, starting with the same frozen speed network. Their training distributions varied how much the painted arc appeared to shrink or expand in the image. The last run was a diagnostic after the fresh comparison. It never controlled a live swim.

| Run | Training distribution | Original moving hits | Original hidden error | New hidden error |
|---|---|---:|---:|---:|
| Previous | Direct predictions | 5/8 | 0.177 | 0.107 |
| 3 | [Ideal horizontal arcs](python/runs/sweep-clock-1/report.json) | 5/8 | 0.142 | 0.085 |
| 4 | [Mixed widths and tilt](python/runs/sweep-clock-2/report.json) | 7/8 | 0.085 | 0.086 |
| 5 | [Narrower moving arcs](python/runs/sweep-clock-3/report.json) | 7/8 | 0.063 | 0.105 |
| 6 | [Broader width variation](python/runs/sweep-clock-4/report.json) | Untried | 0.100 | 0.079 |

Each error column uses identical recorded inputs from the **previous** fish for all models. It measures mean absolute error in alignment one second ahead, when the mark is hidden after at least four detections in memory. The 739 original and 727 fresh observations are correlated frames from eight moving swims each. These comparisons isolate forecast quality. Only live swims can measure changes in first contact. On its own fresh trajectories, the candidate recorded 0.115 error over 678 eligible frames.

Run 5 recovered all three original misses. Run 4 recovered two. Run 6 improved the average forecast on the newer recordings but made it worse on each of the three priority cases. The comparison does not establish a general winner. The six runs bring this interception series to **11 training runs**, including three earlier pursuit runs and two earlier rotation forecasts. Replays and live evaluation swims are separate.

## Speed and verification

The rotation predictor uses 19,939 learned parameters, down from 42,205. Re-indexing the history and constructing a curve add operations. On the fresh paired swims the actor took 3.31 ms at the 95th percentile versus 2.92 ms previously. End-to-end control took 30.91 ms versus 29.08 ms. One decision per model exceeded 50 ms. None exceeded the 85 ms worker budget.

The candidate's 95th percentile on the torus was 40.69 ms and on the spiky sphere 37.76 ms. Two of 4,344 shape decisions exceeded 85 ms, one on each shape. The slowest took 125.30 ms. Other local work ran concurrently, so these are observed latencies under load. The live measurements precede the optimization that skips the forecast network on an empty history.

Replaying saved images and body readings reproduced the forecasts and commands for all 15,001 decisions across the candidate's original repeat, both arms of the independent comparison and both shape trials. The candidate replays include the shortcut for an empty history.

See [training and replay instructions](python/autonomous/EXPERIMENTS.md#learn-when-the-paint-will-return) and [focused tests](python/test_sweep.py). Checkpoints, camera frames and worker logs are local artifacts excluded from Git.

To reproduce the table of hidden errors from the saved recordings, run the [same-input comparison](python/autonomous/compare_sweeps.py) from the `python` directory with PowerShell.

~~~powershell
$py = '..\.venv\Scripts\python.exe'
$models = 1..4 | ForEach-Object { "runs/sweep-clock-$_/timing.pt" }
& $py -m autonomous.compare_sweeps runs/phase2-1/corrected.pt runs/visual-turn-1/steering.pt ../Local/pursuit-pairs-3 $models
& $py -m autonomous.compare_sweeps runs/phase2-1/corrected.pt runs/visual-turn-1/steering.pt ../Local/sweep-pairs-1 $models --arm prior
~~~
