import type { Frame, Weapon } from './types';

export const weapons = {
	vulcan: { name: 'Rivet gun', role: 'Rapid fire', text: 'Punch one target with a stream of hot rivets.', delay: .31, power: 8, range: 29 },
	salvo: { name: 'Hornet VLS', role: 'Multi-lock', text: 'Launch three seeking missiles that split across targets.', delay: 1.75, power: 22, range: 39 },
	rocket: { name: 'Jackhammer', role: 'Area damage', text: 'Detonate a heavy rocket in a 6 m blast.', delay: 1.53, power: 42, range: 32 },
	rail: { name: 'Longshot', role: 'Piercing', text: 'Drill through an entire line of armor at long range.', delay: 1.47, power: 67, range: 48 },
	arc: { name: 'Arc caster', role: 'Chain lightning', text: 'Jump a bolt between four nearby targets.', delay: .92, power: 19, range: 22 },
	scatter: { name: 'Sawtooth', role: 'Close defense', text: 'Shred everything in a wide frontal cone.', delay: .86, power: 45, range: 16 },
	drone: { name: 'Buzzsaws', role: 'Perimeter', text: 'Spin twin blades around the hull. Cut through packs at 5 m.', delay: .27, power: 30, range: 7 },
	nova: { name: 'Quake coil', role: 'Repulsion', text: 'Blast nearby armor back with an expanding shockwave.', delay: 2.1, power: 58, range: 11 },
};
export const frames = {
	pup: {name: 'Pup', role: 'Utility', text: 'Light salvage crawler', speed: 5, armor: 85, mounts: 2, cooldown: 4.2},
	lancer: {name: 'Lancer', role: 'Assault', text: 'Boost supercharges all guns for 2 seconds.', speed: 8, armor: 135, mounts: 3, cooldown: 3.4},
	bastion: {name: 'Bastion', role: 'Siege', text: 'Boost slams nearby enemies and throws up a shield.', speed: 5.3, armor: 205, mounts: 4, cooldown: 4.4},
	kite: {name: 'Kite', role: 'Interceptor', text: 'Boost slices through packs. Moving fast doubles weapon damage.', speed: 12, armor: 100, mounts: 2, cooldown: 1.95},
};
export const parts = {
	drive: {name: 'Vector servos', text: '+1.5 m/s top speed. Boost recharges 12% faster.', cap: 3},
	plate: {name: 'Ablative hull', text: '+40 max armor and weld 25 damaged armor.', cap: 4},
	cooler: {name: 'Cryo feed', text: '+20% fire rate across all mounts.', cap: 4},
	core: {name: 'Hot reactor', text: '+25% base damage across all mounts.', cap: 4},
	magnet: {name: 'Tractor array', text: '+6 m pickup range. Salvage grants 20% more XP.', cap: 2},
	nanites: {name: 'Field welder', text: 'Recover 1 armor per second while moving.', cap: 2},
	crit: {name: 'Optic relay', text: '+15% chance to hit for triple damage.', cap: 3},
	repair: {name: 'Depot kit', text: 'Top off all armor. Gain an extra reroll.', cap: Infinity},
};
export type Part = keyof typeof parts;
export interface Rig {
	frame: Frame;
	stage: number;
	guns: {id: Weapon, rank: number, wait: number}[];
	parts: Record<Part, number>;
	health: number;
	rerolls: number;
}
export const starter = function (): Rig {
	return {
		frame: 'pup', stage: 0, guns: [{id: 'vulcan', rank: 1, wait: 0}],
		parts: {drive: 0, plate: 0, cooler: 0, core: 0, magnet: 0, nanites: 0, crit: 0, repair: 0},
		health: frames.pup.armor, rerolls: 3,
	};
};
export const stats = function (rig: Rig) {
	const {frame, parts, stage} = rig;
	const spec = frames[frame];
	const tier = Math.max(0, stage - 1);
	return {
		speed: spec.speed + parts.drive * 1.5 + tier * (frame === 'kite' ? 2 : .5),
		armor: spec.armor + parts.plate * 40 + tier * (frame === 'bastion' ? 55 : 20),
		mounts: spec.mounts + (frame === 'bastion' ? tier : frame === 'lancer' && tier > 0 ? 1 : 0),
		cooldown: spec.cooldown * (1 - .12 * parts.drive),
		damage: (1 + parts.core * .25) * (1 + tier * (frame === 'kite' ? .25 : .1)),
		rate: 1 + parts.cooler * .2,
	};
};
type Upgrade = {kind: 'frame', id: Frame} | {kind: 'gun', id: Weapon} | {kind: 'part', id: Part};
export type Offer = Upgrade & {name: string, tag: string, text: string, detail: string};
const pool: Weapon[] = ['salvo', 'rocket', 'rail', 'arc', 'scatter', 'drone', 'nova'];
export const gear: Part[] = ['cooler', 'plate', 'drive', 'core', 'magnet', 'nanites', 'crit'];
const draw = function <T>(list: T[], random: () => number) {
	return list.splice(Math.floor(random() * list.length), 1)[0];
};
export const draft = function (rig: Rig, level: number, random: () => number): Offer[] {
	const current = stats(rig);
	const gun = function (id: Weapon): Offer {
		const rank = rig.guns.find(g => g.id === id)?.rank ?? 0;
		const spec = weapons[id];
		return {kind: 'gun', id, name: spec.name, tag: rank ? 'Tune • Mk ' + (rank + 1) : 'Mount weapon',
			text: spec.text, detail: rank ? '+55% base damage · Faster cycle' : spec.role + '  /  ' + spec.range + ' m'};
	};
	if (level === 3) {
		const choices: Frame[] = ['lancer', 'bastion', 'kite'];
		return choices.map(function (id): Offer {
			const f = frames[id];
			const max = stats({...rig, frame: id, stage: 3});
			return {kind: 'frame', id, name: f.name, tag: f.role + ' chassis', text: f.text,
				detail: f.speed + ' m/s · ' + f.armor + ' armor · ' + (max.mounts > f.mounts ? f.mounts + ' → ' : '') + max.mounts + ' mounts'};
		});
	}
	const fresh = pool.filter(id => !rig.guns.some(g => g.id === id));
	const options: Offer[] = [];
	if (level === 2) {
		options.push(gun('salvo'));
		fresh.shift();
	}
	if (rig.guns.length < current.mounts) {
		const count = level === 2 || rig.guns.length + 1 < current.mounts ? 2 : 1;
		for (let i = 0; i < count; i++) {
			const id = draw(fresh, random);
			if (id) options.push(gun(id));
		}
	}
	const tuned = draw(rig.guns.filter(g => g.rank < 6), random);
	if (tuned && options.length < 2) options.push(gun(tuned.id));
	const available = gear.filter(id => rig.parts[id] < parts[id].cap);
	while (options.length < 3) {
		const id = draw(available, random) ?? 'repair';
		options.push({kind: 'part', id, name: parts[id].name, tag: 'Fit part', text: parts[id].text,
			detail: id === 'repair' ? 'Instant' : 'System tier  ' + (rig.parts[id] + 1) + ' / ' + parts[id].cap});
		if (id === 'repair') break;
	}
	return options;
};

export const install = function (rig: Rig, offer: Offer, level: number) {
	const before = stats(rig);
	if (offer.kind === 'frame') {
		rig.frame = offer.id;
		rig.stage = 1;
	} else if (offer.kind === 'gun') {
		const existing = rig.guns.find(g => g.id === offer.id);
		if (existing) existing.rank++;
		else rig.guns.push({id: offer.id, rank: 1, wait: 0});
	} else {
		rig.parts[offer.id]++;
		if (offer.id === 'repair') {
			rig.health = before.armor;
			rig.rerolls++;
		}
		if (offer.id === 'plate') rig.health += 25;
	}
	if (level === 6 || level === 10) rig.stage++;
	const now = stats(rig);
	rig.health = Math.min(now.armor, rig.health + now.armor - before.armor + 2);
};
