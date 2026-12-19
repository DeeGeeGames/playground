import {
	AdditiveBlending, DataTexture, DirectionalLight, Group, HemisphereLight, PerspectiveCamera,
	Scene, Sprite, SpriteMaterial, type WebGLRenderer,
} from 'three';
import { createStack, ignition, lamp, type Stamp } from './rig-stack';
import { coatings } from './rig-paint';
import { angle } from './field';
import type { Seat } from './suspension';
import type { Gun, Livery, Sim } from './types';

const steel = 0x76859b, blue = 0x374561, seam = 0x101729, iron = 0x222b42;
const lampBlue = lamp | 0x29eee0;
const stock = { shell: 0xeae0c7, stripe: 0xee551f, shade: blue };
const flareColor = { rotary: 0xffab38, railgun: 0x9dbeff, shotgun: 0xff7a29, laser: 0x54ffd9, plasma: 0x99ff45 };

const receiver = function (p: Stamp, { shell, stripe, shade }: typeof stock) {
	p(0, -2, -44, 21, 19, 35, iron, 4);
	p(0, -2, -54, 22, 18, 8, shade, 3);
	p(0, 0, -47, 24, 18, 14, shell, 3);
	p(0, 1, -51, 24, 16, 3, stripe, 2);
	p(0, 1, -37, 24, 21, 7, shade, 2);
	p(0, 6, -49, 12, 9, 17, iron, 2);
	for (let i = 0; i < 4; i++) p(0, 10, -43 - 4 * i, 9, 2, 2, steel);
	for (const s of [-1, 1]) {
		p(10 * s, 2, -47, 6, 7, 11, shade, 1);
		p(12 * s, 2, -47, 4, 5, 9, seam, 1);
		for (let i = 0; i < 3; i++) p(14 * s, 2, -44 - 3 * i, 1, 2, 2, lampBlue);
		p(9 * s, -4, -56, 7, 6, 21, steel, 2);
		p(9 * s, -4, -54, 8, 7, 9, iron, 1);
		p(9 * s, -4, -62, 7, 7, 3, stripe, 1);
	}
};

// Separate assemblies let the breech travel in the cradle and the rotary
// barrel turn independently of the housing.
const barrel = function (p: Stamp, gun: Gun, finish: Livery) {
	const company = finish !== 'standard';
	const { shell, stripe, shade } = company ? coatings[finish] : stock;
	p(0, 0, -59, 18, 17, 16, company ? shell : blue, 4);
	p(0, 0, -63, 18, 17, 4, iron, 4);
	p(0, 0, -64, 17, 16, 2, stripe, 4);
	if (company) p(0, 0, -58, 19, 18, 2, stripe, 4);
	const bright = lamp | flareColor[gun];
	if (gun === 'rotary') {
		for (const x of [-3, 3]) for (const y of [-3, 3]) {
			p(x, y, -82, 5, 5, 36, steel, 1);
			p(x, y, -95, 5, 5, 10, ignition | iron, 1);
		}
		for (const z of [-73, -93]) {
			p(0, 0, z, 15, 15, 6, iron, 4);
			p(0, 0, z - 1, 16, 16, 2, company ? shell : blue, 4);
			if (company) p(0, 0, z + 2, 16, 16, 1, stripe, 4);
		}
	} else if (gun === 'railgun') {
		p(0, 0, -83, 8, 8, 40, steel, 2);
		for (let i = 0; i < 5; i++) {
			p(0, 0, -66 - i * 5, 12, 12, 3, iron, 3);
			p(0, 0, -66 - i * 5, 13, 13, 1, i % 2 ? shade : bright, 3);
		}
		p(0, 0, -98, 11, 12, 13, company ? shell : blue, 2);
		p(0, 0, -102, 12, 13, 3, iron, 2);
		p(0, 5, -98, 3, 4, 9, stripe);
	} else if (gun === 'shotgun') {
		for (const x of [-4, 4]) {
			p(x, 0, -79, 8, 12, 31, steel, 2);
			p(x, 0, -91, 8, 13, 9, iron, 2);
			p(x, 0, -96, 8, 12, 4, ignition | blue, 1);
		}
		p(0, 0, -74, 19, 15, 17, company ? shell : stripe, 3);
		if (company) p(0, 0, -80, 19, 15, 4, stripe, 3);
		for (let i = 0; i < 3; i++) p(0, 6, -71 - 4 * i, 10, 4, 2, iron);
	} else {
		const laser = gun === 'laser';
		p(0, 0, -78, 10, 10, 33, bright, 3);
		for (const s of [-1, 1]) {
			p(s * 6, 0, -81, 7, 14, laser ? 39 : 26, shade, 2);
			p(s * 6, 0, -80, 7, 15, 21, shell, 2);
			p(s * 6, 0, -84, 7, 16, 4, stripe, 1);
			p(s * 9, 1, -77, 3, 4, 10, seam, 1);
			p(s * 10, 1, -77, 2, 2, 7, bright);
		}
		if (!laser) {
			p(0, 0, -92, 18, 17, 9, iron, 5);
			p(0, 0, -95, 18, 17, 3, bright, 5);
		}
	}
};

const flareTexture = function () {
	const size = 48;
	const pixels = new Uint8Array(size * size * 4);
	for (let i = 0; i < pixels.length; i += 4) {
		const x = (i / 4 % size + .5) / size * 2 - 1;
		const y = (Math.floor(i / 4 / size) + .5) / size * 2 - 1;
		const r = Math.hypot(x, y);
		const spike = Math.max(0, 1 - 16 * Math.min(Math.abs(x), Math.abs(y)));
		const intensity = Math.max(0, 1 - r);
		pixels.fill(255, i, i + 3);
		pixels[i + 3] = Math.min(255, 420 * intensity ** 4 + 150 * spike * intensity);
	}
	const texture = new DataTexture(pixels, size, size);
	texture.needsUpdate = true;
	return texture;
};

export const createGuns = function (guns: readonly [Gun, Gun], seat: Seat, finish: Livery = 'standard') {
	const scene = new Scene();
	// The dashboard and weapon mounts share a fixed framing. Magnified
	// sights move past the gun tips instead of changing the projection.
	const camera = new PerspectiveCamera(50, 16 / 9, 1, 180);
	const sun = new DirectionalLight(0xffe5c4, 2.25);
	sun.position.set(-.5, .8, -.2);
	scene.add(sun, new HemisphereLight(0xcbdeff, 0xef9590, 1.7));
	const texture = flareTexture();
	const mounts = guns.map(function (gun, i) {
		const side = i === 0 ? -1 : 1;
		const socket = new Group();
		scene.add(socket);
		const stack = createStack(1);
		const key = 'cockpit-' + finish + '-';
		stack.attach(socket, key + 'cradle', p => receiver(p, finish === 'standard' ? stock : coatings[finish]));
		const tube = stack.attach(socket, key + gun, p => barrel(p, gun, finish));
		const flare = new Sprite(new SpriteMaterial({
			map: texture, blending: AdditiveBlending, color: flareColor[gun], depthWrite: false, depthTest: false,
		}));
		socket.add(flare);
		let lastTime = 0;
		const aim = function (sim: Sim, recoil: number, aspectScale: number) {
			const mount = i === 0 ? sim.mounts[0] : sim.mounts[1];
			const travel = Math.sin(sim.gait) * Math.min(1, Math.abs(sim.player.speed) / 10);
			const kick = mount.weapon === 'rotary' ? 2 : mount.weapon === 'laser' ? 1 : 6;
			const pulse = mount.beam ? .65 + .1 * Math.sin(sim.time * 50) : recoil ** 3;
			const sway = travel * .55 + seat.x * .095;
			const lift = travel * side * .55 - seat.y * .088 - seat.roll * side * 28;
			socket.position.set((side * (43 + sim.zoom * 53) + sway) * Math.max(1, aspectScale),
				(-19 + lift - sim.zoom * 41) / Math.min(1, aspectScale), 0);
			// The guns can lead the torso when slewing onto a target. Their
			// cradle moves with the arm sight while the dash follows the seat.
			const yaw = angle(sim.player.yaw - sim.torsoYaw);
			const pitch = sim.player.pitch - sim.torsoPitch;
			socket.rotation.set(.036 + pitch * .76 + pulse * kick * .002, -yaw * .8 - seat.x * .0007, -seat.roll, 'YXZ');
			tube.position.z = recoil * kick;
			if (gun === 'rotary') tube.rotation.z += Math.min(.08, sim.time - lastTime) * mount.spin * 16;
			lastTime = sim.time;
			stack.flash.value = pulse * .38;
			stack.wreck.value = (1 - (i === 0 ? sim.player.left : sim.player.right)) * .6;
			stack.charge.value = Math.max(mount.spin * .62, sim.heat * .008);
			flare.visible = pulse > .001;
			flare.material.color.set(flareColor[mount.reserve ? 'laser' : gun]);
			flare.position.set(0, 0, -103 + tube.position.z);
			flare.scale.setScalar((gun === 'shotgun' ? 53 : 39) * (.7 + recoil * .3));
			flare.material.rotation = sim.time * 3;
			flare.material.opacity = pulse;
		};
		return { aim, dispose: function () { stack.dispose(); flare.material.dispose(); } };
	});
	const draw = function (renderer: WebGLRenderer, sim: Sim, leftRecoil: number, rightRecoil: number) {
		if (sim.zoom >= .96) return;
		const target = renderer.getRenderTarget() ?? renderer.domElement;
		const aspect = Math.max(1, target.width) / Math.max(1, target.height);
		const scale = aspect * 9 / 16;
		if (camera.aspect !== aspect) {
			camera.aspect = aspect;
			camera.fov = 2 * Math.atan(Math.tan(25 * Math.PI / 180) / Math.min(1, scale)) * 180 / Math.PI;
			camera.updateProjectionMatrix();
		}
		mounts.forEach((mount, i) => mount.aim(sim, i === 0 ? leftRecoil : rightRecoil, scale));
		const clear = renderer.autoClear;
		renderer.autoClear = false;
		try {
			renderer.clearDepth();
			renderer.render(scene, camera);
		} finally {
			renderer.autoClear = clear;
		}
	};
	return { draw, dispose: function () { mounts.forEach(mount => mount.dispose()); texture.dispose(); } };
};
