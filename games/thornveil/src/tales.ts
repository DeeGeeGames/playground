interface Road {
	readonly objective: string;
	readonly discovery: string;
	readonly whistle?: boolean;
}

export interface Grove {
	readonly name: string;
	readonly intro: string;
	readonly paths: readonly [Road, Road, Road, Road];
	readonly creature: string;
	readonly lore: string;
}

export interface Choice {
	readonly text: string;
	readonly hearts: 0 | 1 | 2;
	readonly reply: string;
	readonly nextIntro: string | undefined;
}

export interface DateScene {
	readonly title: string;
	readonly scene: string;
	readonly line: string;
	readonly choices: readonly [Choice, Choice, Choice];
}

export interface Companion {
	readonly name: string;
	readonly title: string;
	readonly hero: 'Rowan' | 'Mira';
	readonly bio: string;
	readonly dates: readonly DateScene[];
	readonly keepsakes: readonly string[];
	readonly endings: readonly [string, string, string];
}

export const groves: readonly Grove[] = [
	{
		name: 'Foxglove Gate',
		intro: 'For the first time in a century, the Dawn Bell fails to ring. Your little sister Nell puts two fingers to her lips to whistle you home. Her two notes come out of a foxglove instead. A fox lays a silver needle at your feet.',
		paths: [
			{
				objective: 'Stitch the flowers', whistle: true,
				discovery: 'Your last stitch draws Nell’s whistle into the next flower. You whistle back, one low note. Two high notes answer from farther up the hill.',
			},
			{
				objective: 'Follow her whistle',
				discovery: 'You hear the baker calling his prices, then a baby crying. Through the gate you see the baker shouting after you. His voice is already halfway up the hill.',
			},
			{
				objective: 'Trace the voices',
				discovery: 'Every stem bends towards the belfry oak. High above you the great bronze bell swings empty. Something has bitten through the cord that held its silver tongue.',
			},
			{
				objective: 'Examine the cord',
				discovery: 'Ginger fur in the frayed end. Below, your fox bolts for the lake. In the still water his reflection stays behind, gnawing at a rope.',
			},
		],
		creature: 'Spindle fox',
		lore: 'A spindle fox grows a white-tipped tail for each promise he makes. Until he keeps it, that tail won’t let him sleep. In the old wedding tapestries you can just make him out under the high table.',
	},
	{
		name: 'The Glassmere',
		intro: 'A swan lifts one glass wing. A century of nights flickers across the water. Every night the fox tries to climb the oak and falls. Last night someone built him a ladder.',
		paths: [
			{
				objective: 'Find his accomplice',
				discovery: 'A hundred birds stand on one another’s backs, from a firebird at the foot of the tree to a wren at the top. The wren holds the cord steady for the fox.',
			},
			{
				objective: 'Watch the theft',
				discovery: 'The silver drops. The birds open their beaks to sing. All their music comes from inside the metal. A black thread still joins it to a knot high in the oak.',
			},
			{
				objective: 'Listen again', whistle: true,
				discovery: 'The vision clears. A foxglove by your boot gives two sharp whistles and withers. Across the lake the stolen silver whistles twice.',
			},
			{
				objective: 'Look closer',
				discovery: 'The black thread pulls taut. The silver starts to roll uphill, back to the bell, with Nell inside. The fox throws his weight against it and tips it into a dragon’s fire.',
			},
		],
		creature: 'Mirror swan',
		lore: 'A swan can show you any night you please for the price of a silver fish. Never pay her in coins. She knows the difference and she bites.',
	},
	{
		name: 'Lantern Hollow',
		intro: 'You knock the silver out of the flames. The fox sinks his teeth into your sleeve. From a crack in the hot metal a very small voice says, “Please. Put us back in.”',
		paths: [
			{
				objective: 'Hear the prisoner',
				discovery: 'You hold the crack to your ear. A wren’s trill. A blackbird. A hundred birds, each missing one note. Something is crowding them out.',
			},
			{
				objective: 'Find Nell', whistle: true,
				discovery: 'Two thin whistles. For a moment the silver clears like glass. You see Nell on the other side, beating on it with her fists.',
			},
			{
				objective: 'Pull her free',
				discovery: 'You hook her whistle with the needle. The black thread jerks it back. The knot in the oak starts drawing the breath out of your lungs. The little dragon opens her jaws.',
			},
			{
				objective: 'Give her the silver',
				discovery: 'The drake spins the silver into wire. You gasp for air. The voices dangle from a single black thread. On its way up to the oak it loops down into the lake.',
			},
		],
		creature: 'Gilt drake',
		lore: 'In autumn the drakes spin molten metal into fine wire for their nests. As winter draws in, the villagers hang those nests from the trees. A single ember will keep one alight till spring.',
	},
	{
		name: 'The Drowned Chapel',
		intro: 'You follow the black thread to a stag standing chest deep in the lake. He kneels. The water sinks with him, down past the windows of a chapel. Inside, a wedding is just beginning.',
		paths: [
			{
				objective: 'Witness the vow',
				discovery: 'A young king holds out a silver cup. One by one the birds drop a note into it. “One day of music for my bride. At sunrise I’ll send every note home.”',
			},
			{
				objective: 'Follow the cup',
				discovery: 'The cup goes into the forge. Out comes the silver tongue. At its first stroke the queen walks down the aisle, lifting her skirts to clear a loose flagstone.',
			},
			{
				objective: 'Wait for sunrise',
				discovery: 'Before dawn the same flowers lie on her coffin. The king ties a knot in the bell cord. “Just once more,” he says. Once more she lifts her skirts over the stone.',
			},
			{
				objective: 'Stay for the next day',
				discovery: 'A century of mornings rushes past. Today the bell hangs empty. The knot reaches into the village for a new choir. At dawn Nell will sing the bride down the aisle. Every dawn.',
			},
		],
		creature: 'Candle stag',
		lore: 'When a vow is broken, a light goes out on the stag’s antlers. Follow him into the water and he’ll show you the moment it was made. There’s a dark spot on his left tine where a king once laid his hand.',
	},
	{
		name: 'Briar Crown',
		intro: 'Every morning, at the loose flagstone, the bride looks straight at the fox. Now he leads you up to her grave. A silver gryphon spreads her wings across the stone.',
		paths: [
			{
				objective: 'Approach the grave',
				discovery: 'The gryphon lifts a wing. Under it lies a letter addressed to “My little thief”. The fox holds the paper flat with both front paws.',
			},
			{
				objective: 'Read her letter',
				discovery: '“He’s made me a present of the birds’ voices. If he forgets to give them back, steal them for me.” Beside a muddy paw print, two more lines in a shaky hand.',
			},
			{
				objective: 'Read the last lines',
				discovery: '“I’ve stitched a road home for every note. You’ll find the pattern on my veil.” The fox digs out a scrap of lace. You know those crossings. They’re the flower roads you’ve been sewing all night.',
			},
			{
				objective: 'Unfold the veil',
				discovery: 'One corner is unfinished. A hundred roads for a hundred birds. None for the village. Down the hill a lamp goes on in Nell’s kitchen.',
			},
		],
		creature: 'Silver gryphon',
		lore: 'The gryphon has slept on one side for so long that the mason’s grandson carved a hollow for her elbow. Visitors bring her roses. She eats the heads and leaves the stems in a tidy pile.',
	},
	{
		name: 'The Heartwood',
		intro: 'The firebird lifts your wire to the knot. Under the oak, the bride takes her first step. You have the length of an aisle to get everyone home.',
		paths: [
			{
				objective: 'Free the birds',
				discovery: 'Your silver stitches catch the first light. A hundred notes race down the flower roads into a hundred waiting throats. The wren sings. The bride keeps walking.',
			},
			{
				objective: 'Reach the village',
				discovery: 'You sew past the edge of the lace. The road forks and forks again. A baby cries. The baker swears. One small house is still quiet.',
			},
			{
				objective: 'Call to Nell', whistle: true,
				discovery: 'One low whistle. Two notes answer from the heart of the knot. The bride reaches the loose flagstone. This time she stops and holds out her hand for the needle.',
			},
			{
				objective: 'Give her the needle', whistle: true,
				discovery: 'One tug of the needle. The knot comes loose. The bell splits. The bride steps off the aisle and the fox, at last, falls asleep. From the kitchen window, two clear notes.',
			},
		],
		creature: 'Dawn firebird',
		lore: 'The smallest note in the bell belonged to the largest bird. For a century the firebird waited to finish a tune. When at last she did, a sleepy finch on the next branch sang it straight back to her.',
	},
];

const answer = function (text: string, hearts: Choice['hearts'], reply: string, nextIntro?: string): Choice {
	return { text, hearts, reply, nextIntro };
};

const elara: Companion = {
	name: 'Elara',
	title: 'Fairy cartographer',
	hero: 'Rowan',
	bio: 'Elara has mapped every road in the realm. Ask about the little red house she draws in the margins and watch her blush.',
	dates: [
		{
			title: 'A road in fresh ink',
			scene: 'Elara flattens a map against your back. A wet silver line runs from the gate to the lake.',
			line: 'Rowan, I haven’t touched the pen. Every stitch you make puts a road on my map. Shall we name the first one?',
			choices: [
				answer('The place I met Elara.', 2, 'I was hoping for something shorter. Oh, stop smiling. I’ll write smaller.',
					'At the end of “The place I met Elara”, a white feather lies across the ink.'),
				answer('East Road. Saves ink.', 0, 'Very economical. Just one small objection. We’re going west.',
					'At the west end of East Road, Elara draws a small and pointed compass rose.'),
				answer('Three Tails Way, after our thief.', 1, 'I’ll pencil it in. Oh, look. The ink’s running. Rowan, it’s pulling the map towards the water.',
					'Three Tails Way ends in a cold splash. A beak closes on the corner of the map.'),
			],
		},
		{
			title: 'A shortcut',
			scene: 'Elara dives for the black thread. She comes up sputtering, wings plastered to her back.',
			line: 'I saw him brace his feet, Rowan. He’s trying to keep that thing away from the bell. How fast can you get me across?',
			choices: [
				answer('Strong shoulders. Up you go.', 1, 'Oh! You weren’t boasting. Bear left at the reeds. I can see the bottom from here.'),
				answer('Wait here. I’ll go ahead.', 0, 'You’ll want your guide. I’ll just have to swim.'),
				answer('Hold me tight. I know a shortcut.', 2, 'Round your neck, then. If we live through this I want the long way back.'),
			],
		},
		{
			title: 'A house in the margin',
			scene: 'The hot wire sets Elara’s map alight. She beats out the flames with her palm, saving a little red door.',
			line: 'Of all the things to save. A house I made up. I put it on every map. The court sent a whole expedition to find it.',
			choices: [
				answer('You’d best warn the next expedition.', 0, 'Oh, I did. I marked the whole valley ‘Here be tax collectors.’'),
				answer('What can you see from the kitchen window?', 2, 'Blue water. A little boat. Someone coming home with trout for supper. Funny, I can almost see his face tonight.'),
				answer('I’d paint the shutters green to match your eyes.', 1, 'Green shutters. Yes, I think I’ll keep those. Pass me that little pot, will you?'),
			],
		},
		{
			title: 'The missing mile',
			scene: 'Below the royal seal on a stone map, someone has scraped away a road. Elara’s pen fits the groove exactly.',
			line: 'My first royal commission. He paid me to erase the road to the bell. I was so proud of that seal, Rowan. I helped him hide it.',
			choices: [
				answer('He fooled a whole kingdom, Elara.', 1, 'He did. Still, I wish I’d asked why. I was very young and he knew exactly what to say.'),
				answer('Draw it back. I’ll walk every mile with you.', 2, 'Even the wet ones? Give me your wrist. I want the first line to be here, just where I can feel your pulse.'),
				answer('The rangers will need a copy of that seal.', 0, 'Of course. Give me a moment to get my hand steady.'),
			],
		},
		{
			title: 'A blank corner',
			scene: 'Elara lays her map over the veil. Three willows by a bend in the river line up exactly.',
			line: 'The road I erased ran past your village. I can draw it back. Only, the paper’s burnt away. What can I draw on?',
			choices: [
				answer('The tower wall. I’ll hold the lamp.', 0, 'Then keep it low. I can use the cracks in the stone for the lanes.',
					'Elara takes a rubbing of the wall. Between two cracks, in charcoal, you find Nell’s kitchen.'),
				answer('My cloak. Plenty of room on the lining.', 1, 'And if it rains I’ll have to walk under it with you. Terrible inconvenience.',
					'Elara tacks your cloak to the veil. The road on its lining runs straight to Nell’s door.'),
				answer('My hand. Start here and follow the scar.', 2, 'Hold still, Rowan. I can feel your heart racing under my pen.',
					'You lay your palm on the lace. Elara’s ink runs from your scar to the lane where you grew up.'),
			],
		},
		{
			title: 'A bend in the river',
			scene: 'You whistle back. “Breakfast!” Nell shouts. Elara laughs so hard she has to sit down. Across the river stand three willows.',
			line: 'Look at that little shelf of land above the bend. My hands are shaking. Rowan, what shall I draw there?',
			choices: [
				answer('A red door. Room for two pairs of muddy boots.', 2, 'Two pairs. I’ve drawn this place a thousand times and never thought to put anything on the doorstep.'),
				answer('A tent. Let’s see how the fishing is.', 1, 'A week under the willows sounds lovely. I should warn you, I’m a dreadful thief of blankets.'),
				answer('A ferry crossing for the village.', 0, 'A fine idea. There’s a good deep channel, and I know just the fellow to test it.'),
			],
		},
	],
	keepsakes: [
		'That crooked star I drew beside the gate means “worth a second visit”. I put it there just after you introduced yourself.',
		'The lake is seven fathoms deep. You have eleven freckles on the bridge of your nose. A good survey takes time, Rowan.',
		'Look closely at the red door on this little scrap. That’s the first time I’ve ever drawn it open.',
		'I made a rubbing of the stone map. Hold this page up to the moon and you’ll see the name of the road I erased. Kingfisher Lane.',
		'I can draw that scar on your hand from memory now. You’ve never told me how you got it. I hope there’s a story.',
		'I tried to put a crooked star by every place I’d go back to with you. Rowan, the whole map looks like the night sky.',
	],
	endings: [
		'You and Elara publish the first true atlas of Thornveil. She gives you the very first copy. In the margin, a tiny ranger wrestles a swan twice his size. She insists it’s drawn to scale.',
		'On your first free evening a paper swallow taps at your window. Inside is a map to a picnic for two. Halfway there you find Elara waiting, too impatient to let you walk the last mile alone.',
		'By autumn there’s a red door under the willows. Elara kisses you on the step, a streak of paint on her nose. Years later, whenever anyone asks how you found the place, she spreads your hand on the table and traces the road home.',
	],
};

const nyx: Companion = {
	name: 'Nyx',
	title: 'Dryad of the orchard',
	hero: 'Rowan',
	bio: 'In Nyx’s orchard, memories ripen inside silver pears. She knows a thousand love stories. She’s still waiting for her own.',
	dates: [
		{
			title: 'The fox’s memory',
			scene: 'A silver pear ripens in the fox’s paw print. Nyx splits it. You taste bark and blood.',
			line: 'His memory. A whole night trying to reach that cord. I can find the rest at the lake, if you’ll give me a memory to follow back, Rowan.',
			choices: [
				answer('The day I earned my ranger’s cloak.', 1, 'Oh, the weight of it on your shoulders. Is that Nell cheering? I’d know that whistle anywhere.',
					'Nyx follows the sound of Nell cheering until it gives way to the beating of wings.'),
				answer('The time I tried to bake. Come closer.', 2, 'You put out a chimney fire with the loaf! There. I could follow that laugh of yours through a thousand other lives.',
					'Nyx is still laughing about the loaf when you hear the first wingbeat.'),
				answer('Can’t we follow the paw prints?', 0, 'They stop at the water. Never mind. I’ll hold on to the taste of this morning’s rain.',
					'Nyx catches a drop of rain on her tongue. “Someone’s coming.”'),
			],
		},
		{
			title: 'A private reflection',
			scene: 'Nyx comes out of the fox’s memory trembling. In the lake a dozen faces take the place of hers.',
			line: 'He was afraid for those birds. I can still feel his heart running away with me. Quick, Rowan. Tell me something that’s mine.',
			choices: [
				answer('You tuck your hair back before you tell a joke.', 2, 'I do no such thing. I just… oh. There goes my hand. You have been watching me rather closely.'),
				answer('There’s a leaf stuck to your cheek.', 0, 'It grows there, actually. In spring I get a little white flower.'),
				answer('Your eyes look almost violet in this light.', 1, 'They change with the season. Wait till the first frost.'),
			],
		},
		{
			title: 'Kindling',
			scene: 'Nyx snaps a living twig from her wrist and winds the hot wire round it. A bead of sap wells up.',
			line: 'Don’t look so stricken. I’ll grow it back by spring. Could you tie something round that for me?',
			choices: [
				answer('I’ve got a clean handkerchief.', 1, 'Little blackbirds in the corners. Did Nell sew those? I think I’ll keep it.'),
				answer('Will a strip of bark do?', 0, 'I’d rather you left the rest of me intact. Try the ribbon in my hair.'),
				answer('My best silk. May I kiss it better, too?', 2, 'Just there. Gently. Good heavens. Now I’ve grown a flower out of season.'),
			],
		},
		{
			title: 'The last pear',
			scene: 'The king asks for one more morning. Nyx takes a wrinkled pear from a silk pouch. Her hand closes around it.',
			line: 'My mother’s last summer. If I eat it I’ll hear her sing once more. Then it’s gone. I’ve been carrying it for eighty years.',
			choices: [
				answer('Keep it for another summer.', 0, 'There’s always another summer. That’s what makes it so hard.'),
				answer('I wish I could have heard her sing.', 1, 'You’d have liked her. She could make a drinking song sound fit for a cathedral.'),
				answer('Whatever you decide, I’ll sit here with you.', 2, 'Then let’s sit a while. Give me your hand. When I’ve heard it all the way through, I’ll teach it to you.'),
			],
		},
		{
			title: 'A taste of home',
			scene: 'Nyx presses the bare corner of the veil to her lips. The smell of hot bread rises from it.',
			line: 'Every house in the village has fed me. I can stitch the kitchens from memory. Give me one thing I’d find in yours.',
			choices: [
				answer('Two cups. I keep hoping you’ll come by.', 2, 'The blue ones? I’ve stood outside that window so often I know the chip in the rim.',
					'Blue stitches bloom in the shape of two teacups. Nyx has found your house among a hundred others.'),
				answer('Mother’s spoon, worn thin on one side.', 1, 'From stirring left to right. My mother did it the other way. Isn’t it odd what stays?',
					'Nyx embroiders a crooked wooden spoon. From its worn edge a road runs to your kitchen.'),
				answer('Ashes. I never sweep the hearth.', 0, 'The fox will be glad to hear it. He likes to sleep with his tail in warm ashes.',
					'Nyx rubs hearth ash into the lace. Your kitchen door stands out black against the morning.'),
			],
		},
		{
			title: 'Wild fruit',
			scene: 'You whistle back. “Breakfast!” Nell yells. A blackbird pipes an answer. A gold pear ripens in Nyx’s palm.',
			line: 'A memory of my own, growing here, with both my feet out of the soil. I wonder what part of this morning I’ll find inside.',
			choices: [
				answer('The moment the bell broke, surely.', 0, 'I hope it left out the part where we both got a mouthful of bark.'),
				answer('Shall we find out together?', 2, 'Half each, then. Oh, Rowan. It’s the way you looked at me just now, when you thought I was watching the bird.'),
				answer('I’d wager it’s the blackbird’s first song.', 1, 'Listen to him. He’s trying out every note he owns. I think I’ll learn that one.'),
			],
		},
	],
	keepsakes: [
		'There was one sweet thing in that bitter pear. Somebody used to scratch that fox behind the ears. I could feel her wedding ring.',
		'I went back for one last look in the water. There I was, all by myself, grinning like a fool.',
		'Two new leaves this morning. I’m going to have to cut a slit in my favourite sleeve.',
		'Mother used to leave a gap in the last verse for me to sing my name. Some days I made up a new one. Nyx was her favourite.',
		'Here’s a secret for a rainy day. Knock twice on the orchard gate and ask for summer. I keep a whole July in the cellar.',
		'The gold pear left a little gold stain on my thumb. I’ve pressed it here for you. Our first harvest, Rowan.',
	],
	endings: [
		'The rangers give Nyx a key to the village hall. Once a month she brings a basket of pears and the whole valley takes turns telling stories. Your seat by the fire is always saved.',
		'Two cups of cider wait on the orchard wall every Friday. One evening you arrive to find Nyx tucking her hair behind her ear. This time the joke catches in her throat. She takes your hand instead.',
		'The first time Nyx kisses you on the lips, the orchard flowers in the dead of winter. By your tenth winter together you’ve learned to spread a sheet beneath the bedchamber window. The petals make excellent tea.',
	],
};

const aurel: Companion = {
	name: 'Aurel',
	title: 'Prince of the fairies',
	hero: 'Mira',
	bio: 'The heir to the fairy court can fence with either hand and bow in seven languages. He’s come to the woods in a borrowed cloak.',
	dates: [
		{
			title: 'The royal seal',
			scene: 'In the lake you see the fox nip a sapphire out of the cord. Aurel touches its twin in his crown.',
			line: 'Someone in my family put that bell up there. I was hoping to keep the family part quiet. What gave me away, Mira?',
			choices: [
				answer('Your face is on every coin I own, Your Highness.', 0, 'Ah. That explains the trouble I had tipping the ferryman.',
					'Aurel skips a coin across the lake. His own face stares up at him from the shallows.'),
				answer('Only royalty can afford to lose a stone that size.', 1, 'I’d happily lose the other one too if it would get your sister’s voice back.',
					'Aurel dips his crown in the lake. Something under the surface strikes at the stone.'),
				answer('You thanked a hedge for letting you pass.', 2, 'And I nearly knighted it. Aurel, please. Let’s see what else the lake remembers about my family.',
					'The prince thanks the lake for its hospitality. To your surprise, it bows back.'),
			],
		},
		{
			title: 'The royal wave',
			scene: 'Aurel wades in. The swan bars his way. He bows to her, one hand over his heart.',
			line: 'She thinks I’m here to arrest the fox. She won’t let me pass till I swear him a pardon. You’ll have to witness it.',
			choices: [
				answer('I swear I saw a prince take orders from a swan.', 2, 'And like it. If you’ll come to council with me I might even survive the summer.'),
				answer('Shall I bow too?', 1, 'Please. Lower. She’s very particular about these things.'),
				answer('Swear it quickly. That’s my sister in there.', 0, 'On my crown, he goes free. Take my arm, Mira. There’s a current here.'),
			],
		},
		{
			title: 'Sugar on his sleeve',
			scene: 'Aurel empties his supper tin to carry the hot wire. A lopsided apricot bun rolls into your lap.',
			line: 'Take it. I need both hands for this. My first batch without the palace cook. There’s a law against lying to a prince, by the way.',
			choices: [
				answer('A feast worthy of the throne.', 0, 'A flawless court answer. You haven’t even taken a bite.'),
				answer('Burnt outside, heaven inside. Give me another.', 2, 'You’ve no idea how good that sounds. Here, take the one with all the sugar. I was hoping you’d ask for it.'),
				answer('I like the apricot. A little less fire next time?', 1, 'I kept opening the oven to see if they were done. Then I got distracted trying to get flour out of my wings.'),
			],
		},
		{
			title: 'A family likeness',
			scene: 'The phantom king turns. For one sharp instant you think you see Aurel at the altar. The same blue stone sits in his crown.',
			line: 'My grandparents. That’s my father holding the train. They say I have the king’s smile. I used to love hearing that.',
			choices: [
				answer('He loved her. I can see that much.', 1, 'He did. That’s what frightens me. I’ve been singing his wedding song all my life.'),
				answer('You’ll have to tell the council what we saw.', 0, 'Yes. And for once I suspect they’ll all be listening.'),
				answer('Yours goes crooked when you’re up to something.', 2, 'Like this? You know, I’ve sat for eleven portraits. Nobody’s ever caught that. I wish I could see myself the way you do.'),
			],
		},
		{
			title: 'The price of a promise',
			scene: 'The fox returns the sapphire. Aurel sets the twin stones against the bare corner of the lace.',
			line: 'Her stitches will get the birds home. We need a new one for your village. Mira, what can I swear that I can keep?',
			choices: [
				answer('Breakfast. Tomorrow. You and me and Nell.', 2, 'Hot bread and apricots. At your table, wherever it is. Will you show me the way?',
					'Aurel’s breakfast invitation takes shape in the lace. A crooked line of apricot trees leads to your door.'),
				answer('Give everyone the right to go home.', 0, 'I can put that into law. Hold the corner steady. You’re my witness again.',
					'Aurel lifts the stones. A hundred tiny doorways open in the lace, each with a name above it.'),
				answer('Lend us your voice till they get theirs back.', 1, 'You’ll have to do the talking for a while. That should please my sisters no end.',
					'Aurel mouths your name without a sound. A gold thread runs from his lips to your village.'),
			],
		},
		{
			title: 'An invitation',
			scene: 'You whistle back. “Breakfast!” Nell calls. Aurel tries out his voice. A very passable imitation of the swan comes out.',
			line: 'I’ll have to go back to court today. I’ve got some explaining to do. But first, shall we take these buns down to your sister?',
			choices: [
				answer('I could walk you to the palace after.', 1, 'The kitchen door is round the back. Best view of the sunrise in the whole place.'),
				answer('And then to court with you. Muddy boots and all.', 2, 'Especially the boots. Let them see just how far we walked to bring that song home. Here, take my arm.'),
				answer('Take the fox along. He’s earned his share.', 0, 'So he has. And I know a jeweller who’d like a quiet word with him.'),
			],
		},
	],
	keepsakes: [
		'The lake showed me who tied that stone to the cord. His sleeve hid his face, but I’d know that crooked little finger anywhere. I have one too.',
		'My sisters and I used to race paper boats in the palace fountain. Fold along these creases and you’ll have the reigning champion.',
		'The cook says to knead the dough till it feels like the lobe of your ear. That explains the flour on my face. Most of it.',
		'The songs leave out the bit where my grandmother stepped on his foot. I saw her wink, Mira. I think she did it on purpose.',
		'My grandmother wore that stone first. In the portraits it hangs at her throat. I’m glad it was hers that sealed the promise.',
		'I’ve given the kitchen your name. If ever the guards say I’m too busy to see you, ask the cook for two apricot buns. I’ll be right down.',
	],
	endings: [
		'The next summer council opens with a new law. Every royal vow must have a witness from the wood. Aurel asks you to bring the swan. She sits through the entire budget without blinking.',
		'On market days a young man in a borrowed cloak brings fresh bread to your watch post. One morning you find a dance card tucked in the basket. He’s left every waltz open for you.',
		'At your wedding Aurel stops halfway through his vows. “You’ve got that crooked smile,” you whisper. He pulls a warm apricot bun from his pocket. The whole court hears you laugh against his lips. At dawn he gets up early to bake another.',
	],
};

const torren: Companion = {
	name: 'Torren',
	title: 'Warden of the wilds',
	hero: 'Mira',
	bio: 'Lost things find their way to Torren. His pockets are full of keys, brass rings and a single seashell.',
	dates: [
		{
			title: 'Finders keepers',
			scene: 'Torren fishes your old bone whistle from his pocket. Two high notes sound inside it. He nearly drops it.',
			line: 'Six years I’ve carried this. First time it’s ever played itself. What’s the answer to that call, Mira?',
			choices: [
				answer('One low note. Here, put your hands round mine.', 2, 'I can feel it in my palms. There. Feel that second one? An echo from the lake.',
					'The echo runs back through your hands. Torren’s fingers tighten over yours.'),
				answer('One long note, like the end of the march.', 1, 'Aye. And there it goes across the water. Your whole company could follow that.',
					'Your march comes back from the lake with a hundred wings keeping time.'),
				answer('She’ll want to hear it from me.', 0, 'Then take it. Point the mouth of it towards the water. I can hear her there.',
					'You blow across the water. Something white breaks the surface.'),
			],
		},
		{
			title: 'A voice in a shell',
			scene: 'Torren raises his seashell to your ear. A tiny voice inside it is pleading with the fox to hurry.',
			line: 'A wren. He’s trying to help her. I’ve listened for the sea in this shell every day for eighty years. How did I miss a wren?',
			choices: [
				answer('Try holding it a little farther away.', 0, 'Ah. Now I can hear the wren and a very large swan having a bath.'),
				answer('Close your eyes. I’ll listen with you.', 2, 'There. You breathing in one ear and the wren in the other. I’ll know her song now.'),
				answer('I could bring you a shell from the coast.', 1, 'I’d like that. A blue one, if there are blue ones. I’ve only ever seen this one.'),
			],
		},
		{
			title: 'A dangerous tangle',
			scene: 'Torren winds the wire round his antlers to keep it clear of the water. The drake climbs up to help and gets a claw stuck in his hair.',
			line: 'She’s wound the silver right up to my scalp. If I pull, she sneezes. I’m fond of my eyebrows, Mira.',
			choices: [
				answer('I can snip that lock with my knife.', 1, 'Go on, then. Keep it if you like. I’m told that’s quite the fashion in the south.'),
				answer('Hold still. I’ll fetch a bucket of water.', 0, 'For me or the drake? Come back, ranger. That’s a serious question.'),
				answer('Put your head in my lap. I’ll work it loose.', 2, 'Your fingers are cool. That feels… I could almost forget there’s a dragon on my head.'),
			],
		},
		{
			title: 'A hundred lost things',
			scene: 'Torren opens a sodden ledger. A hundred entries dated the day of the wedding. Each reads “One note”.',
			line: 'I swore to stay in Thornveil till I’d given back everything in this book. Those are the only lines I’ve never crossed out.',
			choices: [
				answer('You must be a very patient man.', 1, 'Some days. Other days I stand at the edge of the wood and throw stones as far as I can.'),
				answer('Where would you go if we finished it tonight?', 2, 'Downriver, all the way to salt water. I’ve packed for that journey every spring. There’s room in the boat for two.'),
				answer('We’d better get back to work.', 0, 'Aye. I’ve dried the next few pages. Let’s hope we won’t need them.'),
			],
		},
		{
			title: 'What the warden lost',
			scene: 'New names fill the book. Torren unpicks the blue patch on his coat and lays it over the hole in the veil.',
			line: 'Sailcloth. The last of my first sail. I can copy every name onto it, but the road has to start somewhere. Where shall we begin?',
			choices: [
				answer('Here. Our names, side by side.', 2, 'One step each, then. You write the M. I’ll write the T. Would it be all right if we held hands for the first mile?',
					'Two initials share the first stitch. Torren follows the road from your name all the way to your front gate.'),
				answer('The south watch. It’s my post.', 0, 'Aye. We’ll start where the patrol starts. I know the round as well as you do.',
					'Torren’s blue sail fills with wind. The stitches trace your patrol, door by door, from the south watch to home.'),
				answer('My first patrol ended at the orchard.', 1, 'You went in after a wolf cub and came out with one boot. I’ll start with that tree.',
					'Torren picks out the orchard in blue. Between the trees a line of little houses comes into view.'),
			],
		},
		{
			title: 'The last entry',
			scene: 'You whistle back. “Breakfast!” Nell calls. Torren crosses out her name, his last entry. For the first time in a century he can leave the wood.',
			line: 'I’ve got a boat, a very old map and exactly two apples. What else does a man need for a voyage?',
			choices: [
				answer('More apples. It’s a long trip.', 0, 'A practical woman. I’ll call at the orchard on my way down.'),
				answer('A good sail. I’ll help you rig one.', 1, 'There’s a fresh roll of cloth in the boathouse. Come on. I’ll race you down the hill.'),
				answer('A ranger who knows the way. I’m free till winter.', 2, 'Till winter. I like the sound of that. I’ve been saving the seat in the bow for you since the lake.'),
			],
		},
	],
	keepsakes: [
		'There’s a tooth mark on the end of your whistle. That was a wolf cub. It took me half a ham to get it back.',
		'I put the shell to my ear again after you’d gone ahead. I could hear you humming all the way across the lake.',
		'She comes back every autumn to sleep in the same spot. I grow that lock of hair out specially. Keep that to yourself.',
		'I kept a feather for each missing note. This little brown one is a wren’s. I used to hear her through my window while I shaved.',
		'The blue patch came from my first sail. Every spring I cut another piece for the coat. This was the last of it.',
		'The wren came back. Sang her heart out on the bow while I painted her name on the boat. The Wren of Thornveil. Has a fine ring to it.',
	],
	endings: [
		'The first parcel arrives at the south watch in spring. It holds a blue shell and a note in Torren’s careful hand. “Found the sea. It was exactly where you said.” You put the shell beside your whistle.',
		'On his return Torren walks straight to your door, still smelling of salt. He’s found a little inn where the waves come right up under the floorboards. Would you let him take you there for a night?',
		'At the edge of the sea Torren takes one step into the surf and waits for you to take the next. You meet waist-deep in the water. He lifts you up to kiss him and the waves fill his pockets with shells.',
	],
};

export const companions: readonly Companion[] = [elara, nyx, aurel, torren];
