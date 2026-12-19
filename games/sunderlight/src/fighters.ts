import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { armor, gauntlet, glove, greaves, palette, wing } from './armor';
import { asha, crown, mask } from './crests';
import { enamel, Facets } from './enamel';

export type Pose = 'idle' | 'run' | 'fly' | 'dash' | 'rise' | 'beam' | 'charge' | 'hurt' | 'down' | 'win' | 'strike';

// Local angles in radians. Each pair gives the lead and trailing side of
// the stance before adding stride, impact, sway and follow-through.
type Leg = readonly [hip: number, knee: number];
type Arm = readonly [shoulder: number, elbow: number, flare: number];
interface Stance {
	lean: number;
	drop: number;
	wind: number;
	legs: readonly [Leg, Leg];
	arms: readonly [Arm, Arm];
}
const standing = [[.416, .448], [-.038, .167]] as const;
const planted = [[.701, .766], [-.144, .28]] as const;
const trailing = [[.52, .935], [-.21, .32]] as const;
const running = [.245, .36] as const;
const guard = [.044, .51, .274] as const;
const sprint = [-.347, 1.297, .274] as const;
const glide = [.335, .228, .46] as const;
const aiming = [1.68, .302, .036] as const;
const gathering = [.427, 1.719, .273] as const;
const recoiling = [-.73, .228, .908] as const;
const hanging = [1.11, .228, .32] as const;
const lunging = [-.061, 1.271, .274] as const;
const lifting = [-.35, .51, .48] as const;
const stances: Record<Pose, Stance> = {
	idle: { lean: -.05, drop: .054, wind: .03, legs: standing, arms: [guard, [-.338, .51, .274]] },
	run: { lean: -.34, drop: .095, wind: .68, legs: [running, running], arms: [sprint, sprint] },
	fly: { lean: -.6, drop: .054, wind: 1, legs: trailing, arms: [glide, glide] },
	dash: { lean: -1.14, drop: .054, wind: 1, legs: trailing, arms: [[2.52, .228, .077], glide] },
	rise: { lean: .11, drop: .054, wind: .68, legs: [[1.09, .935], [.047, .32]], arms: [lifting, lifting] },
	beam: { lean: -.26, drop: .112, wind: .52, legs: planted, arms: [aiming, aiming] },
	charge: { lean: -.14, drop: .112, wind: .34, legs: planted, arms: [gathering, gathering] },
	hurt: { lean: .45, drop: .108, wind: .03, legs: standing, arms: [recoiling, recoiling] },
	down: { lean: -.98, drop: .55, wind: .03, legs: [[1.68, 1.58], [.104, 1.58]], arms: [hanging, hanging] },
	win: { lean: .11, drop: .054, wind: .03, legs: standing, arms: [[2.867, .127, .274], guard] },
	strike: { lean: -.32, drop: .105, wind: .03, legs: planted, arms: [lunging, lunging] },
};

// Each guardian meets Asha in a distinct stance. Sola reaches out her hand.
const introductions: readonly Stance[] = [
	{ lean: -.17, drop: .091, wind: 0, legs: planted, arms: [[.19, 1.68, .18], [-.45, 1.16, .34]] },
	{ lean: .025, drop: .054, wind: 0, legs: standing, arms: [[-.16, .4, .87], [-.16, .4, .87]] },
	{ lean: -.32, drop: .13, wind: 0, legs: planted, arms: [[.16, .38, .27], [-.57, .37, .5]] },
	{ lean: -.12, drop: .054, wind: 0, legs: standing, arms: [[.26, 2.27, .12], [-.12, .32, .25]] },
	{ lean: .03, drop: .054, wind: 0, legs: standing, arms: [[.79, .81, .24], guard] },
];

const joint = function (parent: Group, x: number, y: number, z = 0) {
	const node = new Group();
	node.position.set(x, y, z);
	parent.add(node);
	return node;
};

// A pair of pleated, gold-edged streamers. Local wind lifts the tails and
// carries a small travelling fold down each one, even at rest.
const scarf = function (chest: Group, side: number) {
	const count = 24;
	const colors: number[] = [];
	const indices: number[] = [];
	const geometry = new BufferGeometry();
	const folds = [-1, -.83, -.69, .17, 1];
	const paint = [0x9b1324, 0xf62d15, 0xffbc52, 0xfd3a15, 0xb61420];
	const width = folds.length;
	const positions = new Float32BufferAttribute(new Float32Array(3 * width * (count + 1)), 3);
	for (let row = 0; row <= count; row++) {
		for (const [i, color] of paint.entries()) {
			const index = row * width + i;
			const { r, g, b } = new Color(color);
			colors.push(r, g, b);
			if (row === count || i === width - 1) continue;
			indices.push(index, index + 1, index + width, index + 1, index + width, index + width + 1);
		}
	}
	geometry.setIndex(indices);
	geometry.setAttribute('position', positions);
	geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
	const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
	mesh.frustumCulled = false;
	chest.add(mesh);
	mesh.position.set(0, .711, .198);
	return function (time: number, speed: number, strafe: number, fallen: boolean) {
		mesh.quaternion.copy(chest.quaternion).invert();
		const t = time * 5 + side;
		const length = side === 1 ? 1 : .75;
		for (let row = 0; row <= count; row++) {
			const u = row / count;
			const d = u * length;
			const ripple = Math.sin(t - 7 * u);
			const twist = Math.sin(.53 * t - 5 * u);
			const x = d * (side * (.82 + .24 * twist) - strafe * .87);
			const y = d * ((fallen ? -.56 : -.84) + 1.17 * speed + .21 * ripple);
			const z = d * (1.05 + .14 * ripple + 1.57 * speed);
			const size = .131 * (1 - u ** 4 * .93);
			for (const [i, fold] of folds.entries()) {
				const offset = size * fold;
				positions.setXYZ(row * width + i, x + offset * (.53 + twist * .51),
					y - offset * side * (.93 - .25 * twist), z + .047 * Math.abs(fold));
			}
		}
		positions.needsUpdate = true;
	};
};

const { sin, cos, PI } = Math;

export const createFighter = function (index: number) {
	const finish = enamel(index < 0);
	const colors = palette(index);
	const root = new Group();
	const hips = joint(root, 0, 1.165);
	if (index === 0) hips.scale.set(1.29, 1, 1.17);
	if (index === 1 || index === 4) hips.scale.x = .89;
	const chest = joint(hips, 0, 0);
	const head = joint(chest, 0, .957, -.012);
	const palm = new Object3D();
	root.add(palm);

	const cuirass = new Facets();
	armor(cuirass, colors);
	cuirass.attach(chest, finish.material);
	const face = new Facets();
	if (colors.hero) asha(face);
	else mask(face, index, colors.plate);
	face.attach(head, finish.material);

	const halo = joint(hips, 0, 0);
	if (index >= 3) {
		const seal = new Facets();
		crown(seal, index);
		seal.attach(halo, finish.material);
	}
	const limbs = [-1, 1].map(function (s) {
		const mantle = index === 1 ? joint(chest, s * .116, .5, .113) : null;
		if (mantle) {
			const feathers = new Facets();
			wing(feathers, s, colors);
			feathers.attach(mantle, finish.material);
		}
		const shoulder = joint(chest, s * (index === 0 ? .343 : .319), .584);
		if (index === 0) shoulder.scale.set(1.08, 1.13, 1.09);
		const elbow = joint(shoulder, 0, -.38);
		const hand = joint(elbow, 0, -.337);
		const tip = joint(hand, 0, -.171);
		const thigh = joint(hips, s * .126, 0);
		const knee = joint(thigh, 0, -.53);
		const ankle = joint(knee, 0, -.519);
		const upper = new Facets(), lower = new Facets();
		gauntlet(upper, lower, s, colors);
		upper.attach(shoulder, finish.material);
		lower.attach(elbow, finish.material);
		const fingers = function (spread: boolean) {
			const group = joint(hand, 0, 0);
			const shape = new Facets();
			glove(shape, s, colors, spread);
			shape.attach(group, finish.material);
			return group;
		};
		const leg = new Facets(), boot = new Facets(), foot = new Facets();
		greaves(leg, boot, foot, s, colors);
		leg.attach(thigh, finish.material);
		boot.attach(knee, finish.material);
		foot.attach(ankle, finish.material);
		const trail = colors.hero ? scarf(chest, s) : null;
		return { s, shoulder, elbow, hand, tip, thigh, knee, ankle, trail, mantle, fist: fingers(false), open: fingers(true) };
	});

	let last = -1, wind = 0, bank = 0;
	let previous: Pose = 'idle';
	let punch = 0, lead = 1;
	const point = new Vector3();
	const animate = function (pose: Pose, time: number, power: number, strafe: number) {
		const delta = time - last;
		const blend = last < 0 || delta < 0 ? 1 : 1 - Math.exp(-delta * (pose === 'strike' ? 44 : 21));
		last = time;
		const rotate = function (part: Group, pitch: number, yaw = 0, roll = 0) {
			const r = part.rotation;
			r.set(r.x + blend * (pitch - r.x), r.y + blend * (yaw - r.y), r.z + blend * (roll - r.z), 'YXZ');
		};
		finish.power.value = power * .52;
		const run = pose === 'run';
		const idle = pose === 'idle';
		const stance = idle ? introductions[index] ?? stances.idle : stances[pose];
		const fly = pose === 'fly' || pose === 'dash';
		const rise = pose === 'rise';
		const beam = pose === 'beam';
		const charge = pose === 'charge';
		const down = pose === 'down';
		const strike = pose === 'strike';
		const win = pose === 'win';
		if (strike && previous !== pose) {
			punch = time;
			lead *= -1;
		}
		previous = pose;
		const extension = strike ? Math.sin(PI * Math.min(1, (time - punch) * 4.3 + .26)) : 0;
		const breath = sin(time * 3.1 + index);
		const force = charge || beam ? sin(time * 34) * power * .01 : 0;
		const step = sin(time * 15);
		wind += blend * (stance.wind - wind);
		bank += blend * (MathUtils.clamp(strafe, -1, 1) - bank);

		const drop = stance.drop - (run ? Math.abs(step) * .089 : 0);
		hips.position.y += blend * (1.165 - drop + breath * .008 + force - hips.position.y);
		const lean = stance.lean;
		const twist = strike ? lead * (extension * .91 - .31) : run ? step * .24 :
			beam || down ? 0 : -.19;
		rotate(chest, lean + breath * .021 + force, twist, -bank * .34);
		rotate(head, -lean * (down ? -.46 : .71) + (rise || win ? .21 : -.043), -twist * .79, bank * .12);
		halo.rotation.z = index === 4 ? time * .19 : sin(time * .74) * .12;
		halo.position.y = .854 + breath * .039;

		palm.position.setScalar(0);
		for (const { s, shoulder, elbow, hand, tip, thigh, knee, ankle, trail, mantle, open, fist } of limbs) {
			const front = s === 1;
			const swing = run ? s * step : 0;
			const hit = s === lead ? extension : 0;
			// The two actors face opposite ways in the side-on clash cut.
			// Keep each lead knee on the far side for a clear silhouette.
			const plantedFront = colors.hero && beam ? !front : front;
			const [angle, fold] = stance.legs[plantedFront ? 0 : 1];
			const leg = angle + swing * .967;
			const bend = fold + (run ? Math.max(0, -s * cos(time * 15)) * 1.67 : 0);
			rotate(thigh, leg, -s * .14, s * (beam || charge ? .319 : .198));
			rotate(knee, -bend);
			rotate(ankle, fly || rise ? -.62 : down && !front ? -.18 : bend - leg, -s * .066);

			const [pitch, curl, flare] = stance.arms[front ? 0 : 1];
			const reach = pitch - swing * 1.12 + hit * 1.89 + (idle ? breath * .03 : 0);
			const flex = curl - hit * 1.111;
			rotate(shoulder, reach, s * (beam ? .387 : charge ? .48 : -.07 - hit * .37), s * flare);
			rotate(elbow, flex, s * (charge ? .319 : .026));
			const offering = idle && index === 4 && front;
			if (offering) rotate(hand, -.39, 1.48);
			else rotate(hand, .019, s * (beam ? 1.56 : charge ? .77 : 0), s * (beam ? 1.48 : charge ? .28 : -.094));
			open.visible = beam || charge || offering || (idle && index === 1);
			fist.visible = !open.visible;
			tip.position.set(open.visible ? -s * .09 : 0, open.visible ? -.089 : -.171, 0);
			if (mantle) {
				const beat = sin(time * 4.8);
				rotate(mantle, wind * .74, s * (beat * .17 - wind * .42), s * (.09 * beat - (down ? .89 : 0)));
			}
			trail?.(time, wind, bank, down);
			if (!strike || s === lead) palm.position.addScaledVector(tip.getWorldPosition(point), strike ? 1 : .5);
		}
		root.worldToLocal(palm.position);
	};
	return { root, palm, animate };
};
