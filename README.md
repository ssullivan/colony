# Colony · Adaptive brains

[Open the pond](https://ssullivan.github.io/colony/) or open `index.html` directly. Colony runs in your browser with no dependencies, server or build step.

Watch 54 founders compete for food. Each starts with a random neural network. Swimmers that feed well can reproduce, passing on their body traits and a mutated copy of their brain.

## Adaptive brains · v6

Select **Brain lab → Orbit**. Leave practice at six swims, choose **Combined**, and turn **Track motion** off and on. The colored trails show the paths of two copies of the same swimmer. The orange dashed path uses the original inherited network. The tick slider lets you follow the moving target. These experiments pause the pond and leave it unchanged.

New ponds start with three independent switches enabled. Older saves start with all three off so existing experiments can continue. Toggle them below the pond. Switching off a component suspends it. Its learned values are kept for that swimmer. Children inherit the network and start with no learned values.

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

Enable **Predators** under Habitat to start a food web experiment. This is off by default. The first activation gives about one in eight residents the hunter role. Coral hunters with forked jaws pursue grazers using their own neural controllers. Choose **Inspect hunter** to see the inputs, captures and digestion timer. Close the inspector to compare the populations and see the last 100 capture locations on the map.

- Hunters sense edible prey through the three food inputs. Both roles use their two peer inputs to sense other hunters. A hunter swims 24% faster than its usual speed until it makes a capture.
- A hunter within ten units can eat a grazer, gaining 85% of its remaining energy up to 58 units. Digestion reduces speed to 72% of normal and blocks another capture for 65 ticks. Two hunters cannot both claim the same prey.
- Grazers have 35 ticks of protection after birth. Direct parents and children cannot eat each other. The two cave interiors are refuges where captures are impossible.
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
- One day lasts 100 ticks, or five seconds at 1×. At 118 energy, a swimmer pays eight and divides the rest with a child. Swimmers die of hunger or at 13 days.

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
