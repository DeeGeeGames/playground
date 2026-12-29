export type Family = 'Energy' | 'Kinetic' | 'Ordnance';
const gun = function (name: string, family: Family, damage: number, delay: number, heat: number,
	speed: number, range: number, radius: number, color: number, detail: string, salvo = 1, charge = 0) {
	return { name, family, damage, delay, heat, speed, range, radius, color, detail, salvo, charge };
};

export const weapons = {
	pulse: gun('Blink', 'Energy', 7, .14, 4.6, 160, 95, 0, 0x39ffff, 'Fast, precise bursts of light.'),
	beam: gun('Sunwire', 'Energy', 32, .65, 20, 0, 150, 0, 0xff477f, 'Instant laser cut. No lead needed.'),
	ion: gun('Thunderhead', 'Energy', 78, .65, 37, 57, 165, 6, 0x60aaff, 'Hold then release a seeking ion ball.', 1, 1.05),
	plasma: gun('Blue shift', 'Energy', 44, .42, 24, 106, 112, 4, 0xb58cff, 'Hold then release a fast plasma bolt.', 1, .44),
	flux: gun('Boiler', 'Energy', 4, .11, 2.6, 70, 39, 2, 0xffb700, 'Thermal spray overheats enemy guns.'),
	torch: gun('Kiln', 'Energy', 8, .105, 3.6, 63, 28, 3, 0xff5825, 'A short cone of searing flame.'),
	slag: gun('Crucible', 'Energy', 46, 1.18, 26, 59, 90, 8, 0xff661a, 'Molten shot leaves a burning pool.'),
	rotary: gun('Ripper', 'Kinetic', 4.9, .078, 1.85, 162, 64, 0, 0xffdc83, 'High output up close. Wide spread.'),
	cannon: gun('Jackhammer', 'Kinetic', 18, .35, 8, 128, 118, 2, 0xffa048, 'Punch through cover with rapid shells.'),
	rail: gun('Needle', 'Kinetic', 57, 1.28, 24, 320, 235, 0, 0xf7ffcf, 'Long-range magnetic penetrator.'),
	gravity: gun('Undertow', 'Kinetic', 22, 1.18, 23, 135, 138, 3, 0xc692ff, 'Twin slugs drag targets toward you.', 2),
	sworn: gun('Scissor', 'Ordnance', 12, .96, 17, 76, 76, 4, 0xffde63, 'Short-range seeking rocket fan.', 4),
	hunter: gun('Peregrine', 'Ordnance', 15, 1.42, 26, 53, 205, 5, 0xff9641, 'Six tracking missiles. Keep a lock.', 6),
	breach: gun('Boulder', 'Ordnance', 60, 1.14, 22, 88, 119, 10, 0xff6734, 'Unguided heavy blast rocket.'),
	wire: gun('Pilot fish', 'Ordnance', 82, 1.78, 27, 48, 230, 9, 0x83ffcd, 'Steer the missile with your sights.'),
	mortar: gun('Rainmaker', 'Ordnance', 66, 1.3, 18, 60, 165, 12, 0xffe68f, 'Lobs shells over cover. Lock for range.'),
	mine: gun('Tripwire', 'Ordnance', 92, 2.6, 16, 0, 13, 12, 0xff4730, 'Plant a proximity charge. Lures pay off.'),
	bomb: gun('Deadfall', 'Ordnance', 96, 1.85, 28, 0, 18, 16, 0xff7020, 'Drop a bomb beneath you from the air.'),
};
export type Gun = keyof typeof weapons;
export const seeking = function (gun: Gun) {
	return gun === 'hunter' || gun === 'sworn' || gun === 'ion';
};
export const systems = {
	Aegis: 'Cut all damage by 75% for 4s.',
	Veil: 'Slip out of sight for 5s. Firing ends it.',
	Foil: 'Break missile locks and scramble enemy aim.',
	Screen: 'Intercept incoming ordnance for 6s.',
	Mirror: 'Reflect energy hits for 6s.',
	Plating: 'Block kinetic hits and halve other damage.',
	Volley: 'Fire all ranged weapons. Builds heavy heat.',
	Quench: 'Vent instantly and refill your jets.',
};
export type System = keyof typeof systems;
export const classes = ['Light', 'Medium', 'Heavy', 'Assault', 'Suit', 'Crawler'] as const;
export const weight = function (id: number) { return id < 8 ? 0 : id < 14 ? 1 : id < 24 ? 2 : id < 32 ? 3 : id < 34 ? 4 : 5; };
const rig = function (name: string, role: string, hp: number, speed: number, jets: number, system: System, ...guns: [Gun, Gun, Gun]) {
	return { name, role, hp, speed, jets, system, guns };
};

export const roster = [
	rig('Sirocco', 'Pursuit', 156, 23, 1.9, 'Quench', 'rotary', 'sworn', 'pulse'),
	rig('Mirage', 'Infiltrator', 148, 22, 2, 'Veil', 'rail', 'torch', 'mine'),
	rig('Picket', 'Spotter', 168, 20, 1.6, 'Screen', 'pulse', 'wire', 'cannon'),
	rig('Hookbill', 'Interceptor', 163, 21, 2.1, 'Foil', 'sworn', 'beam', 'gravity'),
	rig('Dervish', 'Raider', 176, 20, 2.4, 'Plating', 'cannon', 'bomb', 'flux'),
	rig('Osprey', 'Dive bomber', 148, 22, 2.9, 'Mirror', 'beam', 'bomb', 'hunter'),
	rig('Smuggler', 'Saboteur', 172, 21, 1.8, 'Veil', 'breach', 'flux', 'mine'),
	rig('Switch', 'Disruptor', 160, 21, 2.2, 'Foil', 'plasma', 'gravity', 'rotary'),
	rig('Cabot', 'Pathfinder', 218, 17, 1.8, 'Aegis', 'pulse', 'mortar', 'rotary'),
	rig('Prospector', 'Blaster', 228, 16, 1.5, 'Quench', 'breach', 'cannon', 'mine'),
	rig('Sailfin', 'Harrier', 212, 18, 2.1, 'Screen', 'plasma', 'hunter', 'beam'),
	rig('Frigate', 'Bombardier', 232, 16, 1.6, 'Foil', 'mortar', 'rail', 'sworn'),
	rig('Rodeo', 'Grappler', 238, 16, 1.8, 'Plating', 'gravity', 'torch', 'sworn'),
	rig('Slipstream', 'Flanker', 209, 18, 2.2, 'Veil', 'ion', 'bomb', 'rotary'),
	rig('Redline', 'Vanguard', 284, 14, 1.6, 'Aegis', 'cannon', 'hunter', 'beam'),
	rig('Highball', 'Siege gunner', 298, 12, 1.25, 'Volley', 'breach', 'mortar', 'pulse'),
	rig('Hailstone', 'Marksman', 263, 14, 1.5, 'Mirror', 'rail', 'pulse', 'hunter'),
	rig('Starling', 'Fire support', 258, 15, 1.7, 'Screen', 'hunter', 'wire', 'cannon'),
	rig('Claymore', 'Duelist', 296, 13, 1.4, 'Plating', 'beam', 'gravity', 'ion'),
	rig('Hussar', 'Shock troop', 274, 15, 1.65, 'Quench', 'plasma', 'sworn', 'torch'),
	rig('Foundry', 'Area denial', 312, 12, 1.25, 'Foil', 'slag', 'mine', 'rotary'),
	rig('Smokestack', 'Brawler', 300, 14, 1.45, 'Veil', 'rotary', 'torch', 'gravity'),
	rig('Magnetar', 'Lancer', 260, 14, 1.5, 'Mirror', 'ion', 'rail', 'flux'),
	rig('Avalanche', 'Grenadier', 273, 13, 1.75, 'Volley', 'mortar', 'plasma', 'breach'),
	rig('Monument', 'Bulwark', 375, 9, .95, 'Aegis', 'beam', 'slag', 'breach'),
	rig('Gavel', 'Executioner', 360, 10, 1.05, 'Volley', 'rail', 'ion', 'hunter'),
	rig('Firebrick', 'Incinerator', 386, 9, 1, 'Quench', 'slag', 'flux', 'cannon'),
	rig('Bastion', 'Line holder', 377, 10, .95, 'Screen', 'cannon', 'gravity', 'mortar'),
	rig('Quarry', 'Demolition', 364, 10, 1.15, 'Plating', 'breach', 'bomb', 'torch'),
	rig('Pylon', 'Sentinel', 353, 11, 1.1, 'Mirror', 'wire', 'beam', 'rotary'),
	rig('Broadside', 'Missile barge', 356, 10, 1, 'Volley', 'hunter', 'sworn', 'breach'),
	rig('Dynamo', 'Storm battery', 372, 9, 1.1, 'Quench', 'ion', 'plasma', 'gravity'),
	rig('Gnat', 'Capture suit', 84, 22, 2.5, 'Foil', 'pulse', 'mortar', 'mine'),
	rig('Hornet', 'Strike suit', 96, 20, 2.1, 'Veil', 'rotary', 'bomb', 'wire'),
	rig('Ticktock', 'Recon drone', 141, 25, 1.7, 'Foil', 'pulse', 'mine', 'sworn'),
	rig('Caldera', 'Siege platform', 422, 7, .8, 'Plating', 'slag', 'hunter', 'rail'),
] as const;
export const chassis = roster.map((_, id) => id).filter(id => weight(id) !== 4);
export const spec = function (id: number) { return roster[id] ?? roster[14]; };
export const scale = function (id: number) { return [0.8, .92, 1, 1.13, .38, id === 34 ? .62 : 1.27][weight(id)] ?? 1; };
