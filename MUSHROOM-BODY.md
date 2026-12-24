# Learning a taste with 26 active cells

A swimmer can update its prediction about amber after a bad reaction without changing its predictions about pearls or plankton. [The mushroom body layer](mushroom.js) shares an expanded sensory code across those three food classes. Each class has its own set of learned output weights. The separation between foods comes from the separate outputs. The sparse code limits interference **within** a food class when two experiences activate different cells.

## Beyond food

[Safe in the Shade](SAFE-IN-THE-SHADE.md) lets the same active cells learn two signals. A close alarm strengthens one, while a quiet encounter can strengthen a separate inhibitory memory. The optional full rule uses light to recall both. [Silence either signal](https://ssullivan.github.io/colony/#safety) to see what the other retained.

[The Approaching Shadow](THE-APPROACHING-SHADOW.md) adds an optional live visual output to the Combined brain. It reuses the same inherited connections on a different 48-element input. A close alarm trains a separate set of weights eight ticks later. [Compare lookalikes](https://ssullivan.github.io/colony/#shadows) to see which cells the two images share and how lesson order affects a dodge.

[Compare 512 and 2,048 cells](https://ssullivan.github.io/colony/#shared) across seven body and social forecasts. The [shared-code pilot](experiments/shared-sparse/README.md) replays each grazer’s observations with several readouts and compares the extra processing cost. The [follow-up](experiments/trust-sparse/README.md) gives each output a learned trust weight on six new seas. Both experiments keep the new readouts out of live steering.

## What the fly suggests

In the fruit fly, many Kenyon cells combine small subsets of smell inputs. [Caron and colleagues](https://www.nature.com/articles/nature12063) found highly varied input combinations. [Zheng and colleagues](https://pubmed.ncbi.nlm.nih.gov/35797998/) later identified structure in that sampling, including groups of food-responsive inputs that converge more often than chance would predict.

[Lin and colleagues](https://pubmed.ncbi.nlm.nih.gov/24561998/) disrupted the feedback inhibition that keeps odor responses sparse. Flies had more trouble distinguishing similar odors. [Hige and colleagues](https://pubmed.ncbi.nlm.nih.gov/26637800/) showed how pairing an odor with a reinforcement signal could change transmission to an output neuron. The idea that similar experiences activate overlapping combinations also motivated [Dasgupta, Stevens and Navlakha’s computational work](https://pubmed.ncbi.nlm.nih.gov/29123069/) on similarity search.

Colony uses these ideas as an engineering experiment. Signed inputs, strict winner selection, inherited connection mutations and logistic learning are design choices. The simulation makes no claim to reproduce fly anatomy or synaptic chemistry.

## What a swimmer learns

1. **Expand.** Each of 512 cells adds six different signed inputs from a 48-element vector. The layer itself has no clock or sequence memory. [The combined brain](fanout.js) supplies those features alongside body sensations and scents.
2. **Keep 26 cells.** The highest sums win. Ties favor lower cell numbers. This admits 5.08% of the expansion, even if all inputs are identical. Each decision returns a fresh array of indices that can be held through digestion.
3. **Predict.** For each food class, average the 26 active output weights and apply a logistic function. All three estimates start at 0.5. This neutral starting point can differ from the actual rate of harmful food in the sea.
4. **Learn later.** Score the prediction saved at the bite. When a gut reaction earns credit, recompute the current risk from that bite’s saved indices. Add `1.6 × credit × (adverse − risk)` to each active weight for the credited food and clip it to [−4, 4]. A first fully credited adverse reaction moves the same pattern to about 0.690. A different pattern sharing half the cells would move to about 0.599. Overlapping meals can lead to incorrect credit.
5. **Pass on wiring.** A child changes one source on each of 16 distinct cells. Its 1,536 output weights and three credit counters start at zero. Clearing learned memory preserves the wiring.

## Cost and checks

A prediction still evaluates all 3,072 connections and selects the winners. Reading the three outputs uses 78 weights. Updating one food touches only 26. Each wiring diagram occupies 3,072 characters in a plain string. The weights are ordinary JavaScript numbers. Heap usage depends on the runtime.

Run `node mushroom.cjs` to compare the selected cells with a full sort and check delayed credit, isolation, inheritance, memory clearing and both save formats. Add `--bench` to report the median microseconds per prediction and per update on synthetic vectors, plus JSON bytes before and after. The timing excludes sensing, feature construction, steering and digestion. Measuring accuracy and full tick time on matched worlds is still needed to judge whether this strategy pays off.
