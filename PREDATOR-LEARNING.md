# What does a predator learn when it misses?

**Start by recording the decision to pursue.** A predator that never sees prey at a shelter needs a different lesson from one that repeatedly overshoots a moving fish.

Across the [108 v86 swims](living-reef-results.json), hunters spent 14,517 ticks in canopy cover. Only ten resolved contacts were credited to cover. Five led to captures and five met defenses. We do not know how often a hunter launched from cover, chased prey out of it and missed. The 108 swims share 18 seeds.

[The current simulation](pond.js) selects a victim automatically within 16 units before movement and resolves queued contacts later. [Hunter steering](arms.js) can label many strokes of one approach “Striking.” A recalled route can occupy the first target slot. The [existing audit](hunter-study.cjs) already counts ready, visible and engaged ticks. Extend it with one record per pursuit.

## What real fish suggest

In one [larval zebrafish experiment](https://pmc.ncbi.nlm.nih.gov/articles/PMC7561350/), experienced fish pursued more often. The authors found no clear change in success per capture attempt. In [another study](https://pmc.ncbi.nlm.nih.gov/articles/PMC7561354/), experience changed both initial turns and final capture swims. [Three-dimensional tracking](https://pmc.ncbi.nlm.nih.gov/articles/PMC6930116/) also found that prey velocity influenced steering. These findings motivate separate tests of target selection and motor accuracy. The learning rule below is a Colony hypothesis.

## Count the opportunities

Record actual strokes in `step`. Inspecting a fish calls `decide` too, so previews must leave the counters and learning untouched.

| Event | Observer records | What the hunter can learn |
| --- | --- | --- |
| Waiting in cover | Ready ticks, first visible eligible prey, encounters per ready tick | Whether this combination of scent, light and pressure pays for waiting |
| Pursuit | First committed approach, launch cover, selected tactic, effort | Which approach produces a better view and closes distance |
| Miss | Committed burst with no contact by its deadline | Correct aim if the target stays visible. Otherwise retain only effort and lack of a meal |
| Defended bite | Contact, defense, recovery | Contact succeeded. Head pain and no swallow lower the expected payoff |
| Capture | Confirmed swallow, later digestion | Credit the approach that produced contact. Keep digestive feedback separate |

Count incidental contacts, voluntary aborts, lost sight, switches, rival captures, forced surfacing and death separately. Censor unresolved motor outcomes. Keep genuine effort costs. Exclude remembered routes, juvenile plankton feeding, sleep, digestion and a full gut from eligible hunt time. Keep exact identities, closest approach and hidden causes in the external audit only.

## First learning experiment

1. Preserve inherited hunting styles. At a visible opportunity choose among waiting, direct pursuit and a short lead. Estimate movement from consecutive body-relative sightings corrected for the hunter's own turn. Discard ambiguous tracks. Preserve breathing and collision reflexes.
2. Start with three private linear value readouts over normalized sensory and hidden features. Choose with occasional seeded exploration. Keep one decaying eligibility trace per tactic. At resolution, move the chosen estimate toward a bounded return from swallowing, exertion, pain and respiratory strain. A costly miss supplies negative evidence even without pain. Clear traces at resolution. Newborns inherit wiring and zero learned weights. The [2,048-cell circuit](experiments/live-sparse/memory.js) currently skips hunters. Test that expansion separately.
3. Define a burst *before* contact, initially four strokes. Keep the current contact rule in the first experiment. When the target remains identifiable, train a separate predictor on the error in its observed bearing and elevation after the burst. A centered but defended bite should leave aim alone. Tune the burst duration on practice seas.

## Test the lesson

Clone a hunter before a crossing encounter. Give one twin visible misses and the other equal exposure with updates frozen. Retest on fresh crossings in both directions. Swap only the learned weights between copies. Include a success-only learner and a control with outcomes shuffled across attempts. Verify transfer to new prey speeds and currents.

Then compare matched seas using encounters per ready tick, attempts per encounter, contacts per burst, captures per contact, net energy per hunter tick and offspring reaching adulthood. Pair by seed. Report prey survival too. If launch opportunities remain rare, place some feeding beds near cover while keeping the same food and hunter budgets. Check whether a privileged lead controller can beat direct pursuit before expanding the brain.
