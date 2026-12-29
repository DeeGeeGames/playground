import { Group, Mesh, MeshBasicMaterial, MeshPhongMaterial } from 'three';
import { spec, weight } from './arsenal';
import { armorMaterial } from './armor';
import { buildCrawler } from './crawlers';
import { fuselage, type Cab } from './fuselage';
import { buildLeg } from './legs';
import { hardpoint, weapon, type Mount } from './mounts';
import { Plating, black, carbon, edge, iron, joint, sides, steel } from './plating';

interface Pattern {
	mount: Mount;
	second: Mount;
	cab: Cab;
	reverse: boolean;
	span: number;
}

// The second production run replaces the port mount and changes the forearms.
const patterns: readonly Pattern[] = [
	{ mount: 'fin', second: 'jet', cab: 'cockpit', reverse: true, span: 1.26 },
	{ mount: 'jet', second: 'rack', cab: 'optic', reverse: false, span: 1.32 },
	{ mount: 'dish', second: 'fin', cab: 'helmet', reverse: true, span: 1.3 },
	{ mount: 'plate', second: 'gun', cab: 'bunker', reverse: true, span: 1.4 },
	{ mount: 'shield', second: 'dish', cab: 'helmet', reverse: false, span: 1.54 },
	{ mount: 'rail', second: 'plate', cab: 'cockpit', reverse: true, span: 1.43 },
	{ mount: 'rack', second: 'jet', cab: 'optic', reverse: false, span: 1.48 },
	{ mount: 'rack', second: 'gun', cab: 'spear', reverse: true, span: 1.73 },
	{ mount: 'drum', second: 'gun', cab: 'bunker', reverse: true, span: 1.72 },
	{ mount: 'jet', second: 'rail', cab: 'cockpit', reverse: false, span: 1.57 },
	{ mount: 'stack', second: 'drum', cab: 'optic', reverse: true, span: 1.81 },
	{ mount: 'fin', second: 'rack', cab: 'helmet', reverse: false, span: 1.59 },
	{ mount: 'rack', second: 'drum', cab: 'bunker', reverse: true, span: 1.83 },
	{ mount: 'shield', second: 'stack', cab: 'cockpit', reverse: false, span: 1.95 },
	{ mount: 'rail', second: 'gun', cab: 'bunker', reverse: false, span: 1.77 },
	{ mount: 'drum', second: 'shield', cab: 'optic', reverse: false, span: 1.9 },
	{ mount: 'plate', second: 'fin', cab: 'helmet', reverse: false, span: .94 },
];

export const buildRig = function (id: number, enemy: boolean) {
	const tier = weight(id), suit = tier === 4, variant = id % 2 === 1;
	const paint = enemy ? (variant ? 0x4f6067 : 0x394f5b) : (variant ? 0x787363 : 0x797b65);
	const trim = enemy ? 0x973e33 : variant ? 0x995233 : 0xb4512a;
	const lamp = enemy ? 0xed433b : 0x74dbe2;
	const root = new Group();
	const metal = armorMaterial();
	const lit = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
	let canopy: MeshPhongMaterial | undefined;
	const finish = function (pose: ReturnType<typeof buildCrawler>) {
		pose(0, 0, false, 0, 0, 0, false, 0);
		return {
			root,
			pose,
			dispose() {
				root.removeFromParent();
				root.traverse(function (object) {
					if (object instanceof Mesh) object.geometry.dispose();
				});
				canopy?.dispose();
				metal.dispose();
				lit.dispose();
			},
		};
	};
	if (tier === 5) return finish(buildCrawler(id, root, metal, lit, paint, lamp, trim));
	const pattern = patterns[Math.floor(id / 2)];
	if (!pattern) throw new Error('Missing chassis');
	const mass = ([.81, .94, 1.06, 1.2, .68] as const)[tier];
	const { span, cab } = pattern;
	const hips = joint(root, 0, 2.95, 0);
	const hull = joint(hips, 0, 1.36, 0);
	const belt = new Plating();
	belt.drum(0, .04, .03, .32, 1.98, carbon, 'x');
	belt.shell('y', paint, [
		[-.44,0,-.29,.65,.53],[-.16,0,-.17,1.43,1.19,.61],
		[.12,0,-.04,1.81,1.35,.63],[.31,0,0,1.25,.91],
	]);
	belt.drum(0, .44, 0, .61, .39, steel, 'y');
	for (const y of [.34, .46, .58]) belt.drum(0, y, 0, .65, .071, carbon, 'y');
	for (const s of sides) {
		belt.shell('y', iron, [[-.24,.85*s,-.07,.41,.59],[.05,.94*s,-.02,.59,1.15],[.31,.81*s,.06,.42,.83]]);
		belt.drum(s*1.11,.014,.029,.22,.15,steel,'x');
		belt.drum(s*1.19,.014,.029,.148,.095,carbon,'x');
	}
	belt.fit(hips, metal).scale.set(mass, 1, mass);
	const chassis = joint(hull, 0, 0, 0);
	chassis.scale.set(mass, suit ? .91 : 1, mass);
	const core = new Plating(), lights = new Plating(), glass = new Plating();
	fuselage(core, glass, lights, id, paint, trim, lamp, cab);
	canopy = new MeshPhongMaterial({ vertexColors: true, shininess: 16, specular: 0xafc6c5, emissive: 0x04151a });
	glass.fit(chassis, canopy);
	const legs: ReturnType<typeof buildLeg>[] = [];
	const arms: { arm: Group; shoulder: Group; wrist: Group; side: number }[] = [];
	for (const side of sides) {
		legs.push(buildLeg(hips, metal, side, pattern.reverse, mass, paint, trim));
		const shoulder = joint(hull, span * side, .42, 0);
		shoulder.scale.setScalar(suit ? .62 : Math.min(1.08, mass));
		const mount = new Plating();
		mount.drum(-.26 * side, -.02, 0, .36, 1.21, iron, 'x');
		let pod = variant && side < 0 ? pattern.second : pattern.mount;
		if (suit) pod = variant ? 'fin' : 'plate';
		if (cab === 'spear' && side > 0) pod = 'mantle';
		hardpoint(mount, pod, side, paint, trim);
		mount.fit(shoulder, metal);
		const arm = joint(hull, span * side, .4, 0);
		arm.scale.set(suit ? .65 : mass, 1, suit ? .76 : 1);
		const upper = new Plating();
		upper.shell('y', iron, [[-.97,.075*side,.05,.42,.48],[-.5,.132*side,.25,.48,.52],[0,0,.08,.62,.72]]);
		upper.shell('y', paint, [[-.83,.28*side,.18,.24,.33],[-.48,.33*side,.19,.41,.71],[-.11,.28*side,.04,.43,.94]]);
		upper.hose([[.36*side,-.14,.17], [.65*side,-.37,.44], [.67*side,-.74,.52], [.44*side,-1,.39]], .066, carbon);
		upper.drum(.45*side, -.88, .09, .21, .12, steel, 'x');
		upper.drum(.53*side, -.88, .09, .15, .12, black, 'x');
		upper.drum(.44*side, -.35, -.14, .079, .77, edge, 'y');
		upper.drum(.44*side, -.38, -.14, .105, .31, steel, 'y');
		upper.fit(arm, metal);
		const wrist = joint(arm, 0, -1.06, -.04);
		const gun = new Plating();
		if (suit && side < 0) {
			gun.plate(0, 0, -.23, .69, .61, 1.03, paint);
			gun.plate(0, 0, -.89, .58, .45, .49, iron);
		} else {
			const guns = spec(id).guns;
			const secondary = guns[2] === 'bomb' || guns[2] === 'mine' ? guns[1] : guns[2];
			weapon(gun, side > 0 || suit ? guns[0] : secondary, paint, trim);
			gun.hose([[.31*side,.31,-.74], [.46*side,.54,-.6], [.47*side,.53,-.18], [.33*side,.29,.07]], .045, carbon);
		}
		gun.fit(wrist, metal);
		arms.push({ arm, shoulder, wrist, side });
	}
	core.fit(chassis, metal);
	lights.fit(chassis, lit);
	const jets = joint(chassis, 0, -.04, 1.76);
	const exhaust = new Plating();
	for (const side of sides) exhaust.drum(.73 * side, 0, .7, .22, 1.4, lamp, 'z', .02);
	exhaust.fit(jets, lit);
	const pose = function (stride: number, speed: number, airborne: boolean, recoil: number, twist: number, pitch: number, boost: boolean, hit: number) {
		const gait = airborne ? 0 : speed;
		const rock = Math.sin(stride) * gait;
		hips.position.y = 2.95 - .13 * Math.cos(stride * 2) * gait - .08 * recoil;
		for (const leg of legs) leg(stride, speed, airborne);
		hull.rotation.set(pitch * .58 - .065 - .1 * gait + .11 * recoil + .07 * hit, twist, .036 * rock, 'YXZ');
		hull.position.z = recoil * .16 - gait * .08;
		for (const { arm, shoulder, wrist, side } of arms) {
			shoulder.position.z = recoil * .19;
			shoulder.rotation.x = pitch * .42 + .065 + .1 * gait;
			arm.rotation.x = side * .15 * rock - .09 * recoil;
			wrist.rotation.x = pitch * .42 + .065 + .1 * gait - arm.rotation.x;
			wrist.position.z = -.04 + .35 * recoil;
		}
		jets.visible = boost;
		jets.scale.z = .96 + .18 * Math.sin(stride * 6);
		metal.emissive.setRGB(hit * .87, hit * .47, hit * .24);
	};
	return finish(pose);
};
