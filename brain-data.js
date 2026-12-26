'use strict'

// One entry per shareable fragment. The body links are functional connections.
const BrainAtlas=(()=>{
 const atlas={}
 function add(id,title,metric,summary,children,body,files,details,status){
  atlas[id]={title,metric,summary,children,body,status,
   sources:files?.split(' ').map(href=>({href,label:href.split('/').pop()})),
   details:details?.map(([title,text])=>({title,text}))}
 }
 add('root','The unified brain',null,
  'Follow one stroke through a Colony fish, from the first glimpse of a shell to the next update in its brain.',
  ['senses','memory','workspace','reflection','action','learning'])

 add('senses','Senses','32 core inputs',
  'Light, contact and internal sensations give the fish a partial view of its surroundings.',
  ['vision','body','receive','inputs'],['vision','touch','body'],'pond.js')
 add('vision','Vision','2 × 65,536 pixels',
  'Two independently focused cameras feed one visual encoder. Select a fish in Brains to follow its grayscale images live.',
  ['retina','depth','pixels','focus','visual-cortex'],['vision'],'retina.js camera-view.js VISION-TRAINING.md',[
   ['From light to a decision','The cameras expose once per stroke. Each pixel records one of 256 brightness levels by default. The same pair of pictures drives all passes of the Transformer.'],
   ['Where to watch','Choose Brains → See through a fish’s eyes. Pause to compare lenses. Switch between brightness and four detail filters. Use Save eyes to download the exact stereo pair.']
  ])
 add('retina','Light and optics','256 × 256 · 8 bits per pixel',
  'Each eye looks outward by 30°. Its square field of view spans 120° horizontally and vertically.',
  null,null,'retina.js',[
   ['The scene','A depth buffer keeps the nearest surface at each pixel. Models of fish, particles, shells, kelp and terrain give different outlines. The sensor renderer uses simpler geometry than the aquarium display.'],
   ['The exposure','Water and light limit visibility. Blur depends on lens setting and surface distance. Both eyes round light intensity to the same 256 shades by default. A black frame is possible in clear open water too.']
  ])
 add('depth','Binocular depth','60° of horizontal overlap',
  'The same shape can land at a different position in each eye. A nearer shape usually shifts farther.',
  null,null,'retina.js vision-check.cjs',[
   ['Two viewpoints','An adult’s eyes are six units apart. They move with the head through pitch, roll and yaw. A ledge can hide a swimmer from just one eye.'],
   ['The learning problem','Each eye supplies an independent image. The network must discover which patterns belong together and whether the shift predicts anything useful. The renderer keeps its depth buffer private.']
  ])
 add('pixels','Visual encoder','12 features per eye',
  'Each eye measures brightness and four kinds of detail across 1,024 patches. The fish learns how to combine them.',
  null,null,'retina.js unified.js shared-mind.js',[
   ['Compression','Each 8 × 8 patch has one brightness signal and four responses to pixel arrangements. Rotating a stripe can change the responses while keeping brightness constant. Many fine differences still disappear.'],
   ['Into memory','The left and right outputs alternate in a 24-value stream. All 24 reach the workspace, cortex and temporal memory. Six also reach the fast motor pathway, sparse neurons and prediction targets.'],
   ['Learning','Four inherited filters measure detail. The next observation’s prediction error adjusts 48 private mixing weights and 12,288 projection weights. The left and right eyes contribute to the same weights.']
  ])
 add('visual-cortex','Visual cortex','64 attention gains per eye',
  'In the experimental seas, both eyes use the same set of learned filters. Each swimmer learns from its own next view.',
  null,['vision'],'visual-cortex.js visual-sparse.js vision-lab.js',[
   ['Find local patterns','Two layers sweep a 3 × 3 window across each eye. Four filters turn a 32 × 32 patch grid into 16 × 16 and then 8 × 8 responses. Spatial attention assigns more weight to some of those 64 locations.'],
   ['Keep a shortcut','Hybrid fish can combine these responses with the original twelve projections. The sparse variant also reads up to 164 winners among 8,192 visual cells. The 2,048 multisensory cells remain active in the brain.'],
   ['Predict the next view','The visual outputs and five motor commands predict sixteen brightness tiles per eye. The next exposure sends an error back through the filters. Newborns start with inherited filters and an empty predictor.'],
   ['Follow a decision','Open the cortex lab to flatten attention in a copy and compare the two motor commands. The connection explorer traces the default brain.']
  ],'Experiment')
 add('focus','Independent focus','2 motor neurons',
  'A separate neuron controls each lens. The fish can hold one eye near while the other looks farther away.',
  null,null,'plastic-mind.js futures.js FOCUS-PLAN.md',[
   ['Command','Each neuron reads 16 motor values and a bias. A small exploratory perturbation precedes the tanh activation. The output sets a target between 8 and 128 world units.'],
   ['Motion','Newborn lenses start at 32 units. Each stroke closes one third of the difference in optical power, the reciprocal of focus distance. Movement costs energy. Only the next exposure changes.'],
   ['Learning','The body reports both lens positions. The world model receives positions and commands. Consecutive active choices let the fish adjust its own lens weights from internal reward. Useful focusing remains an open question.']
  ])
 add('body','Body senses','Skin · gills · gut',
  'A fish can feel a collision, breathing effort and the delayed effects of a meal. Those sensations arrive at different times.',
  ['touch','breathing','digestion','clock'],['body','touch','digestion'],'body.js hydro.js')
 add('touch','Touch and pain','14 touch sites · 8 pain channels',
  'Skin receptors distinguish where an object presses. A separate body map tracks soreness and internal discomfort.',
  null,['touch'],'touch.js pain.js',[
   ['Contact','The snout and tail each have a receptor. Three sections of the body each have four more. The model rotates the contact into the fish’s frame, so rolling changes where it feels pressure.'],
   ['Discomfort','Six local injury signals, gill strain and gut discomfort feed the network. In the unified controller, the resulting turn depends on the neural policy.']
  ])
 add('breathing','Breathing and water','Pressure · flow · light',
  'The body converts conditions in the water into signals the fish can sense.',
  null,['body','touch'],'body.js hydro.js column.js',[
   ['Gills','Breathing effort and distress can rise as oxygen becomes harder to obtain. Pressure and pressure change provide depth cues. The policy never reads a depth coordinate.'],
   ['Skin','The fish feels water flowing along, across and over its body. Temperature, warming or cooling, local light and contrast supply additional context.']
  ])
 add('digestion','Delayed digestion','Hunger · fullness · nausea',
  'A bite fills the gut immediately. Its effects on energy, relief or nausea arrive later.',
  null,['jaw','digestion'],'digestion.js pleasure.js',[
   ['A delayed lesson','A swallowed particle travels through the gut. Water temperature changes the transit time. The fish can observe fullness before it knows how the meal will feel.'],
   ['Where the signal goes','Hunger, fullness and nausea enter the core observation. Pleasure and relief also reach the workspace. The unified policy receives no advance label for a harmful meal.']
  ])
 add('clock','Body clock','2 oscillator values',
  'An internal rhythm keeps moving between strokes. Local light can gently shift its phase.',
  null,['reflection','vision'],'metaclock.js fanout.js integrated.js',[
   ['Time of day','The clock supplies two oscillating values. The network can distinguish two moments with similar light levels by comparing their phases.'],
   ['Time since an event','The clock source also carries sleep pressure and three recency channels. The old hazard detector is inactive here, so its danger channel can stay empty.']
  ])
 add('receive','Incoming signals','6 chemical · 3 sound · 3 light',
  'The water carries chemical traces, pulses and flashes from other swimmers.',
  null,['touch','vision'],'language.js plastic-mind.js',[
   ['What arrives','Six concentrations come from the local field. Three sound bands and three light bands collect nearby transmissions. Three more learned mixtures incorporate directional cues.'],
   ['What it means','A flash can change steering. To show that it conveys danger, a test would have to separate the flash from the circumstances in which the sender used it.']
  ])
 add('inputs','Core observation','32 readings per stroke',
  'The fast motor pathway, sparse neurons and prediction targets share a compact set of readings.',
  null,['vision','body','touch'],'plastic-mind.js pond.js unified.js',[
   ['Channels 0–9','The first three pairs of camera features alternate left and right. Three rock whiskers and light complete this group.'],
   ['Channels 10–25','Four odor readings precede six chemical signal levels, three sound levels and three light levels.'],
   ['Channels 26–31','Hunger, breathing effort, distress, pressure, fullness and nausea complete the vector. The workspace also receives richer features through parallel pathways.']
  ])

 add('memory','Memory','16 GRU · 32 SSM · 2,048 sparse',
  'Different circuits preserve recent events, slower changes and associations learned by this fish.',
  ['cortex','gru','ssm','sparse'],['reflection'],'temporal.js unified.js')
 add('cortex','Cortical features','16 gated state values',
  'An inherited network combines basic receptors with nerve signals before passing features to the workspace.',
  null,['reflection','touch'],'cortex.js pond.js',[
   ['A changing network','The deep cortex can inherit changes to its wiring and neuron activation functions. Its gated layer combines the previous state with new sensory features.'],
   ['A second recurrent path','The cortex has its own gated state, separate from the temporal GRU. The workspace receives this state and late cortical features together in a 24-value source.']
  ])
 add('gru','Gated recurrent unit','16 cells',
  'Each GRU cell decides how much of its previous value to keep as a new observation arrives.',
  null,null,'temporal.js integrated.js',[
   ['Reset gate','The network chooses which parts of the previous state to use when constructing a candidate memory. A sudden touch can change that calculation.'],
   ['Update gate','A second gate interpolates between the old value and the candidate. All 16 updated values enter the workspace. Eight also feed the sparse expansion.'],
   ['Timing','The GRU advances once per stroke. A second pass through the Transformer does not make the fish experience the same event twice.']
  ])
 add('ssm','Selective state space','32 states',
  'Each state tracks a sensory feature at a different rate. A learned pattern can persist after the original cue disappears.',
  null,null,'temporal.js',[
   ['Retention','Founder time constants span 2 to 16,384 strokes before gating. An inherited selector reads a current feature and adjusts how quickly the state approaches new input.'],
   ['Readout','Each output combines a gated state with a direct path for the current feature. The workspace sees all 32 readouts. Eight also enter the sparse circuit.'],
   ['Fusion','A separate 24-value projection combines temporal readouts and current sensory features. The workspace can attend to the GRU, state-space outputs and fusion independently.']
  ])
 add('sparse','Sparse associations','104 active out of 2,048',
  'A wide layer gives each situation a pattern of active cells. Only the winners contribute to the immediate prediction.',
  ['expansion','readout'],['reflection'],'unified.js mushroom.js')
 add('expansion','Sparse expansion','48 inputs · 12,288 connections',
  'Each of 2,048 cells reads six signed inputs. The 104 strongest sums survive the competition.',
  null,null,'mushroom.js experiments/shared-sparse/projection.js unified.js',[
   ['Inputs','The 32 core readings join eight GRU values and eight selective state-space readouts. A similar view can produce a different pattern when the fish remembers a recent encounter.'],
   ['Inherited wiring','Four groups of 512 cells form the expansion. A child receives a mutated copy of the connections. Learning during life changes the prediction weights on the other side of the competition.']
  ])
 add('readout','Sparse predictions','8 predictions · 16,384 weights',
  'The active cells predict eight aspects of what the fish will sense on the next stroke.',
  null,['reflection','digestion'],'unified.js',[
   ['Predictions','The model averages the active rows to predict four visual readings, hunger, breathing effort, distress and nausea. The next real observation supplies the correction.'],
   ['Workspace input','Eight signed sums summarize the winning pattern, even before training. Those sums join the eight predictions to form a 16-value workspace source.']
  ])

 add('workspace','Global workspace','8 slots × 32 values',
  'Attention brings sensory and memory signals together so the same information can influence several decisions.',
  ['sources','attention','gates'],['reflection'],'unified.js shared-mind.js')
 add('sources','Input sources','12 possible sources',
  'A separate projection converts each group of measurements into the same 32-value format.',
  null,['reflection','vision','touch'],'unified.js shared-mind.js',[
   ['From the fish','Camera features, clock, skin contact, pain, body sensations and incoming signals describe the current situation. A missing source stays out of the attention competition.'],
   ['From the network','GRU state, selective state-space readouts, temporal fusion, cortical features and the sparse pattern share the same format. The final source carries feedback from the last decision.'],
   ['Reading the inspector','Each bar averages attention across slots and heads. A large bar shows where the network put weight. A controlled intervention can test whether that input changed the outcome.']
  ])
 add('attention','Source attention','4 heads per slot',
  'Each workspace slot can collect a different mixture of the available sources.',
  null,null,'shared-mind.js',[
   ['Query','Each slot combines its previous contents with a private query. Four heads each compare eight values with the corresponding part of every available source.'],
   ['Competition','The scores become weights that sum to one within each head. A weighted average produces a candidate update. One slot could emphasize contact while another tracks the body.']
  ])
 add('gates','Write, retain and read','256 stored values',
  'Three learned controls decide how much to write, how much to retain and how strongly to read each slot.',
  null,null,'shared-mind.js unified.js',[
   ['Across strokes','Write and retention gates combine the candidate with the previous contents. The resulting eight slots persist into the next stroke.'],
   ['Into the loop','Read scores compete across slots. Their weighted sum forms a 32-value summary. The Transformer receives this summary and the individual slots, giving it two ways to use the scene.']
  ])

 add('reflection','Reflection','1–4 passes · 3 proposals',
  'The fish compares possible strokes, predicts their effects and decides whether to think again.',
  ['transformer','proposals','world','judge','stopping'],['reflection'],'plastic-mind.js futures.js',[
   ['A computational diagram','The head marker represents the controller as a whole. Colony models a network that controls a simulated body. Its modules do not correspond to measured anatomical regions.']
  ])
 add('transformer','Looped Transformer','9 tokens · 4 heads',
  'A shared attention block can revisit the same observation before the fish moves.',
  null,null,'plastic-mind.js plastic-block.js loop-brain.js',[
   ['Starting tokens','The query combines the last motor state, previous command and workspace readout. Eight more tokens blend the current slots with learned embeddings of eight groups of four sensory readings.'],
   ['One pass','Four attention heads work with eight channels each. A feed-forward layer expands from 32 to 64 channels and returns to 32. Residual connections carry earlier information through both steps.'],
   ['Thinking again','If another pass runs, the query also receives the candidate command, forecast changes and choice probabilities. The same matrices process every pass.']
  ])
 add('proposals','Action proposals','3 × 5 continuous values',
  'Three inherited projections turn the same motor state into different possible swimming commands.',
  null,['reflection','swimming'],'plastic-mind.js futures.js',[
   ['A shared starting point','The 32 core readings, 16 previous motor-state values and 32 thought values produce a new 16-value state. Each proposal reads that same state.'],
   ['What can vary','All three can vary turn, thrust, dive, pitch and bank. A, B and C label output branches. Any branch can point toward a shell, pass it by or reverse.']
  ])
 add('world','World model','1 stroke · 4 forecast horizons',
  'One model compares immediate alternatives. Other forecasts measure how the fish expects its experience to unfold.',
  ['transition','horizons'],null,'futures.js plastic-mind.js')
 add('transition','Alternative futures','32 predicted sensations',
  'The fish predicts how the next observation might change under each of the three movements.',
  null,['reflection','swimming'],'futures.js',[
   ['Before movement','Each branch uses the same current observation and learned transition weights. The model combines a command with visual readings, context and interactions between movement and vision.'],
   ['After movement','The body executes one command. On the next consecutive active choice, the model compares the previous forecast with the new observation. The other two imagined outcomes supply no training targets.'],
   ['What is missing','There is no exact map of the next position and no direct view of hidden food. Testing all three outcomes would require separate copies of the same starting scene.']
  ])
 add('horizons','Longer forecasts','1 · 4 · 16 · 64 strokes',
  'Every fourth stroke the fish saves a prediction for each of four future times.',
  null,null,'plastic-mind.js',[
   ['Targets','Each forecast contains 32 sensory values and the first eight values of the motor state. A queue holds the prediction until the corresponding observation arrives.'],
   ['What to compare','The Model column shows average squared error. Repeat predicts no change from the original observation. Lower error than Repeat is evidence that the model adds predictive information.'],
   ['Limits','These heads forecast the course the fish actually takes. The separate one-stroke model scores alternative commands.']
  ])
 add('judge','Neural evaluator','3 scores → 1 choice',
  'A forecast says what may happen. The evaluator assigns a score to the expected change.',
  null,null,'futures.js',[
   ['Scoring','An eight-unit layer reads the predicted sensory change and current motor state. Inherited weights and nine private value corrections contribute to each score.'],
   ['Sampling','An inherited temperature controls how strongly scores concentrate the probabilities. The policy samples a proposal, so a lower-scoring option sometimes wins. The same random draw is reused across passes.']
  ])
 add('stopping','Another pass?','4 passes maximum',
  'A stopping neuron uses the current thought and pass number to estimate the chance of continuing.',
  null,null,'plastic-mind.js',[
   ['Cost','Each additional pass consumes simulated energy. The fourth pass ends the decision even when the neuron favors more computation.'],
   ['Feedback','When a forecast matures, the fish compares earlier and later errors for a selected horizon and accounts for extra compute. That difference can change the continuation weights.'],
   ['A useful distinction','The inspector counts changes of branch letter. The command can change within a branch too. Neither measurement alone tells us whether another pass improved the swim.']
  ])

 add('action','Action','5 swim controls · 8 effectors · 2 lenses',
  'The chosen stroke reaches the fins. Other outputs control the lenses, mouth, signals, object handling and rest.',
  ['swimming','jaw','transmit','rest'],['swimming','jaw','transmit','vision'],'plastic-mind.js pond.js')
 add('swimming','Swimming','5 continuous controls',
  'The body transforms a turn, signed thrust, dive, pitch and bank into movement through water.',
  null,null,'pond.js ledges.js hydro.js',[
   ['Turning and thrust','Yaw changes the heading. Positive axial thrust drives the fish forward and negative thrust reverses it. With zero thrust, existing momentum and currents can still move the body.'],
   ['Depth and orientation','Dive controls fin lift. Pitch tilts the nose and bank rolls the body. Both rotations change the positions of the eyes.'],
   ['A stroke has consequences','Water flow, drag, buoyancy, carried mass and rock collisions determine where the fish ends up. A motor command alone cannot specify its destination.']
  ])
 add('jaw','Jaw and shells','4 mouth controls',
  'A jaw command can take a bite. Three other outputs let a fish grip, release or nudge a loose object.',
  ['bite','handling'],['jaw'],'pond.js nests.js')
 add('bite','Taking a bite','1 jaw output',
  'An active fish must open its jaw before a contact can become a meal.',
  null,['jaw','digestion'],'pond.js digestion.js',[
   ['Physical checks','The simulation finds a nearby unobstructed contact. A full gut, occupied mouth or digestion cooldown can prevent a bite. Prey capture also depends on the bodies involved.'],
   ['Example','A shell at the same bearing as a food particle may trigger a similar jaw command. Only a successful swallow starts the digestive sequence.']
  ])
 add('handling','Shell handling','Grip · release · nudge',
  'At close range the fish can take a loose shell, carry it, put it down or push it.',
  null,['jaw','swimming'],'nests.js nudge.js',[
   ['At the snout','When the mouth is empty, grip and nudge compete for an eligible nearby object. A nudge applies an impulse. Contact and friction determine the resulting path.'],
   ['While carrying','The object follows the mouth and adds a cost to swimming. Release leaves the piece in the water. These controls alone do not establish that fish can build nests or write messages.']
  ])
 add('transmit','Outgoing signals','6 chemicals · sound · light',
  'The motor state also drives chemical release, acoustic pulses, flashes, a display and a lure.',
  null,['transmit'],'language.js life-history.js plastic-mind.js',[
   ['In the water','Six output levels control chemical release. Sound and light each have outputs for power, band, duration and time before another pulse. Transmission spends energy.'],
   ['On the body','A display output controls fin brightness. A separate command drives the lure on bodies equipped with one. A visible signal can influence another fish without having a shared meaning.']
  ])
 add('rest','Rest and wake','2 competing outputs',
  'The last motor state produces a sleep score and a wake score.',
  null,['reflection','swimming'],'plastic-mind.js integrated.js',[
   ['If sleep wins','The brain sends zero fin commands and silences new transmissions. Sleep pressure falls and the fish can still drift. A later decision can wake it.'],
   ['What keeps running','The unified controller continues to process observations. The one-step action learner clears its pending choice, while the longer prediction queue can continue. Earlier dream policies are outside this path.']
  ])

 add('learning','Learning','Private updates · inherited genes',
  'The next observation reveals prediction errors. A fish adjusts its own weights during life.',
  ['prediction','reward','birth','evidence'],['reflection','digestion'],'unified.js plastic-mind.js futures.js')
 add('prediction','Learning from error','3 update schedules',
  'Different pathways compare predictions with what actually arrived, at different times.',
  ['immediate','adapters'],null,'unified.js plastic-mind.js')
 add('immediate','Next observation','8 · 10 · 32 targets',
  'The sparse layer, workspace and action model learn from overlapping parts of the next experience.',
  null,null,'unified.js shared-mind.js futures.js',[
   ['Consecutive observations','Eight sparse predictions train the winning cells. A ten-value prediction also includes pressure and fullness. Errors in that prediction update source projections, queries and workspace gates.'],
   ['Consecutive actions','The transition model corrects a 32-value forecast after consecutive active choices. A break in the stroke sequence clears pending credit so unrelated observations do not become a lesson.']
  ])
 add('adapters','Transformer updates','Rank 2 · 6 projections',
  'Small private matrices let a fish adapt the attention block without changing its inherited copy.',
  null,null,'plastic-block.js plastic-mind.js',[
   ['Where learning happens','Two low-rank factors modify each query, key, value, attention output and both feed-forward projections. Effective weights combine these private changes with inherited matrices.'],
   ['Delayed credit','All four forecast heads train when their observations arrive. One selected horizon per saved decision also trains the shared loop. Replay follows its recorded pass count and uses real observations as targets.']
  ])
 add('reward','Internal reward','8 units · 1 scalar',
  'An inherited network turns current sensations, surprise and internal state into a private reinforcement signal.',
  null,['reflection','digestion'],'futures.js',[
   ['What the network sees','The inputs include 32 current readings, 32 absolute forecast errors, 16 motor-state values and eight values from the preceding thought. The reward network has no explicit bonus for a named behavior.'],
   ['What it changes','A temporal-difference update combines the reward and discounted next score with the previous estimate. It changes nine private evaluation weights. It does not directly retrain every movement gene.']
  ])
 add('birth','Birth and inheritance','One private brain per fish',
  'A newborn gets mutated copies of inherited parameters. Its own observations build up its memories.',
  null,['reflection'],'life-history.js plastic-mind.js unified.js temporal.js',[
   ['Passed down','The inherited parameters include movement projections, recurrent wiring, sparse connections, the Transformer base, workspace initialization and the internal reward network. Current founders start untrained.'],
   ['Starts fresh','The child begins with empty recurrent and workspace states, fresh adapters, and no learned sparse predictions, value corrections or pending lessons from the parent.']
  ])
 add('evidence','What the tests show','Interventions · controls',
  'A change in behavior demonstrates a connection. A separate experiment must establish a benefit.',
  null,['reflection','vision','swimming'],'unified-check.cjs vision-check.cjs unified-trial.cjs',[
   ['Does memory reach movement?','The intervention test copies a hunter and a grazer and holds wakefulness fixed. Changing the GRU, state-space memory, sparse weights or Transformer changes the resulting motor command in both test fish.'],
   ['Can appearance affect a turn?','In an isolated test, removing a visible particle changed an awake fish’s motor command. Changing only its hidden payoff left the images and decision unchanged.'],
   ['Can fish use that difference?','The next test is whether experience improves an unfamiliar choice. Look for more successful meals or surviving offspring across independent seas, with the same sensory and energy budgets.']
  ])
 return atlas
})()
if(typeof module!=='undefined')module.exports=BrainAtlas
