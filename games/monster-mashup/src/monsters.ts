import { Group } from 'three';
import { arm, face, leg, palette, torso, wing } from './kaiju';
import { makeInk, Sculpt } from './sculpt';

export interface MonsterPose {
	time: number;
	move: number;
	air: number;
	attack: string;
	phase: number;
	guard: boolean;
	hit: number;
	power: number;
	ko: number;
}

// Vertical clearance for each fighter at rest on its shell, wing roots
// or dorsal spines. Values are relative to the shared hip pivot.
const proneHeight = [1.008, .779, .677, .795, .611, .753, .761, .749, .749, .647];

const ramp = function (phase: number, start: number, end: number) {
	const t = Math.min(1, Math.max(0, (phase - start) / (end - start)));
	return t * t * (3 - 2 * t);
};

export const createMonster = function (id: number, skin: number) {
	const colors = palette(id, skin);
	const root = new Group();
	const pelvis = new Group();
	root.add(pelvis);
	const chest = new Sculpt(pelvis);
	const head = new Sculpt(chest, 0, id === 1 || id === 5 ? 1.732 : 1.847, id === 5 ? .584 : .375);
	const jaw = new Sculpt(head);
	const tail = new Sculpt(pelvis, 0, .033, -.329);
	const width = torso(id, colors, chest, tail);
	face(id, colors, head, jaw);
	const limbs = [-1, 1].map(function (side) {
		const upper = new Sculpt(chest, width * side, 1.137, .019);
		upper.rotation.order = 'YXZ';
		const lower = new Sculpt(upper, 0, -.701, 0);
		const thumb = new Sculpt(lower, 0, id === 4 ? -.589 : -.707, 0);
		const thigh = new Sculpt(pelvis, side * width * .551, 0, -.018);
		const shank = new Sculpt(thigh, 0, -.625, 0);
		const ankle = new Sculpt(shank, 0, -.607, 0);
		const sail = new Sculpt(chest, .432 * side, 1.103, -.494);
		arm(id, colors, side, upper, lower, thumb);
		leg(id, colors, thigh, shank, ankle);
		wing(id, colors, side, sail);
		return { side, upper, lower, thumb, thigh, shank, ankle, sail };
	});
	const ink = makeInk();
	const pieces = [chest, head, jaw, tail, ...limbs.flatMap(l => [l.upper, l.lower, l.thumb, l.thigh, l.shank, l.ankle, l.sail])];
	const meshes = pieces.map(piece => piece.bake(ink, colors[5]));

	const pose = function ({ time, move, air, attack, phase, guard, hit, power, ko }: MonsterPose) {
		ink.uniforms.power.value = power;
		ink.uniforms.hit.value = hit;
		ink.uniforms.ko.value = ko;

		// A compressed wind-up, fast extension and weighted follow-through all
		// use the simulation clock, so hit-stop also holds the point of contact.
		const wind = ramp(phase, 0, .24) * (1 - ramp(phase, .24, .43));
		const strike = ramp(phase, .218, .45) * (1 - ramp(phase, .583, 1));
		const carry = ramp(phase, .39, .643) * (1 - ramp(phase, .643, 1));
		const guardUp = guard ? 1 : 0;
		const superMove = attack === 'ultimate';
		const skill = attack === 'special';
		const horns = skill && (id === 5 || id === 9);
		const quake = skill && id === 8;
		const throwMove = attack === 'grab' || (skill && id === 1);
		const both = throwMove || (skill && id === 4);
		const dodge = attack === 'dash' ? Math.sin(phase * Math.PI) : 0;
		const roar = superMove || skill;
		const fist = attack === 'jab' ? 1 : attack === 'hook' ? -1 : 0;
		const foot = attack === 'kick' ? 1 : attack === 'slam' ? -1 : 0;
		const step = move * (1 - air) * (1 - strike) * (1 - ko);
		const swing = Math.sin(time * 10.2) * step;
		const breath = Math.sin(time * 3.63 + id) * (1 - ko);
		const thrust = fist || both ? strike : 0;
		const highKick = foot === 1 ? strike : 0;
		const axe = foot === -1 ? ramp(phase, .05, .277) * (1 - ramp(phase, .277, .45)) : 0;
		const drop = foot === -1 ? carry : 0;
		const hook = fist === -1 ? ramp(phase, .076, .294) * (1 - ramp(phase, .294, .468)) : 0;
		const kicking = Math.abs(foot) * strike;
		const airborne = air * (1 - strike);
		const stance = (1 - strike) * (1 - guardUp) * (1 - ko) * (1 - step);
		const recoil = .363 * hit + .218 * wind;
		const fall = ramp(ko, .063, .93);
		const spines = id === 0 || id === 3;
		const rest = proneHeight[id] ?? .72;
		const crouch = (id === 3 || id === 8 ? .157 : id === 2 || id === 4 ? -.047 : .014) * stance;

		pelvis.position.set(
			-.076 * swing - .182 * foot * strike,
			1.419 + .017 * breath - .058 * Math.abs(swing) - .114 * wind
				- .153 * guardUp - .083 * dodge - (1.419 - rest) * fall - .034 * highKick + .127 * axe,
			.408 * thrust - .214 * recoil - .701 * fall + .242 * dodge + .81 * kicking + .333 * axe + (horns ? .741 : 0) * strike,
		);
		pelvis.rotation.x = -1.38 * fall;
		pelvis.rotation.y = -.182 * swing - foot * (.264 * strike - .208 * wind);
		chest.rotation.set(
			.087 + .05 * breath + crouch + .164 * step + .265 * airborne + .353 * thrust
			- .589 * kicking - .289 * axe + .32 * drop - recoil + .565 * dodge + .161 * guardUp + (spines ? .207 : -.034) * fall
			+ (horns ? .546 : quake ? .924 : superMove ? -.388 : 0) * strike,
			.427 * swing - fist * (.791 * strike - .562 * wind) + .359 * foot * strike - .163 * stance - .272 * hook,
			-.041 * breath + .136 * fist * strike + .13 * hit - .243 * foot * strike,
		);
		head.rotation.set(
			.017 * breath - .63 * crouch - .195 * step - .274 * airborne - .235 * thrust + .476 * kicking + .252 * axe - .247 * drop
			- hit * .385 - .308 * dodge + .124 * guardUp + (horns ? .361 : roar ? -.216 : 0) * strike,
			-chest.rotation.y * .8 + .037 * breath,
			-chest.rotation.z * .556,
		);
		jaw.rotation.x = .092 + .042 * breath + .154 * hit + .18 * ko + (roar ? .589 : .158) * strike;
		tail.rotation.y = .251 * Math.sin(3.631 * time) * (1 - ko) + .547 * swing + .326 * fist * strike;
		tail.rotation.x = .056 * breath + .164 * step - .33 * air + .176 * wind + (spines ? 1.62 : 1.668) * fall;
		for (const { side, upper, lower, thumb, thigh, shank, ankle, sail } of limbs) {
			const punch = fist === side || both;
			const extend = punch ? strike : 0;
			const raise = punch ? wind : 0;
			const kick = foot === side ? strike : 0;
			const load = foot === side ? wind : 0;
			const lift = side === -1 ? axe : 0;
			const sweep = side === -1 ? hook : 0;
			const stride = swing * side;
			const dive = foot === -1 ? kick * air : 0;
			const pull = throwMove ? carry : 0;
			const flap = Math.sin(time * (id === 9 ? 23 : 9.53));
			sail.rotation.set(
				.173 * air + .142 * breath,
				side * (.482 - .186 * air + .25 * dodge - 1.21 * fall),
				side * (.036 * breath - .084 * step + .49 * air * flap + .075 * wind - .558 * fall),
			);
			// Keep a stable planted foot under the centre of mass, then snap
			// the toe forward at full extension. The aerial slam points down.
			thigh.scale.y = 1 + .405 * kick + .214 * lift;
			thigh.rotation.set(
				-.312 - .213 * side + .74 * stride - .312 * guardUp - .194 * wind
					- (1.514 - .091 * foot) * kick - .637 * load + airborne * (.631 + .313 * side)
					+ (-.428 + rest + .105 * side) * fall - .595 * dodge * side + .192 * (kicking - kick) + .68 * dive
					- 1.219 * lift + .412 * drop * kick,
				side * (.181 - .157 * kick),
				side * (.243 + .217 * guardUp - .236 * kick),
			);
			shank.rotation.x = .466 - .168 * stride + .645 * Math.max(0, stride)
				+ .469 * guardUp + .265 * airborne + .978 * load - 1.097 * lift - .412 * kick + .384 * dodge - .58 * fall;
			ankle.rotation.x = -(thigh.rotation.x + shank.rotation.x) * (.833 - .727 * air + .719 * kick * air) + .41 * dive;
			ankle.rotation.z = -thigh.rotation.z * .857;

			upper.scale.y = 1 + (fist === -1 ? .24 : .132) * extend;
			upper.rotation.set(
				-.21 - .65 * sweep + .47 * stride + .064 * side - .089 * breath + .47 * airborne + .384 * dodge - .086 * stance
					+ .86 * raise - 1.667 * extend - .711 * guardUp - .912 * pull
					+ (horns ? .976 : quake ? .326 : roar && !both ? -.672 : 0) * strike
					- (quake ? 2.64 : superMove ? 1.53 : 0) * wind + .646 * hit,
				side * (-.121 - .201 * guardUp + (both ? -.156 : .539) * extend + .735 * sweep),
				side * (.312 + .073 * breath + .672 * airborne + .497 * raise + .765 * sweep
					- .382 * extend - .098 * guardUp + .331 * highKick + .643 * hit + .487 * axe
					+ (superMove ? 1.16 : roar && !both ? .848 : 0) * strike + .827 * fall),
			);
			lower.rotation.x = -1.151 - .136 * side + .057 * breath - .207 * stride + .62 * airborne
				+ 1.128 * extend - .536 * guardUp - .45 * raise + .18 * dodge + .72 * fall + .292 * crouch;
			thumb.rotation.x = .381 + .083 * breath + .411 * wind - .574 * strike;
		}
	};

	const dispose = function () {
		meshes.forEach(mesh => mesh?.dispose());
		ink.line.dispose();
		ink.fill.dispose();
		root.removeFromParent();
	};
	return { root, pose, dispose };
};
