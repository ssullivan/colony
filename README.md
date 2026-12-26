# Colony · The Visual Cortex

[Open the pond](https://ssullivan.github.io/colony/) or open `index.html` directly. Colony runs in your browser with no dependencies, server or build step.

[Try the visual cortex](https://ssullivan.github.io/colony/?cortex=hybrid#vision-lab) · [Explore the circuitry](https://ssullivan.github.io/colony/brain.html#visual-cortex) · [Read the swimming study](experiments/cortex/README.md)

Watch the two eyes assign attention to different parts of a scene. Flatten attention in a paused copy and compare its next turn, thrust, jaw and focus. Select **Predicted next tiles** to see what the fish expects after moving. Each experimental sea has its own save. Direct vision remains the default because the swimming trials found no clear improvement in food approaches.

[Open the Vision Lab](https://ssullivan.github.io/colony/#vision-lab) with eight-bit monochrome cameras. Each pixel records one of 256 shades. Select a visual neuron, see which patches contributed and compare the commands of a copy with that signal muted. [Read the results from 24 paired practice seas](experiments/eye/README.md). The pond and ocean resume existing eight-bit saves. Open [four-bit mode](https://ssullivan.github.io/colony/?gray=4) to continue a four-bit save.

[See through a fish’s eyes](https://ssullivan.github.io/colony/#eyes). Pause on a stroke and switch between the raw images, patch brightness and four detail filters. Two patterns with the same brightness can now produce different movements. [See the experiment and its limits](SEEING-IN-GRAY.md).

[The Smooth Ocean](SMOOTH-OCEAN.md) keeps the full unified brain running in a worker while you orbit, follow a swimmer and watch its eyes. The readout separates display speed from completed simulation ticks. Open **?** for timing, automatic detail and a 30 fps cap.

Optional vision labs use separate saves. Try [evolving color receptors](https://ssullivan.github.io/colony/color.html) or [color with ten food shapes](https://ssullivan.github.io/colony/color-shapes.html).

Explore the [brain atlas](https://ssullivan.github.io/colony/brain.html) or start with the [interactive fish](https://ssullivan.github.io/colony/brain.html#anatomy). Open `brain.html` for the offline guide.

[Open the live cameras](https://ssullivan.github.io/colony/#eyes) or choose **Brains → See through a fish’s eyes** to watch both live 256 × 256 eight-bit cameras. Pause, step through fish or save the raw [stereo pair](VISION-TRAINING.md). Focus readouts show the exposure distance and the target for each lens. Camera seas use separate saves.

[Trace a neural connection](https://ssullivan.github.io/colony/brain.html#connections/Cameras) in a recorded fish. Select an input, mute it and see the difference in one neuron. Compare all four Transformer passes or trace the [focus controls](https://ssullivan.github.io/colony/brain.html#focus).

Choose **Brains** and follow a hunter or grazer. The 3D pond and [open ocean](https://ssullivan.github.io/colony/?ocean=1&seed=unified-open-01) use the same controller. Founders start untrained. Each animal learns privately. Offspring inherit mutated genes and start with empty memories.

**Earlier baseline.** Before the cameras, in [one 900-tick ocean](unified-result.json), 19 of 40 fish remained and the observer recorded just seven bites. Additional passes changed the selected branch in 474 of 8,238 multi-pass swims. These measurements establish that the loop affects decisions. They do not establish an advantage in survival.

[Read the architecture, limitations and test protocol](UNIFIED.md)

**On a phone**, open **? → Aquarium detail**. Automatic starts with Light for narrow windows and small touch screens and lowers resolution after sustained slow frames. Full restores the denser kelp, haze and higher resolution. Close-ups always use full detail. The choice stays on this device and applies to all basins. At 4× or 16× the browser may run below the requested speed to keep controls responsive. Each tick still runs every basin and every brain.

## Earlier experiments

The following research log describes historical controllers. The live 3D selector and old `thinking` links now open the current brain. Older simulations remain available for headless comparisons. The unified pond and ocean use fresh storage keys and leave earlier saves untouched.

## Imagination and evolved motivation · v114–115

[Review the architecture and cumulative brain plan](UNIFIED-BRAIN-PLAN.md) · [Read the experiments and controls](FUTURE-TRIALS.md)

The v114 and v115 trials introduced alternatives and an inherited reward network before integrating the recurrent and sparse pathways.

## Learning from experience · v112–113

Open **Diet → Follow a swimmer** to inspect forecasts, movement, reflection depth and changes to the six Transformer projections. The heatmap shows the latest errors by sensory group. Each column refers to its own most recently completed forecast. Use **Chart** to switch models on the same seed. The new lineages have separate saves. The ordinary aquarium keeps its previous controller.

### v112 · Plastic Transformer

Each fish receives 32 readings covering relative vision, peers, touch, light, odors, chemical and wave signals, and its body. An inherited recurrent network combines those readings with its previous internal state and reflection. It controls turn, thrust, dive, pitch, bank, scent, sound and light. The new path bypasses the hunting, pursuit, navigation and avoidance planners. It receives no steering targets, handcrafted forecasts, recommended actions or fitness labels. The environment still defines visibility, available prey, physical contact, sleep, metabolism and reproduction.

Every four strokes the fish encodes eight recurrent sensory tokens and a query containing its internal state and five motor commands. A 32-wide Transformer with four heads and a 64-wide feed-forward layer runs one to four times. Its result feeds the next motor decision. A stopping neuron learns from the change in forecast error and the cost of another pass. The model predicts its own experience eight strokes ahead.

The inherited Transformer matrices acquire private rank-two updates during life. Learning reaches query, key, value, attention output and both feed-forward projections through every repeated pass. The 896 adapter parameters start with zero effective change. Each fish also learns its sensory embeddings, retention gates, action projection and forecast readouts. The base matrices, motor weights and learning rates evolve through inheritance and mutation. Offspring start with fresh adapters and memories. Motor weights change across generations. Within a lifetime the learned context changes what the motor network does.

### v113 · World model

Four prediction heads forecast 32 future sensory readings and eight components of the fish's own recurrent state at **1, 4, 16 and 64 strokes**. The fish stores its predictions before seeing the outcomes. Each head learns when its observation arrives. A rotating choice of horizon supplies one shared training replay per launch to bound computation. Replay uses the saved inputs, prior slots and actual pass count with current weights. Gradients stop at the previous observation. Sleep or a gap in the sensory stream cancels pending examples.

The new networks contain 15,328 parameters in v112 and 19,288 in v113, including the inherited weights. The model learns from issued actions and their consequences. It does not simulate alternative actions or receive a reward for specific behavior.

### Did the adapters help?

In 24 seeded basins, 192 founding swimmers ran for up to 512 strokes each. A second predictor observed each swimmer's exact sensory stream, commands and recurrent targets. Its adapters stayed fixed while its other layers kept learning. The observers could neither move the swimmers nor spend their energy. The table pools 72,954 matched forecasts. Lower mean squared error is better.

| Strokes ahead | Forecasts | Plastic | Fixed adapters | Repeat current state | Basins where plastic beat fixed |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 20,241 | 0.017726 | 0.017772 | 0.022409 | 24/24 |
| 4 | 19,951 | 0.017994 | 0.018048 | 0.033459 | 23/24 |
| 16 | 18,732 | 0.032973 | 0.033005 | 0.037807 | 20/24 |
| 64 | 14,030 | 0.061962 | 0.062022 | 0.052002 | 23/24 |

The adapter advantage was small, about 0.1–0.3%. At 64 strokes the model lost to repeating the current observation overall. For outcomes after stroke 128 it beat repetition in 21 of 24 basins, with pooled error of 0.043641 versus 0.048909. Later samples come from surviving fish in changing conditions. The comparison does not establish a survival advantage. The prediction targets differ from v111, so the error scores are not directly comparable.

[Per-basin results](plastic-mind-results.json) include cumulative squared errors averaged across the 40 outputs, with counts for the first 128 strokes and the entire run. Run `node plastic-mind-check.cjs` for numerical gradient checks, learning, controls, replay, inheritance and motor isolation. Run `node plastic-mind-study.cjs 24 512` for paired basin trials. With Playwright installed and Colony served locally, run `node plastic-mind-browser.cjs http://127.0.0.1:8743/` for the worker, mobile panel and save reload tests.

## Integrated minds · v109–111

Open **Diet → Follow a swimmer**. Watch the fish decide whether to think again, look at the signals receiving attention and compare its predictions with what it felt eight strokes later. Use **Chart** to try another brain on the same ocean seed. Each mode has its own save.

- **v109 · Neural Bus** projects eleven kinds of sensory and memory signals into 32 dimensions. Missing sources stay out of attention. This version observes without steering or spending the animal's energy.
- **v110 · Global Workspace** adds eight persistent slots. Four attention heads per slot gather information. Each fish learns how much to write, retain and read. Two, four and sixteen slots are available as controls.
- **v111 · Reflective Mind** runs a shared 32-wide Transformer block with four heads and a 64-wide feed-forward layer one to four times. The stopping neuron learns from the change in forecast error and the energy spent on another pass. No danger or hunger threshold selects the depth.

The new brain updates every four strokes. It sends an eight-number context token to the existing target comparison network for later strokes. The earlier motor and reflex circuits remain active. The wide transform evolves through inheritance and mutation. The projections, memory gates, slot queries, forecast readouts and stopping neuron learn during a fish's lifetime. Sleep cancels pending lessons. Extra passes and active memory cost energy. One-pass, silent, shuffled and frozen controls are available in the selector.

### Did more thought help?

The existing personal predictor was the most accurate in this short test, so the default remains the two-pass brain. We followed one founding grazer and one founding hunter per region in 24 oceans for 96 strokes each. All observers received the same sensory stream from the original swimmers. We scored 5,242 matched forecasts of ten sensations eight strokes ahead. Danger records whether it was felt during the interval. Lower mean squared error is better.

| Predictor | Mean squared error |
| --- | ---: |
| Existing personal predictor | 0.003099 |
| Repeat the last observation | 0.003486 |
| Concatenate signals | 0.004170 |
| Neural bus | 0.003951 |
| Workspace · 2 / 4 / 8 / 16 slots | 0.003590 / 0.003583 / 0.003571 / 0.003571 |
| Reflection · one pass | 0.003805 |
| Reflection · adaptive | 0.003859 |
| Reflection · frozen | 0.003486 |

Adaptive reflection beat one pass in only one of 24 oceans. The frozen readout starts at zero correction, so it reproduces persistence. Among learned single-source controls available for every forecast, vision scored best at 0.003868. Some sources, such as a hunter's sighting, were present only occasionally. Their smaller sample counts are included in the [per-ocean results](shared-mind-results.json). Each error entry gives the sum of mean squared errors and the number of observations. This experiment measures short-term prediction. Survival and reproduction with active feedback remain untested across matched seas.

The eight-slot reflective model adds 16,361 parameters per fish including comparison heads. A local Node run with 40 founders on seed `delta` averaged 60 ms per stroke for the default and 74 ms for reflection over 100 alternating strokes after a 40-stroke warmup. Both exceeded the 50 ms budget on that machine. Browser rendering runs separately when the worker is active.

Run `node shared-mind-check.cjs` for learning, controls and replay. Run `node shared-mind-study.cjs 24 96` for the paired study. With Playwright installed and Colony served locally, run `node shared-mind-browser.cjs http://127.0.0.1:8741/` to check the worker, mobile panel, save reload and mode isolation.

## Ten hunters · v108.1

New browser oceans and Combined seas start with 30 grazers and ten hunters. Each of the five basins starts with two hunters. The three-basin option splits them 4, 3 and 3. The four extra hunters come from the same founding pool. The prey supply and the open ocean limit of 46 residents including pregnancies stay the same. Saved populations keep their fish. For the earlier setup, select **36 · Extended lives** in the Combined sea settings.

### Do hunters meet again?

Across six matched oceans of 900 strokes each, the larger school produced more repeat meetings in every sea. The existing placement rule starts the first two hunters in each basin about 40 units apart when space permits. This gives the larger school five close pairs per sea, up from one. Only four additional pairs first saw each other after the opening stroke.

| Across six seas | Six hunters | Ten hunters |
| --- | ---: | ---: |
| Pairs that saw each other on the first stroke | 6 | 30 |
| New pairs first seen later | 1 | 4 |
| Repeat meetings | 3 | 19 |
| Rival weight updates | 85 | 443 |
| Rival catches | 0 | 1 |
| Founding hunters alive at 900 strokes | 32/36 | 50/60 |
| Founding grazers alive at 900 strokes | 103/180 | 104/180 |

The observer counts a repeat when the same pair meets after at least 50 consecutive strokes with no rival sighting of each other. Either hunter can see the other. IDs stay in the observer. Losing sight can also mean resting, surfacing or obstruction. The extra practice does not establish better decisions or longer lives. One sea lost six of its ten founding hunters.

[Results by seed](hunter-meetings.json) · Run `node hunter-meetings.cjs hunters straits108-3` or change `hunters` to `coast` for the smaller school. Historical headless runs retain the six-hunter sample unless the third argument to `Frontier.start` is `'hunters'`.

## The Rival Mind · v108

[Try Rival School](https://ssullivan.github.io/colony/rivals.html) · [Start a fresh ocean](https://ssullivan.github.io/colony/?ocean=1&seed=straits108-5) · [Inspect the ocean runs](rival-oceans.json)

In the linked ocean, open **Diet → Pursuer #34817**. The last rival decision shows the hunter's estimate of size and distance, its starting scores and the scores after learning. Earlier saves keep their original hunting rules. New browser oceans and default Combined seas put the first two hunters of a shared basin about 40 units apart if there is room. No food is added and neither hunter has to attack.

### Can a fish learn which shape to fear?

Rival School replays first decisions from a controlled experiment. At a test gap of 40 units this fish estimated a gap of 38.6. It saw the same apparent size for all three opponents. Change the separation or swap the two contact experiences to see where its choices change.

| Weights in the test copy | Pursuer | Ambusher | Angler |
| --- | --- | --- | --- |
| Before practice | Ignore | Ignore | Ignore |
| After a peaceful view, an angler meal and a repelled strike on a pursuer | Avoid | Ignore | Hunt |
| Reverse which opponent provided the meal and which repelled the strike | Hunt | Ignore | Avoid |

The peaceful view holds an ambusher in sight for 12 decisions. The two staged contact trials run through the actual capture and spine defenses. Only the learned rival weights transfer between copies. The example uses one body, selected conditions and nine test distances. It demonstrates a mechanism. It cannot establish how often the population learns it.

**Vision.** A simulated retinal image contains a foreshortened angular span, coarse binocular disparity, posture, fin and lure outlines, markings and light. Contrast and deterministic measurement error affect resolution. Consecutive compatible views smooth the hunter's size estimate. The chooser receives neither the target's true length, age, species number, jaw capacity nor identity. It compares against a rough developmental estimate of its own scale. The observer sees the actual separation in school.

**Learning.** The three actions start with hand-set preferences. Each hunter has three private rows of 24 adjustable weights over visual features, estimated size bands and context. Pursuit progress, lost tracks, approaches, injury, peaceful passes, captures and delayed digestive feedback update these preferences. Ignoring a rival leaves ordinary foraging available. Only the closest visible local rival is considered. Parents and direct offspring are excluded. Same-type predation is possible. A strike needs physical contact under 16 units, sufficient mouth capacity, room in the gut and a successful attack through existing defenses. Growth and inherited traits set physical size. Dead prey, delayed digestion, waste and carcasses use the existing energy ledger.

### How often did hunters meet?

Six seeds with the old scattered placement produced **zero rival encounters in 900 strokes** in both v108 conditions. There was little chance for learning. In a second trial we gave the two hunters in the first basin a shared starting area and measured the first 180 strokes in the same six seas.

| Shared start | Tracked encounters | Hunt / avoid / ignore starts | Weight updates | Choices changed by learning | Rival catches |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rival weights frozen | 31 | 25 / 40 / 96 | 0 | 0 | 0 |
| Learning | 32 | 9 / 44 / 60 | 72 | 25 | 0 |

Counts include both observers and reacquired tracks. A changed choice is a new action episode where the learned and initial scores selected different actions on the same input. The two seas can diverge once an action changes. These are small paired pilots, with six independent seas. They do not establish a survival advantage.

**Age test.** We ran each first basin separately for 180 strokes with its normal grazers, food and currents. Starting both hunters at age zero produced 0 rival catches in six runs. Setting one hunter's age to 420 and swapping which one was older gave 6 catches in 12 runs, all by the older hunter. Starting energy was unchanged. Age also affects other body systems, so this comparison cannot isolate mouth size alone.

## The Interceptor · v107

The six hunters in the v107 study included two pursuers, one ambusher, two anglers and one cyan interceptor. This streamlined hunter has a longer visual range, enhanced initial acceleration and an energy cost for using its fins. Sprinting builds fatigue. Rest restores its burst capacity. Follow it in Diet to see the cost, fatigue and predicted aim.

## The Predictive Hunter · v106

For ordinary prey, hunters use consecutive relative sightings and their own estimated motion to learn a short-range motion forecast. Three private rows learn corrections from prediction error. The controller compares direct aim with two- and four-stroke leads by projected distance and turning cost. The existing close-range learner still chooses whether to wait, pursue or lead. Pursuers and interceptors can also use forecasts at longer range. Rival decisions use their own short visual track.

### Reproduce v106–108

For a fresh headless v108 ocean call `Rivals.shared(Intercept.enable(Patient.enable(Frontier.start(seed,'loop'),'learn','learn'),108))`. Omit the shared placement for the scattered control. Select 106 or 107 without shared placement to run an earlier stage. Run the following commands from the repository root to regenerate the data.

```sh
node intercept-check.cjs
node sprint-check.cjs
node rival-check.cjs
mkdir -p runs108
for seed in straits108-1 straits108-2 straits108-3 straits108-4 straits108-5 straits108-6; do
  for mode in v107 fixed learn; do
    node rival-study.cjs "$mode" "$seed" > "runs108/$mode-$seed.json"
  done
  for mode in fixed learn; do
    node rival-study.cjs "$mode" "$seed" paired > "runs108/paired-$mode-$seed.json"
  done
  node rival-pairs.cjs "$seed" > "runs108/age-$seed.json"
done
node rival-report.cjs runs108 > rival-results.js
```

## The Ambush Mind · v105

[Watch a trial ocean](https://ssullivan.github.io/colony/?ocean=1&seed=estuary105-1) · [Read the measurements](ambush-results.json)

Choose **Diet → Angler #38921** in a fresh copy of this ocean. In our 900-stroke run this angler caught a silver. The inspector shows the last 32 active strokes of light, the latest choice, the release score for a close target, catches and energy. The newest bar is on the right. Full-height bars show a flash, half bars show a steady light, and low dashes show darkness. Old saves keep their original brain.

### How does an angler decide?

Each new angler inherits eight rows of 20 weights. Founders start with hand-set preferences and small individual variations. Offspring inherit mutated starting weights. Every fish starts with empty personal adjustments. The network scores waiting in darkness, a slow flash, a quick flicker, steady light, rising, descending, pursuit and releasing a strike. Its inputs include perceived pressure, cover, light, hunger, recent silver sightings, visible prey type and estimated closing speed. It can wait in shallow water. It learns which conditions favor waiting or moving, without a map of hidden prey.

Inside 42 units the release score can hand control to the existing burst learner. Reinforcing a good display no longer raises the threshold for a strike. An early version that mixed those two effects caught 68 of 144 silvers in the controlled test. There is no fixed release distance inside that zone. A sighting earns a small reward. Closing distance, losing prey, operating effort and a later digestive reaction can change future preferences. Up to three recent decisions can receive delayed credit alongside the final action. A separate learned adjustment influences which visible prey the angler favors. The inspector counts choices changed by personal action weights on the same inputs.

### Do silvers like flashing lights?

We held one angler in place and varied a naïve silver's bearing, distance and heading and the phase of the lamp. Over 40 strokes each lit treatment used the same nominal 0.36 energy. Silvers already investigate visible light and can learn to distrust it. No special bonus for a flashing pattern was added.

| Lure | Within 23 units in 144 starts |
| --- | ---: |
| Dark | 20 |
| Steady, half power | 124 |
| Four strokes on, four off | 135 |
| Two strokes on, two off | 136 |

Full-power flashes are visible farther away than a dim steady light. These approaches measure the effect of each whole display. They cannot establish a preference for a particular rhythm. The 23-unit mark is a measurement only. Bites still require less than 16 units.

### Do they catch more fish?

We used 12 founding anglers from six familiar seeds in 60-stroke tanks. Each faced one fresh silver at three horizontal distances and four headings, with no other food. We then ran six new matched seas for 900 strokes per condition. All three conditions start with the same founders and food budget. The fixed control freezes only the new action and prey adjustments. Silvers, the existing strike learner and other brain systems can still learn.

| Brain | Tank catches / 144 | Ocean silver meals | Ocean meals of all kinds | Net operating energy | Anglers alive / 12 |
| --- | ---: | ---: | ---: | ---: | ---: |
| v104 | 33 | 0 | 43 | 319.6 | 11 |
| v105 fixed | 95 | 4 | 49 | 666.0 | 10 |
| v105 learning | 95 | 2 | 60 | 782.5 | 10 |

The starting policy explains the tank gain. Only two seas yielded any silver catch by a founding angler. Learning anglers ate more meals overall, mostly small crustaceans, and earned more total energy after operating costs. Breeding costs are excluded. These six paired seas do not establish a survival or silver-hunting advantage from lifetime learning. The 144 tank starts reuse the same 12 founders.

### Reproduce the trials

For a fresh headless ocean use `Patient.enable(Frontier.start('estuary105-1','loop'),'learn','learn')` with the modules from `patient.js` and `frontier.js`. The last argument selects the new controller. Omit it to replay v104.

```sh
node ambush-check.cjs
mkdir -p runs105
node ambush-tank.cjs lamps > runs105/lamps.json
for mode in previous fixed learn; do
  for seed in delta brine-1 brine-2 brine-3 brine-4 brine-5; do
    node ambush-tank.cjs "$mode" "$seed" > "runs105/tank-$mode-$seed.json"
  done
  for i in 1 2 3 4 5 6; do
    node ambush-study.cjs "$mode" "estuary105-$i" > "runs105/sea-$mode-estuary105-$i.json"
  done
done
node ambush-report.cjs runs105
```

## The Patient Hunter · v104

[Open a fresh ocean](https://ssullivan.github.io/colony/?ocean=1&seed=patient-104) · [Inspect the six-sea pilot](patient-results.json)

Open **Diet** and choose a hunter by type and basin. **Next hunter** cycles through the active waters. Each profile tracks bursts, misses, defended strikes, all catches (including opportunistic meals), energy absorbed and operating costs before reproduction. When a hunter seems to overlap a silver, check the **3D distance** and depth gap. A catch requires a distance under 16 units. Cover, a full gut or recovery can still prevent it.

New default Combined seas and browser oceans start with two pursuers, two ambushers and two anglers. Pursuers chase, ambushers wait in cover and anglers can advertise with light. Only the founding mix is balanced. Existing saves retain their hunting rules. For a fresh headless run use `Patient.enable(Frontier.start('delta','loop'))` with the modules from `patient.js` and `frontier.js`.

Each angler has four private rows of 12 weights. It can wait in darkness, pulse its lure, relocate or pursue visible prey. Each choice lasts up to 24 strokes. The fish learns from effort, empty searches, encounters and delayed digestion. The available moves, initial preferences and light rhythm are programmed. The weights change how the fish chooses among them. All three types keep the close-range strike learner. Each silver can learn to distrust light followed by a nearby hunter within 12 strokes. A stationary angler is harder for a silver to recognize until it comes close.

### Did the anglers eat?

We matched the starting styles, founders and energy in six seeds per condition for 900 strokes. The food supply and capture radius stayed the same. The fixed condition disables the new learning in anglers and silvers together. Existing learning continues in all three conditions.

| Hunting rules | Anglers alive | Anglers with no meals | Angler meals | All founding hunters alive |
| --- | ---: | ---: | ---: | ---: |
| v103 with balanced founders | 8/12 | 4/12 | 51 | 29/36 |
| New choices, fixed weights | 8/12 | 4/12 | 37 | 29/36 |
| New choices, learning | 10/12 | 1/12 | 62 | 31/36 |

Learning anglers ate 51 mysids, nine copepods and two grazers. **No angler caught a silver in any condition.** Silvers chose a lure over other options on only four strokes in the learning runs. A controlled light test showed that a silver can reverse its turn after repeated danger. The open seas yielded just one light lesson. Six matched seas give an early survival signal and little evidence about lure effectiveness.

Run `node patient-check.cjs` for the controlled tests. To reproduce the pilot, run the following from the repository root.

```sh
mkdir -p runs104
for mode in balanced fixed learn; do
  for seed in delta brine-1 brine-2 brine-3 brine-4 brine-5; do
    node patient-study.cjs "$mode" "$seed" > "runs104/$mode-$seed.json"
  done
done
node patient-report.cjs runs104
```

## The Planning Mind · v103

[Watch the recorded detours](https://ssullivan.github.io/colony/planning.html)

Choose **Diet** and follow a swimmer. The profile shows the last route decision, with the fish facing up. Mint marks the selected forecast, orange the alternatives, grey the sensed surfaces. These are estimates in the fish’s frame. The age tells you when it made that choice. Many strokes need no route decision. The default remains two passes and each experimental ocean has its own save. Both new modes are also available on restart in the five-basin lab.

### How a fish can give up distance to gain clearance

The [planner](planning.js) operates inside the [deliberation loop](deliberation.js). It uses an existing meal memory or the leading visible target when a nearby obstruction threatens the approach. It needs route memory, forecasting, optic flow, a usable motion estimate and a goal within 36 vertical units. Specialized responses including breathing, escape and ledge handling keep priority.

- A range sensor samples up to 25 bearings. [Surface memory](reef-map.js) keeps at most 48 samples for up to 52 strokes, adjusted by perceived movement, turns and depth. A path through those samples suggests where to bend.
- The transformer sees the goal and a hint of the bend. Each pass considers two to four sequences. The fish can go directly, follow the bend, swing wide with an initial reverse when space is tight, or slow down. Each sequence steers again at each projected location using the animal’s estimated speed, yaw response and drift. The animal stops projecting on predicted contact, arrival or its horizon.
- The score combines projected progress, clearance and effort with the learned one-stroke judge. Projected gain and risk go back to the transformer. Four passes remain the maximum. Each simulated step costs 0.000012 energy in addition to the v102 bill. Only the first motor command runs. The next actual sensation teaches the existing judge and predictor. Imagined outcomes never become training labels.

The planner projects horizontal movement at eye depth in a 3D sea. It holds the goal stationary, leaves vertical control to the body and cannot predict another animal’s future motion. The route alternatives and multi-step scoring rule are programmed. The private one-step judge, motion estimates and stopping policy learn. These tests do not establish that the transformer independently learned planning.

### Detour tests

The [flume](planning-trial.cjs) pairs four bodies in each of eight practice seeds with two obstacle sides and two initial headings. The fish starts with a former meal 140 units away. A single 80-unit survey precedes a drop to 28-unit visibility. The 3D body has 130 strokes to come within 18 units of the old meal. It updates the bearing by sensed motion. No food is respawned. Clean arrival requires zero rock contacts.

| Clean arrivals out of 128 | Blind fork | Tight turn | Clear water |
|---|---:|---:|---:|
| 24 strokes | 128 | 123 | 124 |
| One stroke, same options | 0 | 40 | 124 |
| Earlier map steering | 128 | 0 | 128 |
| v102 in this flume | 0 | 0 | 0 |

**The tight turn best distinguishes the controllers.** The planner moved away under reverse thrust in 128 trials and finished cleanly in 123. Map steering arrived 120 times, scraping the rock every time. Both solved the fork. Substituting the opposite fork’s initial survey reversed all 128 first choices for the planner. The one-stroke control has the same map, proposed sequences and judge with the projection capped at one. The v102 comparison excludes route cues from deliberation and can coast even in open water. This flume supplies a simplified baseline stroke to each controller, so its v102 row cannot measure the full ocean brain.

In [six paired practice oceans](planning-results.json), the planner made 579 detours in 746 blocked approaches among founders. At stroke 900, **34 of 36 founding hunters** survived in each mode. Grazer survival was **106 of 180** with planning and **107 of 180** with one stroke. No survival advantage emerged. The active food web was audited for energy balance after each tick. Trials reuse bodies and strokes, so the independent units are seeds.

### Predators and silverfish

[Six default oceans](silver-contact-results.json) produced 33,422 hunter decisions in 900 strokes per ocean. At the decision instant, a local silver was within 16 horizontal units on 21 ticks. Depth ruled out contact on 20. The single true 3D contact led to a strike and catch. Repeated ticks can belong to the same encounter. This test samples the simulation before each hunter moves. It cannot identify a particular camera view or rule out a contact between samples. Distant hunters are enlarged for legibility. A 65-stroke delay after a fish catch, four occupied gut slots, solid cover or another closer meal can also prevent a strike. The worker now includes digestion and surfacing state so a disabled lure stays dark in Observe.

[Three 600-stroke runs](angler-results.json) found seven founding anglers. The hunting circuit chose luring on 2,638 of 4,200 strokes. Only 299 of those had a same-basin grazer within nominal range, even before testing occlusion. Two anglers waited the full 600 strokes with zero meals and zero hunting updates. All were alive at that endpoint. The light can draw [grazers](arms.js), while [silvers](shoal.js) flee a visible hunter within 74 units regardless of its light. [Empty waits](hunter-learning.js) teach ambushers, leaving anglers without that lesson. The lure display indicates that the light is active, even if the animal is pursuing prey.

The next experiment should let anglers learn when to leave an empty spot, with waiting, pulsing and relocating competing for the same energy budget. Then give silvers a prey-like light cue and let experience teach caution. Hold food supply and capture radius fixed and measure approaches, strikes, energy, survival and offspring reaching adulthood. The default hunting rules and food supply are unchanged in this release.

### Reproduce v103

Run from the repository root with Node. The browser check takes a served site URL and requires Playwright and Chromium.

```sh
node planning-check.cjs
mkdir -p runs103
for i in 1 2 3 4 5 6 7 8
do
  node planning-study.cjs flume inlet-$i > runs103/flume-inlet-$i.json
done
for seed in delta brine-1 brine-2 brine-3 brine-4 brine-5
do
  for mode in planning oneStroke
  do
    node planning-study.cjs "$mode" "$seed" > "runs103/$mode-$seed.json"
  done
  node silver-contact-study.cjs "$seed"
done
for seed in delta brine-2 brine-5
do
  node angler-study.cjs "$seed"
done
node planning-report.cjs runs103
node planning-report.cjs replay
node planning-browser.cjs http://127.0.0.1:8699/
```

## The Deliberating Mind · v102

This is an opt-in Combined brain experiment. The chart and the five-basin restart menu offer both modes. The usual two-pass brain remains the default. Every ocean mode and seed has its own save, including background worker saves. Existing five-basin populations keep their brain when reloaded.

### From a thought to a stroke

1. **Propose.** The shared [v101 transformer](loop-brain.js) gets body sensations, up to four visible targets, available place memories, the last intended heading, local water flow, touch, apparent motion, previous controls, a recent exertion estimate and recalled errors. Each newborn gets its own copy of the trained weights. The original training covered target selection. The new motor primitives and feedback tokens have had no additional pretraining.
2. **Predict.** Each pass offers three or four strokes. Continue uses the original brain’s steering. The alternatives include pursuit of up to two contacts, veering, coasting or reversing. Neural activity shapes steering, thrust, pitch, bank and dive. The [one-stroke world model](deliberation.js) estimates progress toward the intended contact, food within reach on the next look, increasing pain, losing all visible targets, propulsive effort and gill strain. It starts with a simple motion estimate and learns six private corrections. There is no simulated future sea. Progress uses estimated self-motion, so moving prey and uncertain water motion can fool it. A contact can be a different object from the original target.
3. **Judge.** A separate value readout weighs those six predictions, hunger and expected taste. It learns a correction to its initial preferences from the outcome of the chosen move. The initial priorities, reward formula, small continuity bonus and motor primitives are designed by hand. The judge values an immediate outcome. Delayed digestion still teaches the food readout and stopping gate.
4. **Reconsider or act.** A clear, sufficiently rewarding, low-risk lead ends deliberation early. Otherwise a learned gate can request another pass. The winning turn, thrust and six predictions return as an eight-number token. The control blanks just this token, keeping the same judge, forecasts, gate and cap. Pass four always ends in action. No extra physical time passes. Each token costs 0.0002 energy per pass and each candidate costs 0.00013 per pass. A bite in reach gets a single encoding for digestion.
5. **Learn from the next look.** The model and judge train on executed strokes, including ordinary swims and protective responses. The fish keeps a single pending prediction. The error is the root mean square across the six outcomes. Above both 0.12 and 1.6 times recent average error, the fish updates six small associative readouts of the current context. Similar situations can recall those errors in later decisions. Several updates can modify the same memory weights. Learned weights start empty in offspring. Sleep and disabled forecasts break the prediction trace. Frozen learning leaves weights unchanged.

Existing urgent escape and breathing responses take precedence. The loop arbitrates swimming. Other circuits still control eating, shell handling, signaling and sleep. “Lost” measures loss of visual contact, not whether the fish knows its geographic location. The longer-horizon personal sensation model continues to run separately.

### Did returning the prediction matter?

In a 200-stroke replay of the focus region of `delta`, 401 of 657 decisions reached a second pass. Four ended on a different action than the first pass. Blanking the return token on identical views for exactly the same number of passes changed **2 of 401** winning actions and shifted at least one motor command by more than 0.01 on **35 of 401**. This isolates the token’s immediate influence. It cannot establish a survival benefit.

[Six paired practice oceans](deliberation-results.json) ran for 900 strokes each. The control kept learning and used its own stopping decisions. Counts cover founders, including lessons before death.

| Mode | Hunters alive / 36 | Grazers alive / 180 | Hunter revisions / repeated choices | Grazer revisions / repeated choices |
|---|---:|---:|---:|---:|
| Return signal | 25 | 89 | 56 / 4,141 | 785 / 28,789 |
| Blank token | 27 | 93 | 34 / 4,557 | 891 / 29,655 |

A revision counts a change of action family or pursuit target between the first and final pass. Coast and reverse share a family. A small steering adjustment can occur within one family. With the return signal, hunters averaged 1.83 passes per decision and grazers 1.92. Both groups together made 134,841 forecast updates and 5,538 surprise updates.

For the return-signal group, the learned corrections lowered pooled one-step forecast RMSE from **0.0623 to 0.0449** for hunters and **0.0821 to 0.0667** for grazers. In each sea, both roles improved on their own uncorrected estimates on the same executed strokes. This compares predictions before each update, including strokes when safety took priority. It says nothing about unchosen moves. Both modes showed better forecasts with learning. **No survival advantage for the return signal emerged.** Only six seeds were paired. The v101 trained group had [29 hunters alive at 900](depth-results.json), a descriptive comparison across different controllers. Every active region balanced its energy ledger within 0.000001.

Reproduce with Node from the repository root. The browser check uses Playwright, Chromium and a local server on port 8699 or a supplied site URL.

```sh
node deliberation-check.cjs
mkdir -p runs102
for seed in delta brine-1 brine-2 brine-3 brine-4 brine-5
do
  for mode in deliberate noReview
  do
    node deliberation-study.cjs "$mode" "$seed" > "runs102/$mode-$seed.json"
  done
done
node deliberation-report.cjs runs102
node deliberation-browser.cjs
```

## The Second Look · v101

**Opt in.** Two passes remain the default. In the ocean chart, choose a thinking mode and open the seed. Each combination has its own local save. In the five-basin lab choose **Restart → Hunter diet → Adaptive · trained** for a new Combined sea with learning silvers. Restart replaces that lab's local population.

### How a fish chooses

- **Look.** Without visible food or prey, the transformer does no work. Otherwise the same block processes body sensations and up to four visible targets. After each pass a small neural gate can stop or run the block again. Four passes is the hard limit. The fish pays for each pass it actually runs.
- **Consult the world model.** The gate can use the latest eight-stroke forecast made before this decision. It sees predicted strain and recent errors in predicting its own sensations. The world model cannot see the true destination or future food value. Repeated passes refine the same sensory input. They do not simulate extra strokes.
- **Learn.** Nine inputs describe the score margin, a change of favorite, score movement, hunger, breathing effort, pass number and the two forecast signals. A seeded draw samples the gate’s probability of continuing. A policy gradient adjusts private weights from estimated movement toward the target, less the energy cost of additional passes, relative to recent returns for that kind of view. Delayed gut reactions also train a fading trace of recent stopping decisions. The random-start experiment passes on a mutated starting policy. Trained and shuffled fish start from a common policy. All start with zero learned adjustments.
- **Check what changed.** The inspector repeats the decision at each visited pass with the same draw while separately removing the learned gate weights or the two forecast inputs. A different stop or continue decision counts once per view. This tests the stopping mechanism. A changed stopping time can still lead to the same meal.

The starting policy already favors another look when scores are close. A fish thinking longer in that situation is weak evidence of learning on its own. The random-start adaptive gate uses the original visual and body tokens. The frozen gate keeps those priors and leaves other learning intact. No forecast input disconnects the world model from the gate alone.

### Trained newborns

The **Adaptive · trained** experiment adds three possible [place-cell tokens](place-cells.js) and a four-number recurrent state for the last intended direction and its remaining strength. The fish can recall a meal, a painful anemone encounter and a route where it pushed without progress. Each memory points in the fish’s own frame. Recency is a fading neural weight with a half-life of about 173 navigation updates. The heading rotates with sensed turns and fades when the target disappears. Neither the place tokens nor the heading can become a target by themselves. The existing navigation system still handles travel without visible food. Route learning and optic flow must be enabled for place tokens. The open ocean has no anemones, so use the five-basin lab with anemones for stings.

[Training](train-instinct.py) used CPU PyTorch on 230,400 generated views with one to four potential targets and zero to four context tokens. The teaching rule favors taste, proximity, bearings near recent good meals and continuity of heading. It penalizes bearings near painful or blocked places. That rule is an authored curriculum. These are Colony weights trained separately from Compass and the fish exam. No exam seeds, sealed seas or recorded school swims entered training.

Each newborn in this mode gets its own copy of the same [384 trained matrix weights and eight output weights](birth-weights.js). The stopping prior also starts alike. Other brain systems and body traits still vary. The learned readout, stopping adjustments, heading state and experiences start empty. Shuffled instincts apply one fixed permutation to the 384 matrix values while preserving the trained output head, inputs and initial stopping policy.

On 4,096 held-out two-target choices with two context tokens, the following percentages picked the higher-scoring target using the transformer head alone. Each column forces the indicated number of passes.

| Held-out synthetic choices | 1 | 2 | 3 | 4 |
| --- | ---: | ---: | ---: | ---: |
| Trained | 89.5% | 92.6% | 93.0% | 93.2% |
| Trained, context removed | 65.8% | 65.6% | 65.6% | 65.7% |
| Shuffled matrices | 56.1% | 56.7% | 58.2% | 58.4% |

Removing context hides the tokens while keeping the same questions and labels. The curriculum explicitly rewards context, so this is a test of what the transformer learned from that curriculum. A live swimmer also has inherited preferences, learned weights, other steering systems and the option to stop early.

Run `python3 train-instinct.py` with CPU PyTorch (tested with 2.5.1) to regenerate the weights and [scores](instinct-test.json). Run `node instinct-check.cjs` to check numerical agreement on the exported PyTorch probe, newborn isolation, a real sting, recency, dead-end and meal tokens, heading decay and target changes.

### Can experience reverse the starting preference?

In a [controlled test](depth-reversal.json), two copies of each of the 36 founders faced identical alternating single-target and close two-target views. One copy received a synthetic reward for stopping immediately on single targets and continuing on close choices. The other received the opposite reward. After 1,024 trials, each fish faced 512 probes of each kind without further updates.

| Chance of taking another pass | Single target | Close choice |
| --- | ---: | ---: |
| Initial or frozen | 13.3% | 77.6% |
| Reward another look at close choices | 2.1% | 96.9% |
| Reverse the reward | 62.2% | 24.3% |

All 36 pairs reversed their preference. This artificial reward is confined to the test. In the ocean the fish have to swim and feed.

### Does it help in the sea?

| Brain | Hunter passes per view | Founding hunters alive | Founding grazers alive |
| --- | ---: | ---: | ---: |
| One fixed pass | 1.00 | 22/36 | 83/180 |
| Two fixed passes | 2.00 | 24/36 | 82/180 |
| Random block, frozen gate | 1.30 | 23/36 | 84/180 |
| Random block, gate without forecasts | 1.28 | 22/36 | 86/180 |
| Random block, adaptive | 1.27 | 22/36 | 89/180 |
| Shuffled block with context | 1.26 | 24/36 | 82/180 |
| Trained block with context | 1.31 | 23/36 | 78/180 |

With the random block and adaptive gate, the forecast inputs changed the stopping point on 199 of 6,463 hunter views with a forecast. Learned gate weights changed it on 380 of 9,554 views. In a fresh replay the two-pass control reproduced every recorded v100 result on seed `delta`.

The trained hunters averaged **1.10** passes with one target, **1.19** with a clear favorite and **1.83** on close choices. Of 10,750 hunter views, 9,023 included a place token and 7,494 included the previous heading. A pass with context can cost more than a pass with only food and body tokens.

**How often did extra passes change the target?** Count views that reached that pass with at least two candidates. Compare the leading target immediately before the pass with the final target. The same view can count toward several pass totals. This measures a change in ranking, even if another system later takes over steering.

- Trained hunters · before pass 2 **19/2010** · before pass 3 **3/626** · before pass 4 **2/185**
- Shuffled hunters · before pass 2 **70/1738** · before pass 3 **22/462** · before pass 4 **3/89**
- Trained grazers · before pass 2 **122/10451** · before pass 3 **35/2267** · before pass 4 **7/432**

The trained block clearly learned the synthetic curriculum. In the ocean, extra passes changed the trained hunters’ first choice in only 19 of 2,010 repeated comparisons (0.95%). The trained group had one more surviving hunter than the shuffled group in one seed, one fewer in two seeds and the same number in three. We have no evidence of a survival advantage. The trained and shuffled groups share the same context inputs and starting gate. Comparing either with the random block also changes the available inputs and gate initialization.

All 30 new runs stayed within 0.000001 energy units on every active region audit. These are six practice seeds, with six founding hunters and 30 founding grazers each. Survival counts only those founders. Pass averages pool their views within a role, including single-target views. The ocean is the independent unit. The fixed-depth rows come from the [v100 runs](century-results.json). The three random-start gate modes use the same starting budgets, seeds and food web. The gate controls leave the rest of the brain active. Small count differences over 1,500 ticks cannot establish long-term fitness.

[Study results by seed](depth-results.json) · [Loop and gate](loop-brain.js) · [Reward reversal and tests](depth-check.cjs)

Run `node depth-check.cjs --cohort` to regenerate the controlled test. With Playwright and Chromium available, serve the folder on port 8699 and run `node depth-browser.cjs` to check inspection, worker handoff, the chart and save isolation. Reproduce the ocean comparisons with Bash.

```bash
out=$(mktemp -d)
for mode in adaptive fixedGate blindGate trained shuffled
do
  for seed in delta brine-{1..5}
  do
    node depth-study.cjs "$mode" "$seed" > "$out/$mode-$seed.json"
  done
done
node depth-report.cjs "$out"
```

## The Flexible Hunter · v100

[Visit a new ocean](https://ssullivan.github.io/colony/?ocean=1&seed=hundred) and choose **Diet → Hunter**. Follow its prey counts, learned preferences and eight transformer weights. Old saves keep their original rules. New Combined seas with learning silvers use the two-pass brain by default. In the five-basin lab, **Hunter diet** in the new sea form also offers one pass, zero passes, smaller shrimp populations, no shrimp or the v99 diet.

**Why the hunters struggled.** In v99 a copepod eight units ahead was edible in all five regions at age 179 and in none at age 180. Hunters had to switch to fish, even when the only meal in sight was a crustacean. Some early plankton meals were harmful. In v100, hunters can pursue copepods, mysids, silvers and grazers at any age. A successful crustacean catch supplies a limited portion of its tissue, with the same delayed gut feedback as fish. An unsuccessful attack still costs effort. No age grants immunity.

**Where the food comes from.** Up to 32 orange mysids per region replace loose food at its existing energy value. Mysids feed on debris, respire, reproduce up to a local cap of 72, visit kelp edges and swim between depth bands. Cyan copepods graze on algae. Silvers compete with hunters for copepods. Each region has a fixed food capacity. Discovering different regions can still expose different resources.

**What the brain does.** The [looped transformer](loop-brain.js) takes one body token and one to four visible food tokens. No visible targets means no pass. Each pass reuses two attention heads, an eight-channel feed-forward network and residual connections. Body inputs include hunger, breathing, pressure, distress and two recurrent traces. Target inputs include relative direction, apparent closeness, taste estimates and, for hunters, prey class. The model sees no hidden energy or future positions. Its scores change visual attention before steering and can change which prey a hunter tracks. It costs 0.0002 energy units per token per pass. The GRU, SSM and existing avoidance and hunting systems still participate.

Each fish inherits 392 mutable transformer parameters. The eight extra readout weights start at zero and learn from delayed digestive sensations using short-lived traces of the food at the mouth. Hunters also learn four prey preferences. No learned weights pass to offspring or neighbors. In the inspector, green bars are positive weights, orange negative. A changed prey ranking means the transformer displaced the original first choice on that same view. It does not establish a different catch.

**Adult appearance.** Hunters and grazers develop [overlapping traits](life-history.js) in the 120 ticks before maturity. Males tend to have more golden fins. Females tend to have fuller abdomens and female hunters tend to look larger. These differences are visual. Sex does not directly set speed, appetite, collision size or attack strength. Nearby peers sense shape and contrast. A display neuron controls fin flashes that cost energy and can expose a grazer. An observer counts potential encounters without sending sex labels to the brain. Silvers remain unchanged. Either sex can brood alone because isolated hunters may never meet another adult.

### Six matched practice oceans

Six founding hunters and 30 founding grazers per seed. All counts below sum over six seeds. The first two survival columns track the original hunters. The last two columns count all living swimmers of each role at tick 1,500, including descendants and role switches.

| Configuration | Founders at 900 | Founders at 1,500 | All hunters | All grazers |
| --- | ---: | ---: | ---: | ---: |
| v99 | 5 | 0 | 0 | 169 |
| Lifelong choice | 18 | 7 | 9 | 150 |
| Plus up to 12 mysids per region | 23 | 14 | 19 | 154 |
| Up to 32 mysids, no transformer | 29 | 22 | 38 | 135 |
| Same, one pass | 29 | 22 | 37 | 142 |
| Same, two passes | 30 | 24 | 37 | 137 |

**The strongest result is access to crustaceans.** All six two-pass oceans retained founding hunters. Across all generations, those hunters caught 190 mysids, 83 copepods and only 10 fish. Founders changed their first-ranked prey on 47 of 9,085 views with prey and received 251 transformer readout updates. Many views contain just one target. A ranking change is only possible with two or more.

The larger mysid population was an exploratory follow-up on the same seeds. The first change from v99 also introduces tissue digestion for hunted crustaceans, new steering and adult displays. The final three rows isolate the effect of adding transformer passes including their energy charges. With six independent oceans, these results cannot establish that extra passes improve survival. Grazer numbers also fell. The runs stop well short of a full extended lifespan. Check longer-term coexistence on fresh seeds before concluding that the food web is stable.

[Per-seed results and totals](century-results.json) · [Simulation](century-study.cjs) · [Aggregation](century-report.cjs)

The opening organic budget and initial hunter reserves match within each seed. Every active region passed its energy audit every tick with error below 0.00001. In the data, `alive` counts surviving founding hunters and `young` counts other living hunters. `absorbed` sums net energy released from the founders’ stomachs, before metabolic expenditure. `fish`, `pods` and `mysids` count catches by all hunters across active and resting waters. Transformer counters cover founding hunters only. Counters for unavailable systems are zero.

Run `node century-check.cjs` for focused tests. Serve the folder on port 8699 and run `node century-browser.cjs` with Playwright and Chromium for the viewer. To reproduce all 36 headless runs in Bash, use a fresh output directory.

```bash
out=$(mktemp -d)
for mode in legacy choice mysids swarm once loop
do
  for seed in delta brine-{1..5}
  do
    node century-study.cjs "$mode" "$seed" > "$out/$mode-$seed.json"
  done
done
node century-report.cjs "$out"
```

## The Boundless Ocean · v99

[Explore the ocean](https://ssullivan.github.io/colony/?ocean=1) or select **Explore ocean** in the five-basin lab. Open **Chart → I18 · Moonrise Reach → Visit** for open water just east of Sunlit Reef. Two short kelp stands hug its western edge. There are no arches. At the start of seed `delta`, kelp concealment reached 0.095% of sampled positions there and 3.85% in the reef. That measures kelp alone. Low seabed rocks and caves still offer shelter.

One expedition spans 46,080 × 11,520 × 180 units. It wraps at the far edges and holds 102.4 times the horizontal area of the five wide basins. The [generator](frontier.js) builds eight kinds of habitat from stable locations and the seed. The 36 Combined swimmers can cross an edge in either direction at any depth, carry shells and revisit old places. The chart shows food, founding families and crossings. Choose a swimmer to follow it through a crossing. Each seed has a separate local save.

**Simulation boundaries.** The viewer shows one region at a time, so scenery changes as the camera follows a crossing. Swimmers can see nearby food and fish across occupied edges. Bites and attacks resolve within a region. Silvers, drifting food and most signals remain local. Adjacent occupied waters exchange nutrients, algae, debris, oxygen and food odors. Local water grids still use periodic boundaries. The five-basin lab retains the Drift camera and experiment controls.

**Performance.** Active Combined brains take every stroke. At most three regions solve the detailed fluid grid. Other occupied waters use simpler currents and staggered tracer updates. Empty regions keep their ecology in the save. On return, silvers and copepods resume together, old loose food decays, algae regrow and wakes clear. Saved state grows with exploration. The expedition caps Combined swimmers and pending births at 46. These approximations can affect the ecology.

On one 1,200-tick headless run of seed `delta`, the fish explored nine regions, crossed 13 times and returned home four times. Every active region passed the energy audit on every tick. The largest absolute error was below 0.000001 energy units. We have no evidence yet that the returns were deliberate.

| Run | Mean ms per tick | 95th percentile | Peak occupied regions | Combined swimmers at end |
| --- | ---: | ---: | ---: | ---: |
| Five-basin study control | 46.1 | 95.3 | 5 | 29 |
| Ocean | 68.9 | 126.5 | 9 | 34 |

The larger sea cost more in this sample. The two environments have different terrain and populations. These are elapsed Node times on a shared machine. They cannot establish a survival advantage or a phone frame rate.

- `node frontier-check.cjs --chart` checks all 512 locations, crossing and return, carried shells, signal transport, deep brains, dormancy and save replay.
- `node ocean-study.cjs delta 1200` runs the comparison. `node ocean-diet.cjs` isolates the age-180 prey switch.
- Serve this folder on port 8699 and run `node ocean-browser.cjs` with Playwright and Chromium for worker, chart, camera and save checks.

[Ocean plan and research on hunter diets and sexual dimorphism](OCEAN-PLAN.md)

## Sunlit Depths · v98

In **Observe**, choose **Drift** and drag to steer. Nearby kelp passes faster than the reef behind it. The perspective camera keeps moving across the same wraparound boundaries the fish use. The route can continue indefinitely. Each basin still has its original size, residents and food supply. Drift uses true depth, fades distant scenery into the water and hides the signal and passage overlays. Select **Above** to find your bearings.

Choose **? → Underwater lighting** to switch each effect on or off. The settings stay on this device. The [GPU lighting code](sunlight.js) runs entirely in the viewer. Fish keep the same sensors, learning rules and energy costs.

- **Shadows** use a directional depth map of the reef, rocks and bottom. Swimmers can pass into shade. Moving fish still cast soft footprints on the sand.
- **Light shafts** sample the illuminated water along the view ray at reduced resolution. **Caustics** form as two moving wave patterns overlap across sand, fins, leaves and rock.
- **Ambient occlusion** uses a second, overhead depth map to estimate how much nearby rock blocks ambient light from eight directions. Under overhangs it approximates shelter.

The GPU reuses both maps across camera movements and simulation ticks. Light uses 512 × 256 maps and three shaft samples. Full uses 1024 × 512 and five samples. Mobile WebGL skips multisampling and some decorative geometry. Light caps the aquarium at one render pixel per CSS pixel before adaptive reductions. The Canvas fallback retains Side, Orbit and Above.

<details>
<summary>v98 rendering measurements and checks</summary>

| Camera motion | Median frame interval | 95th percentile |
| --- | ---: | ---: |
| v97 Orbit | 150.0 ms | 183.5 ms |
| v98 Orbit | 116.6 ms | 150.1 ms |
| v98 Drift | 66.7 ms | 83.5 ms |

One paired run in headless Chromium with software WebGL on a shared host. The phone viewport was 390 × 844 at device scale 2. Automatic chose a 439 × 950 canvas in v97 and 390 × 844 in v98. Orbit's median interval fell by 22%. This measures the complete preset change, including reduced resolution. Both versions missed frames on this host. Physical phone performance remains unmeasured.

Run `node camera-bench.cjs` with Playwright and Chromium, optionally passing a checkout directory. The driver pauses the same seed at tick 60, then times 48 animation intervals over one rotation after four warmup moves. Drift stays in place during the drag. The simulation is paused to isolate graphics. Run `node sunlight-browser.cjs` to verify all four effects change pixels, the maps stay cached while rotating, all five basins render, the perspective projection wraps, the world stays unchanged and the controls fit widths from 320 to 1440 pixels. `node aquarium.cjs` and `node shores-browser.cjs` cover WebGL and Canvas.

</details>

<details>
<summary>Mobile rendering checks · v30.1</summary>

The WebGL renderer reuses buffers and shares vertices between neighboring triangles on each swimmer. With seed `delta` at tick 50 in a 390 × 844 Chromium viewport at device scale 3, the original v30 side view uploaded 1,406,724 bytes per frame. Full now uploads 994,596 bytes. Light uploads 805,092 bytes and draws 417,050 pixels per aquarium canvas, down from 842,400. These measure rendering work in emulation. Frame rate on a physical phone depends on its browser, processor and graphics hardware.

With Playwright and its Chromium browser installed, run `node aquarium.cjs` from the project directory. Pass a site URL to check a deployment. This optional test covers WebGL, Canvas, close-ups, the brain panel, settings persistence and a slow frame at 16×. It compares the entire world state against a regular simulation step.

</details>

**[The cost of guessing](https://ssullivan.github.io/colony/oracle.html)** · Compare food maps, exact nutritional value, shuffled labels and direct steering in 24 paired seas. [Read the experiment](FOOD-ORACLE.md) or [download the same bites](oracle-bites.json) for a brain comparison.

**[World model plan](WORLD-MODEL-PLAN.md)** · How to test better forecasts, learn the consequences of disturbing a patch, and plan a return trip. See the [research note](WORLD-MODELS.md) for the papers and the original 24-world feasibility check.

## The Moving Sea · v97

In **Observe**, drag to orbit while the fish think. With the default Combined ecosystem on the hosted page, one Web Worker advances all five basins. The display blends consecutive poses by animal ID, including turns and crossings of the tank boundary. The renderer reuses two transform buffers. Only completed strokes count toward feeding, learning, reproduction and saved time.

Open **? → Aquarium detail** for the last two-second sample of draws and simulation ticks per second. The background option applies to a visible tab. Inspect, feeding, editing and basin changes wait for the current stroke and transfer the complete world back, which can briefly pause the view. Local files, unavailable storage, the 120-frame timing trial and unsupported experiment configurations use the original local stepping loop. The background option can be switched off.

WebGL now casts soft projected shadows onto sand, reuses shell meshes, animates cached kelp in the vertex shader and skips offscreen stands. Light shades the water background at one third the linear resolution. Full and Light can be pinned. The shadows approximate sunlight on the bed and do not follow the contours of arches.

| Headless Chromium, mobile viewport | v95 median / p95 | v97 median / p95 |
| --- | ---: | ---: |
| Geometry uploaded per draw, bytes | 712,812 / 712,812 | 159,536 / 159,536 |
| Main-thread drawing commands, ms | 5.4 / 9.6 | 2.8 / 8.5 |
| Next animation callback after drawing, ms | 166.6 / 200 | 150 / 183.3 |
| Simulation tick on the main thread, ms | 37.6 / 98.3 | 37.9 / 109 |

One paired run on a shared host with software graphics. The geometry reduction was 78%. The browser still missed frames. The test uses each version's default side view at tick 60, seed `delta`, 390 × 844, device scale 2. It times 50 local strokes and 30 draws with an idle callback between draws. The callback interval includes graphics and scheduling. This does not measure a physical phone or live worker throughput.

With Playwright and Chromium installed, run `node aquarium-bench.cjs` or pass an extracted version directory. Serve this folder with `python3 -m http.server 8697 --bind 127.0.0.1`. Run `node live-parity.cjs` for the full simulation comparison and `node live-browser.cjs` for camera, storage and interaction checks. Worker and local worlds had identical JSON at seven checkpoints through tick 1,500, including inherited and learned weights. The comparison uses the same initial world and no user edits.

## Living Water · v96

The aquarium uses equal world units in all directions. Choose **? → Water depth** for a 3× depth exaggeration. Drag to orbit, Shift-drag or right-drag to pan, or use two fingers to pan and pinch. **Above** fits the whole basin. **Hide controls** clears the view. Escape or **Controls** brings it back. Lighting is sampled in world coordinates. The display still enlarges small fish at a distance.

New Combined seas with distinct reefs grow curved rock passages. Each opening has a sill, two buttresses and a suspended arch. The [training export](reef-forms.cjs), visibility tests, collisions, touch, water flow and both renderers use the same ellipsoid parameters. Older saves keep their original passage geometry. [PyTorch parity test](python/check_arch.py)

## The Nursery Shores · v95

[Open the aquarium](https://ssullivan.github.io/colony/) and choose **Visit nursery** to orbit a planted bank. Try **Next bed** or change basins. The 3D view leaves chemical signals invisible. Fish still use them. Choose **Experiment → Signal overlay** to see the fields.

New Combined seas start with the full food web and planted shores. Existing saves keep their ecosystem. To start fresh, open [Families](https://ssullivan.github.io/colony/#lifespan) and choose **Set up the new 3D ecosystem**. Starting over replaces the saved sea.

[How the nursery works and six paired trials](NURSERY-SHORES.md) · [Next steps for realism and neural reflexes](AQUARIUM-AND-REFLEXES.md)

## The Family Brain · v94

[Watch families](https://ssullivan.github.io/colony/#lifespan) and inspect a grazer’s steering scores. Newborn grazers and their parents imprint on one another. Three neural outputs compete with ordinary swimming. They can follow a parent, seek kelp or charge a hunter. A charge takes energy and must connect. The initial weights are hand-set. Offspring inherit mutations and learn privately.

**Silvers and grazers can be caught from birth, including in reloaded seas.** Existing fish get no retroactive family imprint. Original draw was the default in v94. For a school of 30 silvers and 80 copepods alongside the 36 founders, choose **Food supply → Silvers + copepods · Six cells** when starting a new sea. Starting replaces the saved sea.

In six paired seas, the family brain interrupted one hunt. We measured 73 grazer offspring reaching 180 ticks with it and 70 without. More trials are needed to establish a survival effect. Hunters still lost energy much faster than they absorbed it.

[Energy audit and neural controls](ENERGY.md) · [Results by sea](energy-results.json)

## Shell marks · v93

[Read shell beds](https://ssullivan.github.io/colony/#listening) or [see what ends a life](https://ssullivan.github.io/colony/#lifespan). The v93 school started with 30 grazers and six hunters. Existing worlds retain their settings except for the v94 change to age protection. For that population, choose **36 · Extended lives** under Life history. Starting a new sea replaces the saved one.

A grazer can pick up any visible loose shell and choose a new spot using its own learned weights. There are no prescribed shapes. In one 1,500-tick sea, fish released 71 shells and encountered another swimmer’s work in 125 observation windows. Shared meaning remains unproven. [How placement, learning and mortality work](SHELL-MARKS.md) · [Three runs on the same seed](coast-results.json)

## Training tanks · v92

Open [the lightweight gyms](https://ssullivan.github.io/colony/gyms.html) to watch one exercise at a time. Try **+20 trials**, then **Compare**. The shell writer receives private information, decides where to leave a third shell and swims away. A reader arrives later. With learning frozen, trained pairs answered 2,460 of 3,072 probes correctly. Misleading the writer dropped that to 182.

[Watch the attention heads](https://ssullivan.github.io/colony/gyms.html#memory) as a fish learns a delayed light cue. The new Transformer solved this small task but predicted ordinary sea sensations less accurately than repeating the current observation. It remains optional in the Combined sea. [Methods, controls and timing](GYMS.md)

## The Listening Brain · v91

Choose **Read shells** and scroll to the controlled lesson. Two callers use the same signal for opposite things. Can a grazer transfer what it learned from them to a row and a triangle of shells? Reverse the lessons, rotate the marks or remove a shell. The panel also shows what your live grazers have learned.

Across 1,488 stationary probes, readers chose the learned direction 1,240 times and abstained 248 times. The carrier followed a script. [Read the shell, call and hunting experiments](LISTENING.md) · [Talking-room results](communication-results.json)

## The Learning Hunter · v90

[Train a twin](https://ssullivan.github.io/colony/#hunters). Choose a hunter and let a copy miss three times. Reverse the next crossing, then transfer just its aim or just its tactic weights to a third fish. Scroll down to inspect the live animal and recent attempts. The trial leaves your sea untouched.

Combined hunters now learn from failed pursuits, defended bites and empty ambushes. Each keeps 58 private neural weights. On 2,160 controlled crossings, copies trained on three misses made 448 contacts. Frozen copies made 392 and a fixed lead made 420. After six misses the score fell to 412. In eight paired seas, 7 of 24 founding hunters survived in both the learning and frozen groups. [Methods and limitations](HUNTING.md) · [All 40 swims](hunter-learning-results.json)

## The Emergence of Language · v87–89

[Listen to a school](https://ssullivan.github.io/colony/?lab=voices), train an independent decoder and replay a call to a copy of a receiver. The Signal Observatory can start with 36, 63 or 108 swimmers or read a copy of your saved Combined sea. It never writes to the pond.

Eight recorded calls from fish that detected predators changed a receiver’s motor command in safe water. So did all seven available comparison calls from the same senders. We have evidence that fish respond. We have yet to identify a shared warning signal. [Read the decoder and playback study](VOICES.md).

## The Living Reef · v86

[Explore the reef](https://ssullivan.github.io/colony/#living-reef). Each basin has 24 scented beds. At dawn and dusk the feeding beds fold into cover for ambush hunters. Preview the next turn, select a bed or watch the fronds in the aquarium. New Combined seas use the reef. Existing drift ponds can add it without restarting.

In 18 paired seas, 66.67% of the founding grazers with 2,048 sparse cells survived to tick 900, compared with 63.74% without the extra forecasts. The uncertainty still includes no difference. [Read all six comparisons and reproduce the swims](LIVING-REEF-86.md).

[Predator learning research](PREDATOR-LEARNING.md) examines why a missed lunge, a defended bite and an empty hunting spot need different feedback.

## Seven Forecasts · v85

[Inspect the 2,048-cell circuit](https://ssullivan.github.io/colony/#sparse) in a Combined sea or [compare both sizes](https://ssullivan.github.io/colony/?lab=associations) without touching your saved pond. Each grazer uses one pattern to forecast danger, collisions, skin discomfort, meals and what follows a call. It learns how much to trust each forecast. Silence the input in a copy to see how the next movement changes.

In 12 matched seas, the 512-cell network changed 1,921 of 10,841 sampled commands. The 2,048-cell network changed 1,950. The larger layer had little advantage in prediction error, and a single learned adjustment beat both on several tasks. Combined uses 2,048 cells with 104 winners. The original 512-cell taste circuit retains its weights. The smaller forecast network remains available in the comparison lab. [Read the comparison and reproduce it](experiments/live-sparse/README.md).

**[Do the forecasts help fish survive?](https://ssullivan.github.io/colony/fitness.html)** Compare survival and adult offspring in 24 matched seas, inspect individual pairs or download the counts. [Read the methods and results](FITNESS.md).

## A Mind of Its Own · v84

[Swap one lesson between twins](https://ssullivan.github.io/colony/#synapses). Combined swimmers now generate dreams from recurrent weights, learn trust through voice and signal weights, and adjust taste from delayed gut feedback. Each newborn starts with private, untrained connections for these lessons.

In a controlled test across 24 newborn seeds, swapping only the taste circuit reversed the meal choice while the social response and dream forecast stayed fixed. The other two circuits passed the same isolation test. [See the isolation tests](SYNAPSES.md) and the [separate survival and reproduction study](FITNESS.md).

**Older saves** keep the fish and their navigation. The replaced dream, social and taste stores start fresh.

## Another Way · v83

[Restore one connection in a fish’s brain](https://ssullivan.github.io/colony/#place-cells) and see its preferred direction change. Combined swimmers now learn routes, meals and temporary closures in their own neural weights. A swimmer that keeps pushing against a barrier can back away and follow another route it has swum before. No route weights pass to newborns.

Across four practice seas, arrivals went from 2 to 36 in 48 flat swims and from 0 to 18 in 48 deep swims. Restoring inhibited connections after each stroke reduced arrivals to 3 in each group. [Methods and limits](ANOTHER-WAY.md) · [Results by sea](place-practice.json) · [Newborn trial plan](COMPASS-NEWBORNS.md)

## The Moving Sea · v82

[Stir the water](https://ssullivan.github.io/colony/#moving-sea) in a copy of your basin. Drag through a school, change depth and toggle fish wakes. Fish now push the water with each stroke. The same 3D current moves other swimmers, carries food and scents, and changes the flow they feel on their skin. New Combined seas use it by default. Older saves can opt in, and phones can switch to lighter currents without restarting.

A fish pressing against a wall now estimates how far it slid along it. Across 36 flat blocked-route practice layouts, the fraction of strokes with a remembered meal rose from 41% to 87%. Arrivals stayed at two. [Physics and results](MOVING-SEA.md) · [PyTorch training example](python/README.md#the-moving-sea--v82) · [Water runs](liquid-seas.json) · [Navigation runs](liquid-navigation.json)

## Feeling Free · v81

[Try the touch test](https://ssullivan.github.io/colony/#feeling-free). See what presses against a fish’s skin, erase its private lessons and try each of eight moves in a copy. **Release swimmers** adds a trained touch model to the Combined brain alongside the five-stroke planner. Each grazer can adjust its own predictions after a stroke. Route planning also offers a fixed twin.

In 12 new seas the rate of repeated reef contacts fell about 24% compared with v80. The fixed twin did about as well. Personal learning improved forecasts during repeated touches, with no clear advantage after a break or for survival. [Methods](FEELING-FREE.md) · [Matched memory tests](release-memory.json) · [Free swims](release-live.json) · [Training and test data](release-v81.json.gz)

## Before Impact · v80

[Try six moves](https://ssullivan.github.io/colony/#before-impact). A fish can now forecast where it will end up and whether a move will hurt. Pick a turn, brake, rise or dive. Reveal the next five strokes. Use **Release graduates** to put the optional planner into the Combined brain.

In 1,478 recorded approaches, 151 of its choices led to a painful strike. Continuing led to 307. Braking every time led to 120 but sacrificed much more movement. In free swims across 12 paired seas we found no clear survival advantage. [Methods and limitations](BEFORE-IMPACT.md) · [Training and test data](impact-v80.json.gz) · [Free swims](impact-live.json)

For the Colony and Compass comparison, the [visibility schedule and seeds](visibility-v78.json) stay fixed. The [Python reader](python/shared_water.py) replays the [shared protocol](VISIBILITY.md) without a simulator dependency.

## Field School · v79

[Try a forecast](https://ssullivan.github.io/colony/#field-school). A 12-cell recurrent network learned from fish swimming in 12 seas. Compare a graduate with its twin, erase memory for one stroke and reveal what happened next. The optional Field School mode uses this forecast when deciding whether to slow down near an obstacle.

On 255,966 forecasts in 12 different seas, the graduate reduced mean squared error **25.1%** versus always predicting murk. Private learning caught more clearings but added false alarms. Only nine inspections were possible in live trials, so better navigation remains unproven. [Methods and results](FIELD-SCHOOL.md) · [Download observations](https://ssullivan.github.io/colony/field-v79.json.gz) · [PyTorch](python/README.md)

## Tide School · v78

[Compare a graduate and a beginner](https://ssullivan.github.io/colony/#tide-school). Each graduate spends 336 strokes learning whether the water will clear. Try opposite histories ending at the same visibility, then release graduates into five basins with moving bands of sediment.

School changed when fish waited. In worsening visibility graduates saved 6.2 strokes on average but had fewer contact-free arrivals. In 12 live seas, graduates made better forecasts than beginners early on. A constant prediction of murky water beat both overall. This experiment remains optional. [Methods and controls](TIDE-SCHOOL.md) · [Shared schedules and seeds](visibility-v78.json) · [Compass replay instructions](VISIBILITY.md) · [PyTorch](python/README.md)

## A Second Look · v77

[Try a crossing](https://ssullivan.github.io/colony/#look-around). Two fish remember a meal behind rock. Each has to gather its own views. One learns whether it pays to slow down. Change the water, swap practice histories or try a twin that waits without turning.

When the water briefly cleared, the trained fish chose the open passage **384 times in 384 trials**. Swimming on gave 209 correct choices. Waiting without turning also gave 384. In lasting murk all groups scored 50% and the trained fish saved seven strokes on average over always looking. In 12 free-swimming seas only nine inspections started and neither completed look revealed distant rock. The new modes remain optional. [Methods and results](SECOND-LOOK.md) · [PyTorch](python/README.md)

## The Blind Fork · v76

[Swap a fish’s memory of the reef](https://ssullivan.github.io/colony/#blind-fork). One glance shows a blocked passage before the water clouds over. Watch the fish project a route, switch which passage is open, or let the memory expire. The same rock shapes can appear in Sunlit Reef and Violet Narrows.

On 768 new crossings, fish with the correct survey chose the open channel **768 times**. Removing that first view gave **384** correct choices. Giving them the opposite survey gave **zero**. In 12 free-swimming seas earlier surface observations changed just **2 of 4,399** route commands. Both the split reefs and surface memory are optional. [Methods and controls](BLIND-FORK.md) · [PyTorch](python/README.md)

## The Way Around · v75

[Compare two routes](https://ssullivan.github.io/colony/#detour). A fish remembers a meal beyond a reef. Its world model projects turns through the surfaces it can see, using its own estimates of speed, turning and drift. Watch the predicted paths, flip the obstacle cues, or turn off the pressure control.

The planner and a simple rule that aims for a clear opening each arrived **768 times in 768 crossings** with depth control. The simpler rule had **767 contact-free arrivals versus 676**. The single rock gives little reason to plan ahead. Both route planning and [eight-piece shell memory](https://ssullivan.github.io/colony/#under-kelp) are optional in Combined seas. [Methods and free swims](WAYFINDING.md) · [PyTorch](python/README.md)

## Out of Sight · v74

[Watch two fish turn back](https://ssullivan.github.io/colony/#out-of-sight). A single glimpse of algae precedes an escape. Reverse the memory, remove the patch, or let the fish learn how long to search from four earlier encounters. Each dotted ring marks the fish's own estimate.

With its own memory, the fish took the shorter turn **1,146 times in 1,152 trials**. Flipping the remembered side reduced that to 18. Tracking rotation alone also scored 1,146. In 12 free-swimming worlds only 69 founding grazers searched for a lost patch, with no clear gain in meals or survival. **Remember the patch** remains optional. [Methods and controls](OUT-OF-SIGHT.md) · [PyTorch](python/README.md)

## Reading the Current · v73

[Race two copies of one fish](https://ssullivan.github.io/colony/#current). Both know their own swimming strength. One remembers how quickly the reef gets closer compared with the water it feels. Give them a strong tail current, then let the flow bend around the rock. The new graph follows their actual thrust stroke by stroke.

Watching the reef helped in a straight channel. With the sea's rock deflection, the gap shrank to **576 versus 561 meals** in 576 attempts. Across 12 free-swimming worlds, the feeding and survival differences were uncertain. **Watch the reef** remains optional. Kelp and reef algae now bend with local currents in both renderers. [Experiment and limitations](CLOSING.md) · [PyTorch](python/README.md)

## Before First Contact · v72

[Try two copies of a swimmer](https://ssullivan.github.io/colony/#practice). Can it learn its own strength before it ever touches a reef? Give it up to 40 strokes in open water, then erase or swap its memory. Compare the water pressure it predicted with what it felt.

Fish with their own swimming memory gathered **383 of 384 meals** in a 72-tick lane, compared with 331 after erasure. Across 12 free-swimming worlds they collected 228 reef meals versus 203 when only swimming memory was cleared. That difference and the survival effect were uncertain. **Learn while swimming** is optional in Combined food-web seas. [Methods and controls](PRACTICE.md) · [PyTorch](python/README.md)

## The Gentle Grazer · v71

[Try a landing](https://ssullivan.github.io/colony/#graze). Two copies of a swimmer approach edible algae on a sloping reef. Swap their motor memories, change the current or erase practice. A hard hit scatters the food. A gentle touch earns a meal. To try this in the five basins, choose **Set up a grazing reef**. The panel can also take a copy of a live grazer into the lane.

With 72 ticks to reach the patch, practiced fish earned **364 of 384 meals** versus 330 with a tuned fixed stroke. The gap was uncertain with shorter or longer deadlines. In free swimming, only 152 of 1,116 founding learners got a lesson. They showed no clear advantage over fixed caution, so grazing stays optional. [Methods, controls and results](GENTLE-GRAZER.md) · [PyTorch training interface](python/README.md)

## Living Reefs · v70

[Try a touch](https://ssullivan.github.io/colony/#touch) or [visit the original tanks](https://ssullivan.github.io/colony/?width=960). The default tanks span **1,440 × 720 × 180**, with 50% more water and a separate save for each width. Open Map to visit the coral towers, root forest, rock shelves, basalt ravine and seagrass banks.

In a new Combined sea, a gentle brush can reach the brain without triggering pain. Hold a touch in the Observatory, bank the fish and watch the active skin regions change. Choose **Last stroke in the sea** to read the real swimmer. [How the physics works and what the return experiments found](LIVING-REEFS.md) · [PyTorch training interface](python/README.md)

## The Adaptive Decision Maker · v69

[Compare two memories](https://ssullivan.github.io/colony/#learning-safety). Rose was safe a while ago. Honey was safe just now, but it’s farther away. Two fish with identical memories of Rose and Honey can turn in opposite directions because they learned different lessons about how long colors stay reliable.

Choose **Set up a reef** to try the new anemone controller in a Combined sea. Across 12 paired seasonal seas, the new controller took 103 fewer stings than fast touch. The same ranking rule with fixed weights took 39 fewer stings again. We found no clear advantage for learning the weights in these seas. Survival and reproduction were inconclusive. [Study, controls and limits](LEARNING-SAFETY.md)

## Body or Current? · v68

[Try the matched swim](https://ssullivan.github.io/colony/#body-current). A weaker swimmer in still water and a healthy swimmer fighting a current can see exactly the same kelp go by. Move both to calm water. Which one should push harder?

New Combined seas keep separate estimates of propulsion and drift. In 384 matched pairs, separating the two cut average travel error after transfer from 11.45% to 6.47%. It helped most when the current had fooled the earlier learner. In 12 paired open seas, neither survival nor reproduction improved conclusively. [Study, controls and limits](BODY-OR-CURRENT.md) · [PyTorch adapter](python/)

[Can a fish remember safety?](BODY-OR-CURRENT.md#can-a-fish-remember-safety) A separate diagnostic checks what an anemone memory records and whether the next turn uses it.

## Learning to Swim · v67

[Try a change in fin response](https://ssullivan.github.io/colony/#optic). When each stroke carries a fish less far, can it learn to push harder? Follow two swimmers past the same kelp, freeze one learner or give it a different fish’s view. Restore normal fins to see the short-lived aftereffect.

New Combined seas estimate travel from water moving over the body and repeated views of kelp. In a straight lane, 96 swimmers cut mean distance error from 35.8% to 7.6% after a reduction in fin response. Across 12 paired open seas the correction changed thrust on 24% of strokes without a clear survival advantage. [Experiments and limits](LEARNING-TO-SWIM.md) · [PyTorch adapter](python/)

## The Taste of a Place · v66

[Swap two place memories](https://ssullivan.github.io/colony/#homecoming). A fish remembers where it swallowed a meal before it knows how it will feel. New Combined swimmers can revise the value of that site when their stomach responds, even if they have since left the basin. Choose **Remember presence only** under **Meal sites** for the original rule.

In 288 controlled starts with two known positions and no visible targets, copies reached the helpful site first 287 times with learned values, 143 times after erasure and zero times after exchanging the two values. Across 12 matched free-swimming seas, this changed route suggestions without a clear gain in survival or offspring. [Read the methods and free-swimming results](RETURN.md).

[Zebrafish brain maps](ZEBRAFISH.md) · What researchers have traced in a real fish, what they have recorded, and how to test motor adaptation in Colony.

## The Outer Sea · v65

[Explore the five basins](https://ssullivan.github.io/colony/#outer). Follow the tide beyond Amber Reach into **Violet Narrows**, where dim light and dense kelp limit visibility. **Jade Banks** opens into brighter water with a central upwelling. Pick any basin on the map or use the aquarium selector. The map shows currents, crossings and returning travelers.

A new Combined sea has 67% more water. Each basin is still 960 × 720 × 180. The original three have 22 founders each and the two outer basins have 21 each, including three hunters per basin with predators on. The smaller school still has 63 founders. Fish can carry their own learned preferences between basins and recover local place memories on return. Water and dissolved tracers mix across each open passage.

Existing saves keep their size. Choose **Set up five basins** on the map to start a new sea, or choose **Three · Original** under **Sea size** to use the previous layout. The additional basins have their own food supplies and run every tick. Total food capacity and simulation cost can increase. Earlier experiments use their original layouts.

Run `node expanse-check.cjs` to check a round trip through all four passages, founder counts, live migration and energy accounts. Run `node expanse-browser.cjs` with Playwright and Chromium to test both renderers and save restoration.

## Moving Water · v64

[Try the depth and current controls](https://ssullivan.github.io/colony/#water). Fish carry momentum, feel water slip over their skin and sense changes in pressure, temperature and light. Try the same target at the surface and in deep water. [Physics and matched trials](MOVING-WATER.md) · [PyTorch training engine and fish-exam adapter](python/)

## The Pleasure Center · v63

**[Try a preference](https://ssullivan.github.io/colony/#pleasure)**. Change hunger after four good experiences. Swap the pleasure estimates between foods or give an unexpectedly bad meal. The inspector shows current pleasure, anticipation and surprise.

In controlled swims, hungry copies with a learned preference reached the farther amber first on 288 of 366 starts. Erasing that memory gave two. Nearly full fish with the same preference reached it first eight times. In free swimming we found no clear reproductive advantage. [Read the controls and results](THE-PLEASURE-CENTER.md).

## The Price of Time · v62

**[Swap two fish’s memories of time](https://ssullivan.github.io/colony/#tempo)**. Teach two fish the same successful deliveries with different delays. Transfer only what they learned about duration. Try a disrupted approach, then test the same question on residents of your own sea.

The new builders learn from interrupted attempts and time spent. In 12 new matched seas they spent half as many strokes lining up pushes and finished 329 shelters, up from 241. Carry-only fish still finished 387. We found no clear advantage in how many young reached adulthood. [Read the experiment](THE-PRICE-OF-TIME.md).

## The Approach · v61

**[Compare two swims](https://ssullivan.github.io/colony/#approach)**. Move the starting fish to the wrong side of a shell and watch the learned controller turn around it. Then try tilting the fins. **Set up a sea** offers the trained builder and an optional inherited roll control. Inspect a swimmer to see roll, pitch and yaw rate.

On 1,024 isolated courses the learned approach landed 977 shells, up from 163. In 12 matched seas the new builders finished fewer shelters than the previous practised builders, 223 against 360. Adding roll gave 210, with no clear difference from the same builders swimming upright. [Read the training method and tradeoffs](THE-APPROACH.md).

## A Little Push · v60

**[Nudge a shell](https://ssullivan.github.io/colony/#nudge)**. Change the angle, try a pebble and put a second piece in the way. Choose **Set up a sea** to give each builder its own learned choice between nudging and carrying. Fish can push pieces into a nest, knock them over the edge, or send another piece sliding.

In 12 paired seas, builders with push practice finished 360 shelters. Beginners finished 252. Fish restricted to carrying still finished 404. The new reinforcement learner also lets a fish weigh pressing a rim against waiting for its next visit. [Read the results, controls and limitations](A-LITTLE-PUSH.md).

## Behind the Kelp · v59

**[Take a pebble while a fish is looking away](https://ssullivan.github.io/colony/#sequence)**. Watch it search, erase its object memory, or try the same controller in open water. The page includes a map of the Combined brain and a test of quantity across separate sights and mouth contacts.

The optional neural builder scores targets and controls turn, thrust, dive and grip. Each swimmer learns when to brace a shelter. In 12 matched seas it finished 389 shelters, compared with 380 after erasing object memory and 440 with scripted controls. [See what the network learned and where the rules remain](BEHIND-THE-KELP.md).

## Cause and Quantity · v58

**[Try Shell school](https://ssullivan.github.io/colony/#school)**. Can a fish trained with single objects recognize groups of a new shape? Choose **Starfish** and switch between shell and mixed lessons. In 2,048 new starfish images, the mixed learner got every count right. A pinhole in each shell fooled both learners every time.

Then see whether pressing helps a nest hold, reverse the rule and compare three kinds of memory. **Start a school** prepares a new Combined sea with a separate learner in each builder. In twelve steady seas, mixed lessons and shell lessons both produced 411 shelters against 412 with fresh eyes. [Methods and limits](SHELL-SCHOOL.md)

## The Missing Shell · v57

[Take a shell while a fish is away](https://ssullivan.github.io/colony/#missing), then choose **See first return**. A builder can remember the patches it cannot see. Moving a shell can fool it into seeing two. In 12 open-water seas with surges, builders with a picture finished 482 shelters against 444 using the current view alone. Survival showed no clear advantage. [Read the tests](MISSING-SHELL.md).

## The Nest Builders · v56

**[Can a fish count shells?](https://ssullivan.github.io/colony/#nests)** Try four shells, then switch between **Deliveries** and **Time alone**. Each fish practises before it tries a second shelf. Change its swimming speed to see whether it remembers deliveries or relies on time.

Choose **Set up nesting fish** to let grazers carry shells in a three-basin sea. A carrier slows down and cannot feed. Neighbours can add pieces to the same nest. A braced rim protects nearby fish for 150 ticks.

We programmed the pickup and return routine. Fish learn when to brace the rim. Delivery memory got the first attempt right in 288 of 288 controlled cases, versus 188 for the timer. It reduced attempts in open water, with no clear survival benefit. [Methods and results](NESTS.md)

The [silver school](https://ssullivan.github.io/colony/#shoal) can also steer by three new estimates of danger. [Compare four forecasts over 12 fresh seas](SILVER-SCHOOL.md#remembering-the-last-sighting--v56).

## The silver school · v55.1

**[Meet the silvers](https://ssullivan.github.io/colony/#shoal)** and choose **Set up a silver school**. These gold-tailed forage fish school together, eat copepods and flee hunters. Open the food web again to watch the six memory cells of an individual fish as it learns to predict danger.

Across 12 matched seas, forecasts changed 1,055 pursuit strokes. A simple running rate predicted sightings more accurately, and we found no clear population advantage over reflexes. You can try both or mute the forecast while the brain keeps learning. [See the three-way comparison](SILVER-SCHOOL.md).

## The First Hunt · v55

**[Meet the copepods](https://ssullivan.github.io/colony/#copepods)** and choose **Set up a sea with copepods**. Look for cyan specks. Zoom in to see them kick through the water. Copepods have no neural network. They graze on algae, grow, reproduce, run out of energy and get eaten by both grazers and young hunters. Food, tissue and waste all count in the basin ledger.

**[Follow the first hunt](https://ssullivan.github.io/colony/#food-web)** to compare the same hunter across two childhoods. In **Plankton first**, young hunters compete for plankton before switching to fish at age 180. In **Prey only**, they start by hunting eligible fish. Pick an individual to see its first catch and how long it lasted. In a live sea, use **Follow** to see a hunter’s plankton meals and taste memories.

At tick 500, 142 of 180 hunters survived with Plankton first and 175 with prey only. When harmful plankton meals were made neutral after swallowing, 176 survived. The fish could still make poor choices. This control suggests that harmful meals explain much of the early survival loss.

The copepod pilot ran for 15 days. All 36 basins still contained copepods at the end. The new food webs remain opt-in while we study predator persistence. Long lives with the original food draw remains the default.

[Results and methods](THE-FIRST-HUNT.md) · [Fish ecology research](FISH-ECOLOGY.md) · [Rivals, neighbours and hunting partners](FISH-BEHAVIOR.md)

## The Living Food Web · v54

[Trace the food web](https://ssullivan.github.io/colony/#food-web). Pick a sea and a basin to see how sunlight becomes food and where the energy goes after a meal. Scroll down to switch hunter diets and scrub through 100 days of population counts. The dotted red line marks the first time a population disappeared. **Set up a living sea** starts a new experiment with your chosen diet.

Try **longwater-0 → Prey only**. The sea has 32 hunters on day 100. Checking every tick reveals that it lost its last hunter on day 30.36. A grazer can have a hunter offspring, so the final count hides the gap.

Across 12 seas per diet, the energy accounts balanced and the founding grazers’ mean median lifespan stayed within 10% of v53. Both populations lasted continuously in 8 seas with prey only, 7 with contact feeding and 8 with larger meals. **The food web stays optional.** Long lives and the original food draw remain the defaults. The animals gained no new senses.

[Study, raw data and checks](THE-LIVING-FOOD-WEB.md) · [How to compare a pool-raised family with Colony fish](TRAINING-POOL.md)

## A Longer Life · v53

[Compare lifetimes](https://ssullivan.github.io/colony/#lifespan) in 24 new paired seas. Drag the day slider, switch from founding grazers to the whole population, or follow the same grazer under both sets of rules. In a new Combined sea you can also track how many of your founders are alive and how many of their offspring reach adulthood.

**Long lives was the default in this study.** Both roles spent 40% less on ordinary metabolism. Grazers were protected from capture until age 180 and bred later and less often. Age protection ended in v94. To replay the previous setting, choose **Life history → 108 · Original** in setup.

The mean of the founding grazer medians rose from **655 to 1,045 ticks**. Grazer numbers averaged 1.8% higher from day 12 through day 30. Hunters survived to the last census in all 24 Long lives seas. The final grazer census alone was up 20.9%, just outside the target band. Founders averaged 18.3 meals instead of 10.7, but fewer of their offspring reached adulthood by day 30. The study leaves the value of memory open.

[Methods, uncertainty and food web plan](A-LONGER-LIFE.md) · [Paired records](longevity-results.json) · [Run the study](longevity-study.cjs)

## Safe in the Shade · v52

[Try the light test](https://ssullivan.github.io/colony/#safety). One approach triggers an alarm in sunlight. A lookalike passes safely in shade. Add quiet encounters, silence the safety memory or move the alarm into shade. You can also inspect the light in a slice of the live water column through your grazer.

When both alarm and safety used local light, **422 of 1,116** observers dodged only in the alarm setting. Moving the alarm removed every split. When only safety used light, moving the alarm made no difference. Those grazers had learned where to relax.

In 12 open seas, only 294 of 14,734 repeat sightings spanned a large light change. Ignoring light gave slightly lower forecast error. Survival gains remain uncertain. To try the optional rule, choose **Learn both in light** and **Apply to all basins**. [Read the study](SAFE-IN-THE-SHADE.md).

## The Approaching Shadow · v51

[Test the shadows](https://ssullivan.github.io/colony/#shadows). Two harmless swimmers approach at the same apparent speed. A grazer has seen one set of spots before a predator alarm. **Swap memory** to change which pattern it fears. Try **Lookalikes** and reverse the lessons under **Which cells remember?** to see how one encounter can change the response to another.

The Combined brain can reuse its 512-cell taste wiring for an early visual warning. Choose **Learn markings** and **Apply to all basins** to try it in open water. The new sense starts off. Across 12 seas, learning caught **31.1%** of upcoming alarms at the dodge threshold, compared with **20.8%** for motion alone. False alarms fell from **8.0% to 5.8%**. Motion ranked threats better overall, and survival differences remained uncertain. [Read the experiments](THE-APPROACHING-SHADOW.md).

## The Patient Grazer · v50

[Meet the twins](https://ssullivan.github.io/colony/#patience). A rival beats one twin to a meal. The other gets its food quickly after a light touch. Both eventually eat the same food. Now watch them choose between testing and eating at an unfamiliar anemone. **Swap memories** exchanges only their records of timely and missed meals.

Across 16 seas, experience changed **625 of 2,184 ordinary choices**. Survival was 38.1% with learning, 34.6% with inherited preferences and 37.4% with testing at every eligible opportunity. The difference from always testing remains uncertain.

The optional feeding rule adds brief tentacle closures, an inherited tendency to wait and personal estimates of danger and the chance of getting a meal in time. Choose **Learn from touch** and **Apply to all basins** to try it. [Read the experiment](THE-PATIENT-GRAZER.md).

### Seven forecasts from one sparse layer

[Explore 512 versus 2,048 cells](https://ssullivan.github.io/colony/#shared). The new offline pilot replays body sensations and responses to calls. At roughly 5% activity, expanding to 2,048 cells took **4.7 times the CPU time** for the projection and seven readouts. The wider model showed no consistent advantage. The live Combined brain retains its 512-cell food circuit.

A [second experiment](experiments/trust-sparse/README.md) tested how much to trust the correction in six new seas. One learned bias matched the 512-cell danger predictor. Neither reliably ranked a future alarm above a quiet interval when both started without a danger cue. [Pilot and benchmarks](experiments/shared-sparse/README.md) · [Mushroom body design](MUSHROOM-BODY.md)

## The Curious Fin · v49

[Try a fin tap](https://ssullivan.github.io/colony/#inquire). A grazer sees a neighbor recoil. It can check another anemone of the same color, pay one energy and risk a sting. Press **Replay** to follow the swimmer, then **Make Rose safe** to see what happens when the world changes before it can check.

Across 16 seas, checking the matching color answered **52 questions** versus 22 for tapping the nearest eligible colony. Those lessons changed 30 of 684 later predictions about neighbors with a different tail. Matching taps increased stings over usual steering and showed no clear survival benefit. [Read the study](THE-CURIOUS-FIN.md).

Choose **Tap matching color** and **Apply to all basins** to try this optional rule in a live Combined sea.

## Body Language · v48

[Read the tails](https://ssullivan.github.io/colony/#tails). A forked tail and a fan tail hold the same curl. Only one of the two test colonies stings. Choose **Reveal**, then **Change sea** or **Swap memories**.

For neighbors from the other population, learning the two associations separately reduced prediction error from **0.513 to 0.233** across 16 seas. A neutral guess scored 0.250. Only 83 of 812 sightings had relevant prior evidence. Survival differences remained uncertain. [Read the study](BODY-LANGUAGE.md).

Choose **Learn by tail** and **Apply to all basins** to try the optional populations in a live Combined sea.

## A Second Look · v47

[Watch a reaction](https://ssullivan.github.io/colony/#look). A neighbor curls beside an anemone. Does it relax on the next stroke? The observer can now use its own memories of pain and movement to interpret the difference. Try **Swap memories**, then **Miss second look**.

In 16 new seas, learning from the duration of a curl reduced prediction error by **25%** compared with waiting alone. A hand-written shortcut tested afterward did much better. Energy and survival gains were uncertain. [Read the study](A-SECOND-LOOK.md).

The optional live rule works with the Combined brain, individual recognition and ripple sense. Choose **Apply to all basins** in the lab to try it.

## A Ripple in the Water · v46

[Send a ripple](https://ssullivan.github.io/colony/#ripple). Send three snaps, then a surge of equal strength. Watch three copies of the same grazer respond. Try **Snap + sting** or let the water go quiet for 400 ticks.

Grazers can now feel nearby tail strokes and closing anemones. They inherit a startle threshold and learn to quiet their reflex. In 16 seas, learning separate responses cut startles from **2.07 to 1.08 per grazer** compared with a fixed reflex. It also made body language easier to interpret, although the original sea still had the fewest misleading reactions. Survival gains were uncertain. [Read the results](A-RIPPLE-IN-THE-WATER.md).

The ripple sense is optional in the Combined sea. You can enable it in the lab or choose a rule under Restart.

## Familiar Faces · v45

[Meet two neighbors](https://ssullivan.github.io/colony/#faces). Both recoil beside the same anemone. One has given reliable warnings before. The other has given false alarms. **Swap histories** to see whether the decision follows the spots or the experience.

In 16 free-swimming seas, grouping anemones into gardens raised sightings of previously checked markings from **56 to 174** with ordinary warning strength. Giving each pattern a separate trust score showed **no clear advantage** over pooling all neighbors. Only 39 familiar sightings got a follow-up check in the recognition group. [Read the experiment](FAMILIAR-FACES.md).

Choose **Recognize markings** and **Plant in all basins** to try it in the live Combined sea. Restart can vary the layout, trust rule and seasonal changes independently. Existing seas stay as they are until you opt in.

## A Change of Tide · v44

[Reverse the reef](https://ssullivan.github.io/colony/#tide). Rose used to sting. Reverse the colors and choose **Watch a visit** three times. Try again with **Look away** checked. The lab also lets you inspect 120 real decisions that changed when we removed one witnessed lesson.

In 24 seas, **29.1%** of previously wary grazers accepted the newly safe color on a later test with fast touch learning and sight. Fast touch alone reached **23.7%** and the original memory reached **3.0%**. The observers took fewer stings. Survival remained uncertain. [Read the experiment](A-CHANGE-OF-TIDE.md).

To try it in the live Combined pond, choose **Watch neighbors** and **Seasonal**, then **Add to all basins**. The color change is hidden from fish. The original settings stay in place until you opt in.

## The Stinging Reef · v43

[Borrow a memory](https://ssullivan.github.io/colony/#anemones). Choose a color, transfer a sting memory, then test another color. Open **Swapping memories in open water** to inspect all 24 seas. To add the colonies to a Combined sea, choose **Remember touches** under **In the live sea**.

Among 1,498 grazers alive at the split, fish given memories from their own sea took **15% fewer stings** than fish given memories from a sea with different dangerous colors. The two groups passed up approaches about equally often. Keeping personal memories beat erasing them on direct anemone energy in all 24 seas. Survival remained uncertain. [Read the transplant study](REEF-LEARNING.md).

## Curiosity · v42

[Follow the flashes](https://ssullivan.github.io/colony/#curiosity). Watch three experts learn to predict the direction of a current. In eight seas, adapting the mixture reduced prediction error by 32% versus equal weights. Fish that sought learning progress spent a smaller share of their curiosity turns on random flows than fish that sought surprise. Neither strategy clearly improved survival. Both habitats are optional and work together in the Combined brain. [See the controls and scores](REEF-LEARNING.md#curiosity--v42).

## The Personal World Model · v41

[Look eight strokes ahead](https://ssullivan.github.io/colony/#future). Pick a swimmer, choose **Test on a copy**, then **Next forecast**. Compare the amber prediction with the green reading. The copy keeps learning while the live world stays paused. **Biggest miss** recalls the largest error across ten senses. **When two plans disagree** shows all 24 recorded decisions on the hosted page.

Across 35,936 measurements in eight fresh seas, personal forecasts reduced mean squared error by about 9.5% compared with carrying the present reading forward. Movement choices improved immediate cost four times, tied 18 times and worsened it twice. The new gut predictor was less accurate than the existing taste estimate. New Combined seas run **Forecast only**. The steering experiment is optional. [Read the methods, limitations and measurements](PERSONAL-WORLD.md).

## The Associative Mind · v40

[Run the twin test](https://ssullivan.github.io/colony/#twins). Give copies of one swimmer the same two smells. Pair one smell with a tap on the left flank. After 160 quiet ticks, present the scent again in safe water. Switch the scent, erase the event and odor memories, then transplant them into a neutral copy.

Across 96 grazers in 12 seas, the cue-specific turn changed by 0.844 units. Erasing both new memories reduced that to 0.00002. The withdrawal rule is programmed. Its trigger depends on the animal’s own history. The GRU and selective SSM remain in the Combined brain. The three new predictors use surface proximity, scent and recent events. [See the memory interventions and the matched comparison of experts](ASSOCIATIVE-MIND.md).

Use **Contact prediction** under **In the live pond** to enable a mixture or an individual predictor. The default keeps v38 steering. The twin experiment runs independently on copies.

## The Learning Grounds · v39

[Open the feeding map](https://ssullivan.github.io/colony/#grounds). Start 18 replenishing beds per basin with the current fish. They intercept ordinary spawns, with no new food allocation. In six pilot seas the share of founding grazers with two chances to reuse a lesson increased from 2.87% to 7.17%. Net energy fell. Grounds remain optional. [Read the feeding study](ASSOCIATIVE-MIND.md#the-learning-grounds--v39).

## The Feeling Body · v38

**[Open a body map](https://ssullivan.github.io/colony/#body)**. Select a swimmer and tap its left or right flank. Compare the next turn with the new signals muted. Snout, tail, back, belly, gills and gut have their own channels too. Probing a copy leaves the live pond untouched. A new Combined world uses the body map. Existing v37 worlds can opt in with **Add body signals**.

In **Change the live sea**, try letting a grazer pursue a single visible food. In a separate 24-seed study this gained energy and increased harmful bites. The default keeps combined steering. Try **Choose a new school size** to start with 63 founders and recovery between broods. The smaller population lived longer in a pilot, with fewer hunters remaining. These tests measure simulated behavior and do not establish sentience.

[Read the experiments, controls and limitations](THE-FEELING-BODY.md) · [Plan for learning during a lifetime](LEARNING-LIFETIME-PLAN.md)

## Amber Reach · v37

**[Explore the map](https://ssullivan.github.io/colony/#reach)**. Choose **Amber Reach** or follow a traveler from the crossing log. Look for gold particles rising between the fan kelp. Two upwellings replenish nutrients and carry fish and drifting food upward. The broad central channel separates the two arches. The **[pilot controls](https://ssullivan.github.io/colony/#gardens)** work in the new basin too.

The third 960 × 720 × 180 basin adds 50% to the total water volume before obstacles. A new Combined sea starts with 36 founders per basin. The same 108 brains now have more room, and each basin has its own food supply. This changes both density and food per founder. Rendering shows only the basin you are watching. Simulating the extra water and food still takes work.

**Older saves stay as they were.** Open the map and choose **Open Amber Reach** on a v35 or v36 combined save. The new basin starts uninhabited, ready for migrants. This also installs gardens if needed. For an earlier water column, upgrade through **Tidal gardens** first. Choose **Tidal gardens · two basins** under Experiment to start a separate v36 world.

The two links run on separate tides. The original western passage reverses every 250 ticks. The eastern passage between Shaded Sound and Amber Reach reverses every 190 ticks and has a wider entrance. A crossing through either starts the same 100-tick cooldown. Gates exchange dissolved tracers and oxygen. Closing both leaves all three ecosystems running. A traveler carries its individual brain, body, gut and pregnancy. Each basin has a separate bank of place memories. Local garden estimates reset on migration. The map and passage schedules are observer information.

Run `node reach.cjs` to check the two tides, transfer of a hunter through all three basins, memory recall, mixing, identity and replay. `node reach-browser.cjs` checks migration controls, rendering and save upgrades in Chromium with Playwright. The historical studies below use their original world sizes.

## The Tidal Gardens · v36

**[Pilot a fish](https://ssullivan.github.io/colony/#gardens)**. Set thrust, pitch and yaw on a copy of any resident. Cross the opening, then try backing through it without turning. Watch the live population’s crossings and return visits in the same panel. Existing saves can opt in with **Add tidal gardens**. New combined ponds start with them.

Each side of an arch grows edible buds in turn. The scent lingers after a harvest. Swimmers can remember where they ate and estimate when to come back. Across eight paired seeds, scent alone led to 151 crossings and adding memory led to 156. We saw more return visits with memory, but no clear gain in energy or survival. [Read the trial and controls](TIDAL-GARDENS.md).

**[Can a grazer use a lesson twice?](LEARNING-LIFETIME-PLAN.md)** A plan for measuring which meals give usable feedback, testing longer childhoods and varying nutritional chemistry between seas before trying larger brains.

## The Living Reef · v35

**[Swim the arches](https://ssullivan.github.io/colony/#arches)**. Try the same opening with sight alone, remembered pressure and the wrong memory. Drag the time slider to see where a swimmer reverses. Inspect a resident to watch pitch and yaw. The new motor readouts let a fish back away without turning around.

**[Try different water](https://ssullivan.github.io/colony/#sample)**. A bitter coating can mean different things in different habitats. Change the background scent in a paused copy to test whether this grazer learned to make different choices. The fish gets a slow chemical signal and delayed feedback from its own gut.

New combined ponds include both changes. Select **Add the living reef** in Reef arches to upgrade an existing water column. The course gave practiced swimmers a large advantage, but only six of 564 free-swimming grazers used their route memory in 600 ticks. Scent weighting changed feeding decisions without a clear survival advantage. [Read all three experiments](LIVING-REEF.md).

## The First Taste · v34

**[Try a taste](https://ssullivan.github.io/colony/#sample)**. Give a paused copy of a grazer a milder or more bitter sensation. See where it switches from swallowing to spitting, how hunger changes that threshold, and how often a reading was misleading in six test seas. A fish with real samples can replay its last six decisions using its current memory.

In v34, contact tasting builds on the sparse brain. Earlier columns can upgrade to v34 alone via **First taste → Add contact tasting**. Experiment also offers a fixed reflex, scrambled readings and the original v33 brain.

Grazers pay to sample the coating on food. The surface responds to a changing bloom faster than the food inside. A rejected morsel remains available to other fish. Later digestive sensations can teach a grazer how to interpret the tastes it accepted.

Across 12 matched seeds, harmful bites fell from 1.31 to 0.67 per founder and survival through 600 ticks rose from 48.05% to 51.95%. A fixed reflex reached 52.04%. The extra sensory information helped. Learning the five responses made little difference. [Read the methods, uncertainty and second-taste test](FIRST-TASTE.md).

## The Sparse Brain · v33

**[Look inside a swimmer](https://ssullivan.github.io/colony/#sparse)**. Select a bright cell and trace its six signed inputs. Move the phase slider to change the clock input in a paused copy. Compare the active pattern, turn, thrust and dive, then silence the sparse taste readout for that decision. Select a grazer with some lessons to see how the last credited bite overlaps the present pattern.

New combined ponds use the sparse layer alongside the deep network, GRU, state-space memory, sensory attention and earlier learning systems. To upgrade an older column to v33 alone, open Sparse brain and choose **Add the sparse layer**. In Experiment you can also choose the original v32 policy, clock pair alone, all six timing signals alone, sparse learning without the new timing signals, or prediction only with v32 steering.

### Which cells learn?

Each swimmer has 512 expansion cells. Every cell reads six of 48 signals with inherited positive or negative signs. The strongest 26 cells contribute to three separate estimates of an adverse digestive response, one for each ordinary food type. At a bite the animal keeps those indices. When it feels relief or nausea later, the gut assigns credit from the surviving traces. Only the active weights for the credited food are updated. Offspring change one connection in each of 16 cells and start with neutral readouts. Memory clearing preserves their wiring.

The inputs are the body clock pair, local light, three fading traces of meals, danger and nausea, four scent channels, eight body and gut sensations, three taste memories, three recurrent activities and 24 evenly sampled entries from the previous temporal state. The network uses its existing temporal state before the current decision. It receives no food chemistry, calendar, world location or future label.

The six timing inputs also enter the deep and temporal networks through 24 inherited sensory connections. The old oscillator still controls sleep and affects thrust indirectly through the 120-tick forecast. Light also affects vision and the vertical fins. See the [clock intervention and sparse learner plan](CLOCK-SPARSE-PLAN.md) and [mushroom body research note](MUSHROOM-BODY.md).

The sparse output contributes a signed correction of `1 − 2 × risk` to the original taste score, clipped to [−1, 1]. The adjusted score can change which food reaches attention and whether a grazer rejects a bite. Its initial 50% estimate has no effect. Evaluation happens at most once per sensory pass when ordinary food reaches the taste pathway. Hunters can use the timing inputs but their prey supplies no lessons for the three grazer flavors.

### What improved?

The prediction-only control reproduced every one of 4,189 native grazer meals in the first six offshore seeds, including the consumer, tick, basin, class and true value. These six runs lasted 600 ticks. We scored 3,675 ordinary bites on these same paths. The animal learned from its own delayed gut sensations. The observer checked the saved estimate against whether the swallowed value was negative.

| Same bites | Count | Original taste | Sparse alone | Combined |
|---|---:|---:|---:|---:|
| All ordinary food | 3,675 | 0.21575 | 0.22690 | 0.21364 |
| No prior credit for that flavor | 2,064 | 0.25000 | 0.25000 | 0.25000 |
| Some prior credit | 1,611 | 0.17186 | 0.19730 | 0.16706 |

These are mean squared errors on a binary outcome. Lower is better. We convert a signed taste score to a risk estimate with `(1 − score) / 2`. The sparse readout alone did worse. Adding its correction improved the average by about 1% and helped in four of six seeds. More than half the bites arrived before any credited lesson for that flavor.

With the combined controller steering, the animals encountered different meals. On those 3,642 ordinary bites the combined error was 0.20819 versus 0.21237 for the original taste estimate on those same encounters. The combined worlds ended with 565 residents versus 547 in the prediction-only worlds. This small comparison changes both direct timing and sparse steering and counts offspring. It cannot establish a survival benefit or isolate those changes.

A desktop Chromium check alternated copies of seed `delta`. After 75 warmup ticks, 300 simulation ticks had a median of 24.5 ms for v32 and 27.1 ms for v33. The 95th percentiles were 49.6 and 50.1 ms. They ended with 90 and 96 residents. The new per-resident record averaged 8,198 bytes in JSON, excluding digestive tickets. These are rough measurements on a busy machine. Updating 26 weights is inexpensive, but finding the winning cells still costs time. Physical phone performance remains untested.

Run `node mushroom.cjs`, `node fanout.cjs` and `node clock-probe.cjs` for isolated checks. The observer study is reproducible with `node fanout-study.cjs > fanout-results.json` followed by `node fanout-report.cjs`. [Download the six-seed comparison](fanout-results.json).

## A Sense of Doubt · v32

**[Compare two choices](https://ssullivan.github.io/colony/#trust)**. Each recorded decision is a moment when a swimmer would change its mind after accounting for past mistakes. The opening example was chosen because all three predictions contributed. In `dipper` at tick 303, grazer #40 continued instead of rising. Its 40-tick gill effort forecast improved from 26% to 38%. It felt 36%. The copy that rose still had slightly less overall discomfort. Switch between the two actions. Green traces what the selected copy felt. The orange and blue marks show its original and adjusted forecasts at the selected time. Open **Which decision worked out better?** to compare the animals across all five sensations.

In **Inside a living brain**, pick a resident and look back at up to nine outcomes. **Try its next move in copies** starts a new experiment with both basins paused. The animal never sees results from the copies. In **Inspect → Close-up**, the jaw opens ahead of the gill covers using the swimmer’s own breathing rhythm. Feeding can open it further.

Fresh combined worlds use calibration and replay. To upgrade an earlier water column, choose **Add forecast calibration**. Existing residents keep their learned movement weights. Pending v31 forecasts train the original predictor without counting toward calibration. Earlier experimental settings remain in effect. For comparisons from scratch use **Experiment** and choose a new world.

**? → How fast is this device?** measures the next 120 frames that advance the simulation. Reopen the guide to see median and 95th-percentile time per simulation tick and per advancing frame. Frame time includes simulation, interface updates and submitting drawing commands. It excludes saving, the wait for the browser’s next frame and any outstanding GPU work. The samples stay in memory in that tab and never enter a save.

One desktop Chromium check alternated advancing two copies of the initial `delta` world, with and without calibration and extra replay. After 75 warmup ticks, the following 300 ticks took a median of 32.0 ms with v32 and 31.8 ms with v31, with 95th percentiles of 72.3 and 66.9 ms. They ended at 90 and 96 residents respectively. Other jobs shared this machine. These are rough simulation timings, excluding drawing. At tick 375 the calibration record alone averaged 6,737 bytes per resident as JSON. This excludes pending forecasts and does not measure heap usage. A physical phone remains untested.

### Learning which predictions to trust

Every action, sensation and horizon has three forecasts. One holds the sensation constant. One extrapolates its recent change using an exponential average reset on sleep. One comes from the v31 movement predictor. The swimmer combines these with nonnegative weights that sum to one. It starts with all the weight on no change. It still explores and can interrupt a stroke for safety.

The swimmer saves predictions and weights before acting. Only an observed outcome of an executed movement can teach it. Five running sums per combination suffice to fit the two changes by constrained least squares. The fit discounts earlier observations by 0.91 for the same action and adds 40% of a shared estimate across actions discounted by 0.95. A ridge penalty of 0.008, 0.02 or 0.04 at 8, 40 or 120 ticks pulls the forecast toward no change. These weights describe the fit of past predictions. They are neither probabilities of success nor confidence intervals.

Each individual starts with 375 empty accumulators. Up to 12 observed outcomes wait for sleep. Every six sleeping ticks with a backlog, the swimmer practices the oldest remaining example once, at 35% of the usual movement learning rate. Practice changes only that action and horizon’s movement weights. It adds no new evidence, scores or observations. Hatchlings learn from their own experience.

### Better forecasts, mixed decisions

**A simple trend made the most accurate average predictions.** Calibration beat assuming nothing changes by 4.95% at eight ticks and 2.00% at 40 ticks. It missed that baseline by 0.26% at 120 ticks. For the first two horizons, every seed improved over no change. At 120 ticks ten of 12 got worse. A trend alone makes the same prediction for every action, so it cannot identify the better move.

These are mean squared errors on the same observations in the replay worlds, averaged across five sensations and weighted by observation count. The last column counts forecasts where the model and trend together received at least 20% of the weight averaged over sensations. That cutoff is for reporting only.

| Ticks | Observations | No change | Trend | Movement model | Adjusted | At least 20% |
|---:|---:|---:|---:|---:|---:|---:|
| 8 | 80,201 | 0.002696 | 0.002478 | 0.002735 | 0.002563 | 54.0% |
| 40 | 68,793 | 0.014610 | 0.013939 | 0.015197 | 0.014318 | 45.7% |
| 120 | 52,906 | 0.034475 | 0.034147 | 0.036332 | 0.034564 | 26.6% |

At 8 ticks the movement model received just 2.45% of average weight and the trend 18.25%. Gill effort improved over persistence at 8 and 40 ticks. Nausea predictions were worse. **The zero error on danger at eight ticks is selection bias.** Danger prevents or interrupts the movement. Only completed moves contribute, so there are no positive danger examples at that endpoint. At 40 ticks adjusted danger error was 0.021273 versus 0.021238 for no change. At 120 it was 0.034506 versus 0.034514.

Use **Do better predictions help the animals?** to filter by sensation or by when the forecast began. In the first 80 ticks following a tide reversal, a local chemistry switch or entry to the darker basin, 40-tick errors improved over no change in all three groups. Only 155 such observations followed a crossing. Windows can overlap and the swimmers change between windows.

The preferred move changed in 41,763 of 86,822 decisions before exploration. There were 5,895 interruptions and 48,177 additional sleep updates. Of 24 sampled disagreements, three original copies and four adjusted copies died. Two adjusted moves were interrupted. In the 18 complete pairs the adjusted choice lowered discomfort eight times and raised it ten times. Its mean cost was 0.00482 higher.

| Policy | Alive at day 30 | Births | Deaths | Hunters alive | Sweeps | Distress |
|---|---:|---:|---:|---:|---:|---:|
| Original, 8 ticks | 747 | 2,778 | 3,327 | 34 | 2,389 | 6.86% |
| Original, all horizons | 729 | 2,762 | 3,329 | 26 | 2,802 | 7.55% |
| Calibrated, 8 ticks | 712 | 2,865 | 3,449 | 33 | 2,664 | 8.14% |
| Calibrated, all horizons | 704 | 2,758 | 3,350 | 20 | 2,287 | 7.40% |
| Calibrated, all + replay | 746 | 2,804 | 3,354 | 29 | 2,140 | 6.98% |

These totals include offspring. Distress is the fraction of living swimmer ticks with respiratory distress over 0.12. Populations and predation differ across policies. The combined policy ended with 1.42 more residents per seed than v31 on average, with a paired 95% t interval from −12.75 to +15.58. Adding replay to calibration alone gave +3.50, with an interval from −6.58 to +13.58. These exploratory intervals treat each starting seed as one replicate. Neither establishes a population advantage.

### How to reproduce the study

Run these commands from the project directory with Node.js. The two studies each launch a worker for each of 12 seeds. Run them in sequence on a smaller machine.

```sh
node foresight.cjs
node foresight-study.cjs > foresight-results.json
node foresight-forks.cjs > foresight-forks.json
node foresight-report.cjs
```

[Free swimming](foresight-results.json) pairs five policies on the same 12 new seeds, each with 108 founders, two basins and 30 days. All five can sweep. The eight-tick policies still learn the longer forecasts. Only the short forecast influences steering. The replay switch controls additional practice for the movement predictor. All five keep earlier sleep systems.

[Paired decisions](foresight-forks.json) sample the first eligible disagreement in ticks 300–399 and 900–999 per replay world, breaking ties by lowest swimmer ID. The search requires two prior 40-tick observations, some respiratory effort or a grazer at least 20 m deep, and a choice free of exploration. Each copy tries one of the two preferred moves for eight ticks, subject to reflexes. The regular controller takes over afterward. Lower cost means less weighted discomfort at 8, 40 and 120 ticks for that individual. Deaths and interrupted movements are counted separately. These deliberately selected cases show how the policies can disagree. They cannot estimate the effect of calibration on an entire population.

## The Imagining Mind · v31

**[Explore four futures](https://ssullivan.github.io/colony/#imagine)**. In the recorded `lamprey` world, swimmer #32 chose to rise. The copy that swept uncovered food and ate it on the following tick. Select **Hunger**, then **120 ticks**, and compare the forecasts with what happened. Try `saithe` for a sweep that exposed nothing. The **Where have they moved the sand?** map shows recent sweeps, deposits, and who ate the food in your current basin.

Choose a resident to run a fresh comparison. Copies wait up to 48 ticks for its next decision. Three moves are available in open water. A grazer in reach of sediment can also sweep. Both basins are copied together, including other residents and random streams. Once the intervention ends, each copy can decide for itself. The live pond stays paused. Recorded comparisons load over HTTP. Direct file use supports running your own copies.

New combined worlds include all earlier systems. On an earlier column use **Add imagination and sediment** to keep residents, learning and stomach contents. Single columns also gain the second basin. Older controls remain available in Experiment. Turning off memory, reinforcement or forecasting suspends intervention. Clearing memory clears the predictor when the swimmer next updates.

### A physical effect that outlasts the action

A sweep costs 0.7 energy and lifts up to 0.58 units of sand. A parcel moves backward with the stroke, drifts with the current and settles after 72 ticks. During transit the shared water cell reduces sight and attenuates flashes. The lower bed has 32 × 24 patches. The nine kelp canopies also trap grains. Currents can carry grains back up to a canopy from below. Sand is conserved across the bed, the kelp and the moving clouds.

A patch can hide one plankton particle. After initialization it takes 0.025 units of local debris to replenish a depleted cache. The animal feels loose grains and cannot sense whether food is buried there. Revealed food starts at 26 energy, enters the water after all swimmers have moved and changes with the local chemistry. Any grazer can reach it. A sweep can change the sand even when there is no meal.

### The predictor

At the onset of harder breathing, during sustained effort or in contact with loose grains, a swimmer evaluates up to four movements. Each can last eight ticks. It may continue, use 35% thrust, bias upward, or sweep with a slower forward stroke and a slight downward bias. Sleep, danger, a respiratory emergency, rest or a capture can interrupt it. The ordinary controller still steers every tick.

Each movement has a 12-input linear predictor for the change in hunger, gill effort, distress, nausea and sensed danger at 8, 40 and 120 ticks. The full model has 720 weights per swimmer. The three-move control has 540. Offspring inherit mutated urgency, patience and learning rate. Their learned weights start at zero. The planner favors lower predicted discomfort and usually retains the existing stroke on close calls. Only the attempted movement is trained, after the corresponding time has passed. Interrupted movements and sleeping or missing endpoints supply no training target.

### Matched tests

Each row aggregates 12 seeds, two basins per seed, 108 founders and 30 days. Distress counts the share of living swimmer ticks above 0.12 respiratory distress. These are exploratory ecological comparisons. Population totals also depend on births, predator numbers and the other swimmers’ actions.

| With sediment | Alive | Births | Deaths | Hunters alive | Distress | Sweeps | Eaten by others |
|---|---:|---:|---:|---:|---:|---:|---:|
| Learn and explore | 711 | 2,916 | 3,501 | 24 | 7.90% | 2,836 | 128 |
| Exploration alone | 576 | 2,794 | 3,514 | 34 | 8.22% | 2,380 | 109 |
| Sweeping disabled | 564 | 2,560 | 3,292 | 29 | 6.82% | 0 | 0 |

The combined policy finished ahead of exploration alone on eight seeds, behind on three and tied on one. Both policies try sweeping with 45% probability until three attempts, then 14%. Only the combined policy can also prefer sweeping based on forecasts. Of 6,647 opportunities in the combined group, 562 led to a sweep outside exploration. The 2,836 sweeps included 968 on kelp. They exposed 1,911 food particles. Swimmers ate 1,852, including 128 taken by a different swimmer. The groups swept at different rates, so this leaves open whether the animals learned good timing. Interception alone says nothing about intent.

| Without sediment | Alive | Births | Deaths | Hunters alive | Distress |
|---|---:|---:|---:|---:|---:|
| v30 | 592 | 2,697 | 3,401 | 24 | 8.32% |
| Predict only | 592 | 2,697 | 3,401 | 24 | 8.32% |
| Eight-tick steering | 621 | 2,653 | 3,328 | 19 | 6.27% |
| Three-horizon steering | 620 | 2,591 | 3,267 | 8 | 7.01% |

The full three-move predictor completed 80,885 decisions and recorded 5,417 interruptions. Deaths and unfinished moves at day 30 are separate. Mean squared errors across the five sensed outcomes at 8, 40 and 120 ticks were 0.002653, 0.014694 and 0.033895. Holding sensations constant scored 0.002642, 0.014348 and 0.032391 on the same observations. **The longer predictions have yet to earn their extra influence.** The three-horizon policy beat v30 on final population in five seeds, lost on five and tied on two.

We also forked one rising-effort choice per seed starting on day 5 without sediment, and one sediment opportunity per seed starting on day 2 with sediment. We took the lowest eligible ID at the first confirmed opportunity in each window. Of 12 four-way trials, nine completed all interventions with all copies surviving to tick 120. One was interrupted by sleep and two lost all copies. Of 12 three-way trials, ten met the same criteria, one was interrupted by sleep and one had mixed survival. The replays include interruptions and deaths.

In one Chromium run using a phone-sized viewport, simulation alone took 9.3 ms median and 16.6 ms at the 95th percentile for v30, versus 10.2 and 17.5 ms for the new combined brain. We alternated 300 ticks per world after 75 warm-up ticks on seed `delta`. A physical phone remains untested.

Run `node imagination.cjs` for the new checks. The following scripts reproduce the [forecast](imagination-results.json) and [sediment](silt-results.json) runs and their respective [three-way](imagination-forks.json) and [four-way](silt-forks.json) trials.

```sh
node imagination-study.cjs > imagination-results.json
node silt-study.cjs > silt-results.json
node imagination-forks.cjs > imagination-forks.json
node silt-forks.cjs > silt-forks.json
```

## A Change of Mind · v30

**[Try the return test](https://ssullivan.github.io/colony/#return)**. Train a copy on two blooms at the coral reef. Give it up to four local bites in another habitat, then compare what it would choose there and back home. Change the gap from 4 to 130 ticks to separate the digestive reactions. Checks mark the higher-energy choice. The cohort table below the swimmer shows how often each rule got it right.

- **Inside this swimmer’s live brain** shows the scent patterns its fast network has learned, predictions for each food and the later sensations. These are the resident’s own experiences. The experiment above runs on separate copies with empty memories and the resident’s inherited traits.
- **Inspect the food in this basin** plots the internal value of each natural particle. Select a region to compare the particles with the current targets. Zoom in on the pond to see spiny plankton, ribbed amber shells and pearls with rings of buds. Watch a swimmer open its jaw after taking a bite. The belly expands with stomach fullness.
- The archived **v30 · a change of mind** worlds use order and timing with a learned blend of two models. Existing saves keep their previous behavior until you choose **Add the fast learner**. The upgrade keeps the residents, memories and stomach contents. Explicit older scent and digestion controls remain in effect, so a blocked nose or disabled credit can prevent new scent learning. Older columns also gain earlier systems. The setup menu offers all six configurations plus v29.

### Changing food

A natural particle starts with the food value where it forms. It then approaches the target at its own position as it moves through the water. The time constants at unit speed are 28 ticks for plankton, 56 for amber and 84 for pearl. Warmth accelerates the change. Two nearby particles of the same kind can now have opposite effects. Kelp, vent food, hand feeding and prey keep their own rules. The shape identifies the food species. No internal value or region code reaches a swimmer through this pathway.

### Two speeds of learning

**Familiar only** uses v29’s pressure and scent associations. The **fast** network keeps up to eight radial basis units centered on remembered smells. Each learns separate values for plankton, amber and pearl. Unfamiliar patterns fall back toward the familiar model. The outputs influence attention and food refusal in the combined brain. Offspring inherit mutable learning rate, retention, sensitivity and scent tuning. The learned centers and values start empty.

Before digestion, the animal remembers both predictions along with the flavor and receptor pattern. When it feels nausea or relief, the **learned blend** compares squared errors of the original predictions. It updates trust both locally and across contexts. **Equal blend** holds the weights at half. The single-model controls fix the readout to one model.

Those four rules divide digestive feedback across plausible earlier bites. Two additional treatments use the learned blend with one assignment per reaction. **Oldest bite** always takes the earliest remaining memory. **Order and timing** favors earlier bites but can skip a late one if a younger memory fits the learned delay better. Neither rule can separate reactions that arrive on the same tick.

### Holding on to an old preference

The controlled test used 648 founder copies across 12 new seeds. They ate two pairs in each of two blooms at the coral reef. At each destination we measured preferences after zero to four alternating local bites, counterbalancing the first flavor and testing both blooms at 15, 45 and 105 m. Each column below summarizes 3,888 rankings in open water or on a simulated return to the original reef. The same founders appear repeatedly. Ties earn half credit.

| Rule | Away after 2 close bites | Away after 2 spaced bites | Home after 4 spaced bites |
| --- | ---: | ---: | ---: |
| Order and timing | 68.8% | 97.1% | 99.6% |
| Oldest bite | 68.8% | 97.2% | 100.0% |
| Learned blend | 13.7% | 99.6% | 98.4% |
| Equal blend | 13.7% | 99.9% | 99.0% |
| Fast only | 23.0% | 100.0% | 99.9% |
| Familiar only | 11.5% | 98.4% | 81.5% |

The copies digest for 130 ticks after the last bite, then sample each location separately for 48 ticks with no further feedback. The chambers use settled food and fixed water samples. The test measures preference and recall. It does not require finding food or swimming home. The two one-bite assignment rules were follow-ups after seeing the failure at four-tick spacing. The advantage did not hold everywhere. After four closely spaced bites in open water, order and timing scored only 46.4% away. In the nursery after two close bites, it scored 76.7% compared with 99.8% for the learned blend with shared credit.

### Free swimming

All 72 runs used the new particle physics, 54 founders per basin, two connected basins with kelp and predators, and 30 days. Alive includes descendants. Harmful measures bites that drained energy as a fraction of all bites, including prey and kelp. The six conditions had different encounters once decisions diverged.

| Rule | Alive | Births | Hunters alive | Harmful |
| --- | ---: | ---: | ---: | ---: |
| Order and timing | 542 | 2,445 | 23 | 23.3% |
| Oldest bite | 529 | 2,460 | 28 | 23.8% |
| Learned blend | 552 | 2,373 | 14 | 24.7% |
| Equal blend | 578 | 2,416 | 16 | 24.3% |
| Fast only | 507 | 2,381 | 23 | 24.2% |
| Familiar only | 518 | 2,194 | 13 | 24.5% |

I chose order and timing for the combined world because it reduced the fraction of harmful meals in this sample and retains the learned digestion clock. It finished ahead of oldest bite on seven seeds and split six to six against the learned blend with shared credit. Equal blend had the highest total population. There is no clear survival advantage for learning the blend.

Run `node relearning.cjs` to test food history, sensory isolation, the fast network, delayed credit, migration, replay and mesh generation. With Node 22, `node relearning-assay.cjs` prints the [return test data](relearning-assay.json) and `node relearning-study.cjs` prints the [free-swimming results](relearning-results.json). The latter launches one process per seed. Append a single seed such as `nautilus` for just six runs.

## The Scent of Change · v29

**[Follow the scent](https://ssullivan.github.io/colony/#scent)**. A swimmer learns the smell of two blooms, each with a different favorite food. Move a copy to another basin. When the food changes, will its memories still help?

- Drag **Time since the change** from 0 to 128 ticks. Above the center line the swimmer favors amber. Below it the swimmer favors pearl. Switch from the nursery to the tidal channel or open water to see how relying on a familiar bloom can backfire.
- Open **Sample the live water**. Pick a point or use the arrow keys and change the depth. The bars predict the selected swimmer’s receptor response after 12 ticks in that water, holding its taste memory and pressure fixed. The recent meals below show the smell at each bite. **Show in pond** turns on a false-color overlay in the aquarium. In Experiment the Blooms layer shows a slice at 45 m.
- **v29 · the scent of change** worlds use the familiarity check. Old saves remain on their original system until you choose **Add bloom scents**. This preserves existing residents, memories, stomach contents and digestive learning rule. Older worlds gain missing systems including the second basin and edible kelp. A no-credit save still assigns no delayed credit. All five configurations are available at restart.

### From the water to the brain

The v28 controller could receive an early forecast of regional chemistry directly in two of its inputs. All five v29 configurations remove that shortcut. A forecast pulse remains visible to the observer. The six social chemical channels work independently of the new receptors.

Each basin has four more dissolved fields on the existing 16 × 12 × 6 grid. The current bloom produces a mixture of three compounds whose strength depends on algae and debris. A fourth compound varies with the local habitat and debris and turns over more slowly. Every eight ticks the fields mix between cells, move with the current, approach local production levels and exchange across the tidal passage. Old traces remain when food changes. The four compounds and rates are simulation assumptions.

Swimmers sample the surrounding water by interpolation. Receptor responses saturate, rise faster than they clear and are quantized. Each animal inherits 24 mutable connections to its deep and temporal networks, a receptor response rate and a tuning width. It gets no concentration numbers, community identifier, food values or countdown from this pathway.

When a bite later causes nausea or relief, the animal can associate that sensation with the receptor pattern at the bite, even across a migration. The last 24 associations cover plankton, amber and pearl. They are weighted by digestive credit, recency and similarity to the present smell. **Familiar only** falls back to the ordinary pressure-conditioned taste estimate for a flavor when its nearest memory is more than 1.6 tuning widths away. Children start with empty associations.

### Transferring a preference

The test used 648 founder copies from 12 seeds. At the coral reef, each trained on two pairs of bites in each of two blooms, with a 26-tick gap between flavors. Training order was counterbalanced. Each copy faced both directions of change at three depths in each destination in Shaded Sound. The test held background algae, debris and flow fixed, let scents mix and decay and gave no further meals. Each percentage summarizes 3,888 paired rankings per destination at tick 128. We scored the higher-energy flavor as correct and ties as half. Some pairs contain two edible foods.

| Destination | Full recall | Familiar only | Taste alone |
| --- | ---: | ---: | ---: |
| Nursery lagoon | 98.9% | 96.2% | 50.0% |
| Tidal channel | 37.6% | 50.0% | 50.0% |
| Open water | 13.2% | 32.7% | 50.0% |

The nursery shares the reef’s food relationship. Full recall scored only 3.0% there at the instant of change, 41.3% at 32 ticks and 83.7% at 64. The old smell was actively misleading. At the other two sites the food ranking reversed relative to training. I added the familiarity check after seeing the tidal channel failure. Open water was a follow-up test of that rule and remained below chance. Taste alone always gives the same ranking for the two opposite changes, which makes 50% inevitable in this balanced assay.

### Free swimming

Each of 12 seeds ran for 30 days in five configurations, with 54 founders per basin and predators enabled. The observer checked the ranking of every positive versus negative regional flavor pair at each grazer’s location every 25 ticks. These repeated observations count preferences, including ties at half credit. They do not measure which food the swimmer actually ate. **Harmful bites** counts harmful meals as a fraction of all bites, including prey and kelp.

| Configuration | Alive | Births | Ranking | Harmful bites |
| --- | ---: | ---: | ---: | ---: |
| Familiar only | 517 | 2,439 | 61.2% | 25.1% |
| Full recall | 459 | 2,223 | 61.6% | 25.5% |
| Memory only | 439 | 2,382 | 60.4% | 25.3% |
| Receptors only | 430 | 2,249 | 59.7% | 25.4% |
| Blocked receptors | 564 | 2,568 | 61.0% | 25.8% |

Memory only retains the familiarity check without the direct neural connections. Receptors only omits scent associations. Blocked receptors removes both pathways. All retain pressure, taste, kelp and social learning. The combined system finished ahead of blocked receptors on four seeds. On the very same 126,378 rankings in the combined worlds, ignoring scent associations at scoring time changed 61.20% to 61.03%. The strong transfer result in the nursery did not translate into a clear population benefit. I kept familiarity checking in the combined system as an experimental capability.

Run `node plumes.cjs` for isolation, transport, learning, controls, migration, persistence and the transfer challenge. With Node 22, `node plume-assay.cjs` prints the [transfer results](plume-assay.json). `node plume-study.cjs` prints the [60 free-swimming runs](plume-results.json) using one process per seed. Append a seed such as `bladderwrack` to run all five treatments for just that seed.

## A Gut Feeling · v28

**[Try the feeding test](https://ssullivan.github.io/colony/#taste)**. Give four copies of a swimmer two bites. One will make them sick. Choose which bite is harmful, change the gap between bites and send them diving after the second. The white line marks the selected reaction. Compare how much blame goes to each flavor. The copies borrow the animal’s current timing estimate and start with empty stomachs. The pond stays paused and unchanged.

**v28 · a gut feeling** worlds include delayed digestion, a learned estimate of digestion time and edible kelp buds. In an existing column, open **Taste memory → Enable delayed digestion** to upgrade in place. Current residents retain their memories and any existing forecast policy. A single column gains the second basin and earlier systems. The setup menu offers all four rules with or without buds, plus the older worlds.

### What reaches the brain

- Each grazer or hunter has four stomach slots. Swallowing stretches the stomach and reduces hunger. The swimmer can learn that it found food. Every bite gives the same immediate feedback to action, place and social learning, even if it will cause nausea.
- A meal has a random amount of digestive work. Progress depends on the temperature of the water the animal swims through. At onset, the body combines simultaneous arrivals into one coarse sensation of relief or nausea. Energy enters or leaves the body over 12 ticks. No packet timer, meal identifier or calorie label reaches the learner.
- Fullness, nausea and relief reach the deep network and the temporal network through 24 inherited, mutable connections. Offspring inherit tendencies for the initial delay, timing uncertainty and learning rate. They start with empty stomachs and no flavor associations.
- The animal remembers flavors, pressure bands and the forecast it was following at each bite for up to 128 ticks. When only one eligible memory remains and it is at least 24 ticks old, the swimmer adjusts its estimate of digestion time. With several candidates it divides credit by timing and remaining unassigned weight. The alternatives choose the oldest or newest eligible bite, or assign no delayed credit. All four still experience digestion and can learn through other pathways.
- These associations influence food targeting and the expected value of forecast choices. Grazers can refuse familiar harmful flavors even on contact, unless very hungry. Open **Inside the live swimmer** for its recent reactions, current preferences and digestive feedback by forecast. The v27 40-tick score now tracks hunger relief, breathing and threats separately from delayed feedback.

### When does remembering help?

In the controlled test, 648 founder copies each received 12 pairs of bites at one of two depths. The order varied and the safe flavor reversed after six pairs. Each score measures how often the safer flavor ranked higher **before** the next pair, counting ties as half. That gives 7,776 rankings per condition. The copies received both meals regardless of preference.

| Rule | 4 ticks apart | 26 ticks apart |
| --- | ---: | ---: |
| Learned delay | 60.3% | 86.1% |
| Newest bite | 33.7% | 12.5% |
| Oldest bite | 66.3% | 87.5% |
| No delayed credit | 50.0% | 50.0% |

At 26 ticks the older bite always arrived first. Both learned delay and oldest bite scored **zero** on the first ranking after reversal. The copies had learned the old rule well enough to be systematically wrong when it changed.

In 96 free-swimming runs, each of 12 seeds started two connected basins with 54 founders each, hunters enabled. These are totals at day 30, including descendants. Credit measures the mean share assigned to the actual source for reactions with one arrival and multiple remembered bites, including previously assigned bites. Only the observer sees the source.

| Rule | Alive with buds | Births | Correct credit | Alive without buds | Births | Correct credit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Learned delay | 506 | 2,560 | 58.8% | 164 | 1,472 | 62.1% |
| Newest bite | 389 | 2,135 | 9.3% | 105 | 1,176 | 9.9% |
| Oldest bite | 536 | 2,680 | 91.9% | 160 | 1,347 | 91.9% |
| No delayed credit | 399 | 2,233 | — | 187 | 1,451 | — |

With buds, learned delay finished ahead of newest bite on 11 seeds and tied on one. It beat no delayed credit on nine and tied on one. Against oldest bite the two split six to six. Without buds it beat no delayed credit on only five seeds. The results give no clear population advantage for learning a delay over using a simple queue.

### Edible kelp

The original digestion run on the default seed, `delta`, went extinct on day 88.89. I added edible buds as an exploratory follow-up. Each bed can spend up to a quarter of its nutrient uptake to grow mint-green buds near the canopy, with room for four at once. Each costs 0.018 nutrient units, supplies 26 energy through digestion and returns to the local debris pool if uneaten after 416 ticks. Buds stay attached as water moves past. They have their own flavor and leave the regular food cap unchanged.

With learned delay, all 12 populations were larger with buds at day 30. In a separate long run, `delta` still had 21 residents at day 100. The new beds add reliable food, change the total energy available and divert resources from canopy growth. The experiment cannot distinguish these effects or establish long-term stability. These rates are simulation parameters.

Run `node digestion.cjs` for sensory isolation, energy accounting, attribution, neural integration, controls, inheritance, migration, save replay and kelp. With Node 22, `node digestion-assay.cjs`, `node digestion-study.cjs` and `node digestion-garden.cjs` print the [feeding assay](digestion-assay.json), [worlds without buds](digestion-results.json) and [worlds with buds](digestion-garden.json) as JSON. The world studies run one process per seed. Use `node digestion-study.cjs sargasso buds` for a single seed or omit `buds` to disable the new food.

## A Second Thought · v27

**[Try three paths](https://ssullivan.github.io/colony/#choice)** · **[Watch #19](https://ssullivan.github.io/colony/#prawn)** · **[Watch #279](https://ssullivan.github.io/colony/#oyster)**

Swimmer #19 got the same payoff from all three forecasts over 40 ticks. Then the three copies resumed making their own choices. At tick 157 the one that had started with the steady forecast died. The other two were still alive at tick 160. Only two of the 72 decisions we studied led to different survival outcomes within that time. Both are available as recorded replays.

- Open **Try three paths** to see which forecast an animal is using and the odds when it made that choice. **Recent experience** lists its last eight completed choices and inherited tendencies.
- Select **Try all three for 40 ticks**. Each copy runs both basins and starts a fresh choice for the selected animal. The only intervention is the forecast source. Other animals can react, the current keeps changing and migration is possible. The original world stays paused.
- Select **Follow to tick 160** and drag the slider to compare the paths. A dashed line starts when the intervention ends. The payoff shown is still the result of the original trial. A cross marks the last position before death. Each chart uses the same scale with the passage mouths aligned.
- **v27 · a second thought** worlds use experienced payoff. Existing worlds stay on their current version until you choose **Add forecast choices**. The upgrade retains both basins, existing forecasts and resident memories. Older single columns also gain the second basin and missing systems. The setup menu still offers v26 and both of its controls.

### How a choice works

The three sources are the learned forecast, the fixed trend and the current sensation. Each makes a fresh prediction on every tick. One source feeds the deep network and hybrid temporal network for 40 consecutive awake ticks. Both networks also get the current sensation.

An animal can check all three predictions against later water sensations. It can only experience the outcome of the one it used. After a completed choice, it updates a running estimate for that source using signed taste, hunger relief, breathing effort, distress and sensed danger. The payoff is bounded between −1 and +1. Sleep interrupts the choice. Death produces no training signal for that animal. These are deliberately limited proxies for well-being.

The payoff policy blends experience in three bodily conditions (settled, hungry and breathing hard) with the animal’s general experience. The accuracy policy favors smaller recent squared misses in similar water. Both reserve 15% of draws for uniform exploration. A third policy samples uniformly throughout. All pay the same per-tick cost. Offspring inherit mutable tendencies affecting context weighting, decisiveness and memory decay. Their own experience starts empty. Inspection and replay never update the live animal.

### Does learning from payoff help?

Twelve new seeds, three policies, 30 days, 54 deep founders per basin and predators enabled. Each seed uses matched initial states and a separate deterministic random stream for each animal’s choices. Totals from [all 36 runs and the 72 decision snapshots](judgment-results.json) follow.

| Choice based on | Alive on day 30 | Births | Completed choices |
| --- | ---: | ---: | ---: |
| Experienced payoff | 333 | 2,626 | 43,842 |
| Forecast accuracy | 399 | 2,828 | 45,294 |
| Uniform chance | 330 | 2,577 | 42,844 |

The payoff group finished ahead of accuracy on five seeds, behind on six and tied on one. Against random choice it led on six, trailed on five and tied on one. These runs show no clear survival benefit from the chosen payoff. The policies also alter the lives of other swimmers, so population totals alone cannot explain individual outcomes.

At days 3, 8, 13, 18, 23 and 28 in each payoff run, we looked for the first new choice within one day by an awake swimmer with at least two completed choices. We took the lowest eligible ID. Of 72 snapshots, all three copies slept during the intervention in 12 cases and died in eight. All three completed the intervention in the remaining 52 cases. In each of those, the difference between the best and worst payoff was below 0.01.

That weak feedback prompted an [exploratory follow-up](judgment-followup.json). We repeated exactly those 72 decisions and checked that every original score or interruption matched. We then left each copy free to make its own choices through tick 160. All three survived in 44 cases, all died in 26 and two had mixed survival. The two recorded examples were selected for this difference. Both had identical payoffs at tick 40. The result suggests that a short feedback window can miss consequences. It does not establish that extending the window would improve learning.

Run `node judgment.cjs` for the checks. To reproduce the data, run these commands in order.

```sh
node judgment-study.cjs > judgment-results.json
node judgment-followup.cjs > judgment-followup.json
node judgment-replay.cjs > judgment-cases.json
```

## Before the Turn · v26

**[Try the flow chamber](https://ssullivan.github.io/colony/#flow)** · **[Watch migration](https://ssullivan.github.io/colony/#tides)** · **[All 36 runs](undertow-results.json)**

Can a swimmer anticipate a change in the current? In **v26 · before the turn**, every swimmer forecasts what its body will feel 40 ticks ahead. Both the inherited deep network and the hybrid recurrent network use this information. The older motion planner still evaluates candidate actions over 12 ticks.

- Open **Flow forecast**. A stationary copy faces a changing current. At tick 732 its reading is positive. Choose **Reveal outcome** to see whether the current turns as predicted. Try a sudden stop at the same time. Both trials have identical histories up to that forecast.
- The copy keeps its trained coefficients, starts with empty short-term traces and continues learning inside the chamber. The second cycle can run faster or slower. Moving the slider reviews the recorded predictions in issue order. Each prediction is drawn at the time it comes due.
- Choose **Actual swim** for observations made by the live animal since its last interruption. The chart projects recent readings onto the swimmer’s estimated forward axis. The motor table tests three inputs on the same paused brain. Its numbers concern the live swimmer even when the chamber is displayed.
- Existing saves keep their original physics. Open **Flow forecast → Enable current sensing** to upgrade both basins in place. An older single column also gains the second basin. Choose **v25 · tidal passage** during setup for the earlier world.

### What the animal learns

Surface water travels with the tide. The current weakens with depth and reverses below 145 m. A weaker transverse oscillation has a different period. This broad flow moves swimmers, loose food, dissolved tracers and chemical trails. The funnel near the passage adds local motion to swimmers and loose food. Kelp bends in the local current. These are prescribed velocity fields in simulation units.

Two virtual sensors three units above and below the body measure the difference between local water velocities. A uniform current cancels. The animal gets rounded forward and sideways components, plus an estimate of its own turn. The model gets no position, tide phase, absolute heading or future water samples. It keeps a local reference frame by accumulating rounded turns, so orientation errors can build up.

Two fading traces follow the sensation at different rates. Their difference supplies a trend. A swimmer starts with linear extrapolation, then fits a level and trend coefficient shared across both axes using discounted least squares. Separate fits handle steady readings and abrupt changes. The forecast is recorded every four awake ticks and scored against the sensation 40 ticks later, before that target can train the model. Sleep cancels pending forecasts. Offspring inherit mutable sensory projections and start with untrained coefficients.

### Better forecasts, fewer survivors

The first model used one fit and started by repeating the current reading. On the development seed, delta, it lost to linear extrapolation. I separated smooth and turbulent observations and used the trend as the starting estimate. Delta is excluded from the following comparison.

Twelve other seeds, each run three ways for 30 days with predators and 54 deep founders per basin. The physical world, inherited projections and sensing cost are matched. All three groups train the same model. They differ in what reaches the four sensory channels, with two for the present reading and two for the selected prediction.

| Prediction given to the brain | Error ↓ | Alive on day 30 | Births | Crossings | Returns |
| --- | ---: | ---: | ---: | ---: | ---: |
| Learned | 0.333 | 354 | 2,639 | 223 | 41 |
| Fixed trend | 0.364 | 410 | 3,013 | 206 | 27 |
| Current reading | 0.440 | 376 | 2,962 | 194 | 25 |

The error column uses the **same 388,421 overlapping observations** in the learned group for all three estimates. Error is the root mean squared length of the two-component miss. The learned prediction beat both comparisons on every seed, reducing pooled error by 8.6% against the fixed trend and 24.3% against the current reading. It anticipated 23,841 of 48,259 changes greater than 90° and made 26,990 such predictions. These are changes in local shear, which can also occur as a swimmer moves through the water.

The other columns compare separate populations. The learned group finished with fewer survivors than the fixed trend on eight seeds and fewer than the current reading on seven. Every 20 ticks we also replaced just the forecast for one decision. Across 96,511 awake probes, substituting the trend changed turn, thrust or dive by at least 0.01 in 2.7% of decisions. Substituting the present reading did so in 8.6%. A forecast can influence a decision without helping the animal. These crossings do not establish intentional migration.

Run `node undertow.cjs` to test sensory isolation, delayed training, an unfamiliar period, neural effects, inheritance, crossing and save replay. Run `node undertow-study.cjs > undertow-results.json` for the full paired study.

## The Tidal Passage · v25

**[Track migrations](https://ssullivan.github.io/colony/#tides)** · **[Follow a swimmer](https://ssullivan.github.io/colony/#portrait)** · **[All 24 runs](passage-results.json)**

In **v25 · tidal passage**, both populations run at once. Sunlit Reef has the original nine kelp beds. Shaded Sound receives 68% as much light and has broader, deeper canopies. Each has its own plankton, water chemistry, food patches, predators and descendants. Both use the combined brain from v24.

- Select **Sunlit Reef** or **Shaded Sound** to switch views. The population count is local. **Migration** pauses both basins and shows the latest 12 crossings. Choose **Follow** on a living traveler to track it, even if it crosses again.
- **Close passage** isolates the two populations. Open it again to resume at the current tidal phase. The predator switch affects both sides. Other local controls, such as food supply, apply to the displayed basin. The lab previews run isolated copies.
- Existing saves stay in their original world. In an older water column, choose **Migration → Connect to Shaded Sound** to add a second basin without replacing residents or rerolling their brains. A new setup can also start with a closed passage or a single v24 reef.

### What a crossing means

Each basin still wraps horizontally. A cylindrical passage joins two points 24–96 m deep. The tide has a five-day period and reverses halfway through. At 35% of peak flow or more, swimmers inside the upstream mouth travel to the matching offset downstream. The transfer takes one simulation step and starts a 100-tick cooldown. This is a simplified connection with no simulated tunnel. Every eight ticks, equal volumes in the two central pairs of water cells exchange up to 16% of their oxygen, nutrients, algae and debris. Each exchange conserves the total of each tracer.

A traveler keeps its identity, family, body, pregnancy, brain and social associations. Old place estimates stay in a separate list while away. Swimmers keep estimating their displacement through the water, but only correct and recall places on the current side. The crossing switches the active list. The controller gets no basin label, tidal clock or global coordinates. This memory switch is programmed. A round trip alone says nothing about learned navigation.

### Do more survive with an open passage?

Twelve seeds, each run open and closed with the same two groups of 54 deep founders, predators enabled, for 3,000 ticks. These are totals over all seeds.

| Passage | Reef to Sound | Sound to Reef | Return trips | Alive on day 30 | Living across from founding family |
| --- | ---: | ---: | ---: | ---: | ---: |
| Open | 132 | 98 | 38 | 399 | 87 |
| Closed | 0 | 0 | 0 | 448 | 0 |

187 distinct swimmers crossed. Predators made 19 of the 230 trips. A return trip counts each crossing back to a swimmer’s birth basin. The last column includes descendants born abroad. The open pair had more survivors on 5 of 12 seeds. This comparison changes local currents, tracer exchange and migration together, so it cannot identify the cause of the population difference.

Run `node passage.cjs` to check identity, gestation, empty basins, mixing, memory, upgrades and save replay. Run `node passage-study.cjs > passage-results.json` to reproduce the paired runs.

## The Remembered Reef · v24

**[See the swimmers up close](https://ssullivan.github.io/colony/#portrait)** · **[Explore place memory](https://ssullivan.github.io/colony/#reef)** · **[All 36 runs](places-results.json)**

Can a swimmer find its way back after a current carries it off course? The **v24 · remembered reef** pond adds place memory to the social brain, breathing body and hybrid networks.

- In **Inspect**, choose **Close-up** to follow one swimmer. Drag to rotate the view, use the arrows to change swimmers, and choose **Show habitat** to return. The pond keeps running at the selected speed. Pause for a closer look.
- In **Place memory**, select an earlier meal or a place where breathing became easier. The arrow faces forward. A wide halo means a less certain estimate. Shift the estimate sideways to try a landmark correction. The red ring marks the uncorrected estimate. The panel pauses the live pond.
- If the swimmer has no places yet, choose **Swim 160 ticks in a copy**. The preview highlights a swimmer that can currently recognize a landmark when one is available. A preview can be advanced repeatedly without changing the original pond.
- Existing water columns can choose **Add kelp and place memory** in the panel. This keeps the residents, their brains, bodies and completed social histories. New route memories and pressure-based taste associations start empty. The old coordinate routes stop guiding swimmers. Restart offers **v23 · breathing sea** for the previous treatment.

### A closer look at the animals

The WebGL aquarium draws articulated fins, gill covers, reflective eyes and patterned skin. The rippled seabed is most visible from **Orbit** and **Above**. Close-up centers the camera on the animal’s heading and hides nearby models, overlays and the targeting ring. It leaves physics, learning and predation running. Clicking the water to add food is disabled in this view. The Canvas fallback uses simpler shapes.

### Kelp and navigation

Nine beds grow in the water column. Green ribbons, amber fans and turquoise pearls repeat in different places. Density slows swimming, shortens sight and conceals grazers from hunters. Each bed consumes nutrients, exchanges oxygen and sheds detritus into the water grid. Current and light conditions change as the simulation runs. The plants and animals are fictional, and rates use simulation units.

A swimmer can remember six places. A good meal creates a memory. So does breathing effort falling below 25% with little distress after exceeding 60%. Each record stores pressure and up to two coarse visual offsets to nearby canopies. It starts at the swimmer’s own location with a displacement of zero. Movement through water and estimated turns shift the record in a forward/right frame. Currents can move the animal relative to the seabed without changing that estimate. The animal receives no bed identifier or absolute destination coordinates.

A familiar canopy can correct the estimate. An implausibly large discrepancy or two nearly equal matches block the correction. Repeated shapes can still mislead the animal. Return cues depend on pressure, uncertainty, hunger or breathing effort, elapsed time and the absence of a visible target. A cue enters the shared sensory pathway before deep and temporal processing. It cannot satisfy the forecaster’s test for a visible nearby meal. Memories weaken after unsuccessful visits, expire after 960 ticks and are never inherited. Navigation rules are programmed. Swimmers acquire their own memories during life.

### Does recognition help?

An observer saved each event position outside the simulation. It followed a second, uncorrected estimate through the same movements as the animal. The numbers include surviving records with no landmark. Error is the shortest horizontal distance to the actual event in the wrapping pond.

| Ticks since event | Memories | Mean error with landmarks | Mean error with motion alone | Improved | Worsened |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 120 | 6,252 | 22.5 | 34.1 | 3,358 | 338 |
| 360 | 4,123 | 62.9 | 91.0 | 2,173 | 274 |

Mean error fell on all twelve seeds at both ages. Changes of at most 0.01 units count as ties. The two ages sample different surviving memories. These are repeated measurements from related swimmers.

We also ran three independent ponds on each seed. All had the same physical kelp habitat. The motion group kept estimates without landmark corrections. The third group recorded places with return guidance disabled.

| Guidance | Alive on day 60 | Births | Hunters left | Extinctions |
| --- | ---: | ---: | ---: | ---: |
| Landmarks and motion | 260 | 2,214 | 10 | 2 |
| Motion only | 284 | 2,298 | 13 | 3 |
| None | 256 | 1,891 | 13 | 4 |

**More accurate estimates did not give a consistent population advantage.** Returning to the right place need not lead to food. Food chemistry, patch depletion and predator populations all change. On every tenth tick we compared awake landmark swimmers using a route with a copy suppressing the current return cue. At least one of turn, thrust or dive changed by 0.01 or more in 15,754 of 15,961 sampled decisions. That shows use of the cue, without establishing that it helped.

Run `node places.cjs` for the mechanism checks, `node places-study.cjs delta` for one matched set, or `node places-study.cjs > places-results.json` to reproduce all 36 ponds.

## The Breathing Sea · v23

**[Try the pressure chamber](https://ssullivan.github.io/colony/#sea)** · **[View all 36 runs](sea-results.json)**

Choose **Explore the senses** and select a swimmer. Lower the water oxygen, then change the depth. Watch how pressure, gill effort, distress and oxygen reserve respond at different speeds. The chamber holds a copy at fixed effort for 640 ticks, then supplies oxygen-rich water for 320 ticks at the same depth. Each trial starts from the same snapshot. The live pond stays paused.

Choose **v23 · breathing sea** to reproduce this version with deep founders and predators. To keep an older water column, choose **Body senses → Upgrade this water column**. Residents retain their existing brains and completed social memories. An unfinished observation is discarded at the switch. Restart still offers the older controllers.

### What reaches the brain?

A swimmer has a delayed pressure sense, a sense of pressure change, breathing effort and a distress signal. Mutating connections feed these signals into both the deep and temporal feature layers. Hunger responds gradually to changes in energy. True depth, oxygen concentration and the internal oxygen reserve remain available to the simulator and inspector. The neural predictors receive the animal’s sensory responses instead of those measurements.

Pressure can support surprisingly precise navigation. [Mexican tetras learned the depth of a feeding site using hydrostatic pressure](https://pubmed.ncbi.nlm.nih.gov/34675348/). The simulated receptor uses a saturating response with limited resolution and a short delay. Its exact response curve is a design choice.

Low oxygen increases gill effort. Pumping harder improves uptake when oxygen is available and costs energy. If reserves keep falling, distress builds, interrupts sleep, increases the drive to ascend and adds an aversive learning signal. The response draws on [research on ventilation in fishes](https://pmc.ncbi.nlm.nih.gov/articles/PMC9923008/). The chamber isolates gas exchange and omits movement, feeding and learning. Percentages use relative simulation units. Distress is a modeled response. These experiments cannot establish subjective pain or sentience.

### Living water and movement

A 16 × 12 × 6 grid tracks plankton, nutrients, sinking detritus and dissolved oxygen. Every eight ticks, currents and mixing redistribute material. Light drives growth, dense blooms shade the water below and decomposition consumes oxygen. Free plankton food favors dense patches, without a higher food budget. Turbidity shortens sight and weakens light signals along their path. Swimmers withdraw oxygen through their gills. **Living water** shows a vertical section through the selected swimmer.

Thrust builds horizontal momentum. Quadratic drag slows coasting, and extra lateral drag resists sideways motion. Buoyancy, fin effort and currents drive vertical movement. The WebGL models have a traveling body wave, moving gill covers and more detailed fins, eyes and markings at close range. This is a simplified model with a coarse water grid and prescribed currents.

### Can a warning be valuable even when danger follows?

Three online predictors estimate whether the next 24 awake ticks will include a net food gain or a sensed threat, and what fraction will involve hard breathing. They train on completed observations. Each prediction uses local cues, recent outcomes and fading histories for the channel and caller. A parallel learner sees the same examples without the channel and caller histories.

All three treatments have the same bodies, water and learning machinery. **Always** uses the separate forecasts to adjust attention and motion. A warning can increase attention and encourage avoidance. **Selective**, the default, blends this response with the old social score based on recent prediction error against running averages. **Score** uses the v22 response while collecting the new forecasts in the background.

| Policy | Alive on day 60 | Births | Hunters left | Extinctions | Time in distress |
| --- | ---: | ---: | ---: | ---: | ---: |
| Selective | 354 | 2,739 | 6 | 2 | 5.4% |
| Always | 459 | 3,056 | 23 | 2 | 6.5% |
| Score | 357 | 2,572 | 12 | 3 | 5.0% |

Counts pool 12 matched seeds per treatment. Distress measures the fraction of living swimmer ticks above a 35% distress signal. Always using forecasts had the highest pooled population and the most distress. Outcomes varied widely by seed. The same environment also supports very different predator populations.

Across 54,768 completed observations in the selective group, the threat forecast’s mean squared error was 0.04390. Recent averages alone scored 0.04429 and the local learner scored 0.04383. **Caller and channel histories added no measurable advantage here.** In 53,291 observations starting without a sensed threat, only 1,499 subsequently included a threat. Repeated windows on the same swimmers are correlated and only survivors can finish a window. These data do not establish intentional warnings.

Run `node sea.cjs` to check the physics, sensor isolation, inheritance, forecasts and save replay. Run `node sea-study.cjs delta` for a single matched set or `node sea-study.cjs > sea-results.json` for all 36 runs.

## The Social Brain · v22

**[Explore social memory](https://ssullivan.github.io/colony/#social)** · **[All 18 runs](social-brain-results.json)**

Can a swimmer learn which neighbors to listen to? Under Restart, choose **v22 · social brain** to reproduce the earlier treatment. Social memory runs inside the same swimmer as the deep controller, GRU and state space memory, sleep, dreams, forecasts, reward learning, calibration and language. The labs remain available for isolated tests.

- **Existing water column** — Choose **Social memory → Add the combined social brain** to keep the residents, their ages and their existing memories. This preserves classic and deep lineages and any ongoing six-way memory competition.
- **First visit** — Try **Preview 96 ticks in a copy** before the first completed observation. The preview highlights a large difference between sender and channel scores. Close the panel to return to the unchanged pond.
- **Inspect** — Pick a swimmer, open **Social memory**, then choose a remembered sender. Two copies receive the same synthetic pulse on the last observed channel, from the same direction. Only one recognizes the signature. The cards show fading caller scores. The table shows the blended prediction and the next movement. A muted receptor, reef, sleep or strong reflex can eliminate a response.
- **Compare** — Under **Restart**, try anonymous callers or the original v21 combination. The six-memory competition is available with and without recognition.

### What a swimmer learns

Calls and flashes carry a stable signature. Recognition is provided by the simulation. It gives no access to the sender’s role, kinship, intentions or current location. Scents mix in the water and remain anonymous. A receiver tracks the strongest arriving pulse of at least 0.04 when free, then scores the following 24 awake ticks. Sleep or disabling learning interrupts the observation. Meals contribute net energy divided by 32. Each tick of sensed danger subtracts 0.8/6, up to 0.8 total. The result is bounded between −1 and 1. Only survivors complete observations, so a fatal encounter cannot teach that swimmer.

Every completion updates a running estimate for the frequency or color and, in the social treatment, for the sender across channels. The swimmer keeps the eight most recently scored senders. It gives a familiar sender with *n* observations weight *n / (n + 1)* and the channel the remaining weight. Scores decay with an inherited half-life of 180–1,200 ticks. Learning rate and attention strength also evolve. Newborns inherit mutated traits and start with empty histories.

Each pulse’s predicted value scales its strength and direction before the sensory projection into the combined networks. The strongest pulse also biases steering and thrust outside immediate danger. Both new treatments pay 0.0018 energy per swimmer per tick while memory and signaling are active with reception enabled. These associations can be misleading. A good alarm may acquire a negative score simply because danger follows it.

### Six matched seeds over 60 days

| Combined brain | Alive on day 60 | Mean population per tick | Births | Hunters left | Extinctions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Social | 277 | 33.8 | 1,794 | 7 | 1 |
| Anonymous, channel learning only | 209 | 29.8 | 1,596 | 4 | 1 |
| v21, original language | 320 | 38.0 | 1,994 | 6 | 0 |

Counts sum all six seeds. Mean population includes empty ticks after extinction. **There was no consistent survival advantage.** Social ponds beat anonymous ponds on delta and shelf and trailed on the other four seeds. Predation and extinction can dominate these counts.

In the social ponds, 10,833 of 31,643 completed observations involved a familiar sender. Predictions made at the start of each observation had slightly lower mean squared error using identity on all six seeds, **0.1838 vs 0.1857** pooled. Both estimates were scored on the same outcomes. They reflect the behavior of the social swimmer, including its response to the pulse.

Every tenth tick we also compared awake swimmers whose strongest pulse was familiar with a copy using channel history alone for all incoming pulses. Turn, thrust or dive changed by at least 0.01 in **648 of 13,139 decisions (4.9%)**. These correlated observations show a behavioral effect. They cannot establish cooperation, shared meaning or sentience.

Run `node social-brain.cjs` for the mechanism and save checks. Run `node social-brain-study.cjs > social-brain-results.json` to reproduce the 18 ponds or `node social-brain-study.cjs delta` for one matched set.

## The Living Language · v21

**[Watch the combined brain in the 3D pond](https://ssullivan.github.io/colony/)** · **[Compare all 36 ponds](https://ssullivan.github.io/colony/#combined)**

Select a swimmer and choose **Probe this brain** to see what it sent, what it sensed and which predictions it trusts. **Signals → v21 study** shows results for all seeds or one seed at a time. To reproduce the original treatment choose **Set up a pond**, **Deep**, **v21 · hybrid + language** and predators. Restart replaces the current population. Large pond saves now use IndexedDB with a local storage fallback. The earlier local save stays intact.

### What runs together?

The pond previously had a deep controller and separate [time and learning labs](https://ssullivan.github.io/colony/temporal.html). In v21 a single swimmer can use the following systems at once.

- **Body and environment.** Depth, oxygen, light, food chemistry, seasonal shifts, currents, gestation, predator tactics, defense, schooling and the original escape alarm.
- **Existing controller.** The classic recurrent pathway plus the deep network with evolvable activations, sensory attention, a motion model, reward learning, local taste memories, routes and vertical control.
- **Hybrid memory.** A parallel pathway with 16 GRU cells and 32 selective state-space units operates on the same sensory observation. It contributes 28% of the initial turn and thrust and 30% of the first three secretion commands before further steering. In the optional competition treatment the six memory architectures start with nine founders each. Each swimmer inherits one architecture.
- **Learning during life.** The oscillator regulates sleep. During rest, altered episodes train candidate learning rules. The original future-only validation, cue calibration and inherited trust settings operate on real encounters. Newborns inherit a mutated network and learning traits, then start with fresh experiences. Sleep prevents feeding, attack and secretion. Low oxygen and imminent danger can interrupt it.
- **A forecast for this habitat.** Every eight ticks an awake animal forecasts a sensed target or remembered route cue within 50 units with no detected threat within 72 units, 120 ticks ahead. This measures an opportunity, not a guaranteed meal. A travel rule adjusts thrust using target distance, energy, estimated speed and forecast. The flat lab’s two fixed landmarks would have no meaning here.

### What do they say?

Signals have no assigned vocabulary. Both predators and prey can send and receive. An inherited projection mixes six chemical levels, three acoustic bands, three light colors and directional observations into the existing three social inputs. Eleven additional output neurons control three new secretions and each pulse's strength, band, duration and rest interval. Gains, input projections and output weights mutate at birth. These are communication channels in the simulation. The browser remains silent.

| Medium | How it travels | How to see it |
| --- | --- | --- |
| Chemicals A–F | Six 32 × 24 × 8 fields drift, diffuse and fade at different rates. Older trails can include the receiver’s own scent. | Choose a layer in Experiment. Inspect a swimmer to add a pulse. |
| Sound | Low, mid and high bands travel 36 units per tick up to 360 units. Higher bands attenuate faster. | Expanding amber rings mark launches. |
| Light | Blue, green and violet travel up to 150 units with a one-tick delay. Reefs can block them. | Colored flares mark the source. |

Pulses last one to five ticks. The source location is fixed at launch. Receivers sense strength and body-relative direction, and cannot receive their own calls or flashes. Chemical release costs 0.006 energy per unit. A call costs 0.052 times strength times duration, and light costs 0.036 times strength times duration. Active scent, sound and light receptors cost 0.0012, 0.0016 and 0.001 energy per tick respectively. The original one-hop predator alarm remains a distinct reflex.

The observatory shows the last 120 ticks and compares each channel’s emission context with all decisions. **Test a swimmer** compares a silent input with one recorded pulse or synthetic signal in copies at fixed memory. Recorded calls and flashes are tested at the first arrival from 24 units away. No test changes the live brain. Send and receive switches affect the live simulation when it resumes.

### Does combining everything work?

Six 60-day runs per condition, 54 deep founders per run. Each seed starts with matching bodies, food and predators. Counts include descendants. Blocked controls still pay for reception and transmission but cannot sense any of the twelve channels. Other environmental cues and the predator alarm remain available. The hybrid-only treatment retains the original three scents.

| Treatment | Alive at day 24 | Alive at day 60 | Births | Mean population per pond over time |
| --- | ---: | ---: | ---: | ---: |
| Original 3D pond | 234 | 100 | 1,462 | 30.7 |
| Language | 322 | 256 | 1,956 | 38.8 |
| Language, reception blocked | 227 | 378 | 2,190 | 39.3 |
| Hybrid | 261 | 238 | 1,778 | 35.9 |
| Combined | 259 | 320 | 1,994 | 38.0 |
| Combined, reception blocked | 198 | 196 | 1,630 | 32.8 |

**The combined brain finished ahead of its blocked control on all six seeds.** Without hybrid memory, blocking reception produced the largest total. The combined populations recorded 3,025 replays and adopted 44 of 133 completed rule trials. Only six hunters remained among 320 swimmers. Predation, extinction and family size can all affect population counts. Six seeds cannot establish a general advantage, and the ordering changed between days 24 and 60.

Every ten ticks we also probed awake swimmers in the combined treatment, removing one medium at a time from a copy. Turn, thrust or dive changed by at least 0.01 in 64,812 of 117,239 exposed scent decisions (55.3%), 8,458 of 64,890 acoustic decisions (13.0%) and 4,028 of 24,544 light decisions (16.4%). Exposure means an input above 0.01. Repeated observations are correlated. These responses show sensitivity, not a shared language.

[Download the raw results](language-results.json). Run `node language.cjs` for checks. Reproduce the full study with `node language-study.cjs > language-results.json` or use `node language-study.cjs delta` for one seed.

## Inherited trust, hunger and communication · v20.1

[Open the mind lab](https://ssullivan.github.io/colony/temporal.html). Fresh tanks use **Evolving trust**. Existing v20 saves keep their controller. Choose **New run → Trust → Evolving trust** to start a new population with three inherited traits. Starting a run replaces only the current lab save.

- Reset threshold ranges from 0.35 to 2.35. A smaller threshold makes a swimmer reconsider after less accumulated surprise.
- Evidence retained ranges from 0% to 60% of previous prediction scores after a reset.
- Each scored observation discounts previous errors by a factor between 0.92 and 0.995. Slower decay gives old evidence a longer half-life.

Each normalized gene starts between zero and one. At birth it receives a bounded change of up to 0.2 in either direction. Learned evidence and timing memories start empty. The inspector plots mean genes and shows the settings they produce. **Test selected genome** adds a fourth copy with the selected swimmer’s own trust settings. The original published v20 comparison stays unchanged.

### Did inherited trust help?

Six seeds per habitat, 36 founders per tank and 14,400 ticks. The redraw control starts with the same traits as the evolving group, then draws new values independently at birth. The v20 control uses its original shared adaptive rule. All three pay the same cost. Cells show final population / total births pooled across seeds.

| Habitat | v20 adaptive | Redraw at birth | Inherited |
| --- | ---: | ---: | ---: |
| Changing seasons | 179 / 493 | 172 / 479 | 174 / 512 |
| Shifting cue | 200 / 1,149 | 205 / 1,142 | 199 / 1,132 |
| Steady cue | 205 / 1,141 | 208 / 1,164 | 209 / 1,177 |

There was no consistent advantage. In changing seasons inherited trust produced more births while v20 finished with more living swimmers. Related swimmers compete for 36 places per tank. Their observations are correlated. [Download all 54 runs](trust-results.json).

### Are they communicating?

In the [3D pond](https://ssullivan.github.io/colony/) choose **Inspect → Hunger and neighbor signals**. A blue flash marks a grazer warning nearby schoolmates. These programmed alarms carry an escape direction one hop. Across six 30-day ponds, grazers spent 30,994 swimmer-ticks following an alarm. This counts responses across animals and time, including repeated responses to the same threat.

The three chemical channels are separate. At the end of each tick we asked what command each swimmer would issue in the current scene. We compared that with a copy of the same scene that kept the animal’s own contribution and older trails while removing the other swimmers’ latest deposits from its water cell. The inspector keeps the latest batch in memory and starts collecting again after a reload. The intervention preserves regional cues and predator alarms.

- **3D pond** — In 11,697 of 57,688 samples with a fresh neighbor contribution (20.3%), at least one of turn, thrust or dive changed by 0.01 or more in command units. Across six ponds 835 distinct swimmers responded at least once. The same animal can contribute many samples.
- **Mind lab** — In six changing-season tanks using evolving trust, removing all nearby swimmers’ signals changed 60,855 of 111,611 exposed decisions (54.5%). We probed awake swimmers every 20 ticks. The threshold was 0.01 radians of turn or 0.01 thrust. The trial preserves the bloom cue, hunter warning, forecast and energy. These signals come directly from neighbors within 100 units, so the two experiments measure different things.

**Do signals help?** Separate matched runs blocked chemical reception while preserving release costs and other senses. With reception, the 3D ponds ended with 210 swimmers versus 190 without it. Births were lower with reception (955 versus 1,285), and average population over time was also lower. In the mind lab the corresponding final counts were 174 versus 166 and births were 512 versus 498. Six seeds give mixed evidence of benefit. The experiments show that chemicals can influence movement. They cannot establish a shared vocabulary, cooperation or intent. [3D observations](social-results.json) · [Mind lab observations](peer-results.json)

### Do they feel hunger?

Both hunters and grazers sense their remaining energy. Hunger rises from zero at 118 energy in the pond or 160 in the mind lab to one at empty. In the pond it also affects attention to nearby targets. In the lab, energy below 18 interrupts sleep. The planner checks whether a swimmer has reserves for the trip home.

**Hunger and neighbor signals** compares full and hungry input values while keeping actual reserves, the scene and memories unchanged. In the six 3D ponds, that changed a motor command by at least 0.01 in 7,089 of 7,734 samples (91.7%), sampled every 100 ticks. The comparable result for the mind lab was 65,517 of 113,220 (57.9%). These are extreme input changes in copies. They measure sensitivity to hunger.

Run `node trust.cjs` for checks and each of `node trust-study.cjs`, `node social-study.cjs` and `node peer-study.cjs` to reproduce the three JSON datasets, respectively.

## The Skeptical Mind · v20

**[Open the mind lab](https://ssullivan.github.io/colony/temporal.html)** and try 64×. The violet signal arrives 120 ticks before a bloom. In cycle 7 it arrives 265 ticks ahead. The food schedule stays the same. Watch the selected swimmer’s trust bars as the cue moves, then returns in cycle 13. Only the observer sees the schedule. The 3D pond and the [v19 dream lab](https://ssullivan.github.io/colony/temporal.html?version=19) keep their own saves.

### Three explanations compete

- **Original forecast** uses the existing network and optional v19.1 cue memories.
- **Cue delay** times the interval from the last observed cue onset to a bloom. It applies that delay to a new cue.
- **Bloom rhythm** extrapolates from the gap between the last two observed bloom onsets, even without a cue.

The two timers use observed bloom duration. Sleep can hide events and distort either estimate. Each awake observation every eight ticks produces three forecasts of safe food 120 ticks ahead. Only awake outcomes score the estimates saved at issue time. Sleep replay still proposes changes to the neural forecast separately.

Each explanation’s squared errors accumulate with 0.98 decay. Smaller errors earn more influence through exponential weighting with a 3% minimum per explanation. Repeated surprises in the combined prediction trigger a partial reset. The swimmer keeps both timers and discounts accumulated scores by 85%. The timing models and reset rule are programmed. Delays, trust and forecast weights are learned within a lifetime. Descendants start with empty timing memories. Both timer treatments cost an extra 0.0015 energy per tick.

### Does changing your mind help?

[Compare recovery](https://ssullivan.github.io/colony/temporal.html#recovery) or choose **Test selected genome** for fresh copies of a living swimmer. The fixed mix gives each estimate one third of the vote. All three treatments continue learning. The test holds hunger constant, keeps swimmers awake and removes peers and hunters. Unlike v19’s frozen tests, this measures recovery over repeated encounters.

The [published comparison](skeptic-results.json) covers 72 matched founders from six seeds, with two of each architecture per seed. Each world has six training cycles, six test cycles and six cycles back home. The table pools the middle six cycles. Lower mean squared error (MSE) is better. Safe feeding measures the share of bloom time spent at the east patch.

| Test | v19.1 MSE | Fixed mix MSE | Adaptive MSE | Safe feeding, v19.1 → adaptive |
| --- | ---: | ---: | ---: | ---: |
| Cue leads by 265 ticks | 0.1274 | 0.0433 | 0.0238 | 81.4% → 90.5% |
| Period grows from 400 to 512 ticks | 0.0064 | 0.0124 | 0.0094 | 90.8% → 90.9% |
| Both changes | 0.1419 | 0.0553 | 0.0413 | 39.8% → 84.9% |
| No change | 0.0060 | 0.0084 | 0.0079 | 90.9% → 90.1% |

With the misleading cue, adaptive error fell from **0.0765 in cycle 7 to 0.0133 in cycle 8**. The original brain scored 0.2140 then 0.1128. It spent 69.6% of non-bloom time at the east patch during the test, compared with 17.8% for adaptive trust. The fixed mix reached 90.7% safe feeding, a little above adaptive trust. The timers account for much of the feeding gain.

**v19.1 still won in changing seasons.** In [18 separate competitive tanks](skeptic-live.json), final populations totaled 191 with v19.1, 134 with the fixed mix and 179 with adaptive trust. Births totaled 646, 466 and 493 respectively. Each run started with 36 founders and ran through 14,400 ticks or extinction. These tanks include sleep, energy costs, variable seasons, missed cues, hunter raids and reproduction. Counts include descendants. Six seeds give a limited picture of survival.

Run `node skepticism.cjs` to check the timers, evidence, energy, inheritance, saves and paired controls. Reproduce the data with `node skeptic-study.cjs > skeptic-results.json` and `node skeptic-live.cjs > skeptic-live.json`.

## Learning which cues to trust · v19.1

[Open the dream lab](https://ssullivan.github.io/colony/temporal.html?version=19) and select a swimmer. Watch the three bars under its destination to see which predictions it trusts. Fresh tanks start with both features enabled. Existing saves keep their settings. To try the new brain on an older save, choose **New run** and check **Learn cue reliability** and **Plan travel and energy**. Starting a run replaces that lab save.

- **Cue memory** combines the neural forecast with two estimates of how often a safe bloom followed a similar observation. The swimmer groups observations by cue presence, current bloom and danger. Each confirmed result discounts previous counts by 0.92 or 0.994. A weighted average favors estimates with lower recent squared error, keeping at least 4% influence for each. Only real outcomes 120 ticks later count. Dream rehearsal and the trial comparing neural rules remain separate. Newborns start with empty counts.
- **Travel planning** uses a programmed rule to estimate the value of an eastern trip from travel time, food left behind, energy reserves and forecast. The swimmer can commit to a trip, turn back in danger and slow down near its destination. It needs landmark signals. The network still steers and regulates thrust. Cue memory costs 0.001 energy per tick and the planner costs 0.002.

### What changed in the water?

| Features | Forecast MSE ↓ | Safe feeding ↑ | Population at end | Births |
| --- | ---: | ---: | ---: | ---: |
| Original v19 | 0.1401 | 15.4% | 87 | 291 |
| Cue memory | 0.1105 | 14.7% | 84 | 266 |
| Travel planner | 0.1401 | 20.5% | 186 | 716 |
| Both | 0.1105 | 27.0% | 184 | 593 |

**Planning drove the population gain.** The combined brain made more accurate forecasts and spent the most safe bloom time at the east patch overall. It also made a costly mistake when a cue arrived 145 ticks earlier than usual. Safe feeding fell from 12.4% for the original brain to 0.5% for the combined brain. With the new hunter it fell from 10.4% to 0.6%. The tests freeze learning, so they measure immediate transfer, not recovery after repeated surprises.

The first two columns pool [seven challenges](calibration-results.json) for 216 founders across six seeds. Each trained for 4,800 ticks with dreams, then four copies with identical neural weights tried the six v19 challenges and an early cue. The last two columns sum [live tank runs](calibration-live.json) with 36 founders per tank, capped at 36 residents, through 14,400 ticks or extinction. Final counts include descendants. The first three seeds helped identify the steering problem. On the remaining three (alder, rain, cliff), final populations totaled 49 for the original and 93 for both features. These small experiments describe this habitat.

Run `node calibration.cjs` for checks. Reproduce the two data files with `node calibration-study.cjs > calibration-results.json` and `node calibration-live.cjs > calibration-live.json`. The original replay comparison below keeps both new features off.

## The Dreaming Mind · v19

**[Open the dream lab](https://ssullivan.github.io/colony/temporal.html?version=19)** and try 8× speed. Choose a swimmer and watch its first sleep. Gold marks real safe blooms, violet marks the outcomes it rehearses, and the blue line tracks its forecasts. **New run** lets you switch between dream replay, real replay and no replay. You can also hold the food schedule constant. The 3D pond and the v17, v18 and v19 labs keep separate saves.

### What the swimmers experience

- In changing seasons, the eastern patch has a 300, 360, 440, 520 or 600 tick cycle. The environment draws a period and cue lead every four cycles. Blooms can fail, and violet cues can be misleading or absent. The western patch has independent lean periods.
- A hunter can raid the east patch. A red ring marks the danger zone. Crossing it drains energy and prevents feeding. A shared avoidance reflex pushes swimmers away. The lab models a timed hazard. The evolving, free-swimming predators remain in the 3D pond.
- A swimmer forecasts whether food will be available **and safe** in 120 ticks. Every eight ticks it can record a forecast. Only observations made while awake at both ends get scored. Each episode stores the inputs, forecast, outcome and age. The memory spans 480–2,400 ticks with a limit of 160 examples.
- Seven inherited traits govern memory span, dropout during training, weight decay, pruning, update size, uncertainty and replay strength. All can mutate at birth. Higher uncertainty pulls a forecast toward the baseline. Newborns start without their parent's episodes, forecast weights or candidate.

### A dream is a hypothesis

After at least 12 scored episodes, sleep can launch a candidate with a variation of the swimmer's current learning and forgetting rates. The candidate starts from a copy of the current forecast weights. It runs alongside the rule steering the swimmer. The three treatments differ in what the candidate rehearses at sleep onset.

| Treatment | Candidate rehearsal |
| --- | --- |
| No replay | Only future real observations |
| Real replay | Up to 16 remembered examples in order |
| Dream replay | The same sampling process with an earlier or later outcome, weaker cue, absent bloom or hunter |

Dreams perturb actual memories. They draw no samples from the future schedule. Earlier and later variants move a label by 32 ticks only where the relevant neighboring observation exists. Otherwise the replay weakens the cue. Only the candidate trains on replay. Each launch costs 0.14 energy, running a candidate costs 0.0015 per tick and each replayed example costs 0.009 for real replay or 0.014 for a dream.

**Only future outcomes decide.** Score both predictions before updating either rule. A candidate needs at least 1,200 ticks, 48 paired forecasts and one safe bloom. It replaces the active weights and rates only if its mean squared error improves by more than 0.001. After 2,400 ticks, insufficient evidence means rejection. A new trial starts from the retained rule and weights.

### Generalization Observatory

The [Observatory](https://ssullivan.github.io/colony/temporal.html?version=19#generalization) shows the published 108-founder run. Rerun it or choose 18 founders for a faster check. Filter by architecture and switch between forecast error, safe feeding, arrival delay and exposure to hunters. All results can be downloaded.

Each trio shares one stationary sensory history, body clock and sleep schedule. Training starts with six regular cycles, then 2,400 ticks of variable conditions. We test the original schedule before and after that change. Six more probes cover an unseen 475-tick rhythm, a phase shift, sensory loss, silencing the first memory state, an earlier hunter and a combination of changes.

Each 1,200-tick test starts a fresh, awake copy at the west patch. It keeps the learned forecast weights and uncertainty. Its dynamic state and body phase restart, hunger stays fixed, and neighbors are absent. The candidate stays behind. The test cannot update learning rules, change weights, enter replay memory or affect reproduction. The inherited navigation reflex remains available even with missing landmark signals.

### Did dreaming help?

Across the six challenge tests, **dream replay showed no consistent advantage**. Mean squared forecast error was slightly higher for dreams in all three seeds. The table pools 108 founders across six architectures and three seeds. Lower forecast error is better. Safe feeding is the share of safe eastern bloom ticks spent at that patch.

| Treatment | Forecast error | Safe feeding | Candidates adopted | Trial energy per founder |
| --- | ---: | ---: | ---: | ---: |
| No replay | 0.1333 | 17.05% | 104 / 322 | 6.56 |
| Real replay | 0.1338 | 17.16% | 146 / 322 | 8.92 |
| Dream replay | 0.1348 | 16.90% | 98 / 322 | 10.23 |

Nine separate live tanks charged the energy costs and allowed selection. At 14,400 ticks the three no-replay tanks held 59 swimmers, real replay held 61 and dream replay held 52. These counts include descendants. Three seeds and one set of replay costs are insufficient to rank learning strategies generally.

[Matched test data](dream-results.json) · [Live tank data](dream-ecology.json)

```sh
node dream.cjs
node dream-study.cjs --quick
node dream-study.cjs
node dream-ecology.cjs
```

## The Self-Improving Brain · v18

**[Open the v18 lab](https://ssullivan.github.io/colony/temporal.html?version=18)** to watch swimmers test changes to their own learning rules during sleep. The [original v17 tank](https://ssullivan.github.io/colony/temporal.html?legacy=1), v18 tank and 3D pond have separate saves. Choose **New run** and clear **Try new learning rules during sleep** to keep the starting rules fixed. Both groups learn forecasts.

### What can a swimmer change?

Every swimmer inherits a body clock, light sensitivity, learning rate and forgetting rate. Two oscillating signals represent clock phase and keep moving during sleep. This is a simplified model of timing. The clock has no access to the world's tick count. Light can shift its phase.

Every eight ticks an awake swimmer estimates the probability that the eastern patch will be open 120 ticks later. A linear predictor uses the two clock signals, their second harmonics, the current food cue and two memory states. Its forecast nudges the steering decision. A forecast receives a label only if the swimmer is awake when the outcome arrives.

1. Keep a chronological block of scored forecasts and a snapshot of the weights from before that block.
2. At sleep onset with at least 15 examples, propose new learning and forgetting rates around the current settings. Replay the first two thirds with both rules, starting from the same snapshot.
3. Compare mean squared errors on the final third without training on it. Keep the new rates only if error drops by more than 0.0001. Discard both sets of replay weights and the examples. The live weights continue from the swimmer's real experience.
4. The retained rule controls future learning and seeds the next proposal. Offspring inherit mutated starting traits. They receive no parental experiences or learned weights.

The controller adds 0.002 energy per tick. Each proposal costs 0.16 energy plus 0.012 per scored example, even if rejected. The inspector shows the current forecast, rates, last decision and energy spent.

### Does it help after a schedule shift?

**Compare learning rules** gives two forecast heads the same sensory stream, memory states, body clock and sleep schedule. The body stays at the east patch with hunger held fixed and no peers. After six regular blooms, the next six arrive 80 ticks late. The experiment measures forecasts recorded before their outcomes. It counts trial costs separately to keep conditions identical.

| Mean squared forecast error | Fixed rule | Sleep revisions |
| --- | ---: | ---: |
| Last regular cycle | 0.1403 | 0.1428 |
| First delayed cycle | 0.2300 | 0.2317 |
| Sixth delayed cycle | 0.1415 | 0.1424 |
| All delayed cycles | 0.1588 | 0.1610 |

Across 108 pairs from three seeds, swimmers kept 594 of 1,462 proposals. They spent 6.11 energy each on average. Lower error is better. The revising heads performed slightly worse across 18,412 delayed-cycle forecasts. These are repeated observations, with only three independent seed conditions.

In separate free-swimming runs with the same schedule, swimmers paid the trial costs and competed for food. The three revising tanks had **94 births after the shift**, compared with **114** in the fixed tanks. All six ended at the 36-swimmer cap. The free-swimming comparison combines effects of learning, costs and changes in who survives. It cannot isolate the cost of replay.

[Download the paired and free-swimming results](revision-results.json). Run `node revision.cjs` to check the clock, delayed feedback, validation, fees, inheritance and save replay. Run `node revision-study.cjs` to repeat both studies.

### GRUs versus state-space memory

I repeated the original v17 competition on six additional seeds. Each seed starts with six swimmers of each architecture, with a daylight and a dark run lasting 14,400 ticks. These runs use the original networks with no v18 forecast head.

| Living at the end | Daylight, first 3 | Daylight, all 9 | Dark, first 3 | Dark, all 9 |
| --- | ---: | ---: | ---: | ---: |
| Recurrent | 5 | 31 | 30 | 45 |
| GRU | 58 | 75 | 10 | 52 |
| Diagonal SSM | 2 | 57 | 7 | 31 |
| Selective SSM | 12 | 70 | 36 | 110 |
| GRU + SSM | 15 | 36 | 15 | 35 |
| Oscillatory SSM | 15 | 41 | 4 | 32 |

GRUs led two of the first three daylight tanks and none of the next six. Their pooled daylight lead over selective SSMs shrank to five swimmers. Selective SSMs had the largest dark population. One family can fill many places, so counts of descendants alone cannot establish a superior architecture.

[First three seeds](temporal-results.json) · [Six additional seeds](temporal-counts.json). Run `node temporal-counts.cjs` for the additional counts.

## The Temporal Brain · v17

**[Open the v17 time lab](https://ssullivan.github.io/colony/temporal.html?legacy=1)** to watch 36 swimmers compete. The lab runs in a separate flat tank with its own local save. Opening it leaves your 3D pond intact.

Choose a swimmer or a lineage. The inspector shows its live memory, energy, sleep pressure and replay count. Pick a state to see its last 200 observed ticks, with a vertical scale that adjusts to its activity. **Silence in test** compares two copies of that genome. **Test a missing bloom** clears the control copy’s memory every tick instead. Neither test touches the live swimmer.

### Can a swimmer tell time?

The western food patch is always open. The more valuable eastern patch opens for 65 ticks every 400 ticks. Food is shared, so crowding can make switching sites worthwhile. A swimmer can also camp or simply follow its neighbors. It gets no bonus for anticipating a bloom.

Six matched groups start with the same positions, orientations and common sensory and decision weights. A sparse network gates 12 inputs, extracts 24 features, combines memory and current features in 24 fusion neurons, then uses 12 decision neurons and five outputs. A shared steering reflex converts the first output into a target between the patches. The others set thrust and three local chemical signals. The lab gives every swimmer the same movement physics.

| Architecture | State | Mechanism |
| --- | ---: | --- |
| Recurrent | 8 | Sparse feedback |
| GRU | 16 | Reset and update gates |
| Diagonal SSM | 32 | Independent exponential decay |
| Selective SSM | 32 | Input-dependent memory rate and readout |
| GRU + SSM | 48 | Parallel 16-cell GRU and 32-state selective memory |
| Oscillatory SSM | 32 | Sixteen damped rotating pairs |

The selective state-space model is a small custom recurrence. Each state has a time constant from 1 to 16,384 ticks. A positive input-dependent rate sets the retained fraction `a = exp(−rate / timeConstant)`. New state is `a × old + (1 − a) × tanh(write × feature)`. Rotating pairs first rotate their previous state by an inherited angle. The readout combines the memory and a direct feature bypass. Each pair shares one decay rate and period.

Brains pay a modeled cost for synapses, gates and state storage. The price is a simulation assumption. Every 60 ticks a tournament can produce an offspring from a well-fed parent, displacing a weaker resident if the tank is full. Offspring inherit architecture and mutate weights, activation curves, time constants, oscillation periods and sleep traits. They start without their parent’s memories. Architecture frequencies change by selection and chance. Maximum age is 14,400 ticks.

Sleep saves energy and suspends feeding. An inherited rhythm, sleep pressure, hunger and food cues govern sleeping and waking. During sleep, swimmers can rehearse the most recent meal’s sensory pattern every eight ticks. Replay updates state. The temporal lab does not train weights within a lifetime or assume that replay improves performance.

### Testing anticipation

Trials start copies with empty memories at the west patch, in darkness, awake, with fixed hunger and no peers. The first four blooms start at ticks 300, 700, 1,100 and 1,500. Omit the bloom at 1,900. Delay the next four by 80 ticks. Optionally hide both landmarks after training. The steering reflex still handles navigation toward the chosen target.

- **Due − early** compares time inside the eastern patch at ticks 1,860–1,899 with ticks 1,660–1,699. Constant camping scores zero.
- **Shift** compares occupancy just before the final delayed bloom with occupancy just before its old start time. The arrival table counts time to first contact within each delayed feeding window.
- **Pulse memory** compares state vectors after one copy receives a single food cue and both receive zero inputs thereafter. State separation can persist without helping behavior.

A location, trajectory or repeated motor pattern can carry information even after clearing the neural state. Compare controls and seeds before interpreting a timing score.

### What happened

The in-browser comparison runs for 4,800 ticks and exports JSON. I also ran longer paired competitions for 14,400 ticks each on `lagoon`, `kelp` and `sand`. Each survivor’s genome faced the same missing-bloom trial. The numbers pool swimmers within each condition. Relatives share ancestry, so these are three paired seeds.

| Tested genomes | N | Early | Due | Due − early | Memory cleared | Shift |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Founders | 108 | 17.55% | 19.98% | +2.43 pp | +0.32 pp | −1.83 pp |
| Raised with daylight | 107 | 47.64% | 44.91% | −2.73 pp | +0.07 pp | −2.50 pp |
| Raised in darkness | 102 | 40.37% | 43.04% | +2.67 pp | +1.67 pp | −0.64 pp |

Swimmers visited the patch more often after evolution. The timing advantage was inconsistent, and neither group showed a positive mean shift. These runs give no clear evidence of an independently evolved clock.

In one longer dark run on `lagoon`, a lineage reached generation 200 at tick 1,255,380. All 36 surviving brains were selective SSMs. Their mean timing score was zero, and three stayed at the patch throughout the gap. Dominance in this tank did not establish anticipation. [Download the recorded results](temporal-results.json).

Run the checks and reproduce the longer studies with Node. The last command stops when a lineage reaches generation 200, the tank empties or 1.6 million ticks elapse.

```sh
node temporal.cjs
node temporal-study.cjs 14400 lagoon kelp sand
node temporal-long.cjs lagoon 200
```

## The Arms Race · v16

**Can hunters survive without new recruits from grazer families?**

New water columns start with 47 grazers and seven hunters. Earlier saves keep their residents and predator setting. Use **Predators** in the aquarium to toggle hunting. **Follow** cycles through the living hunters, even behind a reef. Open **Experiment → The arms race** for captures by hunting style, blocked attacks, hunter ancestry and a 20-day history of inherited traits. Select a style to follow it in 3D. Restart with the same seed to repeat a run.

| Hunter | How to recognize it | Tactic |
| --- | --- | --- |
| Pursuer | Coral body, swept dorsal fin | Chases visible prey in open water |
| Ambusher | Amber body, serrated crest | Seeks reef cover, slows down and strikes at close range |
| Angler | Pink body, cyan lure | At 104 m or deeper, draws grazers toward its light. Low oxygen forces it to surface. |

Grazers pay for camouflage with energy. It shortens the distance at which a hunter can see them. Spines cost energy and speed, but can block a bite and briefly disable the hunter. Schooling blends alignment, attraction and close-range separation in three dimensions. A direct sighting can send an escape direction to nearby schoolmates on the next tick. Alarms travel one hop, so a school cannot set off a permanent panic loop. In WebGL, a blue flash marks an alarm and a gold flash marks a successful defense.

Each brain has two motor outputs, **turn** and **forward thrust**, and three chemical outputs. A separate inherited controller handles vertical thrust. The planner and the new reflexes adjust steering. Cutting forward thrust still leaves buoyancy and water currents. The tactics and reflexes are programmed. Evolution changes their distribution and strength through differential survival and reproduction.

### Inheritance and costs

- Every swimmer carries a hunting style, attack power, camouflage, spine strength and schooling tendency. Offspring inherit a copy with independent bounded changes to each continuous trait. Style switches to one of the other two with probability 5.5%. Unused traits persist across role changes.
- Strong strikes are faster and more expensive. A grazer blocks a bite with probability `0.72 × spines × (1 − 0.62 × power)`. A block costs the hunter 28 ticks of recovery. A capture supplies up to 58 energy from tissue and reserves and starts 65 ticks of digestion. Larger hunters have lower base maintenance costs and spend less while waiting, luring or digesting.
- Roles can switch at birth with probability 2.5%. **Keep offspring in their parent’s role** disables this in both directions. For a comparison from day zero, restart with predators and **Start paused**, then lock roles before pressing play. Disabling predators lets everyone graze. Enabling them again preserves existing roles, including any losses.
- Original hunter lines count living descendants connected to the initial hunters by an uninterrupted chain of hunter births. On an upgraded pond that baseline starts when the new traits are added. Population averages change with births, deaths and role switches. They cannot establish adaptation on their own.

### A 60-day check

I used five seeds while tuning the food web, then tried three additional seeds without retuning. Each pair starts from the same mixed founders, with learning enabled. The table shows **grazers / hunters** at day 60. Runs end early if the entire pond dies.

| Seed | Role switching | Locked roles |
| --- | ---: | ---: |
| delta | 23 / 37 | 116 / 0 |
| shelf | 14 / 0 | 36 / 0 |
| kelp | 23 / 3 | 45 / 0 |
| tide | 61 / 4 | 83 / 0 |
| coral | 36 / 1 | 84 / 0 |
| basalt (additional) | extinct | 48 / 3 |
| foam (additional) | 22 / 0 | extinct |
| inlet (additional) | 67 / 2 | 57 / 0 |

Five of eight ponds had both roles at day 60 with switching enabled. **Every living hunter in those runs came from a grazer line.** In the locked runs only basalt retained hunters. The default delta pond spent almost 16 days without a single hunter before a new lineage appeared. This small sample shows how easily recruitment can hide the loss of a lineage. Long-term coexistence is still an open question.

Run `node arms.cjs` for behavior, inheritance and replay checks. Reproduce the table with the commands below. Counts and kills are in pursuer, ambusher, angler order. The final four values are mean attack power, camouflage, spine strength and schooling. Alarm responses count individual ticks spent following a neighbor’s alarm.

```sh
node arms-study.cjs
node arms-study.cjs --fixed
node arms-study.cjs 60 basalt foam inlet
node arms-study.cjs --fixed 60 basalt foam inlet
```

## The Water Column · v15

**What does intelligence cost?**

- **Observe** opens a full-screen aquarium. Choose Side, Orbit or Above. Drag to rotate the camera, scroll to zoom and use ↺ to return to the side view. Tap open water to feed on the plane through the camera’s focus. Horizontal coordinates wrap. The surface and seabed are boundaries.
- **Inspect** follows a swimmer. Tap one directly or use the arrows to change individuals. Check depth, temperature, oxygen, vertical thrust, inherited traits and the planner's share of the current steering command. The neural diagrams still show the original horizontal networks.
- **Experiment** opens the overhead map, a 20-day mean-depth plot, depth counts, steering controls and all earlier labs. The map combines signals from each depth. **Restart** lets you pick older habitats. Earlier saves keep their habitat until you choose **Add depth**. Adding depth keeps residents, age, energy, brains, lineage and history while initializing the new traits, depths and vertical signal grid.

The renderer uses WebGL with an orthographic camera and depth exaggeration for readability. A simpler Canvas renderer supports the same simulation and camera controls without WebGL. Everything runs locally with no graphics libraries or external assets.

### A moving habitat

| Depth in simulated metres | Habitat | Conditions |
|---|---|---|
| 0–25 | Surface | Most light and the fastest oxygen recovery |
| 25–63 | Shallows | Floating food, currents and good visibility |
| 63–104 | Twilight | Falling light and less oxygen |
| 104–149 | Deep water | Swimmers can pass over reefs above the 120 m boundary |
| 149–180 | Seabed | Mineral food, thermal plumes and limited oxygen |

This is a stylized ecosystem. Light decays exponentially, water cools from 24 to 5 °C outside plumes, and storage buffers oxygen loss. Vertical speed responds gradually to thrust, buoyancy and currents. Swimming hard, exposure outside a tolerable temperature range and nearly empty oxygen reserves consume energy. Foraging, predation and routes use three-dimensional distances. The three signal channels diffuse and drift through a 32 × 24 × 8 grid. Plankton rises, pearls sink and minerals near vents supply 32 energy. Food forecasts and taste statistics exclude minerals. The column uses 2.35 base spawn attempts per tick, body metabolism at 45% of the original rate and a contact radius of 16 to balance the additional space and diving costs.

Every swimmer inherits preferred depth, buoyancy, oxygen storage, vertical propulsion, temperature tolerance and dim-light sensitivity, plus its planner share. An extra eight-input neuron controls vertical thrust from the height of a target, depth error, oxygen deficit, light, vertical speed, temperature, a neural feature and bias. Six more weights turn a horizontal forecast into corrections. These traits and weights mutate at birth in the live habitat. The initial diving and forecast weights have directional biases to make basic pursuit possible from the start.

### Who steers?

The earlier planner can replace a neural proposal with one of five preset commands. This can reduce selection pressure on inherited steering. To investigate, choose **Experiment → Compare steering**. Both copies have the same founders and the same opportunities for learning. Each newborn copies its parent's genotype without mutation in this assay.

- **Neural** feeds the forecast miss in body coordinates to inherited weights. The preset selector has zero authority.
- **Planner** gives the selector full authority when it makes a choice.
- **Evolved blend** mixes those outputs according to the swimmer's heritable planner share. In all three conditions, a swimmer without a target uses its original neural steering. Diving always runs separately.

Run `node column-study.cjs 15 3` for a paired comparison with delta, delta-1 and delta-2. The values below are living descendants on day 15.

| Steering | delta | delta-1 | delta-2 | Total |
|---|---:|---:|---:|---:|
| Neural | 69 | 169 | 124 | 362 |
| Evolved blend | 71 | 142 | 123 | 336 |
| Planner | 61 | 133 | 123 | 317 |

Neural control led in two seeds. The blend led in one. Three short runs with fixed genotypes cannot establish whether the planner shields inherited brains from selection over generations. The earlier 12-target score measures only the original horizontal brain in a flat arena. It excludes diving, forecast corrections and the inherited planner share.

Run `node column.cjs` to test contact, light, physical boundaries, oxygen, chemical diffusion, inherited traits, control isolation and save replay. In a local headless Chromium run, 1,000 ticks after a 300-tick warm-up took 2.49 seconds with a mean of 77 swimmers. This measured simulation time only. Rendering and achievable speeds depend on the device and population.

## The Age of Intelligence · v14

New ponds start with six regions. In an existing pond, **Enable v14** keeps the swimmers, their history and their genomes, and changes the habitat. **Restart** still offers earlier worlds. Select a numbered region below the water to see the actual chemistry and remaining harvest. Select a swimmer to see its own food estimates, tolerance for old information and return delay.

| Region | Local conditions |
|---|---|
| Coral reef | Reefs break up lines of sight and constrain access to the patch |
| Open water | 12% extra visual range |
| Salt marsh | Different local mapping between weather and food |
| Deep trench | Vision reduced to 56% of normal |
| Tidal channel | Extra horizontal current reverses every 160 ticks |
| Nursery lagoon | Historical protection until age 180, removed in v94 |

### Learning the weather

Each region independently moves among four hidden states at irregular intervals of 270–480 ticks. Only the observer sees the state or the true food values. The local heat and pressure signal changes up to 65 ticks before the transition. It follows a stable regional pattern with 80% probability, otherwise it suggests a different state. A pulse around the patch shows the warning period. Heat and pressure stimulate the A and B receptors alongside chemical trails. They remain available with social signaling switched off.

| Base chemistry | Plankton | Amber | Pearl |
|---|---:|---:|---:|
| Spring bloom | 8 | 38 | −12 |
| Algal invasion | 5 | −16 | 42 |
| Nutrient collapse | 30 | 6 | 8 |
| Toxic bloom | 12 | −24 | −18 |

The reef and lagoon use the table directly. Open water and the trench rotate the columns one place left. The marsh and channel rotate them two places. These values apply in the swimmer's region at contact. Hand feeding always gives 22 energy and does not train taste.

**Local tastes** blends recent experience with an older association specific to the food, region and observed signal. The latter fades over 3,200 ticks. Each anchored patch yields 20 meals, then rests for 180–255 ticks. Wild food also drifts through the pond. With **Return routes** and Memory on, a grazer can revisit a profitable meal location when it sees no other target. It knows neither the patch inventory nor the time it will recover. These behaviors need Reward enabled. Both architectures use the same mechanisms.

Founders start with 85% cue trust and a 190-tick return delay. **Evolve taste learning** permits separate mutations to each at birth with 35% probability. Trust stays between 0 and 100% and delay between 60 and 600 ticks. Associative memories and locations are never inherited. To balance lower food values, this world has a base of 1.55 spawn attempts per tick and scales ordinary body metabolism to 74%. Neural costs, gestation and selection by survival and reproduction remain in effect.

### Intelligence Observatory

Choose **Observatory → Run paired test**. One seed creates two independent ponds with identical bodies, brains, rules, weather, spawn attempts and calibrated movement forecasts. Each newborn is a genetic copy of its parent with fresh experience. Paired trials disable mutation to isolate learning. The live pond continues to evolve outside the experiment. Harvest and competition can diverge, so the groups need not encounter the same food.

- **Learning off** freezes updates to movement, actions, predictions, tastes and routes. Both groups still have recurrent state, short-term target tracking and the same planner.
- **No local tastes** keeps the general taste memory. **No return routes** removes navigation to remembered sites. **Identical control** checks that the two simulations agree.
- The main measure counts surviving descendants of all generations. The other readouts describe energy intake, absolute food prediction error, speed of finding two positive meals in a row and the share of positive meals after changes, gaps or moves. These behavioral measures depend on the opportunities each swimmer encountered. The chart follows the current seed. The table pools raw counts.

Run `node intelligence.cjs` for regression tests. Reproduce the following 15-day mixed-pond experiment with `node intelligence-study.cjs delta 15 3 frozen`. Replace `frozen` with `context`, `routes` or `same` for the other controls. The three seeds are delta, delta-1 and delta-2.

| Condition | Births | Living descendants | Mean absolute food prediction error |
|---|---:|---:|---:|
| All learning | 291 | 138 | 15.9 |
| Learning off | 255 | 126 | 21.7 |
| No local tastes | 310 | 168 | 17.1 |
| No return routes | 296 | 156 | 15.9 |

In these three runs the full learners left more surviving descendants than the frozen controls. Each simpler learning strategy did better still. The small sample and correlated outcomes within each pond limit what these results can tell us about other seeds or long-term evolution.

## Learning to Learn · v13

Try **Reversal lab** beside Learning traits, or **Test learning** while inspecting a swimmer. Open it after a few generations to compare a descendant with its lineage founder. Pick a result to inspect the path, the estimated food values before the swim and the meal it actually ate. Flip the left and right positions or change the time between switches. The pond stays paused and experiments leave it untouched.

Both brain types inherit three traits. **Update** determines how far a taste estimate moves toward the meal's actual value (15–100%). **Span** determines how many ticks an estimate takes to fade to the neutral 22 energy (70–600). **Surprise** determines how much a prediction error weakens other tastes. An error of 44 energy produces the full effect. The animal gets no information about what the other food is currently worth. These traits only affect behavior with Reward enabled in Shifting diet and Changing world.

New non-legacy ponds randomize these traits for founders. Each birth has a 35% mutation chance per trait. Turning off **Evolve taste learning** freezes the inherited traits. Children always start with blank taste memories. Previous saves keep the v12 learning rule (100%, 240 ticks, 0%) until mutations are enabled. In **Compare worlds** the two twins start with identical traits. Turning the option off there starts the whole experiment with v12 rules.

### Measuring a reversal

Each of four copies starts fresh. All swim toward the same two foods in a standard body with a fixed movement forecast, attention and deterministic action choice. The only experience carried between swims is taste memory. Every 4, 8 or 12 swims the nutritious food becomes toxic. The score counts safe meals after the first switch. Recovery measures the number of swims to two consecutive safe meals after each switch.

Run `node reversal.cjs` for regression checks. The following results are reproducible with `node reversal-study.cjs 20`. We tested all 249 surviving descendants on day 20 in the delta, moss and opal ponds. Each faced both arrangements of food with switches every eight swims, for 7,968 scored choices per condition.

| Copy | Safe meals after first switch |
|---|---:|
| Current genome | 85.9% |
| Lineage founder | 87.2% |
| Current brain with founder learning traits | 86.0% |
| Current brain with taste memory cleared each swim | 49.2% |

Taste memory helped in this test. The descendants showed no overall improvement over their founders. These are three runs, and related swimmers share ancestors. The percentages describe these survivors, with no claim of statistical independence or a general evolutionary advantage.

## The Evolving Neuron · v12

Deep founders begin with tanh and unit gain. **Evolve neurons** gives each child a chance to inherit a new response curve or sensitivity at each neuron. New worlds start with it enabled. The switch affects future births and preserves existing brains. The classic pathway remains a fixed comparison architecture. Older saves use the same rules they had before. Choose **Enable the changing world** in an original pond or check **Evolve neurons** in a v11 world to join the experiment.

1. Start a mixed pond, turn on **Predators** and let a few generations pass at 16×.
2. Open **Neuron atlas** under Brain evolution. Select a shape to follow its share across birth generations. Compare hunters with grazers, or births in caves with births in open water.
3. Choose **Inspect** on a type with living examples. The lab selects a real neuron and shows its response curve, gain and bias. Silence it to measure its effect on a copy.
4. Use **Compare worlds** with the same seed and toggle **Evolve neurons** between runs. The comparison has its own settings.

Each deep unit stores an activation and gain alongside its existing incoming weights and bias. A birth has a 2.5% chance per unit of exchanging its activation for one of the other seven, and a 6% chance of a gain mutation attempt in 0.05 steps, bounded between 0.25 and 3. Biases mutate with the existing 3.5% weight rule. The input to the curve is gain times the sum of weighted inputs and bias. Hidden responses are capped at ±3, motor outputs at ±1. Memory candidates can change curves while their update and reset gates stay sigmoid. New structural units start with tanh and unit gain.

| Shape | Function | Response |
|---|---|---|
| Circle | Tanh | Smooth signed saturation |
| Triangle | ReLU | Positive input only |
| Pentagon | SiLU | Input scaled by its sigmoid |
| Diamond | Gaussian | Bell centered at zero |
| Star | Sine | Periodic response |
| Hexagon | Sigmoid | Smooth step from zero to one |
| Square | Identity | Linear response |
| Cross | Threshold | One for positive input, zero otherwise |

The atlas counts deep neurons, including the memory candidates and five outputs. Tiles describe the living population. The chart includes recorded founders and offspring, pooled by generation at birth, with up to 101 generation numbers retained. Switching predators on later leaves earlier cohorts unchanged. Roles and locations in the current population can differ from birth groups. Rare types and small groups can fluctuate widely. An activation alone does not establish what a neuron detects.

Run `node neurons.cjs` to test curve math, bounds, inheritance, 1,500 rounds of structural changes, population counts and deterministic reloads. With `node survey.cjs delta 15 3 1 1`, deep swimmers accounted for 44% of living swimmers in the combined world on day 15 and 48% in tidal blooms. Turning neuron evolution off gave 42% and 53%, respectively. These are three-seed observations, too few to establish a general advantage.

## The Changing World · v11

Restart offers five worlds and the original habitat. Existing saves retain their rules until you choose **Enable the changing world**. New ponds combine three pressures.

- **Nightfall** reduces vision to 20% every four days, with a minimum contact range of 12. Chemical sensing and whiskers keep working.
- **Shifting diet** gives green plankton 22 energy. Amber and pearl exchange values of +38 and −6 every five days. Both architectures can learn aversions with Reward enabled. Tastes fade over 240 ticks and influence attention. A collision still consumes the food.
- **Tidal blooms** concentrate new food for 80 ticks every four days. A half-day flash at the site precedes a half-day gap. Grazers with empty food receptors receive a weak bearing during the flash. They get no countdown. Deep policies use a discount of 0.985 and a decaying policy gradient trace in all five new worlds.

Young swimmers need 180 ticks to mature. Conception at 118 energy costs eight plus a reserve of 55. Delivery takes 75 ticks and depends on the parent's survival. A gold arc tracks progress. Elders pay an extra 0.05 per tick from day 40 and die by day 60.

**Compare worlds** pauses the live pond. Five isolated worlds share 27 founder pairs, a separate food generator and the same seasons. Each pair shares a body, initial position, energy and classic controller. Alternate pairs swap feeding order. Clear water is the long-life control. Repeat seeds append `-1`, `-2` and so on. The browser uses workers over HTTP and time slices locally.

Run `node changing.cjs` for regression checks. Run `node survey.cjs delta 15 3 1 0` for the v11 comparison over 15 days across three seeds. Arguments four and five control brain cost and activation evolution. An optional sixth argument of 1 enables v13 taste traits. Use `0 0` for the v11 cost-off treatment. Columns after day show classic and deep living population, births, surviving founders and intake per swimmer-day separated by slashes. The isolated simulations skip inherited test swims, which have no effect on selection.

| v11 deep share at day 15, pooled over three seeds | 1× cost | Cost off |
|---|---:|---:|
| Clear water | 43% | 50% |
| Nightfall | 44% | 51% |
| Shifting diet | 49% | 51% |
| Tidal blooms | 53% | 54% |
| Changing world | 42% | 49% |

These are small, exploratory runs. Tidal blooms gave the highest pooled deep share here. The combined environment offered no consistent advantage. Reproductive success varies by seed.

## Neural lab · v10

New ponds start with 27 classic v6 and 27 deep swimmers. **Restart** lets you choose classic, deep or mixed founders. Older ponds keep their current controllers. **Try mixed pond** adds a deep pathway to alternating residents and establishes a new score baseline. It preserves food, age, energy and existing network weights.

1. Choose **Inspect deep brain** and watch the controller react to nearby food. Green dots indicate positive activity and orange dots indicate negative activity. Lines show weighted signals. The deep diagram shows the additional pathway. The turn and thrust bars include the classic pathway and planning.
2. Open **Neural lab**. Click a neuron or select a layer and number. For memory units, inspect the reset and update gates. The chart compares 12 current sensors with the learned prediction for the next tick. F, P and W stand for food, peer and wall. The output scores are estimates, not calibrated probabilities.
3. Select **Silence**. The lab holds the chosen unit at zero in a test copy. It compares the original deep ancestor, the current inherited network and the modified copy. The live swimmer, pond state and random sequence remain intact. The current scene uses the swimmer's learned heads. The standardized tests start fresh.
4. Try **Brain lab → Orbit**. Check and uncheck **Deep pathway** to compare the same inherited v6 weights with and without the deeper controller. This uses the same body and scenarios for both.

**Food** measures the inherited command alone. **Orbit** gives each network six practice swims with the combined controller. **Delayed turn** briefly shows food on the left or right, holds the body still and measures steering after 1, 3, 6, 9, 12 or 15 blank observations. A swimmer that always turns the same way scores 6/12. **Cue contrast** is the mean absolute difference between the paired turns, divided by the full turn range. Large contrast can also mean consistently turning away from food.

### Structural evolution · v9

Each deep brain inherits a sparse network. Every extra weight or bias has a 3.5% chance to mutate. Structural mutations can insert or remove planning layers, change perception and planning widths, or add or prune forward and recurrent links. Layer count is bounded between five and seven after the sensory inputs. This is asexual mutation and selection without crossover or a speciation algorithm. **Evolve structure** controls changes to topology. Ordinary weight mutation continues when it is off.

At 1×, each deep unit costs 0.00006 energy per tick and each extra link costs 0.000018. A founder's 65 units and 466 links cost about 1.23 extra energy per day. Use **Extra brain cost** to change that experimental surcharge. It approximates metabolic burden and does not measure processor use. The **Brain mix** chart tracks the share of each type in the living population. Either type can disappear.

### Actor–critic and world model · v8

The inherited network supplies nonlinear features. A swimmer learns a six-action softmax actor, a critic and an action-conditioned predictor during its life. The critic bootstraps the next state's value with a discount of 0.94. A temporal-difference error updates the critic and the log probability of the chosen action. Rewards include energy gained or lost, approach or escape progress and a terminal penalty. With forecasting off, the v6 directional reward estimates also guide the policy. With forecasting on, the 12-tick movement planner supplies the starting action scores.

An online linear readout over the decision layer, sensory state, proposed command and interaction terms predicts the next 12 inputs, energy change, feeding and danger. Expected gain, feeding and danger influence action selection. The separate movement model rolls trajectories forward. Neither model sees the future simulation. These heads reset at birth. The network itself evolves through reproduction.

### Deeper networks · v7

The additional pathway starts with 24 perception neurons, 16 gated recurrent cells, 12 planning units, eight decision units and five outputs. Reset and update gates regulate each memory cell. The five output proposals blend 60% deep and 40% classic before adaptive action selection. Memory, decision and output widths stay fixed so the learning heads remain compatible with structural mutations.

### What the experiments showed

The following counts use 81 paired founder brains from `brine`, `opal` and `moss`. Each copy gets six practice swims and 12 scored trials. These are results on selected scenarios, not a general measure of intelligence.

| Reached within 60 ticks | Classic | Deep |
|---|---:|---:|
| Stationary target, reward only | 819/972 | 897/972 |
| Stationary target, combined | 972/972 | 972/972 |
| Orbit, reward only | 298/972 | 302/972 |
| Orbit, combined | 809/972 | 820/972 |

In the combined stationary test the classic controller was faster, averaging 30.5 ticks against 32.6. In three mixed ponds the day-30 deep counts were 9 of 60 (`delta`), 8 of 68 (`fern`, predators enabled) and 9 of 53 (`sand`). Turning the extra cost off increased the day-20 deep population in two of three separate predator-free runs. Predation, mutations, births and subsequent food placement can diverge rapidly. These short runs do not isolate an evolutionary advantage.

Run the following scripts with Node 22. No dependencies are needed.

| Command | Checks |
|---|---|
| `node cortex.cjs` | 2,500 structural mutations, memory gates, silencing, reward credit, learning, energy accounting, inheritance and migration |
| `node compare.cjs` | Paired v6 and deep trials, including actor-only and hybrid variants |
| `node tournament.cjs` | Three mixed populations, genetic depth and save sizes |
| `node cost.cjs` | Paired energy cost and exploration settings |

The following sections document the original controls and **classic** benchmark results.

## Adaptive brains · v6

Select **Brain lab → Orbit**. Leave practice at six swims, choose **Combined**, and turn **Track motion** off and on. The colored trails show the paths of two copies of the same swimmer. The orange dashed path uses the original inherited network. The tick slider lets you follow the moving target. These experiments pause the pond and leave it unchanged.

New ponds start with three independent switches enabled. Saves from before v6 start with all three off. Existing v6 saves retain their settings. Toggle them below the pond. Switching off a component suspends it. Its learned values are kept for that swimmer. Children inherit the network and start with no learned values.

- **Attention** weights the four nearest visible feeding targets with a single softmax head. The query uses hunger and recurrent activity. Keys represent proximity and direction. The query coefficients are fixed. The network sees a weighted blend, and planning uses the highest-weight contact. Physical feeding still requires actual contact.
- **Forecast** learns a local motion model from the swimmer's own turns and displacements. It estimates turn response, speed and drift. It also tracks apparent target velocity across sightings. After six movement samples, it evaluates the inherited command and five alternative turn/thrust pairs over 12 ticks. The white line shows the chosen forecast. It assumes steady drift and target velocity and cannot predict future wall collisions.
- **Reward** uses a contextual bandit, a form of immediate reinforcement learning. It estimates the progress made by each command in eight bearing sectors. The reward is the reduction in distance to the observed location, divided by three and clipped to ±1.5. It does not reward a particular turn. With forecasting enabled, the learned values adjust the ranking of the candidate paths.

Outside a cave, adaptive grazers switch to escape when they sense a hunter within 72 units. They use a separate set of action values and the opposite distance reward. This safety objective and the available motor commands were designed explicitly. Evolution still determines the inherited neural policy. The inspector shows the network's proposal in the diagram and the final commands in the bars.

### Paired tests

Each scene used 162 random founder brains from the seeds `moss`, `opal` and `brine`. Each copy received six practice swims and 12 scored swims from different starting bearings. Model parameters and reward estimates were frozen during scoring. Short-term memory and tracking started fresh on every swim. The environments are controlled tests without rocks or competition.

| Target reached within 60 ticks | Inherited | Attention only | Reward only | Forecast only | Combined |
|---|---:|---:|---:|---:|---:|
| One target | 5.4% | 5.4% | 85.2% | 96.8% | 100% |
| Four targets | 8.0% | 7.8% | 97.1% | 96.8% | 100% |
| Three targets in a crosscurrent | 7.7% | 7.9% | 97.2% | 94.3% | 99.2% |
| Orbit with a slower body | 4.8% | 4.8% | 32.2% | 81.5% | 83.5% |

In Orbit, switching off motion tracking dropped the combined score from 1,623 to 10 hits out of 1,944. Attention gave mixed results. With four targets it reduced combined mean time from 30.4 to 28.2 ticks at equal accuracy. In a crosscurrent it reduced mean time from 30.2 to 28.5 ticks but missed 13 additional targets. Without practice, estimates are empty and the combined controller falls back to attention and the inherited command.

Run `node bench.cjs` to reproduce the table and component comparisons, `node learning.cjs` for learning and persistence checks, and `node balance.cjs` for the predator experiment. In five fixed seeds, removing the escape objective led to extinction by day 41 in every pond. With escape, both roles survived through day 100 in all five. These are small simulated experiments, with no guarantee of longer-term stability.

## Try predators · v5

Enable **Predators** under Habitat to start a food web experiment. This is off by default in 2D habitats. The first activation gives about one in eight residents the hunter role. Coral hunters with forked jaws pursue grazers using their own neural controllers. Choose **Inspect hunter** to see the inputs, captures and digestion timer. Close the inspector to compare the populations and see the last 100 capture locations on the map.

- Hunters sense edible prey through the three food inputs. Both roles use their two peer inputs to sense other hunters. A hunter swims 24% faster than its usual speed until it makes a capture.
- A hunter within ten units can eat a grazer, gaining 85% of its remaining energy up to 58 units. Digestion reduces speed to 72% of normal and blocks another capture for 65 ticks. Two hunters cannot both claim the same prey.
- The original 35 ticks of protection after birth ended in v94. Direct parents and children cannot eat each other. The two cave interiors are refuges where captures are impossible.
- Children inherit their parent's role with a 2.5% chance of switching. This allows a role to reappear after it disappears. Turning predation off makes all survivors graze. Turning it back on restores inherited roles, without undoing earlier captures.

Run `node ecology.cjs` to check these rules and simulate five ponds. With adaptive control off and predators enabled from the start, both roles were present on 128 to 147 of the 150 daily observations per seed. These runs demonstrate coexistence for a limited period. They do not guarantee long-term stability.

## Try a signal experiment

1. Pause, select a swimmer and look at its turn and thrust. The **Without scent** reading predicts the same brain's response with the three chemical inputs set to zero. Its memory and other senses stay the same.
2. Press **Add a pulse** for channel A, B or C. This adds that chemical at the swimmer's location and isolates the chosen overlay. Try the same pulse on another swimmer. Their brains may respond differently.
3. Resume at 1× and watch the chemical drift and diffuse. **Off** hides the overlay. Unchecking **Signaling** disables release and sensing while existing trails dissipate. Unchecking **Memory** clears the five traces in every brain and disables recurrent feedback.
4. Try running the same seed twice with different switches. Compare population, family survival and foraging scores. For repeatable runs, choose **Start paused** when restarting and avoid manual feeding or pulses.

A chemical may change a swimmer's motor response. That alone doesn't establish that the population evolved a shared language. Swimmers can sense their own emissions too.

## Habitat · v3

- Rocks block bodies, food and sight. Three whiskers measure wall proximity to the left, straight ahead and to the right. They turn gold when they hit rock. Dashed lines show food and peer contacts. All senses wrap with the pond.
- Arrows show local current. Swimmers, food and chemicals drift with it. Current inside the two caves is 12% as strong as it would be in open water.
- Dotted circles mark renewable patches. The brightest one receives extra food. Every ten days the focus shifts. Growth ranges from 55% in winter to 145% in summer, multiplied by the food slider. Turning seasons off fixes growth at 100% and favors the first patch.
- One day lasts 100 ticks, or five seconds at 1×. In the original habitat, at 118 energy, a swimmer pays eight and divides the rest with a child. Swimmers die of hunger or at 13 days.

## Language · v4

The brain has 12 inputs, five recurrent hidden units and five outputs. It senses food in three directions, peers on two sides, hunger, three wall distances and three local concentrations. Outputs control turn, thrust and release of A, B and C. The channels have no preset meaning. Positive chemical outputs deposit scent and cost energy.

Each hidden unit keeps a trace of recent activity. Each tick it retains 75% of the previous trace and adds 25% of its current activation. All five traces feed back to all hidden neurons. The diagram shows the forward connections. Dot area indicates activity magnitude and line intensity indicates the strength of each weighted contribution. The five memory dots show the feedback state.

Each of 120 weights and biases independently has a 12% chance to mutate at birth. The resulting parameters are bounded to ±4. Children inherit their network and start with empty memory. Weights stay fixed throughout life.

The three concentration fields share a 60 × 45 grid. Every four ticks chemicals spread to neighboring water tiles, move with the local current and lose 7% of their concentration. Swimmers sample before the tick's deposits are added. Signal overlays affect only the display.

## Inherited brain test

Every controller gets a standard body, half energy, fresh memory, no peers, chemicals, currents or reefs, and one food target 56 units away. Each of 12 directions gets 60 ticks. The chart averages the living swimmers' hit rates over up to 150 days. The dashed line marks the starting average. The test never changes the pond or its random sequence.

**Replay** compares the selected swimmer with its earliest neural ancestor. Without a selection, the plots use a swimmer from the deepest living generation. The test measures solitary foraging. It does not measure navigation around reefs or cooperation.

In ten fixed seeds with the inherited network alone, the average pond score rose from 7.4% at the start to 72.9% after 200 simulated days. All ten populations survived. Individual pond scores on day 200 ranged from 26.7% to 91.1%.

## Saves and verification

The pond pauses in hidden tabs and while dialogs are open. Browser storage saves the pond, memory, fields and settings every five seconds during play and when you leave. Restart replaces the active pond.

A v4 pond carries over with predators off. An upgrade from v2 preserves the original 47 parameters and adds new inputs, signal outputs and initially zero recurrent weights. A v1 pond receives random controllers. Swimmers and food inside new rocks move to nearby water. Older saves remain under their original keys.

Run `node test.cjs` with Node 22 for deterministic save restoration, inheritance, sensors, wall contact, seasonal changes, signal transmission, memory, extinction and five 200-day simulations. Use `node test.cjs --extended` for ten seeds. Different engines and interventions may produce different trajectories.
