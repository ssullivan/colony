# The Listening Brain · v91

Open `index.html` and choose **Try a lesson**. The **#listening** view has two experiments in one panel. At the top, a fresh copy learns to respond to shell marks. Below, choose a caller to probe the weights of the live grazer. The live values can all be zero when a sea is young. The lesson never writes to that sea.

The question is whether a signal can give meaning to a persistent mark. The reader can learn that association. We have yet to show a fish deliberately leaving a mark for someone else.

## A call can set a swimming goal

[Communication](communication.js) sits between pulse reception, private social weights and the existing motor controller. The inherited transmitter still produces the calls. Combined grazers with selective forecasts and Combined steering get the receiver. Shell perception also requires nest building. Choose **Under kelp** in a new pond to see shelves in the sea.

A grazer gets the strongest received pulse, its band and a rounded body-relative direction. A meal or danger during the next 24 awake strokes trains a signed association. Silence without an outcome supplies no label. Sleep or interrupted learning cancels the pending call. The learning rate and forgetting half-life come from that grazer’s social genes.

- Six weights encode three sound and three light bands.
- Four of 128 sparse weights respond to each caller and band combination. The middle two responses are averaged to reduce interference. If the result is weak, the fish falls back to the band's value.
- Two further weights encode a row and a triangle. The same learning rule accepts direct experience or the learned value of a simultaneous call. Direct outcomes take precedence.

The 136 weights belong to one fish and survive saving. A newborn has no learned associations. No conversation history or map of shell locations enters the reader. A response stronger than 0.12 can take control of the next swimming goal. Positive responses approach and negative ones flee. These motor meanings and the shape detectors are designed into the controller. The mapping from an observed cue to a response is learned.

An approach can continue through ten strokes between calls. Horizontal escape can persist for 48 strokes, corrected for the fish's own yaw. A visible shell mark guides only the current stroke. Breathing, danger, withdrawal and collision responses retain priority. This is still a limited vocabulary. Chemical trails, syntax, intentional production and learned writing remain open questions.

## Shell experiment

The [carrier](shell-reading.js) follows a script. Its mouth picks up three actual shells, drops them on a shelf and leaves. A grazer uses the [existing shell scan](nests.js) with kelp occlusion, range limits and rounded positions. The detector considers three currently visible shell percepts. It ignores pebbles, carried pieces and remembered hidden pieces. Widely spaced, overlapping or ambiguous arrangements may produce no mark. Normalized triangle area distinguishes a row from a triangle under rotation. The fish cannot know whether another shell lies out of sight.

1. Two voices produce the same sound or light. In four rounds one voice precedes a meal and the other an approaching threat. The experiment supplies the corresponding sensory outcomes.
2. The reader sees each mark with one familiar voice. No meal or hazard occurs while either mark is being paired.
3. With hearing muted, it sees the arrangements again. Score its first steering command. Repeat the test with the two meanings swapped.

The stationary assay uses the real reception, learning, visibility and goal selection code. It clamps the body and omits competing motor drives. The [check](communication-check.cjs) separately verifies the full pond decision path with direct feedback, including occlusion, restored weights and safety overrides.

| Intervention | Correct first turn | Opposite turn | No goal |
| --- | ---: | ---: | ---: |
| Paired marks | 1,240 | 0 | 248 |
| Never paired | 0 | 0 | 1,488 |
| Erase only mark weights | 0 | 0 | 1,488 |
| Lift one shell | 0 | 0 | 1,488 |

These are repeated probes on 93 grazer bodies from one development sea, two mappings, four rotations and two marks. No goal counts as an abstention. A fish can forget or give a cue too little weight to act. An artificial row and triangle are a starting alphabet. The test measures recognition and transfer of learned value. It does not establish a shared written language.

## Checks with the school's talking rooms

[Recorded scores](communication-results.json) come from an isolated copy of the school’s tank and talking rooms, using four additional development seeds, `astra-dev-51` through `astra-dev-54`. There are 48 graded calls in each room per seed per condition. Each treatment starts from the same guided lessons. The off control disables the new receiver during the test and keeps earlier social steering. Scores are twice the fraction answered correctly minus one. These development checks are separate from school grades and sealed seas.

| Room | Receiver off | Receiver active |
| --- | ---: | ---: |
| Learn a word, flat | −0.781 | +0.760 |
| Learn a word, 3D | −0.833 | +0.760 |
| A stranger's accent, flat | −0.792 | +0.646 |
| A stranger's accent, 3D | −0.917 | +0.594 |

Two earlier development seeds, 1 and 2, also tested the accent room with the following interventions at test entry. Going by band alone scored 0.000 flat and −0.0625 in 3D. Feeding learned values into the old steering nudge scored −0.8125 and −0.833. Muting reception scored −0.667 and −0.771. The learned control can generalize to new calls in this setup, but the test supplies the speakers and consistent consequences. Whether living fish spontaneously develop useful conventions is still unknown.

## Recent hunting outcomes

In the [hunter comparison](hunter-baseline.cjs), the tactic target for a burst is now the payoff minus the hunter’s previous estimate of recent burst returns, clipped to ±1. A private bias weight moves halfway toward the observed return after scoring. Waiting and aim correction keep their original training signals. The [v90 study](HUNTING.md) still replays its original rule. Choose **Against zero** in the hunting panel to inspect it.

| Practice misses | Original contacts | Recent baseline contacts |
| --- | ---: | ---: |
| 0 | 392 | 392 |
| 1 | 436 | 436 |
| 3 | 448 | 444 |
| 6 | 412 | 436 |
| 12 | 440 | 444 |

Each condition uses the same 2,160 crossing probes. The baseline reduced the drop after six misses. It did worse on some other practice lengths. These results do not establish a survival advantage.

## Reproduction

Run `node communication-check.cjs`, `node hunter-baseline.cjs` and, with Playwright and Chromium available, `node communication-browser.cjs`. The optional room runner needs a trusted local copy of the school with its December 25 talking rooms. It copies only `tank.js` and `talk.js` into a temporary directory and resolves their Colony imports against this checkout. It never reads the school seed list or writes school results.

```sh
node communication-study.cjs /path/to/fish-exam accent 52 learn
node communication-study.cjs /path/to/fish-exam accent 52 off
```

The room arguments are `word`, `word3`, `accent` and `accent3`. The other test interventions are `band`, `nudge` and `deaf`.
