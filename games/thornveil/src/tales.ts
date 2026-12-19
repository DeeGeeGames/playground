export interface Grove {
	readonly name: string;
	readonly intro: string;
	readonly creature: string;
	readonly lore: string;
}

export interface Choice {
	readonly text: string;
	readonly hearts: 0 | 1 | 2;
	readonly reply: string;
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
		intro: 'For the first time in a hundred years, the Dawn Bell fails to ring. Every bird in Thornveil falls silent. By tomorrow the hush will reach your village. A fox brings you a silver needle to mend the flower roads to the bell.',
		creature: 'Spindle fox',
		lore: 'A spindle fox grows a tail for each promise it keeps. This one has three white tips. In the old wedding tapestries you can just make him out under the high table, two tails curled around his paws.',
	},
	{
		name: 'The Glassmere',
		intro: 'A swan fans her crystal wings. In a hundred little mirrors you watch last night’s theft. A fox gnaws through the cord that holds the silver tongue of the bell. Three tails, each dipped in white. Your guide.',
		creature: 'Mirror swan',
		lore: 'The lake remembers everything that happens beneath the moon. A swan can show you any night you please for the price of a silver fish. Never pay her in coins. She knows the difference and she bites.',
	},
	{
		name: 'Lantern Hollow',
		intro: 'You catch the fox feeding the bell’s tongue to a dragon the size of your fist. You draw steel. Then the silver begins to melt. From inside it, a hundred tiny voices beg to be let out.',
		creature: 'Gilt drake',
		lore: 'In autumn the drakes spin molten metal into fine wire for their nests. As winter draws in, the villagers hang those nests from the trees. A single ember will keep one alight till spring.',
	},
	{
		name: 'The Drowned Chapel',
		intro: 'An old wedding flickers across the water. The birds lend the king one note apiece to cast a singing bell. “One day of music for my bride,” he vows. “At sunrise I’ll send every note home.”',
		creature: 'Candle stag',
		lore: 'When a vow is broken, a light goes out on the stag’s antlers. Follow him into the water and he’ll show you the moment it was made. There’s a dark spot on his left tine where a king once laid his hand.',
	},
	{
		name: 'Briar Crown',
		intro: 'The gryphon lifts a wing from the queen’s grave. She died on her wedding night. A knot in the spell, tied by the grieving king, has kept the bell singing her down the aisle every morning since.',
		creature: 'Silver gryphon',
		lore: 'Beneath the gryphon’s wing lies a scrap of the queen’s last letter. “Little fox, my husband would keep this day forever. Promise me you’ll find a way to give the birds their morning back.”',
	},
	{
		name: 'The Heartwood',
		intro: 'Torn open, the king’s knot is swallowing every sound in the wood. The fox brings you the stolen silver, spun into thread by dragonfire. Before the sun clears the oak, stitch each captive note a road home.',
		creature: 'Dawn firebird',
		lore: 'The smallest note in the bell belonged to the largest bird. For a century the firebird waited to finish a tune. When at last she did, a sleepy finch on the next branch sang it straight back to her.',
	},
];

const answer = function (text: string, hearts: Choice['hearts'], reply: string): Choice {
	return { text, hearts, reply };
};

const elara: Companion = {
	name: 'Elara',
	title: 'Fairy cartographer',
	hero: 'Rowan',
	bio: 'Elara has mapped every road in the realm. Ask about the little red house she draws in the margins and watch her blush.',
	dates: [
		{
			title: 'Naming rights',
			scene: 'Elara lands beside you on the gatepost. Behind her, the first flower road unfurls like a ribbon.',
			line: 'I get to name it, Rowan. My last one was the Duke’s Excellent Turnpike. Took him straight into a bog. Any suggestions?',
			choices: [
				answer('The place I first made Elara laugh.', 2, 'Ha! Oh, you cheat. Give me your hand. I need something steady to write on.'),
				answer('East Road. Saves ink.', 0, 'You rangers. Always saving ink. I once saw a whole marriage proposal scratched on the head of a pin.'),
				answer('Three Tails Way, after our fox.', 1, 'He’d like that. Look at him posing for his portrait already.'),
			],
		},
		{
			title: 'The long way round',
			scene: 'A wave soaks Elara’s wings. Between your little island and the shore lie thirty yards of waist-deep water.',
			line: 'A wet fairy flies about as well as a wet hen. How strong are those shoulders of yours?',
			choices: [
				answer('Strong enough. Up you go.', 1, 'Oh! You weren’t boasting. Mind the reeds to your left, my gallant ferry.'),
				answer('We could wait in the sun till you dry.', 0, 'Sensible. I’ll spread my wings if you’ll keep that wretched swan off my lunch.'),
				answer('May I carry you? I know a lovely long way round.', 2, 'Yes. And if we happen to get lost, I’ll try very hard to forget what I do for a living.'),
			],
		},
		{
			title: 'A house in the margin',
			scene: 'By lantern light Elara shows you a corner of her map. Three willows lean over a cottage with a red door.',
			line: 'I put this house on every map. The court sent a whole expedition to find it. I couldn’t bear to tell them I made it up.',
			choices: [
				answer('You’d best warn the next expedition.', 0, 'Oh, I did. I marked the whole valley ‘Here be tax collectors.’'),
				answer('What can you see from the kitchen window?', 2, 'Blue water. A little boat. Someone coming home with trout for supper. Funny, I can almost see his face tonight.'),
				answer('I’d paint the shutters green to match your eyes.', 1, 'Green shutters. Yes, I think I’ll keep those. Pass me that little pot, will you?'),
			],
		},
		{
			title: 'The missing mile',
			scene: 'Elara scrapes moss off a sunken milestone. The king’s seal sits above lettering in her own fine hand.',
			line: 'My first royal commission. He paid me to erase the road to the bell. I was so proud of that seal, Rowan. I helped him hide it.',
			choices: [
				answer('He fooled a whole kingdom, Elara.', 1, 'He did. Still, I wish I’d asked why. I was very young and he knew exactly what to say.'),
				answer('Draw it back. I’ll walk every mile with you.', 2, 'Even the wet ones? Give me your wrist. I want the first line to be here, just where I can feel your pulse.'),
				answer('The rangers will need a copy of that seal.', 0, 'Of course. Give me a moment to get my hand steady.'),
			],
		},
		{
			title: 'A waltz above the thorns',
			scene: 'High on the broken tower, Elara steps out over thin air. She holds out both hands.',
			line: 'I’ve heard that wedding waltz every morning for a century. I’d like one good memory of it. Do you trust me?',
			choices: [
				answer('I’ll hum it for you from here.', 0, 'Keep a good three beats for me, then. The wind always wants to lead.'),
				answer('One foot off the edge. Let’s see how that goes.', 1, 'There. Feel that? The air can hold you if you ask it sweetly enough.'),
				answer('Take me up, Elara. All the way to the stars.', 2, 'Arms around my waist, then. Oh, Rowan. If you keep looking at me like that we’ll miss the stars entirely.'),
			],
		},
		{
			title: 'A bend in the river',
			scene: 'The bell cracks. Birdsong pours over the valley. Beyond the oak, a river turns beneath three willows.',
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
		'I made a rubbing of the old milepost. Hold this page up to the moon and you’ll see the name of the road I erased. Kingfisher Lane.',
		'Those dots round the tower are the steps of the waltz. I’ve marked where to put your feet if the floor happens to end.',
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
			title: 'The first bite',
			scene: 'Nyx splits a silver pear with her thumb. A warm smell of bread and woodsmoke drifts from the fruit.',
			line: 'My first winter in a human house. There’s a snowball coming through the window any minute. What would you give me in trade, Rowan?',
			choices: [
				answer('The day I earned my ranger’s cloak.', 1, 'Oh, the weight of it on your shoulders. And who’s that cheering loudest? I see where you get your smile.'),
				answer('My worst attempt at baking bread. Come closer.', 2, 'You put out a chimney fire with it! I can taste the smoke. Here, take the other half. I want to hear you laugh again.'),
				answer('I’d pay in coin if that’s all right.', 0, 'Keep your purse. First taste is free. Duck!'),
			],
		},
		{
			title: 'A private reflection',
			scene: 'Nyx bends over the mirror lake. In the water a dozen faces take the place of hers, one after another.',
			line: 'I keep so many memories for people that even the water gets confused. Quick, tell me something you’ve noticed about me.',
			choices: [
				answer('You tuck your hair back before you tell a joke.', 2, 'I do no such thing. I just… oh. There goes my hand. You have been watching me rather closely.'),
				answer('There’s a leaf stuck to your cheek.', 0, 'It grows there, actually. In spring I get a little white flower.'),
				answer('Your eyes look almost violet in this light.', 1, 'They change with the season. Wait till the first frost.'),
			],
		},
		{
			title: 'A small catastrophe',
			scene: 'The drake sneezes sparks over your supper. Nyx fishes a pair of blackened apples out of the ashes.',
			line: 'In three hundred years I’ve kept twenty-seven perfect banquets. All of them a dreadful bore. What shall we call this one?',
			choices: [
				answer('Dinner for two, well done.', 1, 'With a little charcoal on the side. Here, I saved you the bit that still tastes of apple.'),
				answer('A waste of good apples.', 0, 'Waste? The drake thinks they’re delicious. Mind your fingers.'),
				answer('The night I got to kiss the cook. May I?', 2, 'On the cheek, just here. Gently. Good heavens. Now I’ve gone and grown a flower out of season.'),
			],
		},
		{
			title: 'The last pear',
			scene: 'Beneath the chapel arch, Nyx takes a wrinkled pear from a silk pouch. Her hand closes around it.',
			line: 'My mother’s last summer. If I eat it I’ll hear her sing once more. Then it’s gone. I’ve been carrying it for eighty years.',
			choices: [
				answer('Keep it for another summer.', 0, 'There’s always another summer. That’s what makes it so hard.'),
				answer('I wish I could have heard her sing.', 1, 'You’d have liked her. She could make a drinking song sound fit for a cathedral.'),
				answer('Whatever you decide, I’ll sit here with you.', 2, 'Then let’s sit a while. Give me your hand. When I’ve heard it all the way through, I’ll teach it to you.'),
			],
		},
		{
			title: 'An honest answer',
			scene: 'In the shelter of a broken stair, Nyx leans her silver head against your shoulder.',
			line: 'I used to envy the lovers in those wedding memories. Even the sad ones. Tell me something you’d be afraid to put in a pear.',
			choices: [
				answer('Sometimes I hope the road home is a long one.', 2, 'Oh. I’ve been walking half my usual pace since the lake. I thought you’d surely noticed by now.'),
				answer('I’m afraid I’ll forget the people I’ve lost.', 1, 'Some days you will. Then you’ll catch yourself stirring your tea just the way they did.'),
				answer('A ranger has to keep a few secrets.', 0, 'Fair enough. I have a locked gate or two myself.'),
			],
		},
		{
			title: 'Wild fruit',
			scene: 'The bell splits open. A blackbird sings above you. A small gold pear ripens in Nyx’s palm.',
			line: 'Well, that’s new. A memory of my very own. I wonder what part of this morning I’ll find inside.',
			choices: [
				answer('The moment the bell broke, surely.', 0, 'I hope it left out the part where we both got a mouthful of bark.'),
				answer('Shall we find out together?', 2, 'Half each, then. Oh, Rowan. It’s the way you looked at me just now, when you thought I was watching the bird.'),
				answer('I’d wager it’s the blackbird’s first song.', 1, 'Listen to him. He’s trying out every note he owns. I think I’ll learn that one.'),
			],
		},
	],
	keepsakes: [
		'I threw that snowball. I’d only had hands for a week and I was wild to find out what they could do.',
		'I went back for one last look in the water. There I was, all by myself, grinning like a fool.',
		'Two pips survived the fire. I’ve planted them by the path. In seven years we can come back and see if the apples taste of smoke.',
		'Mother used to leave a gap in the last verse for me to sing my name. Some days I made up a new one. Nyx was her favourite.',
		'Here’s a secret for a rainy day. Knock twice on the orchard gate and ask for summer. I keep a whole July in the cellar.',
		'The gold pear left a little gold stain on my thumb. I’ve pressed it here for you. My very first harvest, Rowan.',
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
			title: 'A poor disguise',
			scene: 'Aurel pulls his crown out of a bramble. The fox has already made off with one of the sapphires.',
			line: 'I got all the way through the gate before anyone bowed. Be honest, Mira. What gave me away?',
			choices: [
				answer('Your face is on every coin I own, Your Highness.', 0, 'Ah. That would explain the trouble I had tipping the ferryman.'),
				answer('The wings are a little conspicuous.', 1, 'I tried tucking them in once. Cost me a fine jacket and most of my dignity.'),
				answer('You thanked a hedge for letting you pass.', 2, 'And I nearly knighted it. Aurel, please. If you’ll keep my secret, I’ll let you invent my occupation.'),
			],
		},
		{
			title: 'The royal wave',
			scene: 'Aurel strips off his boots and wades into the shallows. A swan matches his stately stride, step for step.',
			line: 'Beautiful posture. Excellent manners. I think we’ve found someone to take my place at the summer council.',
			choices: [
				answer('I’ll teach her which fork to use.', 2, 'Excellent. I’ll teach her to nod gravely when the treasurer speaks. That frees up my whole summer. How’s yours looking?'),
				answer('She does have your nose.', 1, 'Mira! Well, perhaps a little in profile. Don’t you dare tell my sisters.'),
				answer('Your people need you there.', 0, 'I know. They’ve been telling me so since I was tall enough to see over the table.'),
			],
		},
		{
			title: 'Sugar on his sleeve',
			scene: 'Aurel unfolds a parcel of crooked apricot buns. A little flour still clings to the gold hairs on his wrist.',
			line: 'My first batch without the palace cook. There’s a law against lying to a prince, by the way.',
			choices: [
				answer('A feast worthy of the throne.', 0, 'A flawless court answer. You haven’t even taken a bite.'),
				answer('Burnt outside, heaven inside. Give me another.', 2, 'You’ve no idea how good that sounds. Here, take the one with all the sugar. I was hoping you’d ask for it.'),
				answer('I like the apricot. A little less fire next time?', 1, 'Less fire. I’ll have a word with our scaly friend. I suspect she took ‘golden brown’ as a challenge.'),
			],
		},
		{
			title: 'A family likeness',
			scene: 'The phantom king turns to kiss his bride. For one sharp instant you think you see Aurel at the altar.',
			line: 'My grandfather. They say I have his smile. I used to think that was the loveliest thing anyone could say to me.',
			choices: [
				answer('He loved her. I can see that much.', 1, 'He did. All the songs end just here. I’m beginning to be afraid of what comes next.'),
				answer('You’ll have to tell the council what we saw.', 0, 'Yes. And for once I suspect they’ll all be listening.'),
				answer('Yours goes crooked when you’re up to something.', 2, 'Like this? You know, I’ve sat for eleven portraits. Nobody’s ever caught that. I wish I could see myself the way you do.'),
			],
		},
		{
			title: 'The price of a promise',
			scene: 'Aurel kneels before the queen’s grave and lays down his crown. He stays there long after the light has gone.',
			line: 'I could swear right here that I’d never do what he did. But my grandfather meant every word he said, too.',
			choices: [
				answer('Promise me one small thing you can do tomorrow.', 2, 'Breakfast. Hot bread and apricots, wherever we wake up. You have my word, Mira. You can hold me to it.'),
				answer('Let the court write a law against it.', 0, 'They will, if I ask. I wonder who’d be brave enough to enforce it.'),
				answer('I’d trust you with my voice.', 1, 'Thank you. I’d miss it terribly, you know. Especially when you’re making fun of me.'),
			],
		},
		{
			title: 'An invitation',
			scene: 'The bell bursts into a thousand trills. Under the oak, Aurel breaks open a steaming apricot bun.',
			line: 'I’ll have to go back today. There’s a kingdom to wake up. But I get to choose who walks in beside me.',
			choices: [
				answer('I could stay for breakfast at the palace.', 1, 'The kitchen door is round the back. Best view of the sunrise in the whole place.'),
				answer('At your side, Aurel. Muddy boots and all.', 2, 'Especially the boots. Let them see just how far we walked to bring that song home. Here, take my arm.'),
				answer('Take the fox. He’s earned a royal welcome.', 0, 'So he has. And I know a jeweller who’d like a quiet word with him.'),
			],
		},
	],
	keepsakes: [
		'I saw him take the sapphire. He bowed so beautifully afterwards that I bowed back. By the time I looked up he was gone.',
		'My sisters and I used to race paper boats in the palace fountain. Fold along these creases and you’ll have the reigning champion.',
		'The cook says to knead the dough till it feels like the lobe of your ear. That explains the flour on my face. Most of it.',
		'The songs leave out the bit where my grandmother stepped on his foot. I saw her wink, Mira. I think she did it on purpose.',
		'I found my sapphire on her grave, tucked into the stone rose above her heart. I think we’ll leave that place in the crown empty.',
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
			scene: 'Torren opens a huge fist. There on his palm is the little bone whistle you lost on your first patrol.',
			line: 'Mira of the south watch. Six years and four months I’ve had this. Would you play me something before you put it away?',
			choices: [
				answer('A travelling tune. Tap the beat on my knee.', 2, 'Like this? It’s been a while. Slower, please. I want to remember it once you’ve gone.'),
				answer('A few bars of the ranger’s march.', 1, 'I know that one. On a clear day I can hear your company coming from three hills off.'),
				answer('Best save my breath for the climb.', 0, 'Aye. There’s a steep bit coming. Mind the loose stone on the left.'),
			],
		},
		{
			title: 'The sound of the sea',
			scene: 'You wash the dust from your feet. Torren takes the shell from his pocket and holds it to one ear.',
			line: 'I’ve never seen the sea. They tell me you can hear it in here. All I get is the sound of my own blood.',
			choices: [
				answer('Try holding it a little farther away.', 0, 'Ah. Now I can hear my blood and a very large swan having a bath.'),
				answer('It sounds like breathing. Here, close your eyes.', 2, 'In… and out. A whole world breathing beside you. Stay there a moment, Mira. I think I can hear it now.'),
				answer('I could bring you a shell from the coast.', 1, 'I’d like that. A blue one, if there are blue ones. I’ve only ever seen this one.'),
			],
		},
		{
			title: 'A dangerous tangle',
			scene: 'The little dragon curls up between Torren’s antlers. One claw has caught in a lock of his black hair.',
			line: 'If I move, she wakes. If she wakes, she sneezes. I’m fond of my eyebrows, Mira.',
			choices: [
				answer('I can snip that lock with my knife.', 1, 'Go on, then. Keep it if you like. I’m told that’s quite the fashion in the south.'),
				answer('Hold still. I’ll fetch a bucket of water.', 0, 'For me or the drake? Come back, ranger. That’s a serious question.'),
				answer('Put your head in my lap. I’ll work it loose.', 2, 'Your fingers are cool. That feels… If I should fall asleep too, could you let me have a few minutes?'),
			],
		},
		{
			title: 'A hundred lost things',
			scene: 'Torren draws a waterlogged ledger from a niche in the chapel. A hundred entries bear the date of the wedding. Each reads “One note”.',
			line: 'I swore to stay in Thornveil till I’d given back everything in this book. Those are the only lines I’ve never crossed out.',
			choices: [
				answer('You must be a very patient man.', 1, 'Some days. Other days I stand at the edge of the wood and throw stones as far as I can.'),
				answer('Where would you go if we finished it tonight?', 2, 'Downriver, all the way to salt water. I’ve packed for that journey every spring. There’s room in the boat for two.'),
				answer('We’d better get back to work.', 0, 'Aye. I’ve dried the next few pages. Let’s hope we won’t need them.'),
			],
		},
		{
			title: 'What the warden lost',
			scene: 'Above the thorns, Torren turns out the pockets of his coat. One bears a neat patch of blue sailcloth.',
			line: 'I’ve spent a century planning to leave. Now I’m afraid I’ll get to the edge of the wood and find I’ve forgotten how.',
			choices: [
				answer('Just take the first step. I’ll take the next.', 2, 'And then it’s my turn again. I can manage that. Would it be all right if we held hands for the first mile?'),
				answer('There’s honour in staying at your post.', 0, 'Aye. I know a good deal about staying.'),
				answer('I felt that way on my first patrol.', 1, 'You? I’ve seen you walk into a den of wolves to get a boot back. That helps more than you know.'),
			],
		},
		{
			title: 'The last entry',
			scene: 'The bell breaks. A hundred birds sing out. Torren strikes the last line from his book and turns to a blank page.',
			line: 'I’ve got a boat, a very old map and exactly two apples. What else does a man need for a voyage?',
			choices: [
				answer('More apples. It’s a long trip.', 0, 'A practical woman. I’ll call at the orchard on my way down.'),
				answer('A good sail. I’ll help you rig one.', 1, 'There’s a roll of blue cloth in the boathouse. Come on. I’ll race you down the hill.'),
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
