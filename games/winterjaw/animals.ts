import {
	Bone, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group,
	MeshBasicMaterial, MeshLambertMaterial, Skeleton, SkinnedMesh, Sphere,
	Uint16BufferAttribute, Vector3,
} from 'three';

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
	speed: number;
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
	pose: (pose: Pose) => void;
	dispose: () => void;
};

type Species = 'wolf' | 'deer' | 'boar' | 'hare';
type Point = readonly [number, number, number];
type Joint = { bone: Bone; origin: Vector3; index: number };
type Section = readonly [position: number, center: number, width: number, radius: number, offsetX?: number];
type Paint = Color | ((section: number, band: number) => Color | [Color, Color]);

const { PI, sin, cos, min, max, hypot, atan2, acos } = Math;
const blend = function(a: Color, b: Color, t: number) {
	return a.clone().lerp(b, t);
};
const ink = new Color('#17161d');
const snow = new Color('#fff8e8');
const sides = [-1, 1] as const;
const skins = new Map<string, {
	geometry: BufferGeometry;
	material: MeshLambertMaterial;
	highlights: MeshBasicMaterial;
	users: number;
}>();

// One skin per animal. All rigid parts share the same vertex buffers, including
// the small tufts, fangs and paws. Only the irises and catchlights are unlit.
const buildSkin = function(key: string) {
	const shared = skins.get(key);
	const bones: Bone[] = [];
	const positions: number[] = [];
	const colors: number[] = [];
	const weights: number[] = [];
	const joints: number[] = [];
	const lit: number[] = [];
	const bright: number[] = [];

	const joint = function(parent: Joint | null, x: number, y: number, z: number): Joint {
		const bone = new Bone();
		bone.position.set(x, y, z);
		parent?.bone.add(bone);
		const origin = bone.position.clone();
		if (parent) origin.add(parent.origin);
		return { bone, origin, index: bones.push(bone) - 1 };
	};

	const polygon = function(part: Joint, color: Color, points: readonly Point[], glow = false) {
		if (shared) return;
		const indices = glow ? bright : lit;
		const offset = positions.length / 3;
		for (const [i, [x, y, z]] of points.entries()) {
			positions.push(x + part.origin.x, y + part.origin.y, z + part.origin.z);
			colors.push(color.r, color.g, color.b);
			joints.push(part.index, 0, 0, 0);
			weights.push(1, 0, 0, 0);
			if (i > 1) indices.push(offset, offset + i - 1, offset + i);
		}
	};

	// Sweep elliptical contours about the spine (Z) or a limb (Y).
	// Band 0 is the dorsal/front edge. Higher bands wrap around to the belly.
	const loft = function(part: Joint, axis: 'y' | 'z', paint: Paint, sections: readonly Section[], count = 8) {
		if (shared) return;
		const point = function([along, center, w, h, x = 0]: Section, i: number): Point {
			const a = i * 2 * PI / count;
			const width = x + w * sin(a);
			const b = center + h * cos(a);
			return axis === 'y' ? [width, along, b] : [width, b, along];
		};
		for (const [row, current] of sections.entries()) {
			const next = sections[row + 1];
			if (!next) break;
			for (let i = 0; i < count; i++) {
				const color = typeof paint === 'function' ? paint(row, min(i, count - i - 1)) : paint;
				const near = i < count / 2 ? i : i + 1;
				const far = i < count / 2 ? i + 1 : i;
				const a = point(current, near);
				const b = point(next, near);
				const c = point(next, far);
				const d = point(current, far);
				polygon(part, color instanceof Color ? color : color[0], [a, b, c]);
				polygon(part, color instanceof Color ? color : color[1], [a, c, d]);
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
		geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
		geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4));
		geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
		geometry.setIndex(lit.concat(bright));
		geometry.addGroup(0, lit.length, 0);
		geometry.addGroup(lit.length, bright.length, 1);
		geometry.computeVertexNormals();
		const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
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
			material.dispose();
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
	const mask = coat.pattern === 2 ? blend(pale, snow, .36) : blend(fur, pale, .18);
	const brow = coat.pattern === 2 ? shadow : blend(fur, pale, .52);
	const ear = blend(shadow, new Color('#ba7d73'), .49);
	const fang = new Color('#ffeccc');
	const gold = new Color(coat.eyes);
	const scars = new Color('#a65d50');
	const scarRim = new Color('#e7b69c');

	loft(head, 'z', (i, band) => {
		if (band >= 4) return pale;
		if (coat.pattern === 2 && i >= 2 && band === 0) return mask;
		if (i >= 3 && band === 3) return mask;
		if (i >= 4) return band === 0 ? shadow : mask;
		if (band === 0 && coat.pattern === 1) return shadow;
		return band === 3 ? blend(fur, pale, .1) : fur;
	}, [
		[-.217, -.035, 0, 0], [-.111, .006, .187, .18], [.015, .01, .214, .21],
		[.117, .02, .187, .17], [.198, -.004, .136, .106], [.25, -.026, .104, .075],
		[.348, -.032, .087, .062], [.386, -.032, .051, .044], [.397, -.032, 0, 0],
	], 12);
	loft(head, 'z', (_, band) => band === 0 ? new Color('#343039') : ink, [
		[.326, -.014, 0, 0], [.351, -.005, .079, .046],
		[.387, -.017, .072, .043], [.411, -.015, 0, 0],
	]);
	loft(jaw, 'z', (i, band) => band < 2 || i === 0 ? ink : pale, [
		[0, .02, .102, .059], [.085, -.011, .092, .058], [.203, -.009, .068, .038],
		[.236, -.006, .055, .032], [.259, .003, 0, 0],
	]);
	loft(jaw, 'z', new Color('#b65759'), [
		[.02, .044, .06, 0], [.105, .035, .066, .012], [.226, .026, .035, .011],
		[.246, .023, 0, 0],
	]);
	const ears: Bone[] = [];
	const eyes: Bone[] = [];
	for (const s of sides) {
		const base = joint(head, .129 * s, .131, -.043);
		ears.push(base.bone);
		loft(base, 'y', (i, band) => band === 0 && i < 3 ? ear : i > 2 || band === 1 ? shadow : fur, [
			[-.061, 0, .1, .07], [.04, 0, .094, .062, .017 * s],
			[.128, -.009, .064, .045, .035 * s], [.219, -.026, .023, .021, .06 * s],
			[.25, -.028, 0, 0, .063 * s],
		]);
		tuft(base, mask, [0, .012, .051], .041, .014, [.061 * s, .092, .059]);
		tuft(base, pale, [.038 * s, .012, .053], .03, .02, [.07 * s, .071, .059]);
		// Angular cheek ruff and the pale streak extending from the muzzle.
		const size = coat.fluff * .019;
		tuft(head, fur, [.155 * s, .029, .096], .052, .103, [(.236 + size) * s, -.044, -.116]);
		tuft(head, mask, [.151 * s, -.038, .129], .035, .068, [(.226 + size) * s, -.124, -.075]);
		tuft(head, pale, [.122 * s, -.091, .108], .042, .072, [(.185 + size) * s, -.205, -.046]);
		tuft(head, shadow, [.147 * s, .045, .114], .042, .023, [(.226 + size) * s, .003, -.07]);
		tuft(head, fang, [.062 * s, -.074, .289], .017, .018, [.061 * s, -.133, .292]);
		tuft(jaw, fang, [.049 * s, .022, .197], .014, .01, [.05 * s, .065, .185]);
		// Inset almond eye with a moving lid. The pupil stays black in backlight.
		const socket = joint(head, .137 * s, .047, .173);
		const eye = joint(socket, 0, 0, 0);
		eyes.push(eye.bone);
		const point = function(u: number, v: number, out: number): Point {
			const contour = out - 2.4 * max(0, u) ** 2 - 2.3 * v * v;
			return [s * (.63 * u + .79 * contour), v, -.78 * u + .63 * contour - v * .45];
		};
		const patch = function(p: Joint, color: Color, out: number, coordinates: [number, number][], glow = false) {
			polygon(p, color, coordinates.map(([x, y]) => point(x, y, out)), glow);
		};
		patch(socket, shadow, .008, [[-.076, -.011], [-.04, .05], [.022, .058], [.085, .042], [.061, -.013], [.007, -.046], [-.049, -.039]]);
		patch(socket, brow, .012, [[-.044, .047], [-.024, .071], [.019, .076], [.044, .058], [-.013, .041]]);
		patch(eye, ink, .012, [[-.061, -.023], [-.025, .026], [.075, .038], [.047, -.009], [.008, -.032], [-.025, -.033]]);
		patch(eye, gold, .015, [[-.044, -.012], [-.023, .012], [.038, .021], [.023, -.011], [.005, -.02], [-.022, -.021]], true);
		patch(eye, ink, .017, [[-.021, .014], [.006, .017], [.008, -.005], [-.003, -.018], [-.018, -.012]], true);
		patch(eye, snow, .019, [[-.024, .012], [-.012, .014], [-.012, .004], [-.022, .003]], true);
		polygon(head, new Color('#07080b'), [[.046 * s, .008, .4], [.067 * s, -.007, .393], [.048 * s, -.021, .399], [.03 * s, -.005, .406]]);
		if (s === 1 && (coat.scar === 1 || coat.scar === 2)) {
			const n = coat.scar === 1 ? 1 : 3;
			for (let i = 0; i < n; i++) {
				const x = i * .029 - .023;
				patch(socket, scars, .019, [[x - .041, .106], [x + .014, .024], [x, .018]]);
				patch(socket, scarRim, .02, [[x - .041, .106], [x, .018], [x - .008, .023]]);
				patch(socket, scars, .019, [[x + .013, -.02], [x + .026, -.019], [x + .044, -.084 + i * .009]]);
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

const pelt = function(skin: Skin, spine: Joint, neck: Joint, tail: Joint, tip: Joint, kind: Species, coat: Coat) {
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
	loft(spine, 'z', (i, band) => {
		if (band >= 5 || band === 4 && i > 4) return pale;
		if (band === 4) return under;
		if (coat.pattern === 1 && i < 7 && band < 2) return band === 0 ? mantle : blend(mantle, fur, .26);
		if (coat.pattern === 3 && i % 2 === 0 && band < 3) return band === 2 ? [mantle, fur] : mantle;
		if (band === 0 && coat.pattern === 2) return under;
		return band === 1 ? guard : fur;
	}, [
		[-.737, .019, 0, 0], [-.635, hare ? .091 : .017, .186 * bulk, (hare ? .265 : .205) * bulk],
		[-.432, hare ? .131 : .015, .229 * bulk, (hare ? .341 : .251) * bulk], [-.224, hare ? .127 : .03, .193 * bulk, (hare ? .334 : .201) * bulk],
		[-.071, hare ? .056 : .002, .201 * bulk, (hare ? .311 : .222) * bulk], [.14, -.012, .235 * bulk, .276 * bulk],
		[.338, .002, .244 * bulk, .311 * bulk], [.513, .002, .212 * bulk, .249 * bulk],
		[.632, .044, .141 * bulk, .145 * bulk], [.675, .042, 0, 0],
	], 12);
	if (deer) {
		loft(neck, 'y', (_, band) => band === 0 ? pale : fur, [
			[-.147, .019, .174, .139], [.175, .119, .179, .176],
			[.558, .322, .105, .141], [.769, .402, .086, .08],
		]);
	} else {
		loft(neck, 'z', (i, band) => {
			if (band >= 4) return pale;
			if (band === 3) return under;
			if (band <= 1 && coat.pattern === 1) return mantle;
			return i === 1 ? guard : fur;
		}, [
			[-.141, .061, 0, 0], [.027, .123, .236 * bulk, .249 * bulk],
			[.212, .233, .253 * bulk, .292 * bulk], [.393, .264, .217 * bulk, .276 * bulk],
			[.499, .304, .159 * bulk, .212 * bulk], [.542, .348, 0, 0],
		], 12);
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
	const size = coat.fluff * .039;
	for (const s of sides) {
		tuft(spine, guard, [.156 * s, .122, -.475], .078, .123, [(.2 + size) * s, -.083, -.753]);
		tuft(spine, fur, [.145 * s, .05, -.503], .077, .097, [(.18 + size) * s, -.173, -.718]);
		tuft(spine, under, [.132 * s, -.113, .173], .069, .087, [.15 * s, -.28, -.023]);
		// Layered lower bib, shoulders and ruff. Long guard hairs rake backwards.
		for (let i = coat.fluff ? 0 : 2; i < 3; i++) {
			const z = .192 + i * .112;
			const w = .24 - i * .014 + size;
			tuft(neck, i === 0 ? fur : guard, [.172 * s, .284, z], .071, .149, [w * s, .132, z - .253 - size]);
			tuft(neck, i === 0 ? under : fur, [.163 * s, .157, z], .067, .117, [w * s, -.045 - size, z - .17]);
			tuft(neck, i === 0 ? under : pale, [.114 * s, .112, z], .083, .079, [(w - .081) * s, -.143 - size, z - .096]);
		}
		tuft(neck, pale, [.078 * s, .089, .386], .084, .084, [.078 * s, -.167 - size, .266]);
		if (coat.fluff > 0) tuft(neck, mantle, [.083 * s, .372, .218], .122, .092, [.123 * s, .326 + size, -.148 - size]);
		if (coat.fluff > 1) tuft(neck, fur, [.088 * s, .43, .314], .098, .09, [.13 * s, .428 + size, .061 - size]);
		if (coat.fluff === 3) {
			tuft(neck, guard, [.172 * s, .33, .14], .081, .114, [.236 * s, .247, -.275]);
			tuft(spine, fur, [.183 * s, .174, .26], .091, .125, [.288 * s, -.103, -.036]);
		}
	}
	tuft(neck, pale, [0, .067, .406], .106, .131, [0, -.26 - size, .247]);
	const bush = size * .5;
	loft(tail, 'z', (_, band) => band <= 1 ? mantle : fur, [
		[-.535, 0, .086, .085], [-.393, .017, .109 + bush, .112 + bush],
		[-.189, .032, .096 + bush, .104 + bush], [0, 0, .074, .084],
	]);
	loft(tip, 'z', (i, band) => i === 0 ? pale : band < 2 ? mantle : fur, [
		[-.529, .041, 0, 0], [-.376, .024, .067, .07],
		[-.208, .006, .101 + bush, .113 + bush], [-.067, 0, .117 + bush, .122 + bush],
		[.071, .015, .092, .106],
	]);
	for (const s of sides) {
		tuft(tip, fur, [.075 * s, -.029, -.138], .049, .066, [(.103 + bush) * s, -.013, -.389]);
	}
};

const leg = function(skin: Skin, spine: Joint, kind: Species, coat: Coat, height: number, side: number, front: boolean) {
	const { joint, loft } = skin;
	const fur = new Color(coat.fur);
	const pale = new Color(coat.chest);
	const deer = kind === 'deer';
	const hoof = deer || kind === 'boar';
	const width = deer ? .75 : 1;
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
	loft(shoulder, 'y', (i, band) => i < 2 && band > 2 ? blend(fur, pale, .21) : fur, [
		[-upper - .06, 0, 0, 0], [-upper - .019, 0, .059 * width, .064], [-upper, 0, .063 * width, .075],
		[-upper * .58, .023, thigh * .71, front ? .109 : .15],
		[-upper * .15, -.017, thigh, front ? .142 : .189],
		[.093, -.032, thigh * .95, .146], [.173, -.04, .073, .096], [.211, -.042, 0, 0],
	]);
	loft(knee, 'y', (i) => i < 2 ? blend(fur, pale, .67) : blend(fur, pale, .25), [
		[-lower - .049, 0, 0, 0], [-lower - .024, 0, .041 * width, .039], [-lower, 0, .049 * width, .049],
		[-lower * .62, -.012, .047 * width, .052], [-lower * .28, -.016, .063 * width, front ? .067 : .088],
		[0, 0, .064 * width, .069], [.025, 0, .056 * width, .059], [.06, 0, 0, 0],
	]);
	loft(ankle, 'y', hoof ? blend(fur, ink, .43) : pale, [
		[-heel - .024, 0, .051 * width, .053], [-heel * .5, 0, .045 * width, .05],
		[0, 0, .052 * width, .051], [.024, 0, .045 * width, .046], [.053, 0, 0, 0],
	]);
	loft(paw, 'y', hoof ? ink : pale, [
		[-footHeight, .032, 0, 0], [-footHeight, .032, .066 * width, .113 * width],
		[-.029, .03, .073 * width, .113 * width], [.025, .007, .054 * width, .072 * width],
		[.047, -.01, 0, 0],
	]);
	if (!hoof) {
		for (const toe of [-1, 0, 1]) {
			loft(paw, 'z', blend(pale, fur, .24), [
				[.067, -.043, .029, .027, toe * .037], [.142 - .01 * Math.abs(toe), -.048, .024, .019, toe * .04],
				[.154 - .01 * Math.abs(toe), -.052, 0, 0, toe * .039],
			], 5);
		}
	}

	// Solve two links in the sagittal plane to keep the toes planted while
	// the shoulder rolls. Elbows point back and stifles point forward.
	return function(phase: number, speed: number, run: number, pitch: number, y: number, tuck: number) {
		const offset = (side === 1 ? .5 - run * .367 : 0) + (front ? 0 : .5);
		const cycle = (phase + offset) % 1;
		const duty = .51 - run * .272;
		const swing = max(0, (cycle - duty) / (1 - duty));
		const reach = min(.47, speed * duty / (2.2 + .42 * speed));
		const stance = (.083 - min(.083, speed * .083)) * (front ? side : -side);
		// During the suspended phase of a gallop, reach beyond the planted
		// stride. The leading paw extends as the hind paw finishes pushing off.
		const arc = run * min(1, speed * .112) * sin(swing * PI * 2);
		const extension = max(0, front ? -arc : arc);
		const travel = reach * (swing > 0 ? -cos(swing * PI) : 1 - cycle * 2 / duty) + stance - .292 * arc;
		const lift = min(1, speed) * sin(PI * swing);
		const heelAngle = front ? -.15 + lift * .91 - extension : -.4 + lift * .79 + extension * .73;
		const slide = travel * (front ? .39 : .22);
		shoulder.bone.position.z = z + slide;
		const dz = (front ? .052 : -.042) + travel - slide + sin(heelAngle) * heel + tuck * (front ? .25 : -.18);
		const dy = y - sin(pitch) * z - footHeight - cos(heelAngle) * heel - lift * (.113 + run * .164) - tuck * .19;
		const dist = max(.01, hypot(dz, dy));
		const angle = atan2(-dz, dy);
		const bend = function(a: number, b: number) {
			return acos(min(1, max(-1, (dist * dist + a * a - b * b) / (2 * dist * a))));
		};
		const a = angle + (front ? 1 : -1) * bend(upper, lower);
		const b = angle + (front ? -1 : 1) * bend(lower, upper);
		shoulder.bone.rotation.x = a - pitch;
		// The hind feet pass outside the forefeet as the legs gather.
		shoulder.bone.rotation.z = side * run * (front ? min(0, travel) * .19 : max(0, travel) * .34);
		knee.bone.rotation.x = b - a;
		ankle.bone.rotation.x = heelAngle - b;
		paw.bone.rotation.x = lift * .73 - heelAngle;
	};
};

const create = function(kind: Species, coat: Coat): Creature {
	const skin = buildSkin(JSON.stringify([kind, coat]));
	const deer = kind === 'deer';
	const hare = kind === 'hare';
	const height = deer ? 1.012 : hare ? .564 : kind === 'boar' ? .651 : .819;
	const spine = skin.joint(null, 0, height, 0);
	const neck = skin.joint(spine, 0, .02, .301);
	const head = skin.joint(neck, 0, deer ? .714 : .366, deer ? .432 : .49);
	const jaw = skin.joint(head, 0, -.089, .116);
	const tail = skin.joint(spine, 0, .061, -.62);
	const tip = skin.joint(tail, 0, 0, -.414);
	pelt(skin, spine, neck, tail, tip, kind, coat);
	const { ears, eyes } = kind === 'wolf'
		? wolfFace(skin, head, jaw, coat)
		: preyFace(skin, head, kind, new Color(coat.fur), new Color(coat.chest));
	const legs = sides.flatMap((s) => [leg(skin, spine, kind, coat, height, s, true), leg(skin, spine, kind, coat, height, s, false)]);
	const { root, dispose } = skin.finish();
	if (hare) {
		root.scale.set(.43, .435, .355);
		head.bone.scale.setScalar(1.26);
		tail.bone.scale.setScalar(1.49);
	}
	let previous = 0;
	let phase = 0;
	let gait = 0;
	const pose = function(p: Pose) {
		const t = p.time;
		const dt = min(.1, max(0, t - previous));
		previous = t;
		const alive = 1 - p.death;
		const roll = sin(PI * p.dodge);
		const strike = sin(PI * p.bite);
		const direction = p.swing ?? 0;
		const sweep = -(direction === 2 ? 1.57 : .52 * direction) * sin(2 * PI * p.bite);
		const landing = sin(PI * max(0, (p.leap - .78) / .22));
		const jump = min(1, p.leap / .78);
		const tuck = sin(PI * jump);
		const targetSpeed = max(p.speed, roll * 8, strike * 2.3);
		gait += (targetSpeed - gait) * min(1, dt * 15);
		const speed = gait * alive;
		const moving = min(1, speed * 1.25);
		const run = hare ? 1 : min(1, max(0, (speed - 3) / 2.3));
		phase = (phase + dt * (1.1 + speed * .21) * moving * (hare ? 1.53 : 1)) % 1;
		const stride = 2 * PI * phase;
		const pant = sin(t * 3.1);
		const cry = min(1, sin(PI * p.howl) * 1.4);
		const recoil = sin(PI * p.hit);
		const fall = p.death * p.death * (3 - 2 * p.death);
		const feed = p.rest * alive;
		const idle = (1 - moving) * (1 - feed) * (1 - cry) * alive;
		const bob = moving * (.021 * (1 - run) * cos(2 * stride) - run * .045 * cos(2 * stride - .55));
		const pitch = .12 * moving * run * cos(stride) + .16 * feed + .092 * strike - .19 * recoil - .114 * cry - .25 * sin(2 * PI * jump);
		const y = height + .009 * idle * pant + bob - .111 * roll - .047 * feed - .071 * recoil - .138 * landing;
		spine.bone.position.set(-.181 * roll, y + .65 * tuck + (.232 - y) * fall, .204 * strike - .095 * recoil);
		spine.bone.rotation.set(pitch, .053 * sin(stride) * moving + .42 * sweep, -.133 * p.turn + .45 * roll + 1.55 * fall);
		for (const solve of legs) solve(phase, speed, run, pitch, y, tuck);
		const lower = (deer ? 1.87 : 1.087) * feed + (kind === 'boar' ? .47 : 0);
		neck.bone.rotation.set(
			.046 * idle * pant + .152 * moving - .144 * cry + lower + .13 * strike - .26 * recoil + .39 * fall,
			.212 * p.turn + .38 * sweep, 0,
		);
		head.bone.rotation.set(
			-.094 * moving - .668 * cry - .397 * feed + .049 * idle * sin(1.8 * t) - pitch * .61 + .143 * recoil,
			.121 * idle * sin(t * .89) + .139 * p.turn + .2 * sweep,
			.084 * idle * sin(t * .7) + .133 * recoil - .27 * strike * direction,
		);
		const snap = .52 * sin(PI * min(1, p.bite / .45));
		jaw.bone.rotation.x = (.037 + .022 * pant + moving * .13 * (1 - strike) + .45 * cry + snap + feed * (.18 + .131 * sin(t * 9))) * alive;
		tail.bone.rotation.set((hare ? .31 : -.88) + .554 * moving + .07 * sin(t * 2) * alive + .22 * tuck, -.37 * p.turn + .178 * sin(2.3 * t) * alive + moving * .152 * sin(stride), 0);
		tip.bone.rotation.set(.197 + .147 * sin(t * 1.77) * alive + run * .078 * cos(stride), .17 * sin(t * 2 - 1) * alive - .213 * p.turn, 0);
		for (const [index, ear] of ears.entries()) {
			const flick = max(0, sin(t * 2.43 + index * 1.9) - .91) * 3.8;
			ear.rotation.x = -.52 * moving - .82 * strike - .32 * cry - .92 * recoil - flick * alive - .47 * fall;
			ear.rotation.y = (index * 2 - 1) * (.15 + flick + .16 * sin(1.4 * t)) * alive;
		}
		const blink = min(1, max(.04, (1 + cos(t * 1.43)) * 178)) * alive;
		for (const eye of eyes) eye.scale.y = max(.025, blink);
	};
	return { root, pose, dispose };
};

export const wolf = function(coat: Coat): Creature {
	return create('wolf', coat);
};

export const prey = function(kind: Exclude<Species, 'wolf'>): Creature {
	const palette = {
		deer: ['#c47a41', '#ffe3af'],
		hare: ['#bdafa2', '#fff2e4'],
		boar: ['#624136', '#84564a'],
	} as const;
	const [fur, chest] = palette[kind];
	return create(kind, { fur, chest, eyes: '#17161d', scar: 0, fluff: 0, pattern: 0 });
};
