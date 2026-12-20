import * as T from 'three';
import { black, forge, gold, gunmetal, ice, ivory, orange, pivot, rust, sides, steel, teal } from './mech-forge';
import { hardpoint } from './mech-weapons';
import type { Frame, Weapon } from './types';

const profiles = {
	pup:     { scale: 1,    hip: 1.18, stance: 0.295, shoulder: 0.75, width: 0.89 },
	lancer:  { scale: 1.12, hip: 1.43, stance: 0.356, shoulder: 0.88, width: 1 },
	bastion: { scale: 1.28, hip: 1.27, stance: 0.454, shoulder: 1.04, width: 1.33 },
	kite:    { scale: 1.04, hip: 1.62, stance: 0.302, shoulder: 0.76, width: 0.83 },
};

const leg = function (pelvis: T.Group, frame: Frame, stage: number, side: number, armor: T.Material, light: T.Material) {
	const { stance, hip, width } = profiles[frame];
	const reverse = frame === 'kite' ? -1 : 1;
	const a = (hip - 0.14) * 0.546;
	const b = (hip - 0.14) * 0.62;
	const thigh = pivot(pelvis, side * stance);
	const shin = pivot(thigh, 0, -a);
	const ankle = pivot(shin, 0, -b);
	const upper = forge();
	upper.tube(black, 0, 0, 0, 0.214, 0.35 * width, 'x');
	upper.plate(gunmetal, 0, -a * 0.47, 0, 0.247 * width, a * 0.87, 0.325, 1.18);
	upper.plate(ivory, 0, -a * 0.414, -0.04, 0.35 * width, a * 0.55, 0.381, 1.08, 0.07);
	upper.tube(steel, side * 0.141 * width, -a * 0.53, 0.145, 0.041, a * 0.65, 'y');
	upper.finish(thigh, armor, light);

	const lower = forge();
	const knee = width * 0.44;
	lower.tube(black, 0, 0, 0, 0.169, knee, 'x');
	lower.tube(steel, side * knee / 2, 0, 0, 0.121, 0.082, 'x');
	lower.tube(gunmetal, side * (knee / 2 + 0.04), 0, 0, 0.081, 0.048, 'x');
	lower.plate(black, 0, -b * 0.55, 0, width * 0.281, b * 0.874, 0.292);
	lower.plate(rust, 0, -b * 0.376, -0.011, knee, b * 0.548, 0.47, 1, 0.075);
	lower.plate(orange, 0, -b * 0.417, -0.046, knee * 0.98, b * 0.42, 0.488, 1.055, 0.059);
	lower.plate(orange, 0, -0.044, -0.161 * reverse, knee * 0.73, 0.381, 0.243, 1.19, -0.069 * reverse);
	lower.box(ivory, 0, 0.043, -0.336 * reverse, knee * 0.694, 0.067, 0.032);
	lower.box(gunmetal, 0, -b * 0.4, 0.224, knee * 0.69, 0.151, 0.093);
	for (const s of sides) lower.box(steel, 0, -b * 0.4 + s * 0.033, 0.282, knee * 0.519, 0.023, 0.036);
	if (frame === 'bastion') {
		lower.plate(gunmetal, 0, -b * 0.455, -0.26, knee * 0.759, 0.335, 0.238, 1.23);
		for (const s of sides) lower.box(gold, s * 0.067, -b * 0.455, -0.381, 0.068, 0.141, 0.027, 0, -0.416);
	} else if (frame === 'kite') {
		lower.plate(ivory, 0, 0.014, 0.237, 0.203, 0.419, 0.281, 0.355, 0.469);
	}
	for (const s of sides) lower.tube(steel, s * 0.141 * width, -b * 0.733, 0.091, 0.038, b * 0.42, 'y');
	if (stage > 1) {
		lower.plate(frame === 'bastion' ? ivory : gunmetal, side * knee * 0.51, -b * 0.36, 0.051, 0.146, b * 0.67, 0.436, 1, 0.19);
		lower.box(gold, side * (knee * 0.51 + 0.08), -b * 0.34, 0.107, 0.014, 0.116, 0.195);
	}
	lower.finish(shin, armor, light);

	const boot = forge();
	boot.tube(steel, 0, 0, 0, 0.136, width * 0.393, 'x');
	boot.plate(black, 0, -0.132, -0.076, 0.444 * width, 0.096, 0.706);
	boot.plate(gunmetal, 0, -0.06, -0.095, 0.449 * width, 0.148, 0.682, 0.859, 0.061);
	boot.plate(orange, 0, 0.014, -0.254, 0.437 * width, 0.14, 0.369, 0.784, 0.111);
	boot.box(steel, 0, -0.064, 0.238, 0.27 * width, 0.067, 0.077);
	for (let i = -2; i <= 2; i++) boot.box(steel, side * width * 0.221, -0.127, -0.082 + i * 0.097, 0.018, 0.063, 0.041);
	if (frame === 'bastion') {
		boot.plate(gunmetal, 0, -0.075, -0.29, 0.663, 0.206, 0.619, 0.836, 0.104);
		boot.box(ivory, 0, -0.054, -0.563, 0.395, 0.041, 0.096);
	}
	boot.finish(ankle, armor, light);
	ankle.rotation.y = -side * 0.1;

	// The support foot travels backwards at ground speed. Solve both joints
	// from the ankle target so the sole stays level throughout that stroke.
	return function (phase: number, stride: number, walk: number, glide: number) {
		const t = (phase + (side < 0 ? 0.5 : 0)) % 1;
		const swing = Math.max(0, 2 * t - 1);
		const lift = Math.sin(swing * Math.PI) ** 2 * walk;
		const travel = t < 0.5 ? 2 * t - 0.5 : 0.5 + swing - 6 * swing ** 2 + 4 * swing ** 3;
		const z = T.MathUtils.lerp(travel * stride + side * (1 - walk) * 0.117, 0.38 + side * 0.156, glide);
		const down = pelvis.position.y - 0.18 - 0.272 * lift - glide * (0.35 + side * 0.055);
		const distance = Math.min(Math.hypot(z, down), a + b);
		const cosKnee = (distance * distance - a * a - b * b) / (2 * a * b);
		const bend = -reverse * Math.acos(T.MathUtils.clamp(cosKnee, -1, 1));
		thigh.rotation.x = Math.atan2(-z, down) - Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend));
		shin.rotation.x = bend;
		ankle.rotation.x = -thigh.rotation.x - bend - 0.35 * lift - glide * 0.45;
	};
};

const sensors = function (torso: T.Group, frame: Frame, stage: number, armor: T.Material, light: T.Material) {
	const head = pivot(torso, 0, 0.76);
	const skull = forge();
	const { tube, plate, box } = skull;
	const winged = frame === 'kite';
	tube(black, 0, 0, -0.081, 0.226, 0.191, 'y');
	plate(gunmetal, 0, 0.105, -0.132, 0.39, 0.317, 0.47, 1.39, -0.069);
	plate(black, 0, 0.176, -0.204, 0.547, 0.234, 0.544, 1.012);
	box(teal, 0, 0.173, -0.485, 0.386, 0.079, 0.028);
	box(ice, 0, 0.182, -0.504, 0.158, 0.05, 0.02);
	plate(orange, 0, 0.327, -0.216, 0.634, 0.197, 0.653, 0.761, 0.15);
	plate(ivory, 0, 0.356, -0.228, 0.106, 0.18, 0.648, 1, 0.152);
	for (const s of sides) {
		box(black, s * 0.244, 0.193, -0.401, 0.112, 0.207, 0.158);
		box(teal, s * 0.23, 0.191, -0.451, 0.036, 0.052, 0.101);
		tube(steel, s * 0.277, 0.188, -0.15, 0.123, 0.09, 'x');
		if (s === 1 || frame !== 'pup') {
			const h = winged ? 0.612 : 0.356;
			box(gunmetal, s * 0.341, 0.365, -0.112, 0.043, h, 0.072, 0.37, -s * 0.306);
			box(gold, s * (0.341 + h * 0.143), 0.365 + h * 0.436, -0.112 + h * 0.182, 0.046, 0.07, 0.076, 0.37, -s * 0.306);
		}
		if (frame === 'lancer' || winged) {
			plate(ivory, s * 0.256, 0.113, -0.319, 0.105, 0.163, 0.289, 1.291, -0.052, s * 0.13);
			plate(winged ? orange : ivory, s * 0.303, 0.339, -0.244, 0.158, 0.431, 0.209, 0.32, 0.319, -s * 0.437);
			box(gunmetal, s * 0.163, 0.245, -0.493, 0.295, 0.071, 0.073, 0, s * 0.318);
		}
	}
	if (frame === 'bastion') {
		head.scale.set(1.184, 0.875, 1.1);
		plate(rust, 0, 0.249, -0.13, 0.724, 0.065, 0.826);
		plate(gunmetal, 0, 0.416, -0.026, 0.472, 0.146, 0.469, 0.859);
		for (let i = -1; i <= 1; i++) box(gold, i * 0.079, 0.424, -0.267, 0.04, 0.06, 0.023);
	} else if (stage > 1) {
		plate(gunmetal, 0, 0.333, -0.459, 0.109, 0.31, 0.19, 1, 0.307);
		box(teal, 0, 0.374, -0.383, 0.043, 0.094, 0.064, 0.789);
	}
	box(steel, 0, 0.198, 0.074, 0.34, 0.09, 0.063);
	box(teal, 0, 0.201, 0.112, 0.182, 0.042, 0.019);
	skull.finish(head, armor, light);
	return head;
};

const cockpit = function (torso: T.Group, frame: Frame, stage: number, armor: T.Material, light: T.Material) {
	const { shoulder, width } = profiles[frame];
	const heavy = frame === 'bastion', winged = frame === 'kite';
	const body = forge();
	const { box, tube, plate } = body;
	plate(black, 0, 0.179, 0.005, 0.671 * width, 0.58, 0.631, 1.42);
	plate(rust, 0, 0.298, -0.067, 0.69 * width, 0.474, 0.723, 1.524, -0.066);
	plate(orange, 0, 0.521, -0.134, 1.048 * width, 0.366, 0.801, 1.044, 0.122);
	plate(gunmetal, 0, 0.661, -0.086, 0.818 * width, 0.121, 0.737, 0.962);
	plate(black, 0, 0.391, -0.487, 0.423, 0.274, 0.24, 1.305, 0.052);
	for (let i = 0; i < 3; i++) box(steel, 0, 0.326 + i * 0.066, -0.596 + 0.012 * i, 0.303 + i * 0.032, 0.021, 0.067, -0.35);
	plate(black, 0, 0.601, -0.43, 0.182, 0.093, 0.179);
	box(teal, 0, 0.61, -0.524, 0.1, 0.037, 0.032);
	plate(gunmetal, 0, 0.337, 0.342, width * 0.687, 0.838, 0.368);
	plate(orange, 0, 0.491, 0.451, 0.494, 0.594, 0.341);
	box(black, 0, 0.464, 0.619, 0.329, 0.294, 0.045);
	for (let i = 0; i < 3; i++) box(teal, 0, 0.39 + 0.074 * i, 0.645, 0.215, 0.034, 0.025);

	for (const s of sides) {
		const x = s * shoulder;
		box(ivory, s * width * 0.333, 0.46, -0.502, 0.253 * width, 0.097, 0.038, 0.29, s * 0.281);
		if (heavy) {
			plate(gunmetal, s * 0.497, 0.654, -0.081, 0.337, 0.547, 0.728, 0.986);
			plate(orange, s * 0.514, 0.748, -0.081, 0.32, 0.287, 0.813, 0.913, 0.086);
			box(black, s * 0.518, 0.764, -0.478, 0.183, 0.097, 0.059);
			box(teal, s * 0.518, 0.764, -0.517, 0.116, 0.041, 0.036);
		} else if (frame !== 'pup') {
			plate(ivory, s * 0.278, 0.613, -0.402, 0.306, 0.184, 0.289, 1.383, 0.059, -s * 0.546);
			box(gunmetal, s * 0.331, 0.636, -0.537, 0.198, 0.067, 0.054, 0, s * 0.481);
		}
		tube(steel, x * 0.76, 0.459, -0.044, 0.163, 0.51, 'x');
		plate(black, x, 0.246, 0.032, 0.31, 0.64, 0.352, 1.19, -0.083);
		tube(steel, x, 0, -0.09, 0.18, 0.378, 'x');
		tube(gunmetal, x + s * 0.191, 0, -0.09, 0.131, 0.046, 'x');
		tube(gold, x + s * 0.216, 0, -0.09, 0.071, 0.018, 'x');
		plate(gunmetal, x, -0.043, -0.186, 0.341, 0.318, 0.498);
		plate(rust, x, 0.442, -0.011, 0.595 * width, 0.469, 0.67, 0.934);
		plate(orange, x, 0.594, -0.042, 0.644 * width, 0.461, 0.741, 0.883);
		plate(ivory, x, 0.614, 0.076, 0.649 * width, 0.442, 0.132, 0.901);
		box(gunmetal, x, 0.575, 0.339, 0.359 * width, 0.142, 0.046);
		for (let i = -1; i <= 1; i++) box(gold, x + i * width * 0.093, 0.575, 0.367, 0.05 * width, 0.113, 0.015, 0, -0.367);
		// Stencilled 07 on both forward shoulder faces.
		for (const j of sides) {
			box(ivory, x + 0.083 + j * 0.056, 0.609, -0.42, 0.039, 0.183, 0.013);
			box(ivory, x + 0.083, 0.609 + j * 0.096, -0.42, 0.099, 0.035, 0.013);
		}
		box(ivory, x - 0.091, 0.705, -0.42, 0.132, 0.035, 0.013);
		box(ivory, x - 0.102, 0.606, -0.42, 0.043, 0.19, 0.013, 0, 0.391);
		const offset = x + s * width * 0.318;
		if (heavy || stage > 1) {
			plate(heavy ? orange : ivory, offset, 0.518, 0, heavy ? 0.344 : 0.172, heavy ? 0.813 : 0.53, 0.623, 0.879, 0.118, s * 0.167);
			plate(gunmetal, offset, 0.646, -0.128, heavy ? 0.36 : 0.177, 0.114, 0.286);
		}
		const ventX = offset + s * (heavy ? 0.151 : stage > 1 ? 0.069 : -0.016);
		box(gunmetal, ventX, 0.467, -0.018, 0.116, 0.214, 0.281, 0, s * 0.167);
		for (let i = -1; i <= 1; i++) box(steel, ventX + s * 0.056, 0.461, i * 0.078 - 0.013, 0.036, 0.144, 0.034, 0.241, s * 0.167);
		if (winged || (stage > 2 && !heavy)) {
			const wing = winged ? 0.91 + 0.25 * stage : 0.779;
			for (let i = 0; i < (winged && stage > 1 ? 2 : 1); i++) {
				const length = wing - i * 0.153;
				const roll = -s * (0.86 + i * 0.489);
				const dx = s * 0.472 - Math.sin(roll) * length / 2;
				const dy = 0.647 + Math.cos(roll) * length / 2;
				plate(i ? gunmetal : orange, dx, dy, 0.391, 0.35, length, 0.423, 0.228, length * 0.54, roll);
				plate(ivory, dx + s * 0.119, dy - 0.054, 0.391, 0.22, length * 0.847, 0.429, 0.199, length * 0.49, roll);
			}
		}
		if (heavy) {
			tube(gunmetal, s * 0.687, 0.537, 0.469, 0.237, 0.97, 'y');
			for (const y of [0.226, 0.819]) tube(steel, s * 0.687, y, 0.469, 0.248, 0.091, 'y');
		}
	}
	body.finish(torso, armor, light);
};

const rockets = function (torso: T.Group, pelvis: T.Group, frame: Frame, armor: T.Material, light: T.Material) {
	const pack = forge();
	const plume = pivot(torso, 0, 0.152, 0.848);
	const jets = forge();
	const thrust = pivot(pelvis, 0, 0.053, 0.454);
	const exhaust = forge();
	const x = frame === 'bastion' ? 0.489 : 0.396;
	for (const s of sides) {
		pack.plate(gunmetal, s * x, 0.299, 0.438, 0.317, 0.699, 0.37, 0.9, -0.099);
		pack.plate(ivory, s * x, 0.47, 0.471, 0.351, 0.244, 0.32, 0.82, -0.07);
		pack.tube(black, s * x, 0.152, 0.61, 0.195, 0.276);
		pack.tube(steel, s * x, 0.152, 0.758, 0.167, 0.129, 'z', 0.224);
		pack.tube(gunmetal, s * x, 0.152, 0.821, 0.193, 0.027);
		pack.tube(teal, s * x, 0.152, 0.841, 0.153, 0.026);
		pack.tube(ice, s * x, 0.152, 0.852, 0.094, 0.034);
		// Lower jets maintain propulsion even with the turret firing astern.
		jets.tube(gunmetal, s * x, 0.053, 0.348, 0.12, 0.222, 'z', 0.158);
		jets.tube(teal, s * x, 0.053, 0.453, 0.095, 0.042);
		exhaust.tube(teal, s * x, 0, 0.611, 0.149, 1.222, 'z', 0);
		exhaust.tube(ice, s * x, 0, 0.341, 0.168, 0.682, 'z', 0);
	}
	pack.finish(torso, armor, light);
	exhaust.finish(plume, armor, light);
	jets.finish(pelvis, armor, light);
	exhaust.finish(thrust, armor, light);
	return { plume, thrust };
};

const build = function (parent: T.Group, frame: Frame, stage: number, weapons: readonly Weapon[], armor: T.Material, light: T.Material) {
	const profile = profiles[frame];
	const { hip, shoulder, width } = profile;
	const scale = profile.scale * (1 + 0.033 * Math.max(0, stage - 1));
	const model = pivot(parent);
	model.scale.setScalar(scale);
	const pelvis = pivot(model, 0, hip);
	const waist = forge();
	waist.plate(gunmetal, 0, 0.056, 0, width * 0.951, 0.321, 0.519, 0.822);
	waist.tube(black, 0, 0.225, 0, 0.324 * width, 0.276, 'y');
	waist.tube(steel, 0, 0.222, 0, 0.353 * width, 0.091, 'y');
	waist.plate(orange, 0, 0.015, -0.269, width * 0.329, 0.324, 0.152, 1.23, 0.017);
	for (const s of sides) {
		waist.plate(orange, s * width * 0.498, 0.074, 0.041, width * 0.241, 0.391, 0.517, 0.784, 0, s * 0.189);
	}
	waist.finish(pelvis, armor, light);
	const legs = sides.map(s => leg(pelvis, frame, stage, s, armor, light));
	const torso = pivot(pelvis, 0, 0.341);
	cockpit(torso, frame, stage, armor, light);
	const head = sensors(torso, frame, stage, armor, light);
	const { plume, thrust } = rockets(torso, pelvis, frame, armor, light);
	const mounts = forge();
	const guns = weapons.map(function (type, slot) {
		const side = slot % 2 === 0 ? -1 : 1;
		if (slot < 2) return hardpoint(torso, side * shoulder, -0.034, -0.474, type, armor, light);
		const x = side * (slot < 4 ? shoulder : shoulder + 0.653);
		const y = slot < 4 ? 1.217 : 0.941;
		mounts.plate(gunmetal, x, y - 0.271, 0.087, 0.291, 0.391, 0.4);
		mounts.tube(steel, x, y, 0.087, 0.132, 0.488, 'x');
		if (slot >= 4) mounts.box(black, x - side * 0.235, 0.624, 0.062, 0.472, 0.244, 0.298);
		return hardpoint(torso, x, y, -0.061, type, armor, light);
	});
	if (weapons.length === 1) {
		// The Pup has a salvage pincer until its second mount is filled.
		for (const s of sides) {
			mounts.box(steel, shoulder + s * 0.124, -0.127, -0.506, 0.121, 0.108, 0.329, -0.381, 0, s * 0.203);
		}
	}
	mounts.finish(torso, armor, light);
	return { profile, scale, pelvis, torso, head, guns, legs, plume, thrust };
};

export const createMech = function () {
	const root = new T.Group();
	const armor = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.19 });
	const light = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
	let rig: ReturnType<typeof build> | undefined;
	let phase = 0, age = 0, glide = 0, kick = 0, key = '';

	const clear = function () {
		root.traverse(function (object) {
			if (object instanceof T.Mesh) object.geometry.dispose();
		});
		root.clear();
		rig = undefined;
		key = '';
	};
	const update = function (dt: number, speed: number, boost: boolean, aimYaw: number, aimPitch: number, hit: number) {
		if (!rig) return;
		const { profile, scale, pelvis, torso, head, guns, legs, plume, thrust } = rig;
		const v = speed / scale;
		const stride = Math.min(profile.hip, 0.562 + v * 0.153);
		const walk = Math.min(1, v * 0.7);
		age += dt;
		if (walk > 0) phase = (phase + dt * v / (2 * walk * stride)) % 1;
		glide = T.MathUtils.damp(glide, boost ? 1 : T.MathUtils.smoothstep(v, 7.1, 10.4), 15, dt);
		const swing = Math.sin(phase * 2 * Math.PI) * (1 - glide) * walk;
		const bounce = Math.cos(phase * 4 * Math.PI) * (1 - glide) * walk;
		pelvis.position.y = profile.hip - 0.047 * bounce + 0.039 * glide;
		for (const solve of legs) solve(phase, walk * stride, walk * (1 - glide), glide);
		kick = T.MathUtils.damp(kick, 0, 14, dt);
		torso.position.set(0.046 * swing, 0.342 + Math.sin(age * 2.437) * 0.018, kick * 0.046);
		const delta = aimYaw - torso.rotation.y;
		const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
		torso.rotation.order = 'YXZ';
		torso.rotation.y += turn * (1 - Math.exp(-24 * dt));
		torso.rotation.x = -0.067 * walk - 0.161 * glide + 0.04 * kick + 0.127 * hit - 0.022 * bounce;
		torso.rotation.z = 0.047 * swing + hit * 0.082;
		const pitch = T.MathUtils.clamp(aimPitch, -0.62, 0.85) - torso.rotation.x;
		head.rotation.y = T.MathUtils.clamp(turn, -0.34, 0.34);
		head.rotation.x = pitch * 0.56;
		head.rotation.z = -torso.rotation.z * 0.67;
		for (const gun of guns) gun.update(dt, pitch);
		thrust.visible = glide > 0.04;
		thrust.scale.z = glide * (boost ? 1.9 : 0.68) * (1 + Math.sin(age * 48) * 0.144);
		plume.scale.z = thrust.scale.z * T.MathUtils.smoothstep(Math.cos(torso.rotation.y), 0.81, 1);
		plume.visible = plume.scale.z > 0.045;
		armor.emissive.setRGB(hit * 0.83, hit * 0.172, hit * 0.036);
	};
	const configure = function (frame: Frame, stage: number, weapons: readonly Weapon[]) {
		const signature = frame + stage + weapons.join('/');
		if (signature === key) return;
		clear();
		key = signature;
		glide = kick = 0;
		rig = build(root, frame, stage, weapons, armor, light);
		update(0, 0, false, 0, 0, 0);
	};
	const fire = function (slot: number) {
		rig?.guns[slot]?.fire();
		kick = 1;
	};
	const muzzle = function (slot: number) {
		return (rig?.guns[slot]?.tip ?? root).getWorldPosition(new T.Vector3());
	};
	const dispose = function () {
		clear();
		armor.dispose();
		light.dispose();
	};
	return { root, configure, update, fire, muzzle, dispose };
};
