import { AdditiveBlending, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Material, type Quaternion } from 'three';
import { dark, Foundry, iron, ivory, orange, rubber, sides, steel } from './model-foundry';
import type { Kind, WeaponKind } from './types';

const slate = 0x496273;
const seal = 0x0f1518;

// Recoil is set by the firing simulation. The luminous gas is anchored to the
// recoiling muzzle, including during tactical slow motion.
export const muzzleLights = function () {
	const halo = document.createElement('canvas');
	halo.width = halo.height = 128;
	const ctx = halo.getContext('2d');
	if (!ctx) throw new Error('Unable to draw muzzle flash');
	const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
	gradient.addColorStop(0, '#ffffffff');
	gradient.addColorStop(.13, '#ffffffdc');
	gradient.addColorStop(.42, '#ffffff52');
	gradient.addColorStop(1, '#ffffff00');
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, 128, 128);
	const map = new CanvasTexture(halo);
	const surface = new PlaneGeometry();
	return function (x: number, y: number, z: number, size: number, beam = false) {
		const glow = new Mesh(surface, new MeshBasicMaterial({
			color: beam ? 0x79eeff : 0xffbf5e, map, depthWrite: false, transparent: true,
			blending: AdditiveBlending,
		}));
		glow.position.set(x, y, z);
		const light = function (recoil: number) {
			const f = Math.max(0, recoil * 4.5 - 3.5);
			glow.visible = f > 0;
			glow.scale.set(size * Math.sqrt(f), size * 1.21 * Math.sqrt(f), 1);
			glow.material.opacity = f;
		};
		return { glow, light };
	};
};
type Lights = ReturnType<typeof muzzleLights>;

// The exterior hardpoints project into the side windows. Model the recoil
// sled and its action separately so the breech moves inside its mounting.
export const hardpoint = function (unit: Kind, weapon: WeaponKind, side: number, material: Material, lights: Lights) {
	const b = new Foundry(12);
	const loader = weapon === 'rockets' || weapon === 'lrm' || weapon === 'missile';
	const beam = weapon === 'laser';
	const heavy = unit === 'bastion';
	const tubeX = .092, tubeY = .178, tubeZ = -.944;
	const anchor = new Group();
	const assembly = new Group();
	const sled = new Foundry();
	sled.hull(dark, [0, -.13, .06], [[-.32, .39, .86], [.04, .44, .88], [.11, .35, .69]]);
	sled.box(slate, [0, -.038, -.12], [.373, .208, .58], 'armor');
	for (const sign of sides) {
		sled.tube(steel, [sign * .168, .035, -.12], .028, .72, 'z');
		sled.tube(iron, [sign * .168, .035, -.078], .037, .34, 'z');
	}
	anchor.add(new Mesh(sled.geometry(), material), assembly);
	if (loader) {
		const size = weapon === 'lrm' ? .49 : .42;
		b.hull(slate, [0, .08, -.244], [[-.155, size * .82, .86], [-.11, size, .92], [.15, size, .92], [.185, size * .9, .89]]);
		b.box(iron, [0, .269, -.344], [size * .64, .016, .49], 'grate');
		b.box(orange, [0, .269, -.626], [size * .94, .019, .063], 'hazard');
		b.box(ivory, [0, .269, -.031], [size * .66, .016, .052]);
		b.box(orange, [-side * size * .5, .116, -.32], [.009, .08, .36], 'hazard');
		for (const sign of sides) {
			// Expose the upper pair beyond the shroud so the inboard launch
			// tube and its flash are visible on either side of the cockpit.
			b.tube(iron, [sign * tubeX, tubeY, tubeZ + .156], .084, .312, 'z');
			b.tube(steel, [sign * tubeX, tubeY, tubeZ + .034], .09, .068, 'z');
			b.tube(orange, [sign * tubeX, tubeY, tubeZ + .094], .086, .027, 'z');
			b.tube(iron, [sign * .083, -.002, -.754], .062, .15, 'z');
			b.box(steel, [sign * .103, .206, -.69], [.049, .057, .092]);
		}
	} else if (beam) {
		b.hull(iron, [0, .05, -.45], [[-.076, .242, .99], [.031, .297, 1.07], [.15, .217, .92]]);
		for (let i = 0; i < 7; i++) b.box(dark, [0, .19, -.46 - i * .073], [.274, .062, .042], 'plate');
		for (const s of sides) b.box(0x49bacc, [s * .144, .082, -.64], [.015, .026, .58], 'indicator');
		b.box(steel, [0, .08, -.943], [.27, .18, .107], 'armor');
	} else {
		b.hull(slate, [0, .071, -.09], [[-.125, .3, .48], [.085, .366, .58], [.16, .24, .44]]);
		b.box(iron, [0, .227, -.079], [.18, .019, .36], 'grate');
		for (const x of heavy ? [-.085, .085] : [0]) {
			const r = heavy ? .059 : .087;
			b.tube(dark, [x, .076, -.716], r, 1.193, 'z');
			b.tube(iron, [x, .076, -.457], r * 1.34, .491, 'z');
			b.tube(steel, [x, .076, -.59], r * 1.42, .037, 'z');
			b.tube(slate, [x, .076, -1.237], r * 1.19, .186, 'z');
			b.tube(orange, [x, .076, -1.162], r * 1.23, .029, 'z');
			b.tube(rubber, [x, .076, -1.326], r * 1.21, .044, 'z');
			for (let i = 0; i < 4; i++) b.tube(iron, [x, .076, -.774 - i * .05], r * 1.1, .027, 'z');
		}
	}
	assembly.add(new Mesh(b.geometry(), material));
	const { glow, light } = loader ? lights(-side * tubeX, tubeY, tubeZ, .69)
		: lights(heavy && !beam ? .085 : 0, .08, beam ? -1 : -1.35, .69, beam);
	assembly.add(glow);
	const base = unit === 'tank' ? .71 : unit === 'heli' ? 1.14 : loader ? 1.137 : 1.25;
	const height = unit === 'tank' ? -.915 : loader ? -.963 : -.987;
	const pose = function (recoil: number, shift: number, sway: number, aim: Quaternion) {
		assembly.position.z = recoil * (loader ? .056 : .143);
		if (weapon === 'lrm') {
			// Center the firing tube in a vertical plane through the eye, then
			// swing the whole plane out to the side window. The projected bore
			// stays vertical through recoil and clears the canopy before guidance.
			anchor.rotation.set(0, -side * .44 + sway, 0);
			anchor.position.set(side * tubeX, height + shift, -1.7).applyQuaternion(anchor.quaternion);
			anchor.rotateX(.92);
		} else {
			anchor.position.set(side * (base - .065) - sway, height + shift, -1.44);
			anchor.quaternion.copy(aim);
		}
		light(recoil);
	};
	return { anchor, pose, glow };
};

export const carbine = function (material: Material, lights: Lights) {
	const b = new Foundry(12);
	const root = new Group();
	// Gas block, ported brake, heat shield and raised front sight.
	b.tube(rubber, [0, 0, -.35], .037, .71, 'z');
	b.tube(iron, [0, 0, -.619], .048, .174, 'z');
	for (let i = 0; i < 3; i++) b.tube(dark, [0, 0, -.67 + i * .041], .051, .021, 'z');
	b.hull(iron, [0, 0, -.16], [[-.088, .082, .56], [-.034, .129, .55], [.043, .112, .491], [.075, .07, .48]]);
	b.box(dark, [0, .067, -.269], [.078, .074, .085], 'plate');
	b.box(orange, [0, .11, -.268], [.026, .02, .044], 'indicator');
	for (let i = 0; i < 9; i++) b.box(rubber, [0, .076, -.196 + i * .026], [.087, .022, .014]);
	// Upper and lower receiver, charging handle, selector gate and buttstock.
	b.hull(slate, [0, 0, .212], [[-.139, .118, .58], [-.064, .145, .636], [.053, .143, .636], [.084, .105, .622]]);
	b.box(iron, [-.067, .006, .234], [.028, .075, .419], 'plate');
	b.box(seal, [-.085, .01, .189], [.012, .024, .273]);
	b.box(steel, [-.096, .011, .166], [.032, .016, .193]);
	b.tube(iron, [-.107, .015, .269], .015, .104, 'x');
	b.box(dark, [0, .081, .286], [.101, .055, .434]);
	for (let i = 0; i < 13; i++) b.box(rubber, [0, .107, .223 + i * .022], [.124, .018, .012]);
	b.box(dark, [0, -.143, .124], [.107, .24, .193], 'grate', [.21]);
	b.box(seal, [0, -.024, .55], [.127, .183, .298], 'stripe');
	// Open sight hood. Keep the lens clear so the player can see through the rifle.
	b.box(rubber, [0, .115, .086], [.148, .048, .164], 'armor');
	b.box(iron, [0, .137, .094], [.183, .036, .112], 'plate');
	for (const s of sides) {
		b.box(dark, [s * .081, .197, .093], [.021, .104, .088], 'plate', [0, 0, .109 * s]);
		b.box(iron, [s * .064, .258, .098], [.021, .059, .092], 'metal', [0, 0, .568 * s]);
		b.tube(iron, [s * .1, .168, .095], .036, .049, 'x');
		b.tube(rubber, [s * .122, .168, .095], .029, .011, 'x');
	}
	b.box(iron, [0, .279, .097], [.119, .02, .093], 'plate');
	b.box(0x78e5fa, [0, .142, .153], [.046, .009, .003], 'indicator');
	// Left forearm, knuckle guards, padded glove and wrapped fingertips.
	b.hull(0x545542, [-.18, -.212, -.013], [[-.221, .137, .211, .39, -.185], [-.172, .152, .182, .265, -.11], [.099, .12, .149, -.04, .09]]);
	b.box(dark, [-.13, -.135, -.012], [.144, .084, .156], 'metal', [.67, -.21, -.57]);
	b.hull(0x474b42, [-.074, -.073, -.071], [[-.071, .11, .157], [.034, .089, .162], [.101, .071, .141]]);
	b.box(0x6d6c56, [-.114, -.039, -.074], [.04, .101, .112], 'plate', [0, 0, -.14]);
	for (let i = 0; i < 4; i++) b.box(0x35393a, [-.076, .012, -.133 + i * .038], [.061, .043, .031], 'metal', [0, 0, -.31]);
	const { glow, light } = lights(0, 0, -.708, .32);
	root.add(new Mesh(b.geometry(), material), glow);
	return { root, light, glow };
};
