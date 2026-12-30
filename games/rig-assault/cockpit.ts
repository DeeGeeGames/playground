import {
	AdditiveBlending, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry,
	type Material, type Object3D, type PerspectiveCamera,
} from 'three';
import { isRig, specs } from './armory';
import { dark, Foundry, iron, ivory, orange, rubber, sides, steel } from './model-foundry';
import { rigGait } from './model-rigs';
import type { Kind, Unit } from './types';

const black = 0x0b1014, frame = 0x303d42, slate = 0x465964, ice = 0x6ddddf;

const canopy = function (b: Foundry, kind: Kind) {
	const air = kind === 'heli', narrow = kind === 'tank' || kind === 'turret';
	const baseX = air ? .84 : narrow ? .961 : .803;
	const baseY = narrow ? .695 : air ? .87 : .821;
	const width = air ? .038 : narrow ? .084 : .064;
	const corner = isRig(kind) ? -.655 : -.512;
	for (const s of sides) {
		// Stepped pressure seals, structural rails and a cable channel on the cabin side.
		const brace = function (x: number, y: number, x2: number, y2: number) {
			const len = Math.hypot(x2 - x, y2 - y), turn = Math.atan2(y2 - y, (x2 - x) * s);
			const bar = function (t: number, offset: number, depth: number, length: number, span: number, color: number) {
				b.box(color, [
					(x + t * (x2 - x)) * s * depth - Math.sin(turn) * offset,
					(y + t * (y2 - y)) * depth + Math.cos(turn) * offset, -depth,
				], [length * depth, span, .032], 'metal', [0, 0, turn]);
			};
			bar(.5, 0, 1.024, len + .047, width * 1.64, black);
			bar(.5, 0, 1, len, width * 1.36, iron);
			bar(.5, 0, .983, len, width, dark);
			bar(.5, 0, .969, len, width * .46, black);
			bar(.5, 0, .956, len, width * .22, slate);
			bar(.5, width * .48, .967, len, width * .073, steel);
			for (const t of [.16, .25, .86]) {
				bar(t, 0, .95, .029, width * 1.15, rubber);
				bar(t, 0, .943, .013, width * .97, steel);
			}
			if (!air) for (let j = 0; j < 4; j++) bar(.69 + j * .023, 0, .943, .013, width * .54, orange);
		};
		brace(1.048, corner - .028, baseX, baseY);
		brace(baseX, baseY, narrow ? .21 : .286, narrow ? .972 : 1.095);
		brace(1.041, corner + .012, .51, -.996);
		// Locking lugs, padded liners, yellow release levers and slotted bolts.
		for (const [x, y] of [[baseX, baseY], [1.007, corner]] as const) {
			b.box(black, [s * x * .99, y * .99, -.99], [width * 2.49, .186, .107], 'plate', [0, 0, -.3 * s]);
			b.box(frame, [s * x * .959, y * .959, -.959], [width * 2.15, .158, .117], 'armor', [0, 0, -.3 * s]);
			for (const [r, z, color] of [[1.02, .905, rubber], [.79, .887, steel], [.59, .87, iron], [.29, .855, black]] as const) {
				b.tube(color, [s * x * z, y * z, -z], width * r, .031, 'z');
			}
		}
		if (narrow) {
			b.box(frame, [s * .732, .932, -.962], [.71, .369, .126], 'armor', [0, 0, -.258 * s]);
			b.box(iron, [s * .719, .861, -.894], [.392, .128, .062], 'grate', [0, 0, -.258 * s]);
		} else {
			b.box(dark, [s * .884, .767, -.965], [.116, .246, .135], 'plate', [0, 0, .221 * s]);
			b.box(orange, [s * .879, .718, -.934], [.034, .159, .111], 'hazard', [0, 0, .221 * s]);
		}
	}
};

const consoleDeck = function (b: Foundry, kind: Kind) {
	const rig = isRig(kind);
	b.box(black, [0, -.677, -.651], [1.47, .302, .126]);
	b.box(frame, [0, -.572, -.658], [1.42, .103, .143], 'armor');
	b.box(rubber, [0, -.532, -.648], [1.41, .047, .122]);
	b.box(iron, [0, -.512, -.702], [1.35, .013, .043]);
	b.hull(dark, [0, -.513, -.667], [[-.174, .49, .21], [.113, .317, .17], [.13, .287, .135]], 'plate');
	b.box(black, [0, -.41, -.647], [.28, .036, .137]);
	b.box(steel, [0, -.407, -.712], [.261, .011, .035]);
	for (const s of sides) {
		const bank = s * .364, tilt = (rig ? .033 : .156) * s;
		b.box(black, [bank, -.506, -.621], [.433, .179, .153], 'metal', [0, 0, tilt]);
		b.box(frame, [bank, -.493, -.616], [.414, .164, .149], 'armor', [0, 0, tilt]);
		b.box(dark, [bank, -.412, -.61], [.427, .031, .165], 'plate', [0, 0, tilt]);
		b.box(steel, [bank, -.399, -.675], [.41, .008, .052], 'metal', [0, 0, tilt]);
		// A lower sill leaves room to see the arm guns below the rig's cab.
		const sill = rig ? -.472 : -.335;
		b.box(black, [s * .531, sill - .123, -.598], [.302, .278, .167], 'metal', [0, 0, .327 * s]);
		b.box(slate, [s * .508, sill - .114, -.594], [.269, .268, .166], 'armor', [0, 0, .327 * s]);
		b.box(iron, [s * .501, sill - .007, -.591], [.256, .045, .176], 'grate', [0, 0, .327 * s]);
		b.box(rubber, [s * .503, sill, -.646], [.271, .022, .119], 'metal', [0, 0, .327 * s]);
		b.box(orange, [s * .45, sill - .039, -.503], [.094, .026, .019], 'hazard', [0, 0, .327 * s]);
		const x = s * .227;
		b.box(rubber, [x, -.446, -.536], [.146, .091, .056], 'plate');
		b.box(black, [x, -.443, -.507], [.119, .071, .012]);
		for (let j = 0; j < 4; j++) {
			b.box(dark, [x + (j - 1.5) * .027, -.458, -.494], [.022, .027, .019], 'plate');
			b.box(j === 3 ? orange : ice, [x + (j - 1.5) * .027, -.426, -.499], [.016, .006, .009], 'indicator');
		}
		b.box(steel, [s * .33, -.452, -.531], [.071, .065, .038], 'grate');
		b.box(rig ? ivory : orange, [s * .324, -.407, -.533], [.061, .019, .037], 'hazard');
		b.box(frame, [s * .148, -.456, -.536], [.152, .168, .119], 'armor');
		b.box(iron, [s * .148, -.377, -.536], [.155, .024, .133], 'plate');
		b.box(rubber, [s * .148, -.365, -.548], [.145, .014, .129]);
	}
};

// The gauge bezel and indicator share a local axis. Keep it round as the
// surrounding instrument deck adjusts to wider windscreens.
const dial = function (material: Material, side: number) {
	const face = new Foundry(32);
	face.tube(black, [0, 0, 0], .068, .048, 'z');
	face.tube(slate, [0, 0, .023], .06, .018, 'z');
	face.tube(black, [0, 0, .033], .054, .006, 'z');
	for (let j = 0; j <= 12; j++) {
		const a = (j - 6) * .365;
		face.box(j < 10 ? ice : orange, [.043 * Math.sin(a), .043 * Math.cos(a), .036],
			[.002, j % 3 ? .005 : .011, .002], 'indicator', [0, 0, -a]);
	}
	face.box(steel, [0, -.028, .036], [.025, .006, .004], 'grate');
	const pointer = new Foundry();
	pointer.box(orange, [0, .014, 0], [.004, .046, .003], 'indicator');
	pointer.tube(steel, [0, 0, .002], .008, .007, 'z');
	const needle = new Mesh(pointer.geometry(), material);
	needle.position.z = .039;
	const dial = new Mesh(face.geometry(), material);
	dial.position.set(.134 * side, -.383, -.496);
	dial.add(needle);
	return { dial, needle, side };
};

const cockpit = function (kind: Kind, material: Material) {
	const root = new Group();
	const frame = new Foundry();
	canopy(frame, kind);
	consoleDeck(frame, kind);
	root.add(new Mesh(frame.geometry(), material));
	const gauges = sides.map(function (s) {
		const instrument = dial(material, s);
		root.add(instrument.dial);
		return instrument;
	});
	const pose = function (u: Unit, motion: number, recoil: number, aspect: number) {
		root.position.y = motion * .005 - recoil * .011;
		root.rotation.z = -.009 * u.turnRate;
		for (const { needle, dial, side } of gauges) {
			const spec = specs[u.kind];
			dial.scale.x = Math.min(1.12, 1 / aspect);
			const level = side > 0 ? u.heat / 100 : spec.speed ? Math.abs(u.speed) / spec.speed : u.hp / spec.hp;
			needle.rotation.z = 2.15 - 4.3 * level;
		}
	};
	return { root, pose };
};

type Muzzle = (id: number, slot: 0 | 1) => Object3D | undefined;

const muzzleLights = function (camera: PerspectiveCamera, muzzle: Muzzle) {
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
	return ([0, 1] as const).map(function (slot) {
		const glow = new Mesh(surface, new MeshBasicMaterial({
			map, depthWrite: false, transparent: true, blending: AdditiveBlending,
		}));
		camera.add(glow);
		return function (u: Unit | undefined) {
			const f = u ? Math.max(0, u.recoil[slot] * 4.5 - 3.5) : 0;
			glow.visible = false;
			if (!u || !f) return;
			const tip = muzzle(u.id, slot);
			if (!tip) return;
			camera.worldToLocal(tip.getWorldPosition(glow.position));
			if (glow.position.z >= -camera.near) return;
			glow.visible = true;
			glow.material.color.setHex(specs[u.kind].guns[slot].kind === 'laser' ? 0x79eeff : 0xffbf5e);
			glow.material.opacity = f;
			glow.scale.setScalar(Math.min(-glow.position.z * .45, u.kind === 'soldier' ? .23 : 1.75) * Math.sqrt(f));
		};
	});
};

export const createCockpit = function (camera: PerspectiveCamera, material: Material, muzzle: Muzzle) {
	const frame = new Group();
	camera.add(frame);
	const variants = new Map<Kind, ReturnType<typeof cockpit>>();
	const lights = muzzleLights(camera, muzzle);
	let station: ReturnType<typeof cockpit> | undefined;
	let lastId = -1, lastTime = 0, stride = 0;
	return function (u: Unit | undefined, time: number, entry: number) {
		for (const light of lights) light(u);
		frame.visible = !!u && u.kind !== 'soldier';
		if (!u || u.kind === 'soldier') return;
		const dt = u.id === lastId ? Math.max(0, Math.min(.15, time - lastTime)) : 0;
		if (u.id !== lastId) stride = 0;
		lastId = u.id;
		lastTime = time;
		const recoil = Math.max(...u.recoil);
		const half = Math.tan(camera.fov * Math.PI / 360) * (2 - entry);
		// Local coordinates span the viewport at z = -1. This keeps the frame
		// clear of the sights when the display changes orientation in combat.
		frame.scale.set(.41 * half * camera.aspect, .41 * half, .41);
		if (station) station.root.visible = false;
		station = variants.get(u.kind);
		if (!station) {
			station = cockpit(u.kind, material);
			variants.set(u.kind, station);
			station.root.renderOrder = -1;
			frame.add(station.root);
		}
		station.root.visible = true;
		const gait = rigGait(u);
		if (isRig(u.kind) && gait.effort > .003) stride += dt * gait.cadence;
		const movement = isRig(u.kind) ? Math.cos(stride * Math.PI * 2) * gait.effort : .17 * Math.sin(time * 18);
		station.pose(u, movement, recoil, camera.aspect);
	};
};
