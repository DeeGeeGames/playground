import { Group, Mesh, Quaternion, Vector3, type Material, type PerspectiveCamera } from 'three';
import { isRig, specs } from './armory';
import { carbine, hardpoint, muzzleLights } from './cockpit-weapons';
import { dark, Foundry, iron, ivory, orange, rubber, sides, steel } from './model-foundry';
import { rigGait } from './model-rigs';
import { soldierGait } from './model-soldier';
import type { Kind, Unit } from './types';

const black = 0x0b1014, frame = 0x303d42, slate = 0x465964, ice = 0x6ddddf;

const canopy = function (b: Foundry, kind: Kind) {
	const air = kind === 'heli', narrow = kind === 'tank' || kind === 'turret';
	const baseX = air ? .84 : narrow ? .961 : .803;
	const baseY = narrow ? .695 : air ? .87 : .821;
	const width = air ? .038 : narrow ? .084 : .064;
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
		brace(1.048, -.54, baseX, baseY);
		brace(baseX, baseY, narrow ? .21 : .286, narrow ? .972 : 1.095);
		brace(1.041, -.5, .51, -.996);
		// Locking lugs, padded liners, yellow release levers and slotted bolts.
		for (const [x, y] of [[baseX, baseY], [1.007, -.512]] as const) {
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
		const bank = s * .364;
		b.box(black, [bank, -.506, -.621], [.433, .179, .153], 'metal', [0, 0, .156 * s]);
		b.box(frame, [bank, -.493, -.616], [.414, .164, .149], 'armor', [0, 0, .156 * s]);
		b.box(dark, [bank, -.412, -.61], [.427, .031, .165], 'plate', [0, 0, .156 * s]);
		b.box(steel, [bank, -.399, -.675], [.41, .008, .052], 'metal', [0, 0, .156 * s]);
		b.box(black, [s * .531, -.458, -.598], [.302, .278, .167], 'metal', [0, 0, .327 * s]);
		b.box(slate, [s * .508, -.449, -.594], [.269, .268, .166], 'armor', [0, 0, .327 * s]);
		b.box(iron, [s * .501, -.342, -.591], [.256, .045, .176], 'grate', [0, 0, .327 * s]);
		b.box(rubber, [s * .503, -.335, -.646], [.271, .022, .119], 'metal', [0, 0, .327 * s]);
		b.box(orange, [s * .45, -.374, -.503], [.094, .026, .019], 'hazard', [0, 0, .327 * s]);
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

const cockpit = function (kind: Kind, material: Material, lights: ReturnType<typeof muzzleLights>) {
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
	const guns = ([0, 1] as const).flatMap(function (slot) {
		if (kind === 'tank' && slot === 1 || kind === 'heli' && slot === 0) return [];
		const gun = hardpoint(kind, specs[kind].guns[slot].kind, slot === 0 ? 1 : -1, material, lights);
		root.add(gun.anchor);
		return [{ gun, slot }];
	});
	const pose = function (u: Unit, motion: number, recoil: number, aspect: number, aim: Quaternion) {
		root.position.y = motion * .005 - recoil * .011;
		root.rotation.z = -.009 * u.turnRate;
		for (const { needle, dial, side } of gauges) {
			const spec = specs[u.kind];
			dial.scale.x = Math.min(1.12, 1 / aspect);
			const level = side > 0 ? u.heat / 100 : spec.speed ? Math.abs(u.speed) / spec.speed : u.hp / spec.hp;
			needle.rotation.z = 2.15 - 4.3 * level;
		}
		for (const { slot, gun } of guns) gun.pose(u.recoil[slot], motion * .021 + u.pitch * .088, u.slewRate * .034, aim);
	};
	return { root, pose, muzzles: ([0, 1] as const).map(slot => guns.find(g => g.slot === slot)?.gun.glow) };
};

export const createCockpit = function (camera: PerspectiveCamera, material: Material) {
	const frame = new Group();
	camera.add(frame);
	const mount = function (root: Group) {
		// Write cockpit depth before shading the valley behind it. Muzzle glows stay transparent.
		root.traverse(function (part) {
			if (part instanceof Mesh && part.material === material) part.renderOrder = -1;
		});
		frame.add(root);
	};
	const variants = new Map<Kind, ReturnType<typeof cockpit>>();
	const lights = muzzleLights();
	const { root: rifle, light, glow } = carbine(material, lights);
	mount(rifle);
	const bore = new Vector3(0, 0, -1), direction = new Vector3(), aim = new Quaternion();
	let station: ReturnType<typeof cockpit> | undefined;
	let lastId = -1, lastTime = 0, stride = 0;
	return function (u: Unit | undefined, time: number, entry: number) {
		frame.visible = u !== undefined;
		if (!u) return;
		const dt = u.id === lastId ? Math.max(0, Math.min(.15, time - lastTime)) : 0;
		if (u.id !== lastId) stride = 0;
		lastId = u.id;
		lastTime = time;
		const recoil = Math.max(...u.recoil);
		const half = Math.tan(camera.fov * Math.PI / 360) * (2 - entry);
		// Local coordinates span the viewport at z = -1. This keeps the frame
		// clear of the sights when the display changes orientation in combat.
		frame.scale.set(.41 * half * camera.aspect, .41 * half, .41);
		// Convert the sight line through camera kick, roll and the cockpit's
		// non-uniform viewport scaling before posing the barrels.
		direction.set(Math.sin(u.yaw) * Math.cos(u.pitch), Math.sin(u.pitch), -Math.cos(u.yaw) * Math.cos(u.pitch));
		direction.applyQuaternion(aim.copy(camera.quaternion).invert()).divide(frame.scale).normalize();
		if (station) station.root.visible = false;
		rifle.visible = u.kind === 'soldier';
		if (rifle.visible) {
			light(u.recoil[0]);
			const { effort, cadence } = soldierGait(u);
			stride += dt * cadence * Math.PI;
			const sway = Math.sin(stride) * effort;
			const scale = Math.min(1.66, 1.64 / camera.aspect);
			rifle.scale.x = scale;
			rifle.position.set((.218 + .017 * sway + u.slewRate * .005) * scale,
				-.522 + effort * Math.cos(2 * stride) * .018 - recoil * .022, -.903 + recoil * .083);
			// Let the rifle kick up within the plane of the eye and sight line.
			// Its projected barrel still runs straight through the reticle.
			direction.addScaledVector(rifle.position, -.14 - .14 * recoil).normalize();
			rifle.quaternion.setFromUnitVectors(bore, direction);
			rifle.rotateZ(-.113 + sway * .037);
			return [glow];
		}
		station = variants.get(u.kind);
		if (!station) {
			station = cockpit(u.kind, material, lights);
			variants.set(u.kind, station);
			mount(station.root);
		}
		station.root.visible = true;
		const gait = rigGait(u);
		if (isRig(u.kind) && gait.effort > .003) stride += dt * gait.cadence;
		const movement = isRig(u.kind) ? Math.cos(stride * Math.PI * 2) * gait.effort : .17 * Math.sin(time * 18);
		station.pose(u, movement, recoil, camera.aspect, aim.setFromUnitVectors(bore, direction));
		return station.muzzles;
	};
};
