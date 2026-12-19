export interface Experiment {
	readonly title: string;
	readonly href: string;
	readonly description: string;
	readonly controls: string;
	readonly category: string;
	readonly status?: 'Prototype' | 'Full game';
	readonly thumbnail?: string;
	readonly thumbnailAlt?: string;
}

// Add a game folder, then add its link here. Tooling discovers pages itself.
export const experiments: readonly Experiment[] = [
	{
		title: 'Tidebreak',
		thumbnail: './games/tidebreak/cover.webp',
		thumbnailAlt: 'Breaker raises its armored fists in the spray of a sunset harbor.',
		href: './games/tidebreak/',
		description: 'Box giant mechs in the surf. Parry a rival and unload a crushing counter across six coastal arenas, or challenge a friend on the couch.',
		controls: 'Gamepad · Keyboard · Mouse · Touch',
		category: 'Arcade fighter',
		status: 'Full game',
	},
	{
		title: 'Sunbell Express',
		thumbnail: './games/sunbell/art/0.webp',
		thumbnailAlt: 'Pip, a flying squirrel in a blue postal cap, delivers a letter above the clouds.',
		href: './games/sunbell/',
		description: 'Bank a shot, ring the golden bells and catch the rebound. Visit 48 stops with Pip, a squirrel carrying a letter addressed to the Sun.',
		controls: 'Gamepad · Keyboard · Mouse · Touch',
		category: 'Ricochet puzzle',
		status: 'Full game',
	},
	{
		title: 'Cinderwing',
		thumbnail: './games/cinderwing/cover.webp',
		thumbnailAlt: 'A red rescue jet banks above the clouds near Lantern Rock.',
		href: './games/cinderwing/',
		description: 'Catch enemy fire and launch it back as guided missiles. Rescue eighteen missing crew across six flights to relight a lighthouse in the sky.',
		controls: 'Gamepad · Keyboard · Mouse · Touch',
		category: 'Arcade shooter',
	},
	{
		title: 'Continental Defense',
		thumbnail: './games/continental-defense/cover.webp',
		thumbnailAlt: 'Two alien fronts converge on a defense shield in Germany.',
		href: './games/continental-defense/',
		description: 'Track an alien infestation across Europe. Fortify countries and move your reserve one border at a time to survive ten turns.',
		controls: 'Mouse · Keyboard · Gamepad · Touch',
		category: 'Turn-based strategy',
	},
	{
		title: 'Skybreak',
		thumbnail: './games/skybreak/cover.webp',
		thumbnailAlt: 'A fighter flying between sandstone cliffs.',
		href: './games/skybreak/',
		description: 'Skim the canyon, jump into a climb and chain quick dodges with high-speed runs through the rings.',
		controls: 'Gamepad · Keyboard + Mouse · Touch',
		category: 'Free flight',
	},
	{
		title: 'Overburn',
		thumbnail: './games/overburn/cover.webp',
		thumbnailAlt: 'Two fighters clash in a beam of blue and gold beneath a solar eclipse.',
		href: './games/overburn/',
		description: 'Face a stronger rival across a mountain chasm. Charge your beam, push past your limit, and decide how much life to burn.',
		controls: 'Keyboard + Mouse · Gamepad · Touch',
		category: 'Beam duel',
	},
	{
		title: 'Hellrain',
		thumbnail: './games/hellrain/cover.webp',
		thumbnailAlt: 'A gunship banking over Cinder Pass as a violet barrage strikes the swarm.',
		href: './games/hellrain/',
		description: 'Fly above the evacuation route. Trace a barrage through the swarm, then race back to cover the convoy as your strikes land behind you.',
		controls: 'Keyboard + Mouse · Gamepad · Touch',
		category: 'Gunship defense prototype',
	},
	{
		title: 'Iron Cathedral',
		thumbnail: './games/iron-cathedral/cover.webp',
		thumbnailAlt: 'Iron Cathedral, a heavy rig and its allies firing into a swarm under a torn reactor hall roof.',
		href: './games/iron-cathedral/',
		description: 'Hold the breach with eleven allied rigs. Sweep the swarm out of the air and keep the reactor alive through a three-minute evacuation.',
		controls: 'Keyboard + Mouse · Gamepad · Touch',
		category: 'Last stand prototype',
	},
	{
		title: 'Broadside',
		thumbnail: './games/broadside/preview.webp',
		thumbnailAlt: 'Fifty guns fire across the deck of an airborne fortress into a swarm beneath storm clouds.',
		href: './games/broadside/',
		description: 'Direct fifty guns with one aim point. Sweep the swarm, focus on a surge, and unleash a rolling broadside to buy the city time.',
		controls: 'Mouse · Keyboard · Gamepad · Touch',
		category: 'Fortress defense prototype',
	},
	{
		title: 'Breachline',
		href: './games/breachline/',
		description: 'Track seismic warnings, intercept enemies emerging from burrows, and hold the floodgate until the evac lift departs.',
		controls: 'Mouse · Keyboard · Gamepad · Touch',
		category: 'Aerial defense prototype',
	},
	{
		title: 'Gateward',
		thumbnail: './games/gateward/preview.png',
		thumbnailAlt: 'Gateward convoy crossing a defensive line beneath a distant planet, with the ark and its fitted frigates.',
		href: 'https://gateward.deegeegames.com/',
		description: 'Build and refit a moving fortress. Choose an operation, fit your convoy, and adapt between defensive lines to bring the ark home.',
		controls: 'Mouse + Keyboard · Touch · Controller',
		category: 'Convoy defense demo',
	},
	{
		title: 'Dread Wake',
		thumbnail: './games/dreadwake/preview.png',
		thumbnailAlt: 'Dread Wake demo: an armored capital cruiser with paired drives and rail arrays in the Lyra Passage.',
		href: './games/dreadwake/',
		description: 'Command a heavy cruiser through five linked encounters. Coordinate broadsides, beams, torpedoes and guided missiles, then refit your damaged ship.',
		controls: 'Keyboard + Mouse · Gamepad · Touch',
		category: 'Capital starship combat demo',
	},
	{
		title: 'Heavy Rig',
		thumbnail: './games/iron-wake/preview.png',
		thumbnailAlt: 'Heavy Rig demo: the Warden siege frame staged in front of Relay 09 in the industrial yard.',
		href: 'https://heavyrig.deegeegames.com/',
		description: 'Command a mercenary dropship across three worlds. Choose faction contracts, build your reputation, and deploy five combat frames into varied surface missions.',
		controls: 'Keyboard + Mouse · Gamepad · Touch',
		category: 'Isometric mech combat demo',
	},
	{
		title: 'Power Up',
		thumbnail: './images/power-up.webp',
		thumbnailAlt: 'Power Up gameplay: a cyan fighter facing a swarm above a floating platform.',
		href: './games/power-up/',
		description: 'A small platform. A growing swarm. Experiment with melee combos, airborne movement, and homing shots.',
		controls: 'Keyboard · Gamepad · Touch',
		category: 'Action sandbox',
	},
];
