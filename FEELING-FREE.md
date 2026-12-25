# Feeling Free · v81

[Try the touch test](https://ssullivan.github.io/colony/#feeling-free) · [Recordings](release-v81.json.gz) · [Matched strokes](release-study.json) · [Memory tests](release-memory.json) · [Free swims](release-live.json)

A fish resting against a reef can brush it for many strokes. Can it tell from the pressure on its skin which move would release it? In twelve new seas the touch model reduced repeated reef contact by about a quarter. Learning during life made its predictions more accurate, especially during an ongoing encounter. The trained model alone achieved a similar reduction in contact.

## What we found in the older swims

We repeated the [Before Impact](BEFORE-IMPACT.md) swims with observers. The grazer contact, pain and survival totals matched every original test seed. Among 14,071 contacts with ledges or relief, **11,016 occurred on consecutive strokes by the same swimmer**. Only 480 contacts came during a changed v80 command or within four strokes of one. A five-stroke approach forecast has limited reach here. These counts alone cannot explain the overall difference between two freely diverging seas.

| State at the time of a repeat | Count |
|---|---:|
| Breathing, ascent or elevated distress | 4,208 |
| Rest or sleep | 4,131 |
| Eligible to choose a stroke from touch | 1,551 |
| Another maneuver in progress | 694 |
| Feeding, carrying or handling an object | 192 |
| Danger | 130 |
| Withdrawal or warning | 110 |

[The observer](release-record.cjs) uses the first matching category in [the controller](release-touch.js). The breathing category includes breath above 0.22 or distress above 0.30. It is a conservative exclusion. These are contacts recorded by collision resolution. Resting against rock can be harmless and an intentional brush can let a grazer eat.

## What the swimmer learns

The optional Combined mode retains Field School and Before Impact. An available grazer with a signal of at least 6/64 at any skin site compares eight possible commands for **one stroke**. A change by the five-stroke planner, a threat, a breathing or pain reflex, an active meal and other competing tasks take priority. The brain can reconsider on the next stroke.

The 39 readings are 14 localized touch signals, 14 receptor adaptation levels in the same order, three filtered water-slip signals, three estimates of visual motion scaled by 4, 2 and 2, pitch, roll, yaw rate times three, felt depth pressure and pressure change. The skin has a snout and tail sensor, then left, right, back and belly sensors at the head, trunk and rear. Adaptation is the receptor's own fading response to recent stimulation. Neither a map nor an obstacle identity enters this model.

Five motor signals complete the 44 inputs. The network considers the existing command, coasting, reversing, driving forward, turning either way, rising and diving. Coasting removes thrust and fin lift and requests neutral pitch. The fish retains momentum. All choices retain the original bank command. The [exact commands](release-touch.js) share one 48-unit and one 24-unit hidden layer with SiLU activations.

A separate copy of the swimmer took each proposed stroke through the normal movement code. The training targets are a fresh pressure pulse anywhere on the skin during movement and a painful impact. A pulse can come from a boundary, including the water surface. A pain target requires a strike above the body's force threshold. A third recorded flag for ledge or relief contact is reserved for evaluation. The live fish has access only to its current sensations, internal state and the model's predictions.

We held 12 seas for training and 12 for testing, using v80's `shoal-turn-train-0` through `shoal-turn-train-11` and corresponding `shoal-turn-test-` seeds. There were 8,153 eligible training strokes. We trained two networks with the same initialization and minibatch order, using PyTorch on CPU, seed 8101, AdamW at 0.003, 26 epochs and batches of 96 groups of eight commands. Each input uses its training mean and standard deviation with a scale floor of 0.05. Both models minimize binary cross entropy on the two targets. The pooled model replaces the 14 touch readings with their mean and separately pools the 14 adaptation readings. This preserves overall stimulation while removing location.

Each fish starts with the same school weights. A private 25-number readout adjusts only the pressure logit. Its features are the 24 hidden values plus a constant, normalized together to unit length. After movement each offset retains 99.5% of its value and adds 0.7 times the prediction error times its feature, clipped to ±0.55. Only the actual new pressure pulse teaches. The fish never gets the result of an alternative move. Freezing suspends updates and clearing memory removes the offsets.

The decision rule is hand-written. It minimizes predicted pressure probability plus three times pain probability, with a 0.18 penalty for changing the command. The weights learned to predict consequences. The cost of each consequence and the eight alternatives remain design choices.

## Same starting state, different commands

The 559 test fish contributed 7,865 recorded moments. Each forecast was scored before updating from the original swimmer's executed command. These are one-stroke comparisons on a common history. The following stroke still starts from the recording even if a different command would have been better.

| Choice | New pressure pulses | Painful strikes | Reef contacts |
|---|---:|---:|---:|
| Original command | 3,193 | 82 | 1,613 |
| Always coast | 3,692 | 7 | 2,033 |
| Always reverse | 2,760 | 139 | 1,123 |
| Pooled training | 1,102 | 21 | 947 |
| Localized training | 687 | 11 | 492 |
| Localized training with private lessons | 616 | 11 | 423 |
| Coast whenever the personal model intervenes | 3,108 | 10 | 1,559 |
| Reverse each chosen direction | 3,503 | 268 | 1,856 |
| Perfect knowledge of each outcome | 302 | 3 | 242 |

The direction control swaps forward with reverse, left with right and rise with dive. The perfect-information control minimizes the same cost using observed outcomes. All arms can encounter pressure outside the reef. The website deliberately shows four decisions improved by private lessons and one made worse. The percentages describe fresh pressure, separate from the chance of pain.

Across all 62,920 commands the mean per-sea squared pressure error was 0.13660 for pooled training, 0.09101 for localized training and 0.08370 with personal updates. Personal lessons changed 258 choices. Compared with the fixed localized model they reduced pressure by 0.98 percentage points per sea (95% interval 0.26 to 1.70). The location signal gave no clear improvement in the much rarer pain forecast.

### Is it learning something about itself?

In 2,963 comparisons we could give the swimmer another fish's readout from the same sea. The donor had completed exactly as many lessons, all strictly earlier. Its current sensations and the recipient's body were never swapped. The recipient's own readout reduced pressure prediction error by 0.00681 (0.00343 to 0.01019) versus the donor. This comparison can reflect the current encounter as well as the body.

We explored that distinction by resetting the private readout after a gap of at least 20 strokes between eligible touches. On 6,871 closely spaced decisions the personal model beat the fixed model by 0.00842 in squared error (0.00470 to 0.01215). Retaining older lessons before a gap added no clear advantage over the reset version. On the 435 first decisions after a gap, the personal minus fixed error was −0.00014 (−0.00252 to +0.00225). The other 559 decisions were first lessons. The strongest evidence here is for short-term adjustment.

## New seas with the swimmer in control

We ran 48 worlds for 600 strokes each, crossing four policies with `slipstream-live-0` through `slipstream-live-11`. Each world has five connected basins, 93 founding grazers, 15 hunters, a working food web, currents and changing visibility. The original condition runs v80. The coasting control uses the fixed model to decide when to intervene and always coasts on a change. Policies diverge after the first change, so each encounters its own opportunities.

| Policy | Contacts per 1,000 strokes | Repeats per 1,000 | Painful strokes per 1,000 | Algae bites | Founders alive out of 1,116 |
|---|---:|---:|---:|---:|---:|
| Before Impact | 23.18 | 17.86 | 6.00 | 233 | 828 |
| Coast on intervention | 22.73 | 17.33 | 5.67 | 222 | 842 |
| Fixed touch model | 19.27 | 13.50 | 5.86 | 233 | 838 |
| Personal learning | 19.30 | 13.57 | 5.77 | 239 | 837 |

Rates count all grazer strokes including offspring and rest, then average the 12 seas equally. Bites and survival are totals. Repeat rates fell in 11 of 12 paired seas versus v80. The personal model reduced repeats by 4.29 per 1,000 strokes (2.23 to 6.35) versus v80 and 3.75 (1.44 to 6.06) versus coasting. The difference from the fixed model was +0.07 (−1.10 to +1.25). The overall change in painful strokes versus v80 was −0.24 (−0.94 to +0.47). Surviving founders changed by +0.75 per sea (−1.19 to +2.69). Survival and overall pain benefits remain uncertain.

On the 6,412 decisions made by the personal model, its own forecast had lower pressure error in all 12 seas than the fixed readout scored on those same commands. The paired difference was −0.01578 (−0.02706 to −0.00451). Better forecasts did not yield a measurable additional reduction in repeat contacts over the fixed model. Both models remain optional.

All intervals use 12 paired seed differences and a t multiplier of 2.201. Repeated observations within a sea are related. The memory comparisons are exploratory.

## Reproduction

The [archive](release-v81.json.gz) contains training and test arrays. Each sea has an audit and ordered events with fish ID, tick, observations `x`, commands `cmd` and outcomes `y` in pressure, pain, reef order. Inputs and commands are rounded to five decimal places. See the [PyTorch example](python/README.md).

```sh
node release-check.cjs
node release-study.cjs
node release-memory.cjs
node release-live.cjs
python python/check_release.py
```

To replace the recordings and retrain, run from Colony's root with Node and CPU PyTorch available.

```sh
export dir=$(mktemp -d)
seq 0 23 | xargs -P4 -n1 sh -c 'node release-record.cjs "$dir" "$1"' worker
python python/train_release.py "$dir"
node release-study.cjs "$dir"
node release-memory.cjs --write
node release-examples.cjs
seq 0 47 | xargs -P4 -n1 sh -c 'node release-live.cjs --one "$1" > "$dir/$1.json"' worker
node release-live.cjs "$dir"
```

To retrain from the published archive alone, use `python python/train_release.py`.
