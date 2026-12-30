# Predictive visual attention and shape-aware stereo

## What changed

The new checkpoint uses the same synchronized grayscale eyes, measured gaze, odometry, motor adaptation and 36-trajectory planner as the previous stereo interceptor. The added logic runs in the controller. It receives no simulator shape, target position, phase or contact label. The task still specifies whether to pursue or time a first touch.

1. In predictive mode, the motion estimator projects its four hypotheses into the two rectified eyes using current body position, rotation, camera offsets and eye angles. Each candidate stereo pair is ranked using its distance from the projected locations weighted by trajectory probability. Uncertainty and elapsed time broaden the search and reduce the bonus. All eligible global candidates remain available. A pair below the raw confidence threshold cannot win through attention alone.
2. Only measured pairs update the motion estimator and apparent radius. A prediction may guide gaze briefly during an interruption. The forward gaze correction accounts for body velocity and gyro rotation over 100 ms. It is capped at two degrees per axis and respects path selection, inspection and escape. It expires after 350 ms without a measurement. The existing steering fallback remains at 700 ms.
3. Shape mode includes both changes above. It also penalizes inconsistent size and shape estimates between eyes. When the two eyes favor a ring, the matcher masks the central hole, requires contrast in at least two sectors and checks support on the opposite rim at each candidate shift. Unreliable disparity falls back to the existing depth prior. A disk retains the standard matcher. The attention score never feeds back as measurement confidence.
4. The paired evaluator now initializes each arm's own saved interceptor, with the same objective. Earlier comparisons against a fish with no stereo detector still use the original path for that arm. Trial manifests record the modes, checkpoint hashes, code and worker. Replay honors the recorded baseline mode.

This is a bounded attention mechanism inspired by [the dragonfly research](DRAGONFLY_RESEARCH.md). The four movement hypotheses share one target identity. The implementation does not add a second identity track. The comparison measures the combined changes and resumed learning, so it cannot isolate the contribution of each feature.

## Training and validation

Starting checkpoint school-1798483780896427400 at step 168,776. The experiment resumed 900 moving steps, 430 minimum-size pulse steps and 430 medium-size pulse steps. The final school-1798485901454086700 checkpoint has 170,536 samples and 43,971 optimizer updates. The visual detector and timing network were kept fixed during these swims. The world model continued learning with its optimizer state. All three stages wrote separate checkpoints with finite updated world weights.

The full suite passed 217 tests. New cases cover pose compensation, fading attention, gaze limits, weak observations and a moving textured background through the center of a synthetic ring. While training, a synthetic stress test of four-path projection plus ranking all nine possible pairs took 0.66 ms median and 1.19 ms p95, exceeding the proposed 1 ms p95 stage goal. This is separate from the measured full-loop control time below.

## Matched Unreal trials

Six new seeds were tested with both shapes under the same conditions, alternating the order of the two fish. Zigzag, loop and decelerating targets each used two reefs. Those reefs also received minimum-size, medium-size or slower medium-size pulse tasks respectively. Each fish ran 24 swims. The moving criterion is arrival within 60 cm of center. Timed success requires the first physical contact to be within 0.001 cm of the requested radius. A torus center arrival can occur without rim contact.

| Outcome | Previous interceptor | New interceptor |
|---|---:|---:|
| Moving sphere arrivals | 3/6 | 2/6 |
| Moving torus arrivals | 2/6 | 2/6 |
| Pulsing sphere first touches | 4/6 | 4/6 |
| Pulsing torus first touches | 2/6 | 4/6 |
| Exact first touches at requested size | 0/12 | 0/12 |
| Reef passages | 24/24 | 24/24 |
| Swims with obstacle contact | 0/24 | 2/24 |
| Control p95 | 55.64 ms | 55.92 ms |
| Commands over 80 ms | 23/4741 | 22/4877 |

Both fish reached all four zigzag targets and missed all four decelerating targets. The previous fish also caught one looping sphere. Neither fish touched a slow medium pulse. The new fish gained one minimum and one medium torus touch. The latter swim involved two obstacle contacts on seed 1810151306. The remaining obstacle contact occurred during a decelerating sphere miss on seed 1810302612. The net gain in obstacle-free torus touches was one.

| Mean absolute first-touch error | Previous | New |
|---|---:|---:|
| Same four sphere touches | 629 ms | 388 ms |
| Same two torus touches | 258 ms | 358 ms |
| All torus touches, two vs four | 258 ms | 342 ms |

Errors are relative to the nearest requested phase. Untouched targets have no measured timing error and are counted separately as misses. The small number of touches limits generalization. On matched torus trials, the fish managed to get closer to the desired time on one and further away on the other.

The p95 controller budget was met on every shape and task group. It measures observation processing through command issue, excluding simulator exchange. One escape extended a decelerating trial to 263 ticks. The offline scorer had extrapolated the ramp beyond its 10.75-second duration. The scorer now checks the constant terminal angular velocity used by Unreal and the original recording was rescored with the collision and miss retained.

**Decision.** Keep the new checkpoint as a candidate. Compare predictive ranking alone against ranking with rim matching on fixed weights, with particular attention to clearance on the two collision seeds. The new system reached more torus rims but did not improve moving arrivals or strict timed success.

## Reproduce from D:\Colony

The first command rebuilds the native CPU kernels. Training prints new timestamped folders. Substitute those paths as each stage completes. Use a fresh output folder when changing settings. The trial runner resumes completed blocks only with the same command.

~~~powershell
.\build-control.cmd
$env:COLONY_FAST=$null
$env:COLONY_EYE_TEST='Local/optics2'
$env:OMP_NUM_THREADS='1'
$python='.venv\Scripts\python.exe'
& $python -m unittest discover -s python -p 'test_*.py'
$base='python/runs/school-1798483780896427400/latest.pt'
$common=@('--multi-reef','--tracker','current','--fish','1','--first-slot','7','--headless')
& $python -u python/school.py --resume $base @common --frames 900 --experiment-seed 2551 --objective pursuit --attention-mode shape
$moving='python/runs/school-1798485561660012700/latest.pt'
& $python -u python/school.py --resume $moving @common --frames 430 --experiment-seed 2552 --objective timed-touch --size minimum
$minimum='python/runs/school-1798485787090716900/latest.pt'
& $python -u python/school.py --resume $minimum @common --frames 430 --experiment-seed 2553 --objective timed-touch --size medium
$new='python/runs/school-1798485901454086700/latest.pt'
& $python -u python/trial_dragonfly.py Local/dragon-repeat $new $base --first 1810000000
~~~

Use --attention-mode predictive to train with predictive ranking and gaze alone or legacy to reproduce the original perception approach. Without an override, school resumes the stored mode. The local results and pointers to the Unreal recordings are in Local/dragon-test. Model files and recordings are local artifacts.
