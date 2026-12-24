# Colony

[Open the pond](https://ssullivan.github.io/colony/) or open `index.html` directly in a browser. Colony runs entirely on your device without a build step or dependencies.

Each of 54 founders starts with a random neural network. Some swim in tight circles. Others manage to find food and leave descendants. The population evolves because better-fed swimmers have more opportunities to reproduce.

## Watch a lineage

1. Start with the default seed, `delta`. Choose **Inspect brain** or tap a swimmer. The white circle marks its sight range. Green and blue dashed lines identify the food and neighboring swimmer it can sense, including across the edges.
2. Pause and tap open water to add food. The diagram shows how the selected brain responds to the current scene. Node area indicates activation magnitude. Edge intensity shows the magnitude of each weighted signal. Green means positive and orange means negative.
3. Run at **16×** for 100 days (about 31 seconds). When a swimmer dies, the inspector follows a child if possible, then a relative, then another living swimmer.
4. Open **Replay** under **Foraging test**. Compare each turn with the original controller from that line. Change targets or drag the time slider to step through the two paths.

The pond pauses while a dialog is open or the tab is hidden. It saves to browser storage every five seconds during play and when you leave. Restart replaces the active pond. A first visit with an older save keeps the swimmers, food and history, gives the residents random brains and uses them as the neural baseline. The old save remains under its original storage key.

## How evolution works

- Six inputs measure food to the left, ahead and right, a peer to the left and right, and hunger. Each set of directional signals comes from the nearest visible contact of that type, relative to the swimmer's heading. Signals fade with distance.
- Five hidden units feed two outputs. Both layers use tanh. Signed turn controls heading and thrust scales speed from zero to full. The body sets maximum speed, sight and agility. There is no built-in turn toward food.
- Body traits and thrust cost energy. A morsel within ten units supplies 23 energy. At 118 energy, a swimmer pays eight and splits the balance equally with its child. Swimmers die at zero energy or 1,300 ticks. One day is 100 ticks.
- The child inherits its parent's network. Each of 47 weights and biases independently mutates with probability 0.12. A mutation adds the difference of two uniform samples scaled by 0.65, with the result bounded to ±4. Body traits mutate separately. Parameters stay fixed during a swimmer's lifetime.

## Measuring change

The foraging test isolates the controller. Every brain gets the same body (all traits at 50%), fixed energy of 59, no peers and one morsel 56 units away. The swimmer starts facing right. Each of 12 equally spaced target directions gets a fresh 60-tick trial. The score is the fraction of targets reached. Scores never affect survival, reproduction or the pond's random sequence.

The chart averages living swimmers' scores and keeps up to 150 days of history. Its dashed line marks the initial population. The two path plots show the selected swimmer and its earliest neural ancestor. Without a selection the plots use a swimmer from the deepest living generation.

In a ten-seed run at normal food supply with no manual feeding, the mean of the pond averages rose from **6.5% at day zero to 92.4% at day 200**. The test measures solitary foraging under these conditions. A controller that scores well can still struggle with competition or energy costs. Individual descendants can be worse than their ancestors.

## Reproduce the checks

Run `node test.cjs` with Node 22 for sensor, steering, mutation, migration, replay, starvation and five 200-day population checks. Run `node test.cjs --extended` for the ten-seed experiment. The seed controls the random sequence. Different JavaScript engines or manual interactions can produce different trajectories.
