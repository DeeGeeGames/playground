import type { Kind, Spec, Weapon } from './types';

const cannon: Weapon = { kind: 'cannon', name: '125 mm', range: 460, delay: 3.3, damage: 155, speed: 330, heat: 22, burst: 1 };
const auto: Weapon = { kind: 'auto', name: 'AC / 30', range: 330, delay: .24, damage: 15, speed: 490, heat: 4, burst: 1 };
const laser: Weapon = { kind: 'laser', name: 'Arc laser', range: 305, delay: 1.6, damage: 74, speed: 0, heat: 21, burst: 1 };
const rockets: Weapon = { kind: 'rockets', name: 'Flare-6', range: 240, delay: 4.5, damage: 32, speed: 160, heat: 28, burst: 6 };
const missile: Weapon = { kind: 'missile', name: 'AT guided', range: 420, delay: 6, damage: 88, speed: 110, heat: 28, burst: 1 };
const lrm: Weapon = { kind: 'lrm', name: 'LRM-12', range: 850, delay: 6.5, damage: 21, speed: 140, heat: 40, burst: 12 };
const rifle: Weapon = { kind: 'rifle', name: 'Rifle', range: 180, delay: .12, damage: 4, speed: 560, heat: 2.6, burst: 1 };

export const specs: Record<Kind, Spec> = {
	vanguard: {
		name: 'Vanguard', role: 'Line Rig', height: 12, radius: 3.8, hp: 2200,
		speed: 17, accel: 4.5, turn: .78, slew: 1.2, arc: 1.78, guns: [cannon, laser],
	},
	bastion: {
		name: 'Bastion', role: 'Assault Rig', height: 15, radius: 4.8, hp: 3100,
		speed: 12, accel: 3, turn: .55, slew: .95, arc: 1.65,
		guns: [{ ...auto, name: 'Twin AC', damage: 25, heat: 5 }, rockets],
	},
	lancer: {
		name: 'Lancer', role: 'Missile Rig', height: 13, radius: 4, hp: 1700,
		speed: 14, accel: 4, turn: .68, slew: 1.1, arc: 1.85, guns: [lrm, laser],
	},
	hound: {
		name: 'Hound', role: 'Recon Rig', height: 9, radius: 2.8, hp: 1450,
		speed: 24, accel: 8, turn: 1.15, slew: 1.72, arc: 1.9, guns: [auto, rockets],
	},
	tank: {
		name: 'Mastiff', role: 'Battle tank', height: 3.6, radius: 3.25, hp: 1200,
		speed: 21, accel: 5.5, turn: .83, slew: .9, arc: Math.PI, guns: [cannon, auto],
	},
	heli: {
		name: 'Petrel', role: 'Gunship', height: 4.5, radius: 3, hp: 880,
		speed: 40, accel: 10, turn: 1.2, slew: 1.72, arc: 1.5, guns: [auto, missile],
	},
	turret: {
		name: 'Watchman', role: 'Sentry turret', height: 6, radius: 3, hp: 1200,
		speed: 0, accel: 0, turn: 0, slew: 1.25, arc: Math.PI, guns: [auto, missile],
	},
	soldier: {
		name: 'Rifleman', role: 'Infantry', height: 1.95, radius: .65, hp: 145,
		speed: 7, accel: 15, turn: 4.5, slew: 5.2, arc: Math.PI, guns: [rifle, missile],
	},
};

export const isRig = function(kind: Kind): boolean {
	return kind === 'vanguard' || kind === 'lancer' || kind === 'bastion' || kind === 'hound';
};

export const guided = function (weapon: Weapon) {
	return weapon.kind === 'lrm' || weapon.kind === 'missile';
};
