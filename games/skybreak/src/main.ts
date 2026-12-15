import {
	MathUtils,
	Mesh,
	MeshBasicMaterial,
	PerspectiveCamera,
	Scene,
	TorusGeometry,
	Vector3,
	WebGLRenderer,
} from 'three';
import { createFighter } from './fighter';
import { createInput } from './input';
import { createFlight, PITCH_LIMIT, stepFlight } from './flight';
import { groundAt, LIMIT, populate } from './terrain';
import { createAudio } from './audio';

const element = function (id: string) {
	const node = document.getElementById(id);
	if (!node) throw new Error(id);
	return node;
};
const canvas = document.querySelector('canvas');
const help = document.querySelector('dialog');
if (!canvas || !help) throw new Error('Missing flight view');
const scene = new Scene();
const renderer = new WebGLRenderer({ canvas, antialias: true });
const camera = new PerspectiveCamera(61, 1, 0.06, 1800);
const resize = function () {
	camera.aspect = innerWidth / innerHeight;
	renderer.setPixelRatio(Math.min(1.65, devicePixelRatio));
	renderer.setSize(innerWidth, innerHeight, false);
	camera.updateProjectionMatrix();
};
resize();
window.addEventListener('resize', resize);
populate(scene);
const pose = createFighter(scene);
const input = createInput(canvas);
const audio = createAudio();
window.addEventListener('keydown', () => audio.unlock());
window.addEventListener('pointerdown', () => audio.unlock());
const course: readonly [number, number, number][] = [
	[0, 9, -58],
	[0, 20, -133],
	[7, 46, -212],
	[-9, 55, -300],
	[0, 20, -398],
];
const rings = course.map(function ([x, y, z]) {
	const ring = new Mesh(new TorusGeometry(8, 0.22, 6, 64), new MeshBasicMaterial({ color: 0x82ffff }));
	ring.position.set(x, y, z);
	scene.add(ring);
	return ring;
});
let f = createFlight();
let yaw = 0;
let pitch = 0;
let elapsed = 0;
let moved = false;
const reset = function () {
	f = createFlight();
	yaw = pitch = elapsed = 0;
	moved = false;
	for (const ring of rings) ring.visible = true;
};
const toggle = function () {
	input.clear();
	if (help.open) help.close();
	else help.showModal();
};
element('reset').onclick = reset;
element('help').onclick = toggle;
element('resume').onclick = toggle;

const bindings = [
	['Move', 'Left stick', 'WASD', 'Left stick'],
	['Look', 'Right stick', 'Drag / arrows', 'Drag'],
	['Boost while moving', 'B', 'Q', 'Boost'],
	['Jump / hold to rise', 'A', 'Space', 'Rise + drag'],
	['Quick Boost', 'X', 'Shift', 'Quick'],
	['Assault Boost', 'Click LS', 'E', 'Assault'],
	['Reset', 'Y', 'R', 'Reset'],
	['Controls', 'Menu', 'H', 'Controls'],
] as const;
type Device = ReturnType<typeof input.read>['device'];
const layout = function (device: Device) {
	document.body.dataset['device'] = device;
	const col = device === 'pad' ? 1 : device === 'keys' ? 2 : 3;
	element('bindings').innerHTML = bindings.map((row) => `<div>${row[0]}<b>${row[col]}</b></div>`).join('');
	element('reset').textContent = device === 'touch' ? 'Reset' : bindings[6][col] + ' · Reset';
	element('help').textContent = device === 'touch' ? 'Controls' : bindings[7][col] + ' · Controls';
};
const flightMode = function () {
	if (f.windup) return 'Spooling up';
	if (f.boosting) return 'Assault Boost';
	if (f.quickTime) return 'Quick Boost';
	if (f.powered) return 'Ascending';
	if (f.glideTime) return 'Gliding';
	if (!f.grounded) return f.velocity.y > 0 ? 'Rising' : 'Freefall';
	if (f.skating) return 'Boost';
	return f.charging ? 'Recharging' : 'Grounded';
};
const hud = function (device: Device) {
	if (document.body.dataset['device'] !== device) layout(device);
	element('energy').textContent = String(Math.ceil(f.energy));
	element('bar').style.width = f.energy + '%';
	element('bar').style.backgroundColor = f.energy < 20 ? '#ff805a' : '';
	element('speed').textContent = String(Math.round(f.velocity.length()));
	element('height').textContent = String(Math.round(f.position.y - groundAt(f.position.x, f.position.z)));
	element('mode').textContent = flightMode();
	const rise = device === 'pad' ? 'A' : device === 'keys' ? 'Space' : 'Rise';
	const dash = device === 'pad' ? 'LS click' : device === 'keys' ? 'E' : 'Assault';
	const edge = Math.max(Math.abs(f.position.x), Math.abs(f.position.z)) >= LIMIT - 2;
	const hint = element('hint');
	if (f.windup || f.boosting) hint.textContent = dash + ' · Glide　 Back · Brake';
	else if (edge) hint.textContent = 'Valley edge · Turn back';
	else if (!f.energy) hint.textContent = 'Power depleted · Recovering';
	else if (!moved) hint.textContent = rise + ' · Hold to rise　 ' + dash + ' · Assault';
	else hint.textContent = '';
};
const focus = new Vector3();
const offset = new Vector3();
const sample = new Vector3();
let cameraDistance = 6.3;
const updateCamera = function (dt: number) {
	const speed = f.velocity.length();
	const distance = MathUtils.damp(cameraDistance, 6.3 + Math.min(3, speed * 0.038), 12, dt);
	cameraDistance = distance;
	// Keep a full-length view on steep takeoffs while flight follows the requested pitch.
	const altitude = f.position.y - groundAt(f.position.x, f.position.z);
	const angle = Math.min(pitch - 0.07, Math.atan2(2 + altitude, distance) + altitude * .05);
	camera.rotation.set(angle, -yaw, 0, 'YXZ');
	focus.copy(f.position);
	focus.y += 1;
	offset.set(0, 1.52, distance).applyQuaternion(camera.quaternion);
	// Shorten the boom when a cliff comes between the camera and the fighter.
	let factor = 1;
	for (let i = 1; i <= 24; i++) {
		sample.copy(focus).addScaledVector(offset, i / 24);
		if (sample.y < groundAt(sample.x, sample.z) + 0.28) {
			factor = (i - 1) / 24;
			break;
		}
	}
	camera.position.copy(focus).addScaledVector(offset, Math.max(0.16, factor));
	camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.35);
	camera.lookAt(
		focus.clone().addScaledVector(new Vector3(0, 1, 0).applyQuaternion(camera.quaternion), 1.52 * factor),
	);
	const targetFov = f.windup ? 53 : 61 + Math.min(18, speed * 0.16) + (f.boosting ? 8 : 0);
	camera.fov = MathUtils.damp(camera.fov, targetFov, 12, dt);
	camera.updateProjectionMatrix();
};
let last = performance.now();
let paused = false;
window.addEventListener('blur', function () {
	paused = true;
	audio.update(f, true);
});
window.addEventListener('focus', function () {
	paused = false;
	last = performance.now();
});
const frame = function (now: number) {
	const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
	last = now;
	if (paused || document.hidden) {
		requestAnimationFrame(frame);
		return;
	}
	const controls = input.read(dt);
	if (controls.help) toggle();
	if (controls.device === 'pad') audio.unlock();
	if (!help.open) {
		if (controls.reset) reset();
		else {
			if (!f.boosting) {
				yaw += controls.lookX;
				pitch = MathUtils.clamp(pitch + controls.lookY, -PITCH_LIMIT, PITCH_LIMIT);
			}
			const steps = Math.max(1, Math.ceil(dt * 120));
			for (let i = 0; i < steps; i++) {
				stepFlight(f, controls, yaw, pitch, dt / steps);
				controls.dash = controls.quick = controls.skate = false;
				// Leave free look at the last steered angle on cutoff.
				if (f.boosting) {
					yaw = f.heading;
					pitch = f.boostPitch;
				}
				for (const ring of rings) {
					if (
						ring.visible &&
						Math.abs(f.position.z - ring.position.z) < 0.6 &&
						Math.hypot(f.position.x - ring.position.x, f.position.y + 1 - ring.position.y) < 8
					)
						ring.visible = false;
				}
			}
		}
		moved ||= !f.grounded || f.skating;
		elapsed += dt;
		pose(f, elapsed, dt);
		updateCamera(dt);
		renderer.render(scene, camera);
	}
	audio.update(f, help.open || document.hidden || !document.hasFocus());
	hud(controls.device);
	requestAnimationFrame(frame);
};
window.addEventListener('visibilitychange', () => audio.update(f, true));
requestAnimationFrame(frame);
