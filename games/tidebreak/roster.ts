export interface Model {
	name: string;
	style: string;
	move: string;
	skill: string;
	color: string;
	hp: number;
	speed: number;
	power: number;
}

export const roster: readonly Model[] = [
	{ name: 'Breaker', style: 'Boxer', move: 'Riptide', skill: 'Rush in with an uppercut that shatters guard.', color: '#52deff', hp: 410, speed: 2.5, power: 1 },
	{ name: 'Buoy', style: 'Grappler', move: 'Deep Six', skill: 'Grab through guard at close range. Cannot be parried.', color: '#ffd246', hp: 435, speed: 2.0, power: 1.03 },
	{ name: 'Mako', style: 'Striker', move: 'Fin Rush', skill: 'Blitz across half the arena. Invincible on approach.', color: '#4ef6cd', hp: 365, speed: 3.2, power: .94 },
	{ name: 'Furnace', style: 'Heavy', move: 'Meltdown', skill: 'Power through hits and crush guard with a hot hook.', color: '#ff784e', hp: 440, speed: 1.85, power: 1.04 },
	{ name: 'Wraith', style: 'Duelist', move: 'Ghost Edge', skill: 'Send a cutting wave beyond punching range.', color: '#d19bff', hp: 380, speed: 2.8, power: .96 },
	{ name: 'Crown', style: 'Reaper', move: 'King Tide', skill: 'Drain 24 hull from the rival on a direct hit.', color: '#ffb84e', hp: 415, speed: 2.25, power: 1.03 },
];

export const model = function(id: number): Model {
	const result = roster[id];
	if (!result) throw new Error('Unknown mech');
	return result;
};

export const ports = ['Gull Bay', 'Copper Dock', 'Caldera Works', 'Neon Strait', 'Squall Line', 'Crown Spire'];
export const levels = ['Rookie', 'Pilot', 'Ace'];
export const story = [
	{
		rival: 2, title: 'The last ferry', call: 'Mako',
		line: 'Order from the Spire. No one leaves the bay until the tide engines have their power.',
		reply: 'That ferry is running on a hospital battery. Get out of its way.',
		after: 'The ferry clears the breakwater. On deck, someone flashes a lamp. Three short. Three long. Three short.',
		hint: 'Step in and tap jab three times. Hold guard when Mako darts forward.',
	},
	{
		rival: 1, title: 'Anchor chain', call: 'Buoy',
		line: 'I welded these floodgates myself. You want them open, you go through me.',
		reply: 'Look at the waterline, Buoy. The engines are pumping seawater into town.',
		after: 'Buoy cuts the chain. “Find the engineer at Caldera,” she says. “Tell him I saw the waterline.”',
		hint: 'Deep Six grabs through guard. Dash back when the yellow claw lights up.',
	},
	{
		rival: 3, title: 'Furnace room', call: 'Furnace',
		line: 'Crown reversed the turbines. He wants to float that tower off its moorings. I can’t shut it down.',
		reply: 'Then brace yourself. I’m knocking the coupler off your back.',
		after: 'The feed goes dark. A backup signal cuts in from Neon Strait. A familiar voice is giving the orders. Yours.',
		hint: 'Meltdown absorbs punches. Parry just before impact or dash out of reach.',
	},
	{
		rival: 4, title: 'A borrowed voice', call: 'Wraith',
		line: 'Every call you make, every punch you throw. My relay knows you better than your own crew.',
		reply: 'Then you know which fist I’m taking it down with.',
		after: 'The relay splits open. A second Breaker steps through the static, speaking with your voice.',
		hint: 'Ghost Edge reaches across the bay. Block the wave and close the gap with a dash.',
	},
	{
		rival: 0, title: 'Dead reckoning', call: 'Echo',
		line: 'Port Authority, this is Breaker. Confirm evacuation complete. Clear Crown for launch.',
		reply: 'I can still see lights in the houses.',
		after: 'Echo sinks. The real harbor radio crackles back to life. Hundreds of voices count down the launch.',
		hint: 'Parry to build Surge. Spend a full bar at close range to smash through guard.',
	},
	{
		rival: 5, title: 'High water', call: 'Crown',
		line: 'I built a city that can ride the storm. You would sink it for a handful of homes?',
		reply: 'I’m bringing the whole coast with us.',
		after: 'The Spire settles into the seabed. Six engines spin backward together. For the first time in years the tide goes out.',
		hint: 'Crown recovers hull with King Tide. Punish a miss with a heavy, then keep up the pressure.',
	},
];

export const chapter = function(stage: number) {
	const entry = story[stage];
	if (!entry) throw new Error('Unknown chapter');
	return entry;
};
