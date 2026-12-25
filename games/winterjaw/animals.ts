import {
	Bone, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group,
	MeshBasicMaterial, type MeshLambertMaterial, Skeleton, SkinnedMesh, Sphere,
	Uint16BufferAttribute, Vector3,
} from 'three';
import { landing as touchdown } from './combat';
import { foot, gait, type Species, type Step } from './footwork';
import { furMaterial, groom, type Groom } from './fur';
import { smooth } from './terrain';

export type Coat = {
	fur: string;
	chest: string;
	eyes: string;
	scar: number;
	fluff: number;
	pattern: number;
};

export type Pose = {
	time: number;
	turn: number;
	bite: number;
	swing?: number;
	leap: number;
	dodge: number;
	howl: number;
	hit: number;
	death: number;
	rest: number;
};

export type Creature = {
	root: Group;
	spine: Bone;
	paws: readonly Vector3[];
	pose: (pose: Pose) => void;
	dispose: () => void;
};

type Point = readonly [number, number, number];
type Joint = { bone: Bone; origin: Vector3; index: number };
type Binding = Joint & { blend?: { joint: Joint; weight: (p: Vector3) => number } };
type Section = readonly [position: number, center: number, width: number, radius: number, offsetX?: number];
type Paint = Color | ((section: number, band: number) => Color);
type Pigment = Color | ((point: Point) => Color);

const { PI, sin, cos, min, max } = Math;
const blend = function(a: Color, b: Color, t: number) {
	return a.clone().lerp(b, t);
};
const ink = new Color('#17161d');
const snow = new Color('#fff8e8');
const sides = [-1, 1] as const;
const vertical = new Vector3(0, 1, 0);
const skins = new Map<string, {
	geometry: BufferGeometry;
	material: MeshLambertMaterial;
	highlights: MeshBasicMaterial;
	users: number;
}>();

// One skin per animal. Use the same joint weights on the coat and the surface
// beneath it, so the fur bends with the back and the roots of the limbs.
const buildSkin = function(key: string, cut: number) {
	const shared = skins.get(key);
	const bones: Bone[] = [];
	const positions: number[] = [];
	const colors: number[] = [];
	const weights: number[] = [];
	const joints: number[] = [];
	const lit: number[] = [];
	const bright: number[] = [];
	const uv: number[] = [];
	const hair = groom(cut, lit);
	const normals = new Map<number, Vector3>();

	const joint = function(parent: Joint | null, x: number, y: number, z: number): Joint {
		const bone = new Bone();
		bone.position.set(x, y, z);
		parent?.bone.add(bone);
		const origin = bone.position.clone();
		if (parent) origin.add(parent.origin);
		return { bone, origin, index: bones.push(bone) - 1 };
	};

	const vertex = function(part: Binding, p: Vector3, color: Color, u = .5, v = .03): number {
		const index = positions.length / 3;
		const weight = part.blend?.weight(p) ?? 0;
		positions.push(p.x + part.origin.x, p.y + part.origin.y, p.z + part.origin.z);
		colors.push(color.r, color.g, color.b);
		joints.push(part.index, part.blend?.joint.index ?? 0, 0, 0);
		weights.push(1 - weight, weight, 0, 0);
		uv.push(u, v);
		return index;
	};

	const polygon = function(part: Joint, color: Pigment, points: readonly Point[], glow = false) {
		if (shared) return;
		const indices = glow ? bright : lit;
		const offset = positions.length / 3;
		for (const [i, point] of points.entries()) {
			vertex(part, new Vector3(...point), typeof color === 'function' ? color(point) : color);
			if (i > 1) indices.push(offset, offset + i - 1, offset + i);
		}
	};

	// Share vertices between rings so shading and markings flow over the skin.
	// Band 0 is the dorsal/front edge. Higher bands wrap around to the belly.
	const loft = function(part: Binding, axis: 'y' | 'z', paint: Paint, sections: readonly Section[], bands = 8, style?: Groom, yaw = 0) {
		if (shared) return;
		const detailed = style !== 'short' && (style || typeof paint === 'function');
		const count = detailed ? bands * 2 : bands;
		const lock = function(p: Vector3, color: Color, normal: Vector3, u: number, v: number) {
			const index = vertex(part, p, color, u, v);
			normals.set(index, normal.normalize());
			return index;
		};
		const rings = sections.map(function([along, center, w, h, x = 0], row) {
			return Array.from({ length: count }, function(_, i) {
				const a = i * 2 * PI / count;
				const width = x + w * sin(a);
				const b = center + h * cos(a);
				const p = axis === 'y' ? new Vector3(width, along, b) : new Vector3(width, b, along);
				const band = Math.floor(min(i, count - i) * bands / count);
				const color = typeof paint === 'function' ? paint(row, min(bands / 2 - 1, band)) : paint;
				const radial = axis === 'y' ? new Vector3(sin(a), 0, cos(a)) : new Vector3(sin(a), cos(a), 0);
				if (yaw) {
					p.applyAxisAngle(vertical, yaw);
					radial.applyAxisAngle(vertical, yaw);
				}
				return { p, index: vertex(part, p, color), color, radial };
			});
		});
		for (const [row, current] of rings.entries()) {
			const next = rings[row + 1];
			if (!next) break;
			for (const [i, a] of current.entries()) {
				const b = next[i], c = next[(i + 1) % count], d = current[(i + 1) % count];
				if (!b || !c || !d) continue;
				if (axis === 'y') lit.push(a.index, d.index, c.index, a.index, c.index, b.index);
				else lit.push(a.index, b.index, c.index, a.index, c.index, d.index);
				if (style) hair(style, axis, a, b, c, d, lock);
			}
		}
	};

	const tuft = function(part: Joint, color: Color, [x, y, z]: Point, w: number, h: number, tip: Point) {
		const a: Point = [x - w, y, z];
		const b: Point = [x + w, y, z];
		const c: Point = [x, y + h, z];
		const d: Point = [x, y - h, z];
		polygon(part, color, [a, c, tip]);
		polygon(part, color, [b, c, tip]);
		polygon(part, color, [a, d, tip]);
		polygon(part, color, [b, d, tip]);
	};

	const upload = function() {
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
		geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
		geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
		geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4));
		geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
		geometry.setIndex(lit.concat(bright));
		geometry.addGroup(0, lit.length, 0);
		geometry.addGroup(lit.length, bright.length, 1);
		geometry.computeVertexNormals();
		const normal = geometry.getAttribute('normal');
		for (const [i, n] of normals) normal.setXYZ(i, n.x, n.y, n.z);
		const material = skins.values().next().value?.material ?? furMaterial();
		const highlights = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
		const buffers = { geometry, material, highlights, users: 0 };
		skins.set(key, buffers);
		return buffers;
	};

	const finish = function() {
		// Nearby guards and prey share immutable data, with separate skeletons.
		const buffers = shared ?? upload();
		const { geometry, material, highlights } = buffers;
		buffers.users++;
		const skin = new SkinnedMesh(geometry, [material, highlights]);
		const root = new Group();
		root.add(skin);
		for (const bone of bones) if (!bone.parent) skin.add(bone);
		const skeleton = new Skeleton(bones);
		skin.bind(skeleton);
		// Include the bounds of the run, lunge and fall without reskinning on CPU.
		skin.boundingSphere = new Sphere(new Vector3(0, 1, 0), 2.6);
		skin.castShadow = true;
		skin.receiveShadow = true;
		let retired = false;
		const dispose = function() {
			if (retired) return;
			retired = true;
			root.removeFromParent();
			skeleton.dispose();
			buffers.users--;
			if (buffers.users) return;
			skins.delete(key);
			geometry.dispose();
			if (!skins.size) {
				material.map?.dispose();
				material.dispose();
			}
			highlights.dispose();
		};
		return { root, dispose };
	};
	return { joint, polygon, loft, tuft, finish };
};

type Skin = ReturnType<typeof buildSkin>;

const wolfFace = function(skin: Skin, head: Joint, jaw: Joint, coat: Coat) {
	const { joint, polygon, loft, tuft } = skin;
	const fur = new Color(coat.fur);
	const pale = new Color(coat.chest);
	const shadow = blend(fur, ink, .57);
	const mask = coat.pattern === 2 ? blend(pale, snow, .36) : blend(fur, pale, .46);
	const brow = coat.pattern === 2 ? shadow : blend(fur, pale, .32);
	const ear = blend(shadow, new Color('#865a47'), .31);
	const fang = new Color('#ffeccc');
	const gold = new Color(coat.eyes);
	const scars = new Color('#843b26');
	const scarRim = new Color('#a16553');
	const skull: readonly Section[] = [
		[-.217, -.035, 0, 0], [-.175, .012, .151, .147], [-.096, .007, .212, .213],
		[.015, .01, .221, .215], [.083, .019, .201, .191], [.117, .018, .187, .165],
		[.152, .011, .166, .134], [.198, -.004, .136, .106],
		[.234, -.017, .114, .082], [.278, -.021, .105, .075],
		[.346, -.029, .09, .064], [.383, -.03, .061, .055], [.398, -.031, 0, 0],
	];
	loft(head, 'z', (i, band) => {
		if (band >= 5) return pale;
		if (band === 4) return i >= 7 ? pale : mask;
		if (coat.pattern === 2 && i >= 3 && band === 0) return mask;
		if (i >= 7 && band === 3) return pale;
		if (i >= 8) return band === 0 ? fur : band === 1 ? mask : blend(mask, pale, .61);
		if (band === 0 && coat.pattern === 1) return blend(shadow, fur, .59);
		if (i >= 5 && band === 2) return shadow;
		if (i > 4 && band === 1) return brow;
		return band === 3 ? blend(fur, pale, .11) : fur;
	}, skull, 16, 'cheek');
	const bridge = new Color('#413b3d');
	loft(head, 'z', (_, band) => band === 0 ? bridge : ink, [
		[.347, .016, 0, 0], [.36, .009, .056, .032], [.374, .002, .072, .039],
		[.393, -.006, .066, .041], [.406, -.009, .048, .033], [.41, -.008, 0, 0],
	], 12);
	loft(head, 'z', ink, [
		[.118, -.093, .089, .015], [.159, -.092, .139, .023], [.181, -.091, .131, .022],
		[.22, -.09, .109, .012], [.272, -.088, .092, .011], [.337, -.085, .079, .012],
		[.368, -.082, .064, .014], [.382, -.081, .04, .012], [.386, -.081, 0, 0],
	], 16);
	loft(jaw, 'z', pale, [
		[0, -.005, .121, .054], [.043, -.016, .115, .049], [.093, -.021, .103, .047],
		[.178, -.022, .092, .037], [.22, -.021, .082, .034], [.24, -.019, .069, .032],
		[.25, -.018, .047, .026], [.258, -.012, 0, 0],
	], 16);
	loft(jaw, 'z', new Color('#b65759'), [
		[.02, .044, .06, 0], [.105, .035, .066, .012], [.226, .026, .035, .011],
		[.246, .023, 0, 0],
	]);
	const ears: Bone[] = [];
	const eyes: Bone[] = [];
	for (const s of sides) {
		const base = joint(head, .128 * s, .128, -.046);
		ears.push(base.bone);
		const yaw = s * .46;
		loft(base, 'y', (i, band) => i >= 4 || band === 1 ? shadow : fur, [
			[-.061, 0, .109, .081], [.04, 0, .11, .078, .011 * s],
			[.128, -.008, .088, .055, .023 * s], [.19, -.014, .054, .037, .033 * s],
			[.234, -.021, .026, .021, .04 * s], [.251, -.024, .014, .012, .04 * s],
			[.263, -.026, 0, 0, .042 * s],
		], 8, undefined, yaw);
		loft(base, 'y', (i, band) => band < 1 && i > 1 ? ear : blend(mask, fur, .18), [
			[-.008, .067, .024, .016], [.031, .066, .067, .021, .01 * s],
			[.094, .055, .068, .017, .019 * s], [.142, .044, .053, .015, .024 * s],
			[.187, .026, .033, .014, .032 * s], [.228, .005, 0, 0, .04 * s],
		], 10, 'ear', yaw);
		tuft(head, fang, [.084 * s, -.078, .287], .011, .011, [.086 * s, -.11, .287]);
		tuft(head, fang, [.113 * s, -.078, .208], .011, .014, [.115 * s, -.109, .208]);
		tuft(jaw, fang, [.049 * s, .022, .197], .014, .01, [.05 * s, .065, .185]);

		// Follow the skull across the brow and cheek so the lids and scars
		// stay against the face when viewed along the length of the snout.
		const socket = joint(head, .14 * s, .05, .165);
		const eye = joint(socket, 0, 0, 0);
		eyes.push(eye.bone);
		const point = function(u: number, v: number, out: number): Point {
			const z = .165 - .87 * u - max(0, v) * (.17 + 5.7 * v);
			const at = skull.findIndex(section => section[0] >= z);
			const a = skull[at - 1];
			const b = skull[at];
			if (!a || !b) throw new Error('Eye outside skull');
			const t = (z - a[0]) / (b[0] - a[0]);
			const y = v + .05 - (a[1] + t * (b[1] - a[1]));
			const h = a[3] + t * (b[3] - a[3]);
			const x = (a[2] + t * (b[2] - a[2])) * Math.sqrt(max(0, 1 - (y / h) ** 2));
			return [s * (x - .14 + out), v, z - .165 + out * .48];
		};
		const patch = function(p: Joint, color: Pigment, depth: number, coordinates: [number, number][], glow = false) {
			polygon(p, color, coordinates.map(([x, y]) => point(x, y, depth)), glow);
		};
		// The upper lid covers the top of the iris. Break the dark liner into
		// short spans so the canthus tapers neatly around the muzzle.
		const lid = function(p: Joint, color: Color, depth: number, width: number, radius: number) {
			const line = function(t: number, side: number) {
				const h = radius * (1 - t * t) ** 2;
				const y = t * .013 + (side > 0 ? h * (.91 - .3 * t) : -h * 1.07) - .001;
				return point(width * t, y, depth);
			};
			for (let i = -6; i < 6; i++) {
				const a = i / 6, b = (i + 1) / 6;
				polygon(p, color, [line(a, 1), line(b, 1), line(b, -1), line(a, -1)]);
			}
		};
		lid(socket, blend(shadow, fur, .41), .002, .056, .024);
		lid(eye, ink, .005, .05, .019);
		const iris = function([, y]: Point) { return blend(gold, ink, max(0, y * 37 + .24)); };
		patch(eye, iris, .007, [
			[-.016, .005], [-.011, .009], [.002, .011], [.013, .01], [.014, .001],
			[.011, -.009], [.005, -.015], [-.005, -.017], [-.014, -.012], [-.018, -.004],
		], true);
		patch(eye, ink, .009, [
			[-.009, .009], [.005, .011], [.005, 0], [.003, -.006], [-.002, -.009],
			[-.007, -.006], [-.009, -.001],
		], true);
		patch(eye, snow, .011, [[-.012, .005], [-.009, .008], [-.005, .006], [-.007, .001], [-.011, .001]], true);
		patch(socket, brow, .003, [[-.044, .034], [-.021, .051], [.012, .055], [.032, .05], [-.011, .043]]);
		const nostril = new Color('#050507');
		polygon(head, nostril, Array.from({ length: 12 }, function(_, i): Point {
			const a = PI * i / 6;
			return [s * (.057 + .013 * cos(a)), -.003 + .014 * sin(a), .399 - .014 * cos(a)];
		}));
		for (let j = 0; j < 7; j++) {
			const z = .253 + (j % 4) * .022 + (j > 3 ? .01 : 0);
			const y = -.041 - (j > 3 ? .014 : 0);
			const x = (.109 - (z - .25) * .187 + (y + .04) * .39) * s;
			polygon(head, shadow, [[x, y, z], [x, y + .003, z + .004], [x, y, z + .008], [x, y - .002, z + .004]]);
		}
		if (s === 1 && (coat.scar === 1 || coat.scar === 2)) {
			const n = coat.scar === 1 ? 1 : 3;
			for (let i = 0; i < n; i++) {
				const x = n === 1 ? -.008 : i * .019 - .019;
				const top = .082 + i * .005;
				patch(socket, scars, .005, [[x - .002, top], [x + .001, .047], [x + .003, .021], [x - .002, .021], [x - .005, .048]]);
				patch(socket, scarRim, .006, [[x - .002, top], [x - .005, .048], [x - .002, .021], [x - .006, .024]]);
				if (n > 1) patch(socket, scars, .006, [[x + .004, -.021], [x + .009, -.019], [x + .023, -.082 - i * .007]]);
			}
		}
	}
	if (coat.scar === 3) {
		for (let i = -2; i < 4; i++) {
			const mark = function(n: number, offset: number): Point {
				const a = n * PI / 6;
				const z = .282 + n * .011 + offset * (1 - Math.abs(n - 1) / 3);
				const x = (.109 - (z - .25) * .17) * sin(a);
				const y = -.026 + (.082 - (z - .25) * .17) * cos(a);
				return [x, y, z];
			};
			polygon(head, scars, [mark(i, -.012), mark(i + 1, -.012), mark(i + 1, .009), mark(i, .009)]);
			polygon(head, scarRim, [mark(i, .009), mark(i + 1, .009), mark(i + 1, .018), mark(i, .018)]);
		}
	}
	return { eyes, ears };
};

const preyFace = function(skin: Skin, head: Joint, kind: Exclude<Species, 'wolf'>, fur: Color, pale: Color) {
	const { joint, loft, tuft, polygon } = skin;
	const boar = kind === 'boar';
	const hare = kind === 'hare';
	const shade = blend(fur, ink, .64);
	const length = boar ? .38 : hare ? .22 : .34;
	loft(head, 'z', (_, band) => band === 3 ? pale : fur, [
		[-.173, 0, 0, 0], [-.07, 0, .165, .186], [.054, .004, .18, .168],
		[length * .63, -.07, boar ? .16 : .12, boar ? .14 : .116], [length, -.084, .086, .068],
		[length + .01, -.088, 0, 0],
	]);
	loft(head, 'z', boar ? new Color('#905e57') : ink, [
		[length - .035, -.07, .078, .052], [length, -.067, boar ? .11 : .062, boar ? .094 : .04],
		[length + .025, -.071, 0, 0],
	]);
	const ears: Bone[] = [];
	const eyes: Bone[] = [];
	for (const s of sides) {
		const ear = joint(head, .115 * s, .1, -.08);
		ears.push(ear.bone);
		const h = hare ? .571 : boar ? .225 : .204;
		const w = hare ? .121 : boar ? .113 : .203;
		loft(ear, 'y', (_, band) => band === 0 ? new Color('#cc907a') : shade, [
			[-.022, 0, .044, .022], [h * .55, -.034, .071, .039, w * .56],
			[h * .83, -.081, .047, .024, w * .85], [h, -.107, 0, 0, w],
		]);
		const eye = joint(head, .15 * s, .029, .097);
		eyes.push(eye.bone);
		loft(eye, 'y', ink, [[-.039, 0, 0, 0], [-.016, 0, .021, .039], [0, 0, .025, .044], [.023, 0, .019, .031], [.039, 0, 0, 0]], 6);
		polygon(eye, snow, [[.021 * s, 0, .016], [.018 * s, .016, .014], [.012 * s, .009, .028]], true);
		if (boar) {
			loft(head, 'y', snow, [
				[-.168, .203, .043, .038, .102 * s], [-.091, .295, .036, .036, .148 * s],
				[.011, .332, .022, .025, .181 * s], [.071, .305, 0, 0, .172 * s],
			], 6);
			polygon(head, ink, [[.025 * s, -.091, .402], [.065 * s, -.083, .395], [.055 * s, -.032, .395], [.026 * s, -.043, .402]]);
			tuft(head, shade, [.1 * s, .086, .077], .064, .041, [.19 * s, .032, .094]);
		} else if (!hare) {
			loft(head, 'y', pale, [
				[.092, .023, .037, .038, .081 * s], [.294, .015, .03, .032, .154 * s],
				[.466, -.067, .024, .023, .289 * s], [.686, -.147, 0, 0, .333 * s],
			], 6);
			tuft(head, pale, [.14 * s, .257, .01], .027, .026, [.13 * s, .414, .188]);
			tuft(head, pale, [.226 * s, .396, -.029], .029, .029, [.213 * s, .608, .083]);
			tuft(head, pale, [.301 * s, .501, -.076], .021, .021, [.465 * s, .669, -.076]);
		}
	}
	return { ears, eyes };
};

const pelt = function(skin: Skin, spine: Joint, hips: Joint, neck: Joint, tail: Joint, tip: Joint, kind: Species, coat: Coat) {
	const { loft, tuft } = skin;
	const fur = new Color(coat.fur);
	const pale = new Color(coat.chest);
	const mantle = blend(fur, ink, .62);
	const under = blend(fur, pale, .34);
	const guard = blend(fur, pale, .13);
	const wolf = kind === 'wolf';
	const deer = kind === 'deer';
	const boar = kind === 'boar';
	const hare = kind === 'hare';
	const bulk = boar ? 1.35 : hare ? 1.25 : 1;
	const back: Binding = wolf ? { ...spine, blend: { joint: hips, weight: p => 1 - smooth(-.42, .24, p.z) } } : spine;
	loft(back, 'z', (i, band) => {
		if (band >= 5 || band === 4 && i > 6) return pale;
		if (band === 4) return under;
		if (coat.pattern === 1 && i < 7 && band < 2) return band === 0 ? mantle : blend(mantle, fur, .26);
		if (coat.pattern === 3 && i % 2 === 0 && band < 3) return band === 2 ? blend(mantle, fur, .35) : mantle;
		if (band === 0 && coat.pattern === 2) return under;
		return band === 1 ? guard : fur;
	}, [
		[-.737, .019, 0, 0], [-.635, hare ? .091 : .017, .186 * bulk, (hare ? .265 : .205) * bulk],
		[-.432, hare ? .131 : .015, .229 * bulk, (hare ? .341 : .251) * bulk], [-.224, hare ? .127 : .03, .193 * bulk, (hare ? .334 : .201) * bulk],
		[-.071, hare ? .056 : .002, .201 * bulk, (hare ? .311 : .222) * bulk], [.14, -.012, .235 * bulk, .276 * bulk],
		[.338, .002, .244 * bulk, .311 * bulk], [.513, .002, .212 * bulk, .249 * bulk],
		[.632, .044, .141 * bulk, .145 * bulk], [.675, .042, 0, 0],
	], 12, wolf ? 'back' : 'short');
	if (deer) {
		loft(neck, 'y', (_, band) => band === 0 ? pale : fur, [
			[-.147, .019, .174, .139], [.175, .119, .179, .176],
			[.558, .322, .105, .141], [.769, .402, .086, .08],
		]);
	} else {
		loft(neck, 'z', (i, band) => {
			if (band >= 5) return pale;
			if (band === 4) return blend(pale, fur, .24);
			if (band === 3) return blend(fur, pale, .09);
			if (band <= 1 && coat.pattern === 1) return mantle;
			return i === 1 ? guard : fur;
		}, [
			[-.141, .061, 0, 0], [.027, .123, .236 * bulk, .249 * bulk],
			[.212, .233, .253 * bulk, .292 * bulk], [.393, .264, .217 * bulk, .276 * bulk],
			[.499, .304, .159 * bulk, .212 * bulk], [.542, .348, 0, 0],
		], 12, wolf ? 'ruff' : 'short');
	}
	if (boar) {
		loft(spine, 'z', mantle, [
			[-.676, .152, 0, 0], [-.446, .287, .084, .077], [-.186, .321, .109, .104],
			[.045, .339, .124, .152], [.236, .374, .135, .156], [.507, .338, .11, .106],
		]);
		for (let i = 0; i < 11; i++) {
			const z = i * .089 - .438;
			const y = .334 + i * .017;
			tuft(spine, i % 2 ? mantle : blend(mantle, fur, .23), [0, y - .022, z], .098, .064, [0, y + .057, z - .163]);
		}
	}
	if (!wolf) {
		loft(tail, 'z', pale, [
			[-.283, 0, 0, 0], [-.197, .02, .086, .094], [-.103, .01, .096, .103], [0, 0, .021, .029],
		]);
		return;
	}
	// The throat opens into a deep breast covering the junction between
	// the mobile ruff and the more rigid shoulder girdle.
	loft(spine, 'y', (i, band) => band < 2 ? pale : i > 3 ? under : blend(under, pale, .3), [
		[-.273, .445, 0, 0], [-.202, .491, .113, .087], [-.102, .521, .165, .125],
		[.012, .571, .191, .148], [.131, .644, .184, .125], [.214, .712, .15, .109],
		[.292, .726, 0, 0],
	], 10, 'bib');
	const bush = coat.fluff * .0215;
	loft(tail, 'z', (_, band) => band <= 1 ? mantle : fur, [
		[-.535, 0, .086, .085], [-.393, .017, .109 + bush, .112 + bush],
		[-.189, .032, .096 + bush, .104 + bush], [0, 0, .074, .084],
	], 8, 'brush');
	loft(tip, 'z', (i, band) => i <= 1 ? pale : band < 2 ? mantle : fur, [
		[-.529, .041, 0, 0], [-.376, .024, .067, .07],
		[-.208, .006, .101 + bush, .113 + bush], [-.067, 0, .117 + bush, .122 + bush],
		[.071, .015, .092, .106],
	], 8, 'brush');
};

const leg = function(skin: Skin, spine: Joint, kind: Species, coat: Coat, height: number, side: number, front: boolean) {
	const { joint, loft } = skin;
	const fur = new Color(coat.fur);
	const pale = new Color(coat.chest);
	const deer = kind === 'deer';
	const hoof = deer || kind === 'boar';
	const width = deer ? .75 : kind === 'wolf' ? 1.08 : 1;
	const upper = height * (front ? .438 : .455);
	const lower = height * (front ? .412 : .42);
	const heel = height * (front ? .084 : .224);
	const footHeight = .069;
	const z = front ? .369 : -.443;
	const shoulder = joint(spine, side * (kind === 'boar' ? .203 : .147), 0, z);
	const knee = joint(shoulder, 0, -upper, 0);
	const ankle = joint(knee, 0, -lower, 0);
	const paw = joint(ankle, 0, -heel, 0);
	const thigh = (front ? .121 : .14) * width;
	const inset = kind === 'wolf' && !front ? -.082 * side : 0;
	const muscle: Binding = kind === 'wolf' ? { ...shoulder, blend: { joint: spine, weight: p => smooth(-.26, .15, p.y) } } : shoulder;
	loft(muscle, 'y', (i, band) => (kind === 'wolf' && i < 4) ? blend(fur, pale, .69 - i * .21) : i < 2 && band > 2 ? blend(fur, pale, .21) : fur, [
		[-upper - .06, 0, 0, 0], [-upper - .019, 0, .059 * width, .064], [-upper, 0, .063 * width, .075],
		[-upper * .58, .023, thigh * .71, front ? .109 : .15],
		[-upper * .15, -.017, thigh, front ? .142 : .189],
		[.093, -.032, thigh * .95, .146, inset * .55], [.173, -.04, .073, .096, inset], [.211, -.042, 0, 0, inset],
	], 8, kind === 'wolf' ? 'thigh' : 'short');
	loft(knee, 'y', (i) => blend(fur, pale, kind === 'wolf' ? min(1, 1.43 - i * .2) : i < 2 ? .67 : .25), [
		[-lower - .049, 0, 0, 0], [-lower - .024, 0, .041 * width, .039], [-lower, 0, .049 * width, .049],
		[-lower * .62, -.012, .047 * width, .052], [-lower * .28, -.016, .063 * width, front ? .067 : .088],
		[0, 0, .064 * width, .069], [.025, 0, .056 * width, .059], [.06, 0, 0, 0],
	], 8, kind === 'wolf' ? 'leg' : undefined);
	loft(ankle, 'y', hoof ? blend(fur, ink, .43) : pale, [
		[-heel - .024, 0, .051 * width, .053], [-heel * .5, 0, .045 * width, .05],
		[0, 0, .052 * width, .051], [.024, 0, .045 * width, .046], [.053, 0, 0, 0],
	]);
	loft(paw, 'y', hoof ? ink : pale, [
		[-footHeight, .032, 0, 0], [-footHeight, .032, .066 * width, .113 * width],
		[-.029, .03, .073 * width, .095 * width], [.019, .012, .064 * width, .083 * width], [.039, .003, .054 * width, .061 * width],
		[.057, -.01, 0, 0],
	]);
	if (!hoof) {
		const claw = blend(ink, fur, .19);
		for (const toe of [-1.5, -.5, .5, 1.5]) {
			const offset = toe * .035;
			const z = .149 - Math.abs(toe) * .014;
			loft(paw, 'z', blend(pale, fur, .09), [
				[.06, -.039, .027, .03, offset], [z - .021, -.04, .023, .029, offset],
				[z, -.045, .019, .023, offset], [z + .01, -.048, .014, .016, offset],
				[z + .015, -.049, 0, 0, offset],
			], 5);
			loft(paw, 'z', claw, [
				[z, -.046, .008, .012, offset], [z + .018, -.053, .006, .009, offset],
				[z + .027, -.067, 0, 0, offset],
			], 4);
		}
	}

	return foot(spine.bone, shoulder.bone, knee.bone, ankle.bone, paw.bone, front, footHeight);
};

// Transfer weight over each supporting limb. On a walk the body arcs over
// the planted paw, while a trotting leg compresses like a spring under load.
const wolfStride = function(step: Step, chest: Bone, hips: Bone, neck: Bone, head: Bone, tail: Bone, tip: Bone) {
	const { moving, walk, run, carriage } = step;
	const fore = 2 * PI * (step.phase - .16 - .12 * walk);
	const hind = fore + PI * (1 - .5 * walk);
	const weight = moving * (1 - run);
	const rise = weight * (.019 * walk - .027 * (1 - walk));
	const shift = weight * (.012 + .017 * walk);
	const reach = weight * (.033 + .026 * walk);
	hips.position.copy(chest.position);
	hips.rotation.copy(chest.rotation);
	chest.position.y += rise * cos(2 * fore);
	chest.position.x -= shift * cos(fore);
	chest.rotation.y -= reach * sin(fore);
	chest.rotation.z -= weight * .055 * cos(fore);
	hips.position.y += rise * cos(2 * hind - .35);
	hips.position.x -= shift * cos(hind);
	hips.rotation.y -= reach * sin(hind);
	hips.rotation.z -= weight * .083 * cos(hind - .26);

	// Let the neck absorb the shoulder roll and keep the eyes on the trail.
	const nod = weight * (.077 * walk - .012) * cos(2 * fore - 1.06);
	neck.rotation.x += nod;
	neck.rotation.y += reach * sin(fore - .52);
	neck.rotation.z += weight * .043 * cos(fore);
	head.rotation.x -= nod * .68;
	head.rotation.y += weight * .019 * cos(fore - .44);

	// The brush hangs lower at a walk. Its tip trails the turn of the hips.
	tail.rotation.x += carriage * (.493 - .19 * walk) + rise * .94 * cos(2 * hind - 1.4);
	tail.rotation.y += moving * .12 * sin(hind - .98);
	tip.rotation.x += rise * 1.24 * cos(2 * hind - 2.57);
	tip.rotation.y += moving * .109 * sin(hind - 2.07);
};

const create = function(kind: Species, coat: Coat): Creature {
	const skin = buildSkin(JSON.stringify([kind, coat]), coat.fluff);
	const deer = kind === 'deer';
	const hare = kind === 'hare';
	const height = deer ? 1.012 : hare ? .564 : kind === 'boar' ? .651 : .819;
	const spine = skin.joint(null, 0, height, 0);
	const hips = kind === 'wolf' ? skin.joint(null, 0, height, 0) : spine;
	const neck = skin.joint(spine, 0, .02, .301);
	const head = skin.joint(neck, 0, deer ? .714 : .366, deer ? .432 : .49);
	const jaw = skin.joint(head, 0, -.089, .116);
	const tail = skin.joint(hips, 0, .061, -.62);
	const tip = skin.joint(tail, 0, 0, -.414);
	pelt(skin, spine, hips, neck, tail, tip, kind, coat);
	const { ears, eyes } = kind === 'wolf'
		? wolfFace(skin, head, jaw, coat)
		: preyFace(skin, head, kind, new Color(coat.fur), new Color(coat.chest));
	const legs = sides.flatMap((s) => [leg(skin, spine, kind, coat, height, s, true), leg(skin, hips, kind, coat, height, s, false)]);
	const { root, dispose } = skin.finish();
	if (hare) {
		root.scale.set(.43, .435, .355);
		head.bone.scale.setScalar(1.26);
		tail.bone.scale.setScalar(1.49);
	}
	const strideAt = gait(root, kind, legs);
	const pose = function(p: Pose) {
		const t = p.time;
		const alive = 1 - p.death;
		const roll = sin(PI * p.dodge);
		const strike = sin(PI * p.bite);
		const direction = p.swing ?? 0;
		const sweep = -(direction === 2 ? 1.57 : .52 * direction) * sin(2 * PI * p.bite);
		const landing = sin(PI * max(0, (p.leap - touchdown) / (1 - touchdown)));
		const jump = min(1, p.leap / touchdown);
		const tuck = jump < 1 ? sin(PI * jump) : 0;
		const step = strideAt(t, tuck > 0 || p.death > 0, p.turn);
		const { moving, run } = step;
		const turn = step.wolf ? step.turn : p.turn;
		const carriage = step.wolf ? step.carriage : moving;
		const stride = 2 * PI * step.phase;
		const pant = sin(t * 3.1);
		const cry = min(1, sin(PI * p.howl) * 1.4);
		const recoil = sin(PI * p.hit);
		const fall = p.death * p.death * (3 - 2 * p.death);
		const feed = p.rest * alive;
		const idle = (1 - carriage) * (1 - feed) * (1 - cry) * alive;
		const bounce = step.wolf ? 0 : moving * (1 - run);
		const bob = .021 * bounce * cos(2 * stride) - moving * run * .045 * cos(2 * stride - .55);
		const pitch = .12 * moving * run * cos(stride) + .16 * feed + .092 * strike - .19 * recoil - .114 * cry - .25 * sin(2 * PI * jump);
		const y = height - .038 * moving + .009 * idle * pant + bob - .111 * roll - .047 * feed - .071 * recoil - .138 * landing;
		spine.bone.position.set(-.181 * roll, y + .65 * tuck + (.232 - y) * fall, .204 * strike - .095 * recoil);
		spine.bone.rotation.set(pitch, .053 * sin(stride) * (bounce + moving * run) + .42 * sweep, -.133 * turn + .45 * roll + 1.55 * fall);
		const lower = (deer ? 1.87 : 1.087) * feed + (kind === 'boar' ? .47 : 0);
		neck.bone.rotation.set(
			.046 * idle * pant + .152 * carriage - .144 * cry + lower + .13 * strike - .26 * recoil + .39 * fall,
			.212 * turn + .38 * sweep, 0,
		);
		head.bone.rotation.set(
			-.094 * carriage - .668 * cry - .397 * feed + .049 * idle * sin(1.8 * t) - pitch * .61 + .143 * recoil,
			.121 * idle * sin(t * .89) + .139 * turn + .2 * sweep,
			.084 * idle * sin(t * .7) + .133 * recoil - .27 * strike * direction,
		);
		const snap = .52 * sin(PI * min(1, p.bite / .45));
		jaw.bone.rotation.x = (.037 + .022 * pant + moving * .13 * (1 - strike) + .45 * cry + snap + feed * (.18 + .131 * sin(t * 9))) * alive;
		const wag = step.wolf ? 0 : moving;
		tail.bone.rotation.set((hare ? .31 : -.88) + .554 * wag + .07 * sin(t * 2) * alive + .22 * tuck, -.37 * turn + .178 * sin(2.3 * t) * alive + wag * .152 * sin(stride), 0);
		tip.bone.rotation.set(.197 + .147 * sin(t * 1.77) * alive + run * .078 * cos(stride) * (step.wolf ? moving : 1), .17 * sin(t * 2 - 1) * alive - .213 * turn, 0);
		if (step.wolf) wolfStride(step, spine.bone, hips.bone, neck.bone, head.bone, tail.bone, tip.bone);
		for (const leg of legs) leg.solve(step, tuck, fall);
		for (const [index, ear] of ears.entries()) {
			const flick = max(0, sin(t * 2.43 + index * 1.9) - .91) * 3.8;
			ear.rotation.x = -.52 * carriage - .82 * strike - .32 * cry - .92 * recoil - flick * alive - .47 * fall;
			ear.rotation.y = (index * 2 - 1) * (.15 + flick + .16 * sin(1.4 * t)) * alive;
		}
		const blink = min(1, max(.04, (1 + cos(t * 1.43)) * 178)) * alive;
		for (const eye of eyes) eye.scale.y = max(.025, blink);
	};
	return { root, spine: spine.bone, paws: legs.map(leg => leg.sole), pose, dispose };
};

export const wolf = function(coat: Coat): Creature {
	return create('wolf', coat);
};

export const prey = function(kind: Exclude<Species, 'wolf'> | 'stag'): Creature {
	const palette = {
		stag: ['#fff5df', '#ffffff'],
		deer: ['#c47a41', '#ffe3af'],
		hare: ['#bdafa2', '#fff2e4'],
		boar: ['#624136', '#84564a'],
	} as const;
	const [fur, chest] = palette[kind];
	return create(kind === 'stag' ? 'deer' : kind, { fur, chest, eyes: '#17161d', scar: 0, fluff: 0, pattern: 0 });
};
