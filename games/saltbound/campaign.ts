import type { Building, Enemy, Mission, Spawn, Stage } from './types';

export const crew = ['Capt. Edda Moss', 'Pip Solis', 'Aya Ren', 'Marshal Venn'];
export type Sky = 'amber' | 'storm' | 'night' | 'haze' | 'dawn';
export type Planet = 'brine' | 'cinder' | 'rime' | 'verdant' | 'umbra';
export interface Contract extends Mission {
	planet?: Planet;
	title: string;
	location: string;
	sky: Sky;
	brief: string;
	voice: number;
	result: string;
	seed: number;
}

export interface Decision {
	question: string;
	options: [string, string];
	details: [string, string];
}
export const choices = new Map<number, Decision>([
	[2, {
		question: 'One working tow cable. The clinic is taking water. The crane ship has the only working heavy gantry. Which do we tow?',
		options: ['Tow the clinic', 'Save the crane ship'],
		details: ['The medics live. Defend their generator.', 'A new heavy frame now. Demolish the blockade.'],
	}],
	[5, {
		question: 'Venn left his tide charts on the wire. The streets he means to drown are marked in red pencil. Who gets the charts?',
		options: ['Tell the streets', 'Sell to the fleet'],
		details: ['Keep a pirate transmitter on air.', 'Earn 5 scrap. Destroy the listening post.'],
	}],
	[8, {
		question: 'The flood needs somewhere to go. We can sink the dry docks and our ship with them. Or send it through the old quarter. The sirens still work. Mostly.',
		options: ['Scuttle the docks', 'Flood the quarter'],
		details: ['Save the houses. Fight through the shipyard.', 'Preserve the fleet. Secure the sluice controls.'],
	}],
]);

export const wave = function(...units: [Enemy, number, number, number?][]): Spawn[] {
	return units.map(function([kind, x, z, delay = 0]) { return { kind, x, z, delay }; });
};
export const objective = function(kind: Stage['kind'], label: string, x: number, z: number, radio: string, units: Spawn[] = [], duration = 0): Stage {
	return { kind, label, x, z, radio, wave: units, ...(duration ? { duration } : {}) };
};
export const exit = function(x: number, z: number, radio: string, units: Spawn[] = []) {
	return objective('extract', 'Reach extraction', x, z, radio, units);
};
export type Operation = [string, string, Sky, number, string, string, Stage[]];
const story = function([clinic = true, radio = true, docks = true]: readonly boolean[]): Operation[] {
	return [
		['Low water', 'Saint Elmo Reach', 'amber', 0,
			'Every winter we walk the salt bed, pulling wrecks for scrap. Today we found a little girl on a roof. The Authority just opened the gates, Bell. Clear a path for my boat.',
			'Nine people aboard. The girl drew a map on my chart table. Six more roofs, all along the cable to Lock Nine.', [
				objective('clear', 'Break the patrol', 0, 135, 'Moss   /   Bell, bring both arms to bear. Use the shoulder rack when you have a clear shot.', wave(['tank',0,139],['light',32,92],['turret',-56,60])),
				objective('scan', 'Scan the distress beacon', 0, 5, 'Moss   /   Got a pulse on the salvage band. Walk into the gold ring and stay there.'),
				exit(42,-125,'Moss   /   I count nine survivors. Make for the pickup light.'),
			]],
		['A voice on copper', 'Kite relay', 'haze', 1,
			'A pilot keeps calling us on an old phone line. Says she cut the wire behind her so nobody could trace it. Funny thing is, I can hear engines on the line.',
			'Aya Ren climbed out wearing Authority colors and carrying a coil of copper. She knows the locks. She wants the second seat.', [
				objective('destroy','Destroy the jammer',-35,48,'Pip   /   See that aerial? Tear it out by the roots.',wave(['drone',-42,115],['tank',40,145],['turret',-82,28])),
				objective('hold','Hold the landing pad',-65,-65,'Ren   /   I’m under that landing pad. Stay close. They’ll think you’re my ride.',wave(['light',-155,-110],['tank',70,-130,4],['drone',-45,-230,9]),18),
				exit(95,-185,'Ren   /   Wait. You really are my ride?'),
			]],
		clinic ? ['House calls', 'Pilgrim flats', 'storm', 2,
			'The clinic has flat batteries and twenty-six patients. Our rigs can spin the chargers. Keep their generator standing and I’ll take your flank.',
			'Twenty-six beds light up in sequence. For the first time since the breach the surgeon takes both hands off the pump.', [
				objective('scan','Connect to the clinic',0,90,'Ren   /   I’m on your wing. Give the order and I’ll hunt them down.',wave(['tank',20,42],['light',75,65])),
				objective('defend','Protect the generator',-28,64,'Ren   /   Feed it power. I’ll watch the western road.',wave(['medium',-190,20],['tank',95,5,4],['light',18,-162,13],['drone',165,100,19]),36),
				exit(-90,-150,'Moss   /   All beds green. We owe you a round.'),
			]] : ['A longer lever', 'Pilgrim yards', 'storm', 1,
			'The gantry pulled a siege rig out of a ship’s belly. The clinic went dark while I was welding the last plate. Make it count.',
			'The crane comes down in one piece. There is no room on the deck to paint the names of everyone we left.', [
				objective('destroy','Cripple the dock guns',78,60,'Pip   /   This one’s for the clinic.',wave(['tank',15,120],['turret',82,94],['medium',-50,54])),
				objective('destroy','Cut the anchor winch',-162,-148,'Ren   /   Wing ready. Give me a target.',wave(['medium',-108,-44],['tank',-171,-70],['drone',-202,-186])),
				exit(5,-225,'Pip   /   Towline free. Get aboard.'),
			]],
		['Names in iron', 'Salt museum', 'night', 2,
			'I used to paint names on Authority rigs. I know every one in this squadron. Give me a moment before we go in.',
			'Under the paint, every hull has the same stamp. EMERGENCY SERVICE. Venn is using the rescue fleet as his private army.', [
				objective('clear','Stop the search party',0,70,'Ren   /   The one on the left is called Darling.',wave(['medium',-46,75],['light',35,121],['drone',10,25],['drone',95,0,5])),
				objective('scan','Read the hull stamp',-100,-85,'Ren   /   Light up that serial plate. I want to see who signed for it.',wave(['tank',-60,-163],['heavy',-215,-124])),
				exit(120,-198,'Ren   /   That’s his signature. I’d know it blind.',wave(['light',125,-233])),
			]],
		['Soundings', 'The white channel', 'dawn', 0,
			'Every hour the water climbs another stair in the bell tower. Venn says it’s a natural tide. Get me a reading from both sides of his wall.',
			'The sea outside is calm. Inside the wall a pump the size of a cathedral runs backwards. Pip finds the plans on its service line.', [
				objective('scan','Read the inner gauge',103,69,'Moss   /   The harbor gauge is dead ahead, east of the road.',wave(['heavy',-12,34],['tank',62,120],['turret',140,37])),
				objective('scan','Read the outer gauge',-145,-72,'Pip   /   That can’t be right. Cross the channel.',wave(['light',-63,-66],['drone',-192,55],['medium',-251,-88])),
				objective('destroy','Disable the intake',-20,-235,'Pip   /   He’s pumping it in! Cut the feed!',wave(['turret',-66,-210],['tank',-152,-242])),
				exit(93,-248,'Pip   /   Got his charts. And a list of addresses.'),
			]],
		radio ? ['Open frequency', 'Radio Mercy', 'amber', 0,
			'For thirty years the woman at Radio Mercy read out the price of fish at noon. Today she’s going to read every street on that chart. Buy her some time.',
			'She keeps reading until her voice gives out. A child takes over. All across the quarter, people start carrying furniture upstairs.', [
				objective('clear','Take the station',0,65,'Moss   /   Radio Mercy is on the other side of this patrol.',wave(['tank',25,130],['tank',-20,108],['medium',-13,60])),
				objective('defend','Keep Mercy on air',15,-8,'Mercy   /   Abbot Street, Anchor Lane, Apple Yard…',wave(['light',-220,-42],['light',166,-50,3],['drone',90,-175,10],['medium',-10,-231,16],['tank',-212,100,25]),44),
				exit(-120,-212,'Mercy   /   …West Road, Widow’s Walk. That’s all of us.'),
			]] : ['Silent running', 'Customs pier', 'amber', 2,
			'The fleet paid for an empty channel. They’re towing their mansions out to sea. All we have to do is blind the coast watch.',
			'Somebody on shore found a hand bell. We hear it through the hull long after the fleet has gone.', [
				objective('destroy','Blind the coast watch',-120,4,'Ren   /   They paid us well. They could have taken passengers.',wave(['medium',-40,130],['heavy',-172,20],['tank',-42,0])),
				objective('clear','Silence the garrison',115,-126,'Ren   /   We’ve been made. Here comes the watch.',wave(['medium',81,-121],['medium',152,-144],['drone',25,-183],['light',140,-24,8])),
				exit(210,-30,'Ren   /   Leave the lights off.'),
			]],
		['A debt of salt', 'Foundry six', 'haze', 3,
			'You know the arithmetic, Bell. One low district under water buys us a deep harbor. A deep harbor brings the grain ships back. How long since you had bread?',
			'Venn was telling the truth about the grain. We find the last sacks behind the foundry guns. Moss starts handing them out by the cup.', [
				objective('destroy','Breach the foundry',-50,52,'Venn   /   Your mother did the same work. Did she tell you?',wave(['heavy',-33,115],['turret',-100,62],['turret',10,66],['light',55,141])),
				objective('hold','Overload the furnace',108,-150,'Moss   /   He tried that line on me too. Stay on the coupling.',wave(['medium',135,-54],['drone',-16,-140],['heavy',183,-265,6],['light',-97,-240,12]),29),
				exit(-155,-222,'Pip   /   There’s food in there. Actual food.',wave(['tank',-165,-208],['tank',-135,-243])),
			]],
		['The bell diver', 'Nine fathoms', 'storm', 1,
			'Your mother built an overflow into Lock Nine. The blueprints are in the bell tower. You’re tall enough to reach the window now.',
			'There it is in her handwriting. TWO SPILLWAYS. ONE USE ONLY. The old quarter on one side. Our docks on the other.', [
				objective('clear','Clear the belfry road',0,33,'Pip   /   She wrote your name inside the maintenance hatch.',wave(['light',-20,132],['heavy',56,64],['medium',-89,54],['drone',-122,6,7])),
				objective('scan','Recover the blueprints',0,-120,'Pip   /   Hold still while I get this window open.',wave(['turret',-48,-162],['turret',48,-162])),
				objective('clear','Survive the ambush',0,-120,'Ren   /   Behind us! Venn sent his divers.',wave(['heavy',-176,52],['medium',120,96],['light',-131,-223],['drone',20,-305])),
				exit(-217,-170,'Moss   /   Two spillways. I need you on deck.'),
			]],
		docks ? ['Last launch', 'Home berth', 'night', 1,
			'I was born on this deck. I spent last night unscrewing my bunk. Turns out all I wanted was the little brass number on the door.',
			'Our ship goes down with every light on. For a minute we can see our cabins through the water. Then there’s just the number in Pip’s hand.', [
				objective('destroy','Break the first caisson',-113,86,'Pip   /   I’m clear. Do it.',wave(['heavy',-102,42],['medium',-15,115],['tank',-169,81])),
				objective('destroy','Split the dry dock',123,-90,'Moss   /   The old girl can take it. Hit her again.',wave(['heavy',65,-79],['heavy',171,-106],['turret',120,-146],['drone',32,-190])),
				exit(15,-265,'Pip   /   Goodbye, home.',wave(['medium',-20,-246],['drone',86,-220])),
			]] : ['The high road', 'Old quarter', 'night', 0,
			'You’ve heard those sirens every Sunday at twelve. Today is Thursday. I hope the people on the low streets know what that means.',
			radio ? 'Mercy had their attention. The boats get out just ahead of the surge.' : 'We see the church roof go under. I won’t ask you to count the lights still on.', [
				objective('hold','Run the sirens',-95,60,'Moss   /   Give them every second you can.',wave(['medium',-48,110],['light',-140,94],['heavy',-125,-117,10],['tank',82,-50,17]),34),
				objective('destroy','Release the sluice',113,-135,'Ren   /   I can see boats now. They’re trying.',wave(['heavy',137,-195],['medium',65,-93],['medium',165,-70],['drone',12,-140])),
				exit(-43,-268,'Moss   /   Leave the sirens running.'),
			]],
		['A sea of our own', 'Lock Nine', 'dawn', 3,
			'Do you remember the ship in the schoolyard, Bell? We put it there so you children would know what a ship looked like. I wanted you to see one sail.',
			'The lock is quiet. For once the tide comes in by itself.', [
				objective('destroy','Cut the override',0,35,'Venn   /   Let go of that trigger. Let me finish the harbor.',wave(['medium',-46,112],['medium',55,103],['turret',-48,34],['turret',48,34])),
				objective('clear','Defeat Marshal Venn',0,-150,'Ren   /   He’s in the flood engine. Take out its arms!',wave(['boss',0,-173],['drone',-66,-110],['drone',66,-110],['light',176,-195,20])),
				objective('hold','Reverse the pumps',0,-225,'Pip   /   All that weight in your feet. Stand on the brake.',[],8),
				exit(0,-315,'Moss   /   Pilot, this is a free port. Come in when you’re ready.'),
			]],
	];
};

export const rng = function(seed: number) {
	let value = seed;
	return function() {
		value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
		return value / 4294967296;
	};
};
export const buildSite = function(op: Operation, seed: number): Contract {
	const [title, location, sky, voice, brief, result, stages] = op;
	const random = rng(seed + 57);
	const start = { x: 0, z: 238, yaw: 0 };
	const keepClear = [start, ...stages, ...stages.flatMap(s => s.wave)];
	const buildings: Building[] = [];
	for (let i = 0; i < 105; i++) {
		const x = (Math.floor(random() * 14) - 6.5) * 51;
		const z = (Math.floor(random() * 14) - 6.5) * 51;
		const w = 15 + Math.floor(random()*16);
		const d = 15 + Math.floor(random()*16);
		const h = Math.floor(7 + random() * 22);
		// Keep a wide central shipping lane and clear the drop, spawn and capture zones.
		if (Math.abs(x) < 40 || buildings.some(b => b.x === x && b.z === z) ||
			keepClear.some(p => Math.abs(x-p.x) < w/2+19 && Math.abs(z-p.z) < d/2+19)) continue;
		buildings.push({ x,z,w,d,h });
	}
	return { title, location, sky, brief, result, voice, stages, seed, buildings, start, size: 380 };
};

export const chapterCount = 10;
export const chapter = function(index: number, decisions: readonly boolean[] = []): Contract {
	const op = story(decisions)[index];
	if (!op) throw new Error('No such chapter');
	return buildSite(op, index * 107 + 1);
};

export const epilogue = function([clinic, radio, docks]: readonly boolean[]) {
	return [
		'One year later, a grain ship makes the crossing. A dozen little salvage rigs walk beside her, dredging a channel one footstep at a time.',
		clinic ? 'The surgeon opens a school on the clinic boat. On the first day twenty-six students turn up in their best coats.' : 'Pip cuts the crane into twenty-six pieces. One headstone for each bed on the boat we left behind.',
		radio ? 'At noon, Radio Mercy reads the price of fish again. At the very end she reads your name.' : 'Nobody ever hears from the fleet. On a clear day you can pick up their dance music on the wire.',
		docks ? 'On the docks below the water, oysters grow as big as your fist. Pip nails his brass number to the door of a new house on dry land.' : radio ? 'The quarter is a lake now. The families live aboard the fleet’s old tenders. They paint the street names along the hulls.' : 'Nobody rebuilds the quarter. Each Thursday at noon the sirens sound across the water. You keep your hand on the switch until the last note dies.',
		'The girl from the roof has a question. Can she drive? You lift her onto your knee and point to the throttle.',
	];
};

// Standalone dispatches remix districts, weather, objectives and opposition independently of the story.
export const dispatch = function(seed:number, leg:number) {
	const r=rng(seed+leg*4721);
	const pick=function<T>(items:readonly [T,...T[]]): T { return items[Math.floor(r()*items.length)] ?? items[0]; };
	const route:Sky=pick(['dawn','night','amber','storm','haze']);
	const stages:Stage[]=[];
	const group=function(x:number,z:number) {
		const pack:Spawn[]=[];
		for(let i=0;i<Math.min(6,3+Math.floor(leg/2));i++) {
			const kind:Enemy = i===0&&leg%4===3?'boss':pick(['light','medium','drone','tank',leg>=2?'heavy':'light']);
			const a=Math.PI*(2*i/5+r()*.23);
			pack.push({kind,x:x+Math.cos(a)*105,z:z-Math.sin(a)*86,delay:i>2?3*i:0});
		}
		return pack;
	};
	const side=pick([-1,1]);
	stages.push(objective('clear','Break the cordon',0,45,'Ren   /   You call the shots, Bell.',group(0,45)));
	const task=pick(['destroy','hold','scan','defend'] as const);
	const label={destroy:'Break the repeater',hold:'Raise the bridge',scan:'Locate the wreck',defend:'Keep the pumps online'};
	stages.push(objective(task,label[task],side*140,-100,'Moss   /   Second crew coming in on the far side.',group(side*140,-100)));
	stages.push(exit(-side*112,-260,'Pip   /   Taxi’s here. Run for it!',wave(['tank',-side*95,-290],['drone',-side*46,-220])));
	return buildSite([pick(['Night watch','Rust patrol','Free passage','Dead reckoning']),pick(['Pilgrim flats','Kite relay','Outer harbor','Red quay']),route,2,
		'Each crossing brings a fresh patrol. Survive a string of jobs in a fully upgraded rig. Hulls and ammunition reset at the dock. One defeat ends the run.',
		'Channel clear. Another patrol is already closing the gap.',stages],seed+leg);
};

export const drill = function() {
	const range=buildSite(['Sea trials','Bell yard','dawn',1,
		'No live return fire. Try every frame and weapon in the rig bay. Start by turning your torso toward the first marker, then align your legs and walk to it.',
		'Steering, weapons and recovery checked. You’re cleared for the flats.',[
			objective('scan','Park inside the ring',-52,136,'Pip   /   Aim at the gold diamond. Align your legs. Ease forward, then brake inside the ring.'),
			objective('clear','Destroy the targets',0,0,'Pip   /   Follow the arm sight. Hold for a seeker lock or put your rocket brackets on the target.',
				wave(['light',-31,65],['tank',16,36],['heavy',58,-40])),
			exit(95,-95,'Pip   /   Find the last marker on your radar. Drive into the ring and stop.'),
		]],31);
	return {...range, training:true};
};

// An open shipping lane keeps the crossing runs visible from the start line.
// Pilots can also close the gap to bring short-range fits into play.
export const rangeCourse = function (): Contract {
	const course = buildSite(['Crosscurrent', 'Tug trials', 'amber', 2,
		'Three runs against remote hulls. Start with a pair of skiffs, pick off the high tow, then dismantle the armored barge. Move closer for short-range weapons. Review each gun’s hits and damage after the run.',
		'Range clear. Try changing one arm or the shoulder rack and run it again.',
		[
			objective('clear', 'Catch the crossers', 0, 128, 'Ren   /   Watch the skiffs change direction. Lead the hull, then follow through.',
				wave(['tank', -60, 148], ['tank', 67, 98])),
			objective('clear', 'Clear the high tow', 0, 12, 'Ren   /   A seeker needs a steady sight. A rocket pod goes where your torso points.',
				wave(['drone', 68, 22], ['light', -52, -36])),
			objective('clear', 'Strip the barge', 0, -128, 'Pip   /   Test your cooling loop. Keep the beam on one section and watch the heat.',
				wave(['boss', 0, -128])),
		]], 317);
	return { ...course, training: true, crossing: true, buildings: course.buildings.filter((b) => Math.abs(b.x) > 150) };
};
