import { Group, MathUtils, Vector3 } from 'three';
import { specs } from './armory';
import {
	dark, glass, iron, muzzle, orange, rubber, sides, steel, type Foundry, type Paint, type Piece,
} from './model-foundry';
import { pilotSeat } from './model-seat';
import { angle, mounts } from './sim-space';
import type { Kind, Unit } from './types';

// The Lancer's tubes point up before the missiles begin their guided climb.
const lrmElevation = .55;

// Relative to a 12 m reference frame. The Hound and Lancer have trailing knees,
// forward cabs and low hips. The Bastion's short stride carries a deeper glacis.
const frames = {
	vanguard: { serial: '72', mass: 1, knee: -1, nose: -1.52, cab: 1.38 },
	bastion: { serial: '04', mass: 1.16, knee: -1, nose: -1.33, cab: 1.02 },
	lancer: { serial: '13', mass: .93, knee: 1, nose: -1.85, cab: 1.38 },
	hound: { serial: '39', mass: .81, knee: 1, nose: -2.1, cab: .76 },
} as const;
type Rig = keyof typeof frames;
export const rigFrame = function (kind: Kind): kind is Rig { return kind in frames; };

const body = function (b: Foundry, kind: Rig, { paint, trim, band, light }: Paint) {
	const { mass, knee, serial, nose, cab } = frames[kind];
	const scout = kind === 'hound', siege = kind === 'lancer', heavy = kind === 'bastion';
	b.hull(iron, [0, 0, 0], [[-1.85, 1.68, 1.76], [-1, 3.1, 2.73], [1.34, 3.53, 3.42], [1.95, 2.19, 2.25]]);
	b.hull(paint, [0, 0, 0], [
		[-1.39, 2.35, 2.2], [-.63, 3.19, 3.28, -.23], [.83, 3.95, 3.82, -.16], [1.59, 3, 3.25],
	]);
	// Greenhouse and inset windscreen.
	b.hull(trim, [0, cab, nose], [[-1.03, 1.92, 1.8], [-.51, 2.06, 2.6], [.92, 1.62, 1.77, .24]]);
	b.hull(glass, [0, cab, nose], [[-.23, 2.01, 2.24, -.24], [.62, 1.63, 1.54, .03]], 'glass');
	b.hull(paint, [0, cab, nose], [[.62, 1.89, 2, .02], [.95, 1.51, 1.6, .18]]);
	b.hull(paint, [0, cab, nose], [[-1.05, 1.1, 1.44, -.27], [-.52, 2.28, 2.65], [-.24, 2.16, 2.73]]);
	b.box(dark, [0, cab + .19, nose - 1.092], [.088, 1.1, .12], 'metal', [.57]);
	b.box(trim, [0, cab - .4, nose - 1.357], [1.26, .24, .116], 'grate');
	b.box(steel, [0, -.6, -1.965], [1.24, .66, .14], 'grate');
	b.tube(dark, [0, -.23, 0], .5, 5.54, 'x');
	b.box(trim, [0, .17, 1.91], [1.8, 2.8, .71], 'armor');
	b.box(steel, [0, -.17, 2.28], [1.3, 1.35, .13], 'fan');
	b.box(band, [0, 1.02, 2.29], [1.08, .78, .09], serial);
	b.box(orange, [0, -1.13, 2.28], [1.03, .24, .045], 'hazard');
	for (const s of sides) {
		b.box(iron, [s * .55, cab + .21, nose - 1.049], [.075, 1.12, .13], 'metal', [.61]);
		b.box(steel, [s * .78, -.49, -1.7], [.28, 1.05, .22], 'plate', [-.54, 0, .35 * s]);
		// Shoulder shells are layered over the collar so the gun pivots stay visible.
		const x = s * 1.88 * mass;
		const roof = heavy ? 2.86 : scout ? 1.25 : siege ? 1.82 : 2.2;
		b.hull(trim, [x, 0, 0], [[-1, 1.17, 2.09], [.8, 1.89, 3.12], [roof, 1.56, 2.68]]);
		b.hull(paint, [x, 0, 0], [[-.67, 1.24, 1.93, -.88], [.45, 1.77, 2.47, -.71], [roof - .14, 1.6, 2.03, -.38]]);
		b.hull(band, [x, 0, 0], [[.18, 1.74, 2.5, -.77], [.5, 1.8, 2.53, -.72]], 'metal');
		b.box(iron, [x, .97, scout ? -1.62 : -1.84], [.97, .43, scout ? .68 : .38], 'grate', [.25]);
		b.box(dark, [x, .62, -1.93], [.85, .24, .31], 'metal');
		b.box(light, [x, .62, -2.092], [.61, .105, .061], 'signal');
		b.box(trim, [x, -.11, -1.99], [.95, .39, .13], 'plate', [-.09]);
		b.box(orange, [x, -.11, -2.066], [.72, .19, .024], 'hazard', [-.09]);
		b.tube(iron, [x + s * .74, 1.03, -.1], .62, 1.04, 'x');
		b.tube(steel, [x + s * 1.23, 1.03, -.1], .47, .24, 'x');
		if (heavy || kind === 'vanguard') {
			const top = heavy ? 3.13 : 2.61;
			b.hull(paint, [x + s * .94, 0, -.08], [
				[1.59, 2.12, 3.08], [top - .34, 1.95, 2.73, .12], [top, 1.72, 2.39, .23],
			]);
			b.box(band, [x + s * 1.12, top + .02, .28], [.43, .044, 2.21]);
			b.box(trim, [x + s * .98, 1.98, 1.45], [1.56, .61, .073], 'grate', [-.21]);
			b.box(iron, [x + s * .92, 1.94, -1.49], [1.19, .47, .14], 'grate', [.35]);
			b.box(orange, [x + s * 1.06, top - .42, 1.436], [.94, .24, .055], 'hazard');
			b.box(trim, [x + s * 1.92, 1.94, 0], [.21, .67, 1.97], 'armor');
		}
		// Aft service sponsons and independent heat exchangers.
		const pod = s * 1.48 * mass;
		b.hull(trim, [pod, 0, 1.69], [[-1.42, .88, 1.09], [-.26, 1.48, 1.72, .06], [roof, 1.24, 1.31]]);
		b.box(steel, [pod, .59, 2.5], [.97, 1.31, .115], 'grate', [-.105]);
		b.box(orange, [pod, -.34, 2.56], [.79, .12, .064], 'signal');
		b.box(paint, [pod, -.91, 2.31], [.93, .82, .156], 'plate', [.41]);
		b.tube(rubber, [pod, roof + .06, 1.8], .43, .28);
		b.tube(steel, [pod, roof + .17, 1.8], .37, .15);
		b.tube(dark, [pod, roof + .255, 1.8], .3, .053);
		b.box(iron, [pod, 1.38, 2.34], [.91, .26, .21]);
		b.box(light, [pod, 1.39, 2.45], [.68, .095, .085], 'signal');
		b.tube(iron, [pod + s * .54, .38, 2.36], .096, 1.84);
		b.box(band, [pod + s * .57, -.41, 2.36], [.19, .19, .23]);
		if (knee > 0) b.box(paint, [x, 1.96, .82], [.37, 2.26, .93], 'plate', [.52]);
	}
	const aerial = siege ? 2.61 : heavy ? 1.12 : 1.8;
	b.tube(dark, [-.82, 1.87, 1.42], .19, .94);
	b.tube(steel, [-.82, 2.18 + aerial / 2, 1.42], .049, aerial, 'y', .017);
	b.box(trim, [.42, 2.17, .04], [.86, .64, .92], 'armor');
	b.box(light, [.42, 2.22, -.44], [.54, .21, .071], 'signal');
};

const ordnance = function (b: Foundry, kind: Rig, slot: 0 | 1, length: number, p: Paint) {
	const gun = specs[kind].guns[slot].kind;
	const side = slot === 0 ? 1 : -1;
	b.tube(iron, [side * -.56, .41, 0], .6, 1.48, 'x');
	b.hull(dark, [0, 0, 0], [[-.7, 1.18, 1.52], [.59, 1.52, 1.96], [1.29, 1.05, 1.11]]);
	b.tube(steel, [side * .61, .53, .07], .33, .45, 'x');
	if (gun === 'lrm' || gun === 'rockets') {
		const long = gun === 'lrm';
		const cols = long ? 3 : 2, rows = long ? 4 : 3;
		const w = cols * .61 + .53, h = rows * .61 + .53;
		const mid = (1.98 - length) / 2;
		b.hull(p.trim, [0, 0, mid], [[-h / 2, w, length + 1.8], [h / 2, w, length + 1.8]], 'armor');
		b.box(iron, [0, 0, -length + .1], [w - .47, h - .48, .16], 'plate');
		b.box(steel, [0, 0, 1.93], [w - .59, h - .51, .18], 'grate');
		for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
			const x = (j - (cols - 1) / 2) * .61, y = (i - (rows - 1) / 2) * .61;
			b.tube(steel, [x, y, -length + .08], .28, .29, 'z');
			b.tube(rubber, [x, y, -length - .071], .235, .048, 'z');
			b.tube(orange, [x, y, -length - .109], .055, .097, 'z', .13);
		}
		b.box(p.band, [0, h / 2, -.02], [w * .62, .03, 1.16], 'roundel');
		for (const s of sides) b.box(p.paint, [w / 2 * s, 0, mid], [.1, h * .81, 2.31], 'stripe');
		b.box(orange, [0, -h / 2 + .12, 1.924], [w * .72, .21, .06], 'hazard');
		return;
	}
	b.hull(p.paint, [0, 0, 0], [[-.85, 1.34, 2.82], [-.15, 1.74, 3.5], [.82, 1.4, 2.95]]);
	b.box(p.band, [0, -.1, .95], [1.74, .72, .41], 'metal');
	b.box(steel, [0, .08, 1.716], [1.17, 1, .17], 'grate');
	b.box(p.light, [0, -.59, 1.63], [.7, .12, .06], 'signal');
	b.box(p.trim, [side * .81, .01, -.42], [.35, 1.1, 1.32], 'armor');
	b.tube(steel, [side * .88, -.58, -.42], .105, 1.76, 'z');
	if (gun === 'laser') {
		b.hull(p.trim, [0, 0, -length + 1.07], [[-.56, .91, 2], [.38, 1.06, 2]]);
		for (let i = 0; i < 5; i++) b.box(iron, [0, .32, -length + .34 + i * .3], [1.28, .35, .21]);
		b.box(rubber, [0, -.09, -length + .066], [.74, .69, .21]);
		b.box(0x69edff, [0, -.09, -length - .052], [.5, .39, .071], 'signal');
	} else for (const x of kind === 'bastion' ? [-.34, .34] : [0]) {
		const r = gun === 'cannon' ? .39 : .24;
		b.tube(dark, [x, 0, -length / 2], r * .79, length, 'z');
		b.tube(iron, [x, 0, -1.97], r * 1.29, 1.24, 'z');
		b.tube(steel, [x, 0, -2.39], r * 1.36, .12, 'z');
		b.tube(iron, [x, 0, -length + .33], r, .69, 'z');
		b.tube(orange, [x, 0, -length + .66], r * 1.02, .11, 'z');
		b.tube(rubber, [x, 0, -length - .03], r * .69, .05, 'z');
	}
};

const walkingGear = function (s: number, part: Piece, p: Paint) {
	const thigh = part('thigh' + s, function (b) {
		b.wearOffset = s * 1.5;
		b.tube(iron, [0, 0, 0], .6, 1.43, 'x');
		b.hull(dark, [0, 0, 0], [[-3, 1.07, 1.12], [-.34, 1.37, 1.4]]);
		b.hull(p.trim, [s * .14, 0, -.11], [[-2.4, 1.24, 1.37], [-1.8, 1.5, 1.64], [-.36, 1.59, 1.63]]);
		b.box(steel, [s * .56, -1.35, .73], [.68, 1.55, .07], 'grate');
		b.tube(iron, [-s * .34, -1.83, .69], .22, 1.8);
		b.tube(steel, [-s * .34, -2.4, .69], .135, 1.31);
		b.box(p.paint, [s * .81, -1.28, -.17], [.38, 1.6, 1.14], 'stripe');
		b.box(p.paint, [s * .27, -1.31, -.94], [.83, 1.27, .16], 'plate');
		b.box(orange, [s * .27, -1.61, -1.035], [.56, .17, .044], 'hazard');
	});
	const calf = part('calf' + s, function (b) {
		b.wearOffset = s * 1.5;
		b.dustLine(-4.1, -.35);
		b.tube(dark, [0, 0, 0], .66, 1.79, 'x');
		b.tube(steel, [s * .87, 0, 0], .48, .29, 'x');
		b.tube(iron, [s * 1.03, 0, 0], .29, .09, 'x');
		b.hull(iron, [0, 0, 0], [[-3.08, 1.22, 1.29], [-.42, 1.33, 1.29]]);
		b.hull(p.paint, [0, 0, -.57], [[-2.75, 1.18, 1.11], [-.66, 1.79, 1.65], [.42, 1.38, 1.16]]);
		b.hull(p.band, [0, 0, -.59], [[-.97, 1.75, 1.6], [-.73, 1.8, 1.66]], 'metal');
		b.box(iron, [0, -1.81, -1.29], [.86, .96, .19], 'grate', [-.12]);
		b.box(p.trim, [0, -.23, -1.35], [1.06, .81, .22], 'plate', [.27]);
		b.box(p.band, [0, -.19, -1.469], [.69, .35, .046], 'roundel', [.27]);
		b.tube(steel, [s * .85, -1.75, -.64], .106, 1.61);
		for (const offset of [-.41, .41]) {
			b.tube(iron, [offset, -1.08, .67], .218, 1.33);
			b.tube(steel, [offset, -2.29, .67], .153, 1.18);
			b.tube(orange, [offset, -1.59, .67], .227, .14);
		}
		b.box(dark, [0, -2.57, .46], [1.34, .42, .86], 'armor');
	});
	const boot = part('boot' + s, function (b) {
		b.wearOffset = s * 1.5;
		b.dustLine(0, 2.4);
		b.hull(rubber, [0, 0, -.22], [[0, 1.98, 2.99], [.3, 2.05, 3.02]], 'tread');
		b.hull(iron, [0, 0, -.22], [[.29, 2.07, 3.07], [.69, 1.68, 2.78], [.97, 1.54, 1.87, .29]]);
		b.tube(steel, [0, .82, 0], .32, 1.82, 'x');
		for (const edge of [-.5, .5]) b.box(p.trim, [edge, .48, -1.36], [.89, .49, 1.19], 'armor', [-.24]);
		b.box(orange, [0, .52, 1.23], [1.08, .26, .13], 'hazard');
	});
	return {
		s, thigh, calf, boot, planted: new Vector3(), from: new Vector3(), swinging: false, yaw: 0,
	};
};

const down = new Vector3(0, -1, 0);
export const rigGait = function (u: Unit) {
	const speed = Math.hypot(u.vx, u.vz) * 12 / specs[u.kind].height;
	const effort = Math.min(1, (speed + Math.abs(u.turnRate) * 5) / 4);
	return { effort, cadence: Math.max(1.6 + effort, speed / 5.02) };
};

export const makeRig = function (kind: Rig, part: Piece, paint: Paint) {
	const root = new Group(), torso = new Group();
	const { mass, knee } = frames[kind];
	const scale = specs[kind].height / 12;
	root.scale.setScalar(scale);
	const pelvis = part('pelvis', function (b) {
		b.tube(iron, [0, 0, 0], .62, 3.48, 'x');
		b.hull(paint.trim, [0, 0, 0], [[-.64, 1.57, 1.78], [.24, 3.76, 2.53], [.72, 2.68, 2.21]]);
		b.tube(steel, [0, .89, 0], .93, 1.12);
		for (const h of [.65, .87, 1.09]) b.tube(dark, [0, h, 0], 1.05, .126);
		b.box(iron, [0, .04, 1.25], [1.4, .36, .12], 'grate');
		b.box(steel, [0, .095, -1.183], [1.7, .59, .24], 'grate', [-.24]);
		for (const s of sides) b.tube(iron, [s * 1.75, .05, .01], .56, .58, 'x');
	});
	const cab = part('cab', b => body(b, kind, paint));
	torso.add(cab);
	root.add(torso, pelvis);
	const feet = sides.map(function (s) {
		const leg = walkingGear(s, part, paint);
		root.add(leg.boot, leg.thigh, leg.calf);
		for (const section of [leg.boot, leg.thigh, leg.calf]) section.scale.set(mass, 1, mass);
		return leg;
	});
	const guns = ([0, 1] as const).map(function (slot) {
		const [x, y, z] = mounts[kind][slot];
		const barrel = part('gun' + slot, b => ordnance(b, kind, slot, z / scale, paint));
		barrel.position.set(x / scale, y / scale - 8.4, 0);
		torso.add(barrel);
		const weapon = specs[kind].guns[slot].kind;
		const front = -z / scale;
		const tip = weapon === 'laser' ? muzzle(barrel, 0, -.09, front - .088)
			: weapon === 'rockets' ? muzzle(barrel, .305, 0, front - .157)
			: weapon === 'lrm' ? muzzle(barrel, 0, .305, front - .157)
			: muzzle(barrel, kind === 'bastion' ? .34 : 0, 0, front - .055);
		return { barrel, slot, tip, elevation: weapon === 'lrm' ? lrmElevation : 0 };
	});
	const ankle = new Vector3(), hip = new Vector3(), bend = new Vector3(), reach = new Vector3();
	const segment = function (limb: typeof pelvis, start: Vector3, end: Vector3) {
		reach.subVectors(end, start);
		limb.position.copy(start);
		limb.scale.y = reach.length() / 3;
		limb.quaternion.setFromUnitVectors(down, reach.normalize());
	};
	const stance = (kind === 'hound' ? 1.67 : 1.49) * mass;
	const poseLegs = function (spread: number) {
		for (const { s, boot, thigh, calf } of feet) {
			hip.copy(pelvis.position);
			hip.x += s * stance;
			ankle.copy(boot.position);
			ankle.y += .8;
			reach.subVectors(ankle, hip);
			const offset = Math.sqrt(Math.max(.04, 9 - reach.lengthSq() / 4));
			reach.normalize();
			// As the hips slide back, release the knees outwards instead of
			// driving a trailing knee through the ground.
			bend.set(s * spread, .65 * spread, knee * (1 - spread));
			bend.addScaledVector(reach, -bend.dot(reach)).normalize().multiplyScalar(offset);
			bend.addScaledVector(hip, .5).addScaledVector(ankle, .5);
			segment(thigh, hip, bend);
			segment(calf, bend, ankle);
		}
	};
	let phase = 0, initialized = false;
	const pose = function (u: Unit, _time: number, dt: number) {
		const { effort, cadence } = rigGait(u);
		if (effort > .003) phase = (phase + cadence * dt) % 2;
		const swing = Math.sin(phase * Math.PI) * effort;
		const bob = -.21 * Math.cos(phase * 2 * Math.PI) * effort;
		const cos = Math.cos(u.hull), sin = Math.sin(u.hull);
		pelvis.position.set(.18 * swing, 5.68 + bob, 0);
		torso.rotation.y = u.hull - u.yaw;
		cab.rotation.set(.26 * u.pitch - .084 * u.speed / specs[kind].speed + u.recoil[0] * .055, 0, -.028 * swing);
		cab.position.z = u.recoil[0] * .13;
		for (const { barrel, slot, elevation } of guns) {
			barrel.rotation.x = u.pitch + elevation;
			barrel.position.z = u.recoil[slot] * (slot ? .18 : .35);
		}
		for (const foot of feet) {
			const { s, planted, from, boot } = foot;
			const t = (phase + (s === 1 ? 1 : 0)) % 2;
			const x = s * stance;
			const homeX = u.x + x * scale * cos, homeZ = u.z + x * scale * sin;
			const reset = !initialized || dt > .25 || Math.hypot(planted.x - homeX, planted.z - homeZ) > 5 * scale;
			if (reset) {
				planted.set(homeX, 0, homeZ);
				foot.yaw = u.hull;
				foot.swinging = false;
			}
			// Keep the boot in world space for the whole support phase, including turns.
			let lift = 0;
			if (t < 1 && effort > .003) {
				if (!foot.swinging) from.copy(planted);
				foot.swinging = true;
				const lead = (1.5 - t) / cadence;
				const look = u.hull + u.turnRate * lead;
				const blend = t * t * (3 - 2 * t);
				planted.x = from.x + (u.x + u.vx * lead + x * scale * Math.cos(look) - from.x) * blend;
				planted.z = from.z + (u.z + u.vz * lead + x * scale * Math.sin(look) - from.z) * blend;
				foot.yaw += angle(look - foot.yaw) * Math.min(1, dt * 13);
				lift = Math.sin(Math.PI * t) ** 2 * effort;
			} else foot.swinging = false;
			const dx = (planted.x - u.x) / scale, dz = (planted.z - u.z) / scale;
			const y = (u.terrain.ground(planted.x, planted.z) - u.y) / scale;
			boot.position.set(cos * dx + sin * dz, y + lift * .88, cos * dz - sin * dx);
			const c = Math.cos(foot.yaw), a = Math.sin(foot.yaw);
			const slope = (u.terrain.ground(planted.x + a, planted.z - c) - u.terrain.ground(planted.x - a, planted.z + c)) / 2;
			const bank = (u.terrain.ground(planted.x + c, planted.z + a) - u.terrain.ground(planted.x - c, planted.z - a)) / 2;
			boot.rotation.set(slope - .20 * lift, u.hull - foot.yaw - s * .065, bank, 'YXZ');
			// On a crest the downhill leg sets the maximum suspension height.
			const lateral = boot.position.x - pelvis.position.x - x;
			const drop = Math.sqrt(Math.max(0, 35.84 - lateral * lateral - boot.position.z ** 2));
			pelvis.position.y = Math.min(pelvis.position.y, drop + boot.position.y + .8);
		}
		torso.position.set(.12 * swing, 8.4 + (pelvis.position.y - 5.68) * .59, 0);
		poseLegs(0);
		initialized = true;
	};
	// Capture the last rendered stride, including a boot still in the air.
	const beginCollapse = function (u: Unit) {
		if (!initialized) pose(u, 0, 0);
		const hips = pelvis.position.clone(), chest = torso.position.clone();
		const aim = angle(torso.rotation.y);
		const side = Math.sin((u.incoming?.yaw ?? u.hull) - u.hull) >= 0 ? 1 : -1;
		const boots = feet.map(({ boot }) => ({ boot, height: boot.position.y, pitch: boot.rotation.x }));
		const weapons = guns.map(({ barrel, slot }) => ({ barrel, pitch: barrel.rotation.x, slot }));
		const floor = function (x: number, z: number) {
			const c = Math.cos(u.hull), s = Math.sin(u.hull);
			return (u.terrain.ground(u.x + scale * (x * c - z * s), u.z + scale * (z * c + x * s)) - u.y) / scale;
		};
		let settled = false;
		return function (age: number) {
			if (settled) return;
			const ease = (start: number, end: number) => MathUtils.smoothstep(age, start, end);
			const give = ease(0, .23), buckle = ease(.16, .83), slide = ease(.38, 1.23);
			const fall = ease(.46, 1.31), impact = ease(1.28, 1.41) - ease(1.41, 1.67);
			const tilt = side * (.19 * give + .13 * buckle - .21 * fall - .08 * impact);
			const pitch = -.13 * give + .39 * buckle + 1.16 * fall - .12 * impact;
			pelvis.position.copy(hips).lerp(bend.set(-side * .59, 1.54 + floor(-side * .59, 2.9), 2.9), buckle);
			pelvis.position.y += .22 * impact;
			pelvis.rotation.set(.53 * slide, 0, tilt * .55);
			torso.rotation.set(pitch, aim * (1 - slide) - side * .14 * slide, tilt, 'ZXY');
			torso.position.set(0, 2.72, 0).applyQuaternion(torso.quaternion).add(pelvis.position);
			torso.position.lerp(chest, 1 - give);
			// The rear deck and low shoulder arrest the fall on the local slope.
			const deck = floor(torso.position.x, torso.position.z) + 2.62;
			torso.position.y += (deck - torso.position.y) * ease(.97, 1.31) + .35 * impact;
			for (const { boot, height, pitch } of boots) {
				boot.position.y = MathUtils.lerp(height, floor(boot.position.x, boot.position.z), give);
				const { x, z } = boot.position;
				boot.rotation.x = MathUtils.lerp(pitch, (floor(x, z - 1) - floor(x, z + 1)) / 2, give);
			}
			poseLegs(ease(.22, .86));
			for (const { barrel, pitch, slot } of weapons) {
				const lag = slot * .14;
				barrel.rotation.x = MathUtils.lerp(pitch, -.63, ease(.17 + lag, 1.23 + lag)) - .17 * impact;
				barrel.rotation.z = (slot ? -1 : 1) * .24 * buckle;
			}
			settled = age >= 1.67;
		};
	};
	const frame = frames[kind];
	const seat = pilotSeat(cab, [0, frame.cab - .04, frame.nose + .9], guns.map(gun => gun.barrel));
	return { root, pose, beginCollapse, torso, seat, muzzles: guns.map(gun => gun.tip) };
};
