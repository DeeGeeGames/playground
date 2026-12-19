import { buildSite, exit, objective, rng, wave, type Contract, type Operation, type Planet } from './campaign';
import { deadline, ports, worlds, type Company, type Posting, type Work } from './company';
import { rights, terms } from './trade';
import type { Enemy, Stage } from './types';

const licenses = {
	brine: [
		'The first lamp',
		'Breakwater Point',
		'amber',
		0,
		'The storm took the lighthouse. Now someone’s selling safe passage by the minute. Lift the old lens and we can turn every distress beacon into a guide home.',
		'A trawler calls in. She can see the light forty miles out. Her crew offer a pier for your first station.',
		[
			objective(
				'clear',
				'Clear the lifeboat slip',
				0,
				105,
				'Moss   /   Keep the road to the water open.',
				wave(['tank', -26, 130], ['light', 41, 91], ['turret', -67, 28])
			),
			objective(
				'scan',
				'Locate the lens',
				-110,
				-12,
				'Moss   /   Look for the reflection just below the water.',
				wave(['drone', -183, -43], ['tank', -80, -125])
			),
			objective(
				'hold',
				'Light the tower',
				33,
				-152,
				'Pip   /   The lens weighs two tons. Brace your knees.',
				wave(['light', 154, -204], ['tank', -83, -243, 4]),
				14
			),
			exit(172, -220, 'Moss   /   First boat’s through. Come back up.'),
		],
	],
	cinder: [
		'The whistle code',
		'Caldera 12',
		'haze',
		1,
		'The union has a transmitter and a hundred miners trapped below it. The claim guards have orders to seal the shaft. Their foreman’s daughter is down there too.',
		'Five whistles. Then eighty seconds of silence before the lift breaks the surface. The foreman hands you his keys.',
		[
			objective(
				'destroy',
				'Cut the blast circuit',
				-45,
				75,
				'Pip   /   Tap your triggers. The hot air makes the coolant boil.',
				wave(['turret', 36, 55], ['tank', -10, 105], ['drone', 126, 38])
			),
			objective(
				'scan',
				'Find the lift cable',
				121,
				14,
				'Pip   /   That knocking is a spanner against the cable.',
				wave(['light', 105, -97], ['medium', 218, 5])
			),
			objective(
				'defend',
				'Guard the hoist',
				109,
				-43,
				'Moss   /   Don’t let them drop that lift.',
				wave(['tank', -40, -38], ['light', 69, -228, 6], ['drone', 226, -153, 11], ['tank', -104, 20, 17]),
				31
			),
			exit(-70, -180, 'Pip   /   Last one’s out! Clear the pit.'),
		],
	],
	rime: [
		'Blue glass',
		'Mirror Trench',
		'dawn',
		2,
		'The miners cut a radio mast out of the ice. It’s still broadcasting a passenger list from a century ago. A salvage firm wants to melt it down for the copper.',
		'You find three generations of one family on the tape. Their descendants want the mast standing, with your colors on it.',
		[
			objective(
				'scan',
				'Read the ice core',
				-95,
				69,
				'Ren   /   Listen. They’re calling roll.',
				wave(['light', -43, 116], ['tank', 104, 81], ['drone', -112, -40])
			),
			objective(
				'destroy',
				'Break the thaw rig',
				112,
				-30,
				'Ren   /   The second burner is through the crust. Cut the supply.',
				wave(['heavy', 69, -94], ['turret', 163, -78])
			),
			objective(
				'clear',
				'Drive off the cutters',
				0,
				-155,
				'Pip   /   Your sinks run cold here. Make the most of it.',
				wave(['medium', -130, -160], ['light', 36, -199], ['drone', -10, 94, 6])
			),
			exit(-152, -222, 'Ren   /   We’re taking the names home.'),
		],
	],
	verdant: [
		'A living wire',
		'The Canopy',
		'amber',
		1,
		'We sent one pulse down a root and every tree in the valley bloomed. The library wants a second opinion before the clearing crews reach the grove.',
		'From orbit you can see the flowers spell out your ship’s call sign. The library clears a berth for the new station.',
		[
			objective(
				'scan',
				'Sound the west root',
				-137,
				52,
				'Pip   /   Watch the scanner. The answer comes twice as fast here.',
				wave(['drone', -108, 83], ['tank', -135, -36])
			),
			objective(
				'scan',
				'Find the echo',
				99,
				-6,
				'Pip   /   The signal crossed the valley before we did.',
				wave(['medium', 87, 72], ['light', 199, -106], ['drone', 51, -168])
			),
			objective(
				'hold',
				'Splice the roots',
				20,
				-183,
				'Moss   /   They’re burning a path through the grove. Stay on that splice.',
				wave(['light', -129, -246], ['tank', 176, -80], ['medium', -76, -38, 9]),
				22
			),
			exit(196, -242, 'Pip   /   Can you smell that? Orange blossom.'),
		],
	],
	umbra: [
		'The silent choir',
		'Long Eclipse',
		'night',
		0,
		'For six months the Watch have been guiding ships in by tapping a crystal with a wrench. Someone heard the tapping and followed them home.',
		'The Watch answer your first transmission with a single perfect chord. They’re keeping the wrench, just in case.',
		[
			objective(
				'clear',
				'Clear the listening post',
				0,
				78,
				'Moss   /   Magnetic interference. Hold your lock a little longer.',
				wave(['light', -62, 130], ['turret', 100, 21], ['medium', 16, 48])
			),
			objective(
				'hold',
				'Tune the crystal',
				-88,
				-95,
				'Moss   /   Follow the low note. That’s the one that carries.',
				wave(['drone', -132, -210], ['tank', 4, -172], ['heavy', -217, -83, 6]),
				19
			),
			objective(
				'destroy',
				'Silence the decoy',
				151,
				-119,
				'Ren   /   That false signal is drawing ships into the rocks!',
				wave(['turret', 157, -194], ['light', 40, -73], ['drone', 260, -90])
			),
			exit(0, -260, 'Moss   /   All the little lights are turning back.'),
		],
	],
} satisfies Record<Planet, Operation>;

const finale: Operation = [
	'The lantern line',
	'North Pier',
	'storm',
	0,
	'The first ship to call all five stations is carrying sleeping children. A toll fleet has chained the harbor shut. You built this line, Bell. Bring her through.',
	'Five ports answer in order. On the deck below, a child opens her eyes to the lights of a world she has never seen.',
	[
		objective(
			'destroy',
			'Break the harbor chain',
			0,
			74,
			'Moss   /   Cinder has the first signal. Rime, take it from here.',
			wave(['medium', -52, 108], ['turret', 53, 53], ['turret', -61, -12], ['drone', 15, -31, 4])
		),
		objective(
			'scan',
			'Connect the line',
			-110,
			-40,
			'Pip   /   Verdant hears us. One more link to go.',
			wave(['heavy', -136, -132], ['light', -239, 41])
		),
		objective(
			'clear',
			'Sink the toll flagship',
			0,
			-113,
			'Ren   /   They rebuilt a flood engine. Break an arm to stop the rockets.',
			wave(['boss', 32, -170], ['light', 144, -24], ['drone', -65, -235, 5], ['tank', 38, 82, 16])
		),
		objective(
			'defend',
			'Guide the sleeper ship',
			0,
			-189,
			'Moss   /   Umbra signals clear. Keep the light burning until she docks.',
			wave(['medium', -130, -114], ['light', 74, -303, 4], ['tank', -106, -268, 12], ['drone', 170, -159, 17]),
			29
		),
		exit(0, -316, 'Moss   /   A straight line from the darkest place in the system to home.'),
	],
];

const distress = {
	brine: [
		'All hands',
		'Pilgrim Sound',
		'The rescue tugs are trapped inside a floating minefield. Tear out the two control pylons, then hold the channel while they pass.',
		'Every tug in the sound paints a gold stripe on its bow. Your crew brings a tin of the same paint aboard.',
	],
	cinder: [
		'Ash fall',
		'The Smelter',
		'The last evacuation lift has lost power. Its battery sits under the old smelter. Cross the slag and feed the lift from your own core.',
		'A hundred miners step out into daylight. The last one hands you a black helmet still glowing orange at the edges.',
	],
	rime: [
		'Under the ice',
		'Shear Point',
		'A research train has vanished under the shelf. Find its heat trace before the salvage cutters get there. They have brought a siege engine.',
		'The train surfaces in a fountain of blue ice. A hundred years of samples are safe, along with the four people who collected them.',
	],
	verdant: [
		'Firebreak',
		'Root Valley',
		'The clearing crews are back with incendiaries. Disable the igniter and buy the library time to move the last seeds into cold storage.',
		'A librarian slips a tiny envelope into the pocket of your flight suit. Inside are the seeds of a forest.',
	],
	umbra: [
		'Without a star',
		'The Far Array',
		'A deep-space lifeboat is falling toward the giant. Rebuild the guidance signal under fire. The toll fleet has a siege engine waiting for us.',
		'The lifeboat rounds the giant with its running lights on. Nine tiny silhouettes wave from the observation bubble.',
	],
} as const;
const mayday = function (planet: Planet, level: number): Operation {
	const [title, location, brief, result] = distress[planet];
	const sign = level % 2 ? -1 : 1;
	const core = planet === 'rime' || planet === 'umbra';
	const shield = planet === 'verdant' || planet === 'cinder';
	const opening = wave(['medium', -44, 126], ['tank', 56, 127], ['heavy', -112, 66], ['turret', 134, 27]);
	const reserves = wave(['medium', -162, -58], ['light', 155, -22, 4], ['drone', 21, -173, 8]);
	if (level > 0) opening.push({ kind: 'heavy', x: 32, z: -36, delay: 8 });
	const stages = [
		objective('clear', 'Open the approach', 0, 92, 'Moss   /   All other crews stand down. We have the call.', opening),
		objective(
			core ? 'scan' : 'destroy',
			core ? 'Trace the signal' : shield ? 'Break the cutoff' : 'Cut the first pylon',
			-110 * sign,
			-33,
			'Pip   /   First junction ahead. Watch the crossfire.',
			reserves
		),
	];
	if (planet === 'brine')
		stages.push(
			objective(
				'destroy',
				'Cut the second pylon',
				143,
				-73,
				'Moss   /   One more. They can see us from the deck.',
				wave(['heavy', 174, -140], ['tank', 44, -84])
			)
		);
	const guard = wave([core ? 'boss' : 'heavy', 26, -206], ['drone', -101, -178, 6], ['medium', 208, -65, 10], ['light', -165, 46, 15]);
	if (level > 1) guard.push({ kind: 'medium', x: 187, z: -241, delay: 18 });
	if (core) stages.push(objective('clear', 'Kill the siege engine', 0, -140, 'Ren   /   Cut its missile feed. Hit the arms!', guard));
	stages.push(
		objective(
			shield ? 'defend' : 'hold',
			shield ? 'Protect the generator' : 'Hold the guidance beam',
			76 * sign,
			-125,
			'Moss   /   Keep the power steady. We get one chance.',
			core ? wave(['light', 112, -250], ['drone', -65, -87, 6]) : guard,
			core ? 15 : 32
		)
	);
	stages.push(
		exit(-100 * sign, -276, 'Moss   /   Everyone accounted for. Get clear!', wave(['medium', -121 * sign, -228], ['drone', -43, -191]))
	);
	return [title, location, ports[planet].sky, 0, brief, result, stages];
};

const districts = {
	brine: ['Bell Wharf', 'The Piers', 'Signal Bay'],
	cinder: ['Furnace Row', 'Ash Ferry', 'Tin Hollow'],
	rime: ['Cold Store', 'The Shelf', 'Mirror Lake'],
	verdant: ['Orchard Three', 'Spring Well', 'Stone Garden'],
	umbra: ['The Far Side', 'Quiet Sea', 'Echo Rift'],
} as const;
const rotation = function (planet: Planet, strike: boolean, seed: number): Operation {
	const random = rng(seed);
	const pick = function <T>(a: T, b: T, c: T) {
		return random() < 1 / 3 ? a : random() < 0.5 ? b : c;
	};
	const [a, b, c] = districts[planet];
	const location = pick(a, b, c) ?? ports[planet].port;
	const side = random() < 0.5 ? -1 : 1;
	const forward = 85 + Math.floor(random() * 58);
	const patrol = function (x: number, z: number) {
		const lead = strike ? pick<Enemy>('heavy', 'medium', 'heavy') : pick<Enemy>('light', 'drone', 'tank');
		return wave(
			[lead, x + side * 48, z - 81],
			[pick<Enemy>('tank', 'light', 'drone'), x - side * 80, z - 65],
			...(strike ? waveSupport(x, z, side) : [])
		);
	};
	const local = pick(0, 1, 2);
	const sky = ports[planet].sky;
	const end = exit(
		side * forward,
		-259,
		'Moss   /   Our boat is coming in. Make for the beacon.',
		strike ? wave(['tank', 0, -246], ['drone', side * 116, -180]) : []
	);
	const stage = function (kind: Stage['kind'], label: string, x: number, z: number, line: string, duration = 0) {
		return objective(kind, label, x, z, 'Moss   /   ' + line, patrol(x, z), duration);
	};
	if (!strike) {
		const job = local === 0 ? 'Cold trail' : local === 1 ? 'Pickup run' : 'Open road';
		const task =
			local === 0
				? 'The search team missed a check-in. Bring back the black box.'
				: local === 1
					? 'A cargo pilot is walking home in a pressure suit. Keep her warm until we arrive.'
					: 'An ambulance convoy has stopped at an illegal roadblock. Make a path and flag the safe turn.';
		return [
			job,
			location,
			sky,
			0,
			task,
			'The dispatch desk rings a little brass bell for every crew that makes it home. You hear it over the radio.',
			[
				local === 2
					? stage('clear', 'Remove the roadblock', 0, 84, 'Break the cordon.')
					: stage('scan', 'Trace the signal', side * forward, 55, 'Find the source of that emergency pulse.'),
				local === 1
					? stage('hold', 'Shelter the pilot', -side * forward, -96, 'Stay close. We’re lowering a cable.', 16)
					: stage(
							'scan',
							local === 0 ? 'Salvage the recorder' : 'Mark the safe road',
							-side * forward,
							-96,
							'Hold position for a clean reading.'
						),
				end,
			],
		];
	}
	return [
		local === 0 ? 'Dead air' : local === 1 ? 'Last toll' : 'In the breach',
		location,
		sky,
		2,
		'A toll gang has seized the local traffic station. Crack their perimeter and put the road back in public hands. Expect armored reserves.',
		'The gang’s accounts go straight to the port office. The refunds will take years. The traffic starts moving at once.',
		[
			stage('destroy', 'Breach the perimeter', side * forward, 71, 'Hit the power junction before they can regroup.'),
			local === 2
				? stage('hold', 'Seize the station', -side * forward, -12, 'Plug in at the station and keep the channel clear.', 20)
				: stage(
						'destroy',
						local === 0 ? 'Cut the aerial' : 'Destroy the toll gate',
						-side * forward,
						-12,
						'Knock out their last control point.'
					),
			stage('clear', 'Defeat the reserves', 0, -138, 'Armor coming in from the far side.'),
			end,
		],
	];
};

const waveSupport = function (x: number, z: number, side: number): [Enemy, number, number, number][] {
	return [['drone', x + side * 103, z + 64, 4]];
};
const conditions = { brine: 'stores', cinder: 'heat', rime: 'frost', verdant: 'roots', umbra: 'storm' } as const;
export const posting = function (company: Company, job: Work): { offer: Posting; site: Contract } {
	const { planet, wins } = company;
	const seed =
		(worlds.indexOf(planet) + 1) * 419 +
		(job === 'charter' ? 0 : job === 'finale' ? 11 : wins * 487 + (job === 'strike' ? 871 : job === 'mayday' ? 733 : 153));
	const op =
		job === 'finale'
			? finale
			: job === 'charter'
				? licenses[planet]
				: job === 'mayday'
					? mayday(planet, company.rescues[planet])
					: rotation(planet, job === 'strike', seed);
	const [base, scrap] =
		job === 'rescue' ? [1250, 3] : job === 'strike' ? [2700, 6] : job === 'mayday' ? [3600, 8] : job === 'charter' ? [2100, 5] : [5000, 10];
	const bonus = job === 'strike' ? 'Finish within ' + deadline + ' s' : job === 'rescue' ? 'Keep 75% core' : 'Keep both arms working';
	const deal = terms(company);
	const credits = base + deal.credits;
	const shares = deal.shares + rights(job);
	return {
		offer: { job, serial: wins, planet, title: op[0], credits, scrap, bonus, shares },
		site: { ...buildSite(op, seed), planet, conditions: conditions[planet] },
	};
};
