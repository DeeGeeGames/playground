import { Group, MathUtils, Vector3, type Mesh } from 'three';
import { dark, glass, iron, muzzle, orange, rubber, sides, steel, type Foundry, type Paint, type Piece } from './model-foundry';
import { pilotSeat } from './model-seat';
import { carry, infantrySights, mounts } from './sim-space';
import type { Unit } from './types';

const cloth = 0x797868, folds = 0x51544b, webbing = 0x383d34, canvas = 0x898365;
const skin = 0xd99c70, shadow = 0x995c43, leather = 0x493e33;

const helmet = function (b: Foundry, p: Paint) {
	// The neck ends inside the jaw. Leave the cheeks and chin visible below the goggles.
	b.oval(skin, [0, 0, 0], [
		[.028, .086, .102, -.068], [.055, .151, .159, -.035],
		[.112, .193, .212, -.013], [.165, .194, .213], [.235, .154, .168],
	]);
	b.oval(skin, [0, 0, -.113], [[.085, .047, .039], [.097, .037, .064], [.142, .023, .028]]);
	b.oval(shadow, [0, .068, -.101], [[-.006, .048, .035], [.001, .073, .041], [.005, .056, .036]]);
	b.oval(0xaa6a4a, [0, .02, -.065], [[0, .083, .101], [.019, .114, .115], [.036, .137, .106]]);
	b.oval(leather, [0, 0, .022], [[.062, .163, .134], [.111, .202, .18], [.181, .206, .19]]);
	for (const s of sides) {
		b.box(leather, [s * .069, .078, -.063], [.018, .132, .023], 'matte', [.63, 0, -.33 * s]);
		b.oval(rubber, [s * .102, 0, .005], [[.079, .043, .059], [.101, .052, .089], [.18, .048, .084]]);
		b.tube(p.trim, [s * .127, .132, .008], .036, .015, 'x');
		b.box(rubber, [s * .05, .139, -.102], [.1, .057, .04], 'matte', [.14, -.38 * s, -.055 * s]);
		b.box(glass, [s * .05, .139, -.119], [.084, .041, .017], 'glass', [.14, -.38 * s, -.055 * s]);
	}
	// Rolled rim, shell, helmet band and rear identification tabs.
	b.oval(p.trim, [0, 0, 0], [[.159, .269, .322, -.012], [.177, .285, .342, -.014], [.186, .271, .306]]);
	b.oval(p.paint, [0, 0, 0], [
		[.18, .273, .31], [.231, .26, .299], [.279, .22, .256, .006],
		[.311, .149, .177, .01], [.323, .077, .102, .01],
	]);
	b.oval(webbing, [0, 0, 0], [[.188, .278, .316], [.216, .27, .311]]);
	for (const s of sides) b.box(p.band, [s * .038, .202, .151], [.04, .022, .014], 'matte', [0, s * .24]);
	b.box(p.trim, [0, .222, -.153], [.066, .068, .027], 'metal', [-.22]);
	b.box(p.band, [0, .227, -.17], [.037, .015, .007], 'matte');
};

const jacket = function (b: Foundry, p: Paint) {
	b.oval(cloth, [0, 0, 0], [
		[-.068, .329, .229, .02], [.031, .382, .268], [.147, .337, .242, -.014],
		[.395, .431, .312, -.065], [.536, .51, .267, -.08], [.596, .273, .219, -.089],
	]);
	b.oval(skin, [0, .55, -.089], [[0, .184, .182], [.08, .142, .144, -.014], [.17, .144, .147, -.036]]);
	b.oval(folds, [0, .537, -.088], [[0, .274, .241], [.06, .27, .241], [.093, .215, .214]]);
	// Fitted plate carrier. Keep the waist narrow between the vest and the belt.
	b.oval(p.trim, [0, 0, 0], [
		[.118, .359, .288, -.026], [.28, .412, .308, -.048], [.448, .46, .347, -.067], [.545, .382, .293, -.08],
	]);
	b.hull(p.paint, [0, 0, -.187], [[.245, .308, .055, .017], [.434, .349, .088, -.027], [.523, .24, .065, -.038]], 'matte');
	b.oval(webbing, [0, 0, 0], [[.035, .416, .299], [.111, .39, .281, -.009]]);
	b.box(iron, [0, .075, -.151], [.097, .061, .026]);
	for (const s of sides) {
		b.box(webbing, [s * .132, .491, -.179], [.065, .196, .061], 'matte', [.37, 0, .15 * s]);
		b.box(canvas, [s * .134, .463, -.218], [.066, .052, .025], 'matte', [.24]);
		b.box(folds, [s * .191, .054, .014], [.087, .133, .162], 'matte');
		b.box(canvas, [s * .201, .094, .014], [.081, .048, .168], 'matte');
	}
	for (const i of [-1, 0, 1]) {
		b.box(folds, [i * .101, .252, -.218], [.094, .16, .067], 'matte', [.17]);
		b.box(canvas, [i * .101, .3, -.253], [.09, .059, .027], 'matte', [.17]);
	}
	// Small field pack with a flap and two compression straps.
	b.hull(folds, [0, 0, .139], [[.16, .266, .138, .04], [.219, .321, .181, .03], [.486, .305, .171, -.021], [.538, .231, .132, -.039]], 'matte');
	b.box(p.paint, [0, .382, .22], [.282, .135, .049], 'matte', [-.14]);
	b.box(p.band, [0, .381, .249], [.099, .042, .01], 'roundel', [-.14]);
	for (const s of sides) {
		b.box(webbing, [s * .097, .325, .242], [.03, .299, .029], 'matte', [-.149]);
		b.box(canvas, [s * .097, .29, .267], [.042, .043, .016], 'matte', [-.149]);
		// Retaining straps across the spare weapon on the field pack.
		b.box(webbing, [-.042 - s * .066, .332 + s * .121, .359], [.199, .046, .03], 'matte', [0, 0, .5]);
		b.box(canvas, [-.042 - s * .066, .332 + s * .121, .379], [.046, .052, .012], 'metal', [0, 0, .5]);
	}
};

const rifle = function (b: Foundry, p: Paint) {
	const length = mounts.soldier[0][2];
	b.hull(dark, [0, 0, -.213], [[-.102, .063, .23, .037], [.019, .069, .301]], 'matte');
	b.box(rubber, [0, -.045, -.073], [.082, .146, .043], 'matte');
	b.box(iron, [0, -.014, -.455], [.083, .119, .303]);
	b.box(rubber, [.042, 0, -.453], [.008, .031, .126], 'matte');
	b.box(dark, [0, .048, -.561], [.074, .018, .511]);
	for (let i = 0; i < 9; i++) b.box(iron, [0, .061, -.535 - i * .031], [.072, .01, .017]);
	b.box(dark, [0, -.126, -.488], [.061, .191, .102], 'grate', [.24]);
	b.box(p.trim, [0, 0, -.724], [.077, .086, .282]);
	for (let i = 0; i < 4; i++) b.box(dark, [0, .012, -.718 - i * .037], [.081, .032, .019]);
	b.tube(dark, [0, 0, -.869], .039, .067, 'z');
	b.tube(rubber, [0, 0, -.965], .023, .27, 'z');
	b.tube(iron, [0, 0, -length + .048], .032, .096, 'z');
	b.tube(rubber, [0, 0, -length], .021, .006, 'z');
	// An open reflex hood. The reticle is projected through the aperture.
	const y = infantrySights[0].height;
	b.hull(iron, [0, y, -.409], [[-.079, .084, .135], [-.056, .139, .103], [-.043, .12, .083]]);
	b.box(rubber, [0, y - .05, -.36], [.112, .017, .013]);
	b.box(orange, [0, y - .049, -.352], [.024, .003, .003], 'indicator');
	for (const s of sides) {
		b.box(dark, [s * .06, y - .009, -.412], [.012, .082, .052]);
		b.box(iron, [s * .049, y + .039, -.412], [.012, .032, .052], 'metal', [0, 0, s * .81]);
		b.box(rubber, [s * .056, y - .009, -.384], [.009, .083, .007]);
		b.tube(steel, [s * .046, y - .05, -.352], .004, .004, 'z');
		b.box(dark, [s * .046, y - .05, -.35], [.005, .001, .001], 'matte', [0, 0, s * .55]);
		b.box(p.light, [s * .056, y, -.38], [.004, .004, .002], 'indicator');
		for (let i = 0; i < 3; i++) {
			b.box(iron, [s * (.019 + i * .006), y - .049, -.353], [.003, .009, .002], 'metal', [0, 0, -.36]);
		}
	}
	b.box(dark, [0, y + .048, -.412], [.081, .011, .052]);
	b.tube(iron, [.069, y - .024, -.411], .022, .016, 'x');
	b.tube(rubber, [.079, y - .024, -.411], .018, .006, 'x');
};

const gloves = function (b: Foundry) {
	b.oval(leather, [.013, -.083, -.355], [[-.068, .091, .117, .023], [.021, .115, .132], [.054, .103, .119]]);
	b.oval(leather, [-.017, -.043, -.645], [[-.062, .108, .108], [.003, .119, .139], [.063, .067, .126, 0, -.025]]);
	for (let i = 0; i < 4; i++) {
		b.box(webbing, [-.025, -.056 - i * .023, -.4 + i * .005], [.056, .018, .046], 'matte');
		b.box(webbing, [.036, -.039, -.599 - i * .029], [.039, .064, .024], 'matte', [0, 0, -.26]);
	}
};

const launcher = function (b: Foundry, p: Paint) {
	const length = mounts.soldier[1][2];
	b.tube(p.trim, [0, 0, -.218], .057, length + .32, 'z');
	for (const z of [-.39, -.62]) b.tube(iron, [0, 0, z], .061, .032, 'z');
	b.box(dark, [0, .056, -.511], [.04, .014, .21], 'grate');
	for (const z of [-length + .047, .327]) {
		b.tube(iron, [0, 0, z], .069, .094, 'z');
		b.tube(orange, [0, 0, z], .071, .022, 'z');
	}
	b.tube(rubber, [0, 0, -length], .052, .009, 'z');
	b.tube(dark, [0, 0, .376], .056, .01, 'z');
	b.box(rubber, [0, -.093, -.349], [.052, .118, .083], 'grate', [.18]);
};

const launcherSight = function (b: Foundry) {
	const { left, height } = infantrySights[1];
	b.hull(iron, [-.108, 0, -.502], [[-.022, .17, .093], [.017, .2, .093], [.046, .09, .075, 0, -.06]]);
	b.box(dark, [-.11, .002, -.455], [.148, .025, .009], 'grate');
	for (const s of sides) b.tube(steel, [-.11 + s * .063, .002, -.45], .006, .004, 'z');
	// Segmented eyecup, recessed bezel and four luminous index marks.
	for (let i = 0; i < 32; i++) {
		const a = Math.PI * i / 16, x = Math.cos(a), y = Math.sin(a);
		b.box(iron, [-left + x * .065, height + y * .065, -.506], [.012, .014, .083], 'metal', [0, 0, a]);
		b.box(rubber, [-left + x * .065, height + y * .065, -.461], [.016, .0145, .02], 'matte', [0, 0, a]);
		if (i % 8 === 0) b.box(orange, [-left + x * .062, height + y * .062, -.45], [.008, .002, .003], 'indicator', [0, 0, a]);
		else if (i % 2 === 0) b.box(steel, [-left + x * .062, height + y * .062, -.45], [.004, .0015, .003], 'metal', [0, 0, a]);
	}
	b.tube(iron, [-left, height + .074, -.506], .023, .014);
	b.tube(rubber, [-left, height + .084, -.506], .02, .008);
};

const sleeve = function (b: Foundry, p: Paint) {
	b.oval(cloth, [0, 0, 0], [
		[-.258, .135, .136], [-.237, .15, .159], [-.208, .14, .151], [-.14, .164, .181],
		[-.025, .192, .198], [.051, .148, .156], [.078, .073, .091],
	]);
	b.oval(p.paint, [0, 0, 0], [[-.161, .175, .191], [-.025, .2, .207], [.035, .174, .183]]);
	b.oval(p.band, [0, 0, 0], [[-.132, .186, .202], [-.101, .19, .205]]);
	b.oval(folds, [0, 0, 0], [[-.269, .149, .151], [-.243, .164, .177], [-.215, .16, .164]]);
	b.oval(skin, [0, 0, 0], [[-.38, .041, .042], [-.358, .094, .096], [-.322, .119, .118], [-.226, .129, .138]]);
};

const forearm = function (b: Foundry) {
	b.oval(skin, [0, 0, 0], [
		[-.301, .078, .077], [-.177, .107, .109], [-.08, .132, .126], [-.003, .119, .114], [.039, .091, .09], [.055, .05, .051],
	]);
	b.oval(leather, [0, 0, 0], [[-.352, .103, .107], [-.303, .102, .108], [-.258, .111, .115]]);
	b.oval(webbing, [0, 0, 0], [[-.302, .113, .119], [-.276, .116, .12]]);
};

const trousers = function (b: Foundry, s: number) {
	b.oval(cloth, [0, 0, 0], [
		[-.482, .148, .16], [-.386, .16, .198], [-.326, .183, .19], [-.17, .213, .235],
		[-.044, .224, .256], [.049, .179, .208],
	]);
	b.hull(folds, [s * .092, -.218, .019], [[-.082, .07, .139], [.065, .071, .148]], 'matte');
	b.box(canvas, [s * .117, -.17, .019], [.042, .055, .155], 'matte');
};

const lowerLeg = function (b: Foundry, p: Paint) {
	b.dustLine(-.51, -.08);
	b.oval(cloth, [0, 0, 0], [
		[-.319, .135, .137], [-.232, .163, .182, .012], [-.146, .16, .189, .019],
		[-.063, .14, .154], [.048, .147, .156],
	]);
	b.oval(webbing, [0, 0, 0], [[-.087, .159, .179], [-.042, .159, .164]]);
	b.hull(p.trim, [0, -.022, -.077], [[-.096, .093, .048, .014], [-.005, .149, .089], [.069, .135, .063, .005]], 'matte');
	b.hull(p.paint, [0, -.028, -.099], [[-.058, .083, .038], [0, .122, .071], [.05, .099, .056]], 'matte');
	b.oval(leather, [0, 0, 0], [[-.474, .133, .154], [-.376, .123, .145], [-.24, .156, .172]]);
	b.oval(webbing, [0, 0, 0], [[-.292, .16, .18], [-.247, .168, .19]]);
};

const boot = function (b: Foundry) {
	b.dustLine(0, .31);
	b.hull(rubber, [0, 0, -.064], [[0, .144, .302], [.045, .157, .324]], 'matte');
	b.hull(leather, [0, 0, -.065], [[.039, .151, .309], [.089, .144, .291], [.151, .128, .156, .061]], 'matte');
	b.oval(leather, [0, 0, 0], [[.08, .135, .163], [.17, .135, .154]]);
	for (let i = 0; i < 3; i++) b.box(webbing, [0, .112 + i * .019, -.139 + i * .029], [.102, .016, .018], 'matte', [-.52]);
};

const down = new Vector3(0, -1, 0);

// Steps per second. At speed the extra distance comes from a longer stride
// and time off the ground. The camera, rifle and boot sounds share this rate.
export const soldierGait = function (u: Unit) {
	const speed = Math.hypot(u.vx, u.vz);
	const effort = Math.min(1, speed / 4);
	const cadence = effort > .003 ? 1.6 + .28 * speed : 0;
	return { speed, effort, cadence };
};

// One foot takes two beats to return to the ground. Most of a forward
// runner's stance is behind the hips. Backpedalling uses a shorter, centered step.
const footPath = function (beat: number, step: number, contact: number, drive: number) {
	const span = step * contact;
	const landing = span * (.5 - .28 * drive);
	if (beat < contact) {
		const t = beat / contact;
		const pitch = .09 * (1 - MathUtils.smoothstep(t, 0, .21)) - .94 * MathUtils.smoothstep(t, .5, 1);
		return { travel: step * beat - landing, lateral: step * beat - .5 * span, lift: 0, pitch };
	}
	// Carry the ground velocity through takeoff and landing, with the heel
	// tucked behind the knee before the lower leg swings through.
	const t = (beat - contact) / (2 - contact);
	const sweep = t * (1 - t) * (1 - 2 * t);
	const lateral = span * (.5 - MathUtils.smoothstep(t, 0, 1));
	const travel = lateral + .5 * span - landing
		+ step * (2 - contact) * sweep * (1 - 2.7 * t * (1 - t));
	const lift = Math.sin(Math.PI * t) * (.32 - .21 * t);
	const pitch = -.94 - .38 * MathUtils.smoothstep(t, 0, .16) + 1.41 * MathUtils.smoothstep(t, .21, .8);
	return { travel, lateral, lift, pitch };
};

export const makeSoldier = function (part: Piece, p: Paint) {
	const root = new Group(), upper = new Group();
	const torso = part('jacket', b => jacket(b, p));
	const head = part('helmet', b => helmet(b, p));
	const gun = part('rifle', b => rifle(b, p), 16);
	const tube = part('launcher', b => launcher(b, p), 16);
	const sight = part('launcher-sight', launcherSight, 16);
	sight.rotation.x = -infantrySights[1].elevation;
	tube.add(sight);
	const hands = part('gloves', gloves);
	upper.add(torso, head, gun, tube, hands);
	root.add(upper);
	const limbs = sides.map(function (s) {
		const arm = part('sleeve', b => sleeve(b, p));
		const wrist = part('forearm', forearm);
		const thigh = part('trousers' + s, b => trousers(b, s));
		const shin = part('calf', b => lowerLeg(b, p));
		const foot = part('boot', boot);
		upper.add(arm, wrist);
		root.add(thigh, shin, foot);
		return { s, arm, wrist, thigh, shin, foot };
	});

	// Bend a pair of equal-length segments towards the pole. The hands and
	// soles define the endpoints, even while the shoulders and pelvis sway.
	const reach = new Vector3(), joint = new Vector3(), pole = new Vector3();
	const start = new Vector3(), end = new Vector3();
	const segment = function (mesh: Mesh, from: Vector3, to: Vector3, length: number) {
		reach.subVectors(to, from);
		mesh.position.copy(from);
		mesh.scale.y = reach.length() / length;
		mesh.quaternion.setFromUnitVectors(down, reach.normalize());
	};
	const bend = function (first: Mesh, second: Mesh, length: number) {
		reach.subVectors(end, start);
		const offset = Math.sqrt(Math.max(.001, length * length - reach.lengthSq() * .25));
		reach.normalize();
		joint.copy(pole).addScaledVector(reach, -pole.dot(reach)).normalize().multiplyScalar(offset);
		joint.addScaledVector(start, .5).addScaledVector(end, .5);
		segment(first, start, joint, length);
		segment(second, joint, end, length);
	};

	const seat = pilotSeat(head, [0, .139, 0], [gun, tube, sight, hands, ...limbs.flatMap(({ arm, wrist }) => [arm, wrist])]);
	let phase = 0, ready = 0;
	const pose = function (u: Unit, time: number, dt: number, piloted: boolean, seated = false) {
		if (u.kind !== 'soldier') return;
		const cos = Math.cos(u.hull), sin = Math.sin(u.hull);
		const { speed, effort: run, cadence } = soldierGait(u);
		const forward = (u.vx * sin - u.vz * cos) / Math.max(1, speed);
		const side = (u.vx * cos + u.vz * sin) / Math.max(1, speed);
		const drive = Math.max(0, forward) * run;
		const step = cadence ? speed / cadence : 0;
		const span = Math.min(step, .52 + .32 * drive - .13 * Math.abs(side));
		const contact = step ? span / step : 1;
		phase = (phase + dt * cadence) % 2;
		const weight = Math.PI * (phase - .39 * contact);
		const sway = .026 * Math.cos(weight) * run;
		const swing = Math.cos(Math.PI * (phase + .19)) * run * forward;
		const rise = -.047 * run - .042 * run * Math.cos(2 * weight);
		const breath = .006 * Math.sin(time * 3 + u.id);
		upper.rotation.y = u.hull - u.yaw;
		torso.position.set(sway, .965 + rise + breath, 0);
		// Manual aim keeps the weapon shouldered between shots in both views.
		ready = piloted || u.recoil[u.equipped] || u.sights ? 1 : Math.max(ready - dt * 2.8, 0);
		// Straighten out of the running lean and follow the stock when aiming
		// overhead, keeping the shooter's eye clear of the rear sight.
		const brace = ready * (.1 * drive + .34 * Math.max(0, u.pitch));
		torso.rotation.set(-.07 - .16 * drive + .12 * u.pitch + brace, -.32 - .12 * swing, -.08 * run * side, 'YXZ');
		head.position.set(.041 * ready, .621, -.13).applyQuaternion(torso.quaternion).add(torso.position);
		head.rotation.set(u.pitch * .68 - .05, 0, -.12 * ready);
		const held = u.equipped ? tube : gun;
		const spare = u.equipped ? gun : tube;
		held.visible = true;
		spare.visible = !seated;
		spare.position.set(-.042, .332, .286).applyQuaternion(torso.quaternion).add(torso.position);
		spare.quaternion.copy(torso.quaternion);
		spare.rotateZ(.5);
		spare.rotateX(Math.PI / 2);
		spare.rotateZ(u.equipped ? Math.PI / 2 : -.55);
		spare.translateZ(u.equipped ? .58 : .213);

		// Pose in eye space so the sight stays centered at every pitch and
		// through the whole stride. Slide back along the sight line on recoil.
		const lower = 1 - ready;
		const dip = 1 - MathUtils.smoothstep(u.raised, 0, 1);
		const hip = 1 - u.sights;
		const { right, up, stock, elevation } = carry(u.equipped, u.sights);
		const recoil = u.recoil[u.equipped];
		held.rotation.set(u.pitch, 0, 0);
		held.position.set(right + sway * .33 * hip, up + hip * (breath + .24 * rise) - dip * .37, stock)
			.applyQuaternion(held.quaternion).add(end.copy(seat.eye.position).applyQuaternion(head.quaternion)).add(head.position);
		held.rotateY((.46 - .08 * swing) * lower);
		held.rotateX(-lower * (.18 + .13 * run) - dip * .52);
		held.rotateZ(hip * (.066 + swing * .022) + dip * .36);
		held.translateZ(.12 * recoil * (1 - recoil));
		held.rotateX(elevation);
		hands.position.copy(held.position);
		hands.quaternion.copy(held.quaternion);

		// Keep a stagger and enough ankle clearance through the inward half of a sidestep.
		const stance = Math.max(.207 - .102 * run, .145 - .04 * run + .4 * span * Math.abs(side));
		const stagger = .155 * (1 - Math.abs(forward) * run);
		for (const { s, arm, wrist, thigh, shin, foot } of limbs) {
			start.set(s * .227, .526, -.079).applyQuaternion(torso.quaternion).add(torso.position);
			if (s > 0) end.set(.047, -.106, -.328);
			else end.set(-.055, -.079, -.619);
			end.applyQuaternion(held.quaternion).add(held.position);
			pole.set(s > 0 ? .64 : -.31, -1, s > 0 ? .62 : -.32);
			bend(arm, wrist, .325);

			const beat = s > 0 ? phase : (phase + 1) % 2;
			const { travel, lateral, lift, pitch } = footPath(beat, step, contact, drive);
			const x = s * stance - side * lateral;
			const z = s * stagger + forward * travel;
			const wx = u.x + x * cos - z * sin, wz = u.z + x * sin + z * cos;
			const y = u.terrain.ground(wx, wz);
			const slope = run * Math.atan((u.terrain.ground(wx + .215 * sin, wz - .215 * cos) - y) / .215);
			// Roll about the contacting end of the sole, keeping the toe fixed
			// as the heel comes up. Solve the knee to the resulting ankle.
			const roll = pitch * (.32 * run + .68 * drive);
			const pivot = roll < 0 ? -.215 : .087;
			const clearance = lift * run * (1 - .4 * Math.abs(side));
			foot.position.set(x, y - u.y + clearance + pivot * (Math.sin(slope + roll) - Math.sin(slope)),
				z + pivot * (Math.cos(slope) - Math.cos(slope + roll)));
			foot.rotation.set(slope + roll, -s * .15 * (1 - run), 0, 'YXZ');
			start.set(sway + s * .105, .968 + rise, -.04 * s * swing);
			end.set(0, .108, 0).applyQuaternion(foot.quaternion).add(foot.position);
			pole.set(s * (.36 - .27 * run * Math.abs(forward)), 0, -1);
			bend(thigh, shin, .455);
		}
	};
	return { root, pose, seat, muzzles: [muzzle(gun, 0, 0, -mounts.soldier[0][2]), muzzle(tube, 0, 0, -mounts.soldier[1][2])] };
};

// At map scale keep the helmet, sloping shoulders and split stance in three draws.
export const makeDistantSoldier = function (part: Piece, p: Paint) {
	const root = new Group();
	const body = part('silhouette', function (b) {
		b.hull(p.paint, [0, 0, 0], [[.906, .356, .268], [1.446, .49, .362, -.098], [1.563, .307, .264, -.123]], 'matte');
		b.box(folds, [-.06, 1.305, .157], [.32, .36, .187], 'matte');
		b.box(p.trim, [-.081, 1.306, .285], [.116, 1.15, .116], 'matte', [0, 0, .5]);
		b.box(skin, [.039, 1.654, -.17], [.187, .223, .203], 'matte');
		b.hull(p.paint, [.039, 1.74, -.17], [[0, .298, .356], [.108, .267, .305], [.165, .163, .183]], 'matte');
		for (const s of sides) {
			b.box(p.paint, [s * .25, 1.382, -.127 + s * .082], [.175, .338, .182], 'matte', [.36, 0, s * .16]);
		}
		b.box(skin, [.233, 1.285, -.294], [.12, .119, .33], 'matte', [.4, .32]);
		b.box(skin, [-.057, 1.291, -.442], [.12, .119, .478], 'matte', [.39, -.885]);
		b.box(dark, [.144, 1.408, -.606], [.106, .13, 1.05], 'matte', [-.078]);
	});
	root.add(body);
	const legs = sides.map(function (s) {
		const leg = part('leg', function (b) {
			b.hull(cloth, [0, 0, 0], [[-.874, .129, .151], [-.473, .16, .181, -.105], [.045, .22, .24]], 'matte');
			b.box(leather, [0, -.852, -.071], [.155, .173, .295], 'matte');
		});
		leg.position.set(.106 * s, .949, 0);
		root.add(leg);
		return { s, leg };
	});
	let phase = 0;
	const pose = function (u: Unit, _time: number, dt: number) {
		body.rotation.y = u.hull - u.yaw;
		const { effort, cadence } = soldierGait(u);
		phase = (phase + dt * cadence) % 2;
		const swing = .42 * effort * Math.cos(Math.PI * (phase + .19));
		for (const { s, leg } of legs) leg.rotation.set(s * (swing - .16 * (1 - effort)), 0, s * .11);
	};
	return { root, pose, muzzles: [muzzle(body, .144, 1.367, -1.13)] };
};
