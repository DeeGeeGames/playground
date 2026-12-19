import { Group, Object3D } from 'three';
import { profiles } from './tactics';
import type { Enemy, Gun, Livery } from './types';
import { createStack } from './rig-stack';
import { airframe, armament, barrel, battery, chassis, livery, rotor, sides } from './rig-paint';

export type RigKind = Enemy;
export const rigHeight: Record<RigKind, number> = {
	light: profiles.light.height, medium: profiles.medium.height, heavy: profiles.heavy.height,
	boss: profiles.boss.height, tank: profiles.tank.height, turret: profiles.turret.height, drone: profiles.drone.height,
};
export interface RigPose {
	time: number;
	stride?: number; // cumulative ground distance, metres
	speed?: number;
	yaw?: number; // relative to root, around Three's +Y axis
	pitch?: number;
	recoil?: number;
	hit?: number;
	dead?: number; // collapse progress, 0–1
	charge?: number;
	leftLost?: boolean;
	rightLost?: boolean;
	legsLost?: boolean;
}

const stockGuns = function (kind: RigKind): readonly [Gun, Gun] {
	const gun = profiles[kind].weapon;
	return [gun, gun];
};

const port = function (pivot: Group, z: number) {
	const point = new Object3D();
	point.position.z = z;
	pivot.add(point);
	return point;
};

export const createRig = function (kind: RigKind, player = false, guns = stockGuns(kind), finish: Livery = 'standard') {
	const root = new Group();
	const step = player ? 1 : 2;
	const stack = createStack(step);
	const paint = livery(kind, player, finish);
	const key = kind + (player ? '-rescue-' + finish + '-' : '-blockade-');
	const muzzles: Object3D[] = [];
	const drone = kind === 'drone', tank = kind === 'tank';
	const link = new Group();
	root.add(link);
	let animate: (pose: RigPose, wreck: number) => void;

	if (drone || tank || kind === 'turret') {
		link.scale.setScalar(rigHeight[kind] / (drone ? 32 : tank ? 32 : 40));
		if (!drone) stack.attach(link, key + 'base', p => chassis(p, tank, paint));
		const turret = stack.attach(link, key + 'body', p => drone ? airframe(p, paint) : battery(p, paint));
		const barrels = sides.map(function (s) {
			const tube = stack.attach(turret, 'barrel', barrel);
			tube.position.set(s * 10, drone ? 6 : 2, -8);
			if (drone) tube.scale.setScalar(.65);
			muzzles.push(port(tube, -41));
			return tube;
		});
		const rotors = drone ? sides.map(function (s) {
			const fan = stack.attach(turret, 'rotor', rotor);
			fan.position.set(32 * s, 31, 2);
			return fan;
		}) : [];
		animate = function ({ time, yaw = 0, pitch = 0, recoil = 0, leftLost, rightLost }, wreck) {
			turret.position.y = (drone ? 0 : tank ? 19 : 24) - 6 * wreck;
			turret.rotation.set(0, yaw, wreck * .42);
			barrels.forEach(function (tube, i) {
				tube.rotation.x = pitch - wreck * .4;
				tube.position.z = -8 + recoil * 5;
				tube.visible = !(i ? rightLost : leftLost);
			});
			for (const fan of rotors) fan.rotation.y = time * 22 * Math.sign(fan.position.x);
		};
	} else {
		const scale = rigHeight[kind] / 112;
		link.scale.setScalar(scale);
		const waist = stack.attach(link, key + 'hips', paint.waist);
		const torso = stack.attach(waist, key + 'torso', paint.body);
		const limbs = sides.map(function (s) {
			const thigh = stack.attach(waist, key + 'thigh', paint.thigh);
			thigh.position.x = s * paint.hips;
			const shin = stack.attach(thigh, key + 'shin', paint.shin);
			shin.position.y = -28;
			const foot = stack.attach(shin, key + 'boot', paint.boot);
			foot.position.y = -28;
			const shoulder = stack.attach(torso, key + 'shoulder' + s, p => paint.pauldron(s, p));
			shoulder.position.set(s * paint.shoulder, 30, 0);
			const gun = s === -1 ? guns[0] : guns[1];
			const arm = stack.attach(shoulder, key + gun, p => armament(p, gun, paint));
			arm.position.set(0, -18, -2);
			muzzles.push(port(arm, gun === 'railgun' ? -54 : gun === 'rotary' ? -45 : -40));
			return { s, thigh, shin, foot, shoulder, arm };
		});
		animate = function ({ time, speed = 0, stride = 0, yaw = 0, pitch = 0, recoil = 0, leftLost, rightLost, legsLost }, wreck) {
			const gait = stride / (scale * 88);
			const weight = (1 - wreck) * Math.min(1, Math.abs(speed) / 3) * (legsLost ? .55 : 1);
			waist.position.x = Math.sin(gait * Math.PI * 2) * 2 * weight;
			waist.position.y = 57 + weight * Math.sin(gait * 4 * Math.PI - 1) * 1.5 - 33 * wreck - (legsLost ? 4 : 0);
			torso.rotation.set(.017 * Math.sin(time * 1.8) + recoil * .035 - .68 * wreck, yaw, wreck * .28, 'YXZ');
			for (const { s, thigh, shin, foot, shoulder, arm } of limbs) {
				// A planted foot moves back exactly as far as the hull travels.
				// The swing clears the surface, then levels before contact.
				const cycle = gait + (s > 0 ? .5 : 0);
				const phase = cycle - Math.floor(cycle);
				const t = Math.min(1, phase * 2);
				const swing = Math.sin(t * Math.PI);
				const reach = (phase < .5 ? 22 * Math.cos(t * Math.PI) : (phase - .75) * 88) * weight
					+ s * 5 * (1 - weight) + wreck * 12;
				const lift = swing * 10 * weight;
				const drop = waist.position.y - 8 - lift;
				const bend = Math.acos(Math.min(1, Math.hypot(drop, reach) / 56));
				const angle = Math.atan2(-reach, drop);
				thigh.rotation.x = angle + bend;
				shin.rotation.x = -2 * bend;
				foot.rotation.x = bend - angle - .28 * Math.sin(t * Math.PI * 2) * weight;
				const lost = s === -1 ? leftLost : rightLost;
				shoulder.rotation.z = (lost ? -.48 : -.13 * wreck) * s;
				shoulder.position.y = 30 - (lost ? 6 : 0);
				// A disabled mount still fires on a longer cooldown. Retract
				// the damaged barrel, leaving the emergency muzzle in view.
				arm.scale.z = lost ? .46 : 1;
				arm.rotation.x = pitch - wreck * .54;
				arm.position.z = -2 + recoil * 6;
			}
		};
	}
	const pose = function (state: RigPose) {
		const wreck = Math.min(1, Math.max(0, state.dead ?? 0));
		stack.flash.value = state.hit ?? 0;
		stack.wreck.value = wreck;
		stack.charge.value = state.charge ?? 0;
		animate(state, wreck);
	};
	pose({ time: 0 });
	return { root, muzzles, pose, dispose: stack.dispose };
};
