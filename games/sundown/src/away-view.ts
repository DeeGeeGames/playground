import {
	AdditiveBlending,
	CircleGeometry,
	Color,
	CylinderGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	OctahedronGeometry,
	PerspectiveCamera,
	PlaneGeometry,
	RingGeometry,
	Scene,
	Shape,
	ShapeGeometry,
	Vector3,
	type WebGLRenderer,
} from 'three';
import { clamp } from './model';
import { createInk, disposeGeometry } from './cel';
import type { Deck, Pawn, Spot } from './away';
import { miniature, pickup, terrain } from './away-models';

const mint = '#53fff0';
const red = '#ff5332';
const gold = '#ffcb4d';
const green = '#67ff83';
const dark = '#0b1422';
const axis = new Vector3(0, 1, 0);
const point = function (spot: Spot, height: number) {
	return new Vector3(spot.x, height, spot.z);
};

export const createDeck = function (deck: Deck) {
	const scene = new Scene();
	const camera = new PerspectiveCamera(46, 1, 8, 5200);
	const ink = createInk();
	ink.sun.set(-0.61, 0.93, 0.35).normalize();
	scene.background = new Color(deck.kind === 'planet' ? 0x6c3030 : 0x091222);
	scene.add(terrain(deck, ink));
	const materials = new Set<MeshBasicMaterial>();
	const material = function (color: string, opacity = 1, front = false) {
		const paint = new MeshBasicMaterial({
			color,
			side: DoubleSide,
			depthTest: !front,
			depthWrite: !front && opacity === 1,
			transparent: front || opacity < 1,
			opacity,
		});
		materials.add(paint);
		return paint;
	};
	const shade = material('#0a0b20', 0.42);
	const shadow = function (at: Spot, size: number) {
		const circle = new Mesh(new CircleGeometry(1, 18), shade);
		circle.scale.set(size * 1.35, size, 1);
		circle.position.set(at.x + size * 0.33, 3, at.z);
		circle.rotation.x = -Math.PI / 2;
		scene.add(circle);
		return circle;
	};
	for (const wall of deck.walls) shadow(wall, wall.radius);
	const ring = function (radius: number, thickness: number, color: string, opacity = 1) {
		const mesh = new Mesh(new RingGeometry(radius - thickness, radius, 64), material(color, opacity));
		mesh.rotation.x = -Math.PI / 2;
		scene.add(mesh);
		return mesh;
	};
	const leaderRing = ring(47, 5, mint);
	const focusRing = ring(61, 6, '#ffe3aa');
	const entry = ring(115, 5, '#a8babc', 0.63);
	entry.position.set(0, 4, 530);
	const entryMark = ring(103, 2, '#a8babc', 0.58);
	entryMark.position.set(0, 4, 530);

	// Keep distant objectives and the last attackers visible on a phone
	// without zooming away from the people the player controls.
	const pointer = function (color: string) {
		const arrow = new Shape();
		arrow.moveTo(23, 0);
		arrow.lineTo(-11, 14);
		arrow.lineTo(-4, 0);
		arrow.lineTo(-11, -14);
		arrow.closePath();
		const triangle = new Mesh(new ShapeGeometry(arrow), material(color, 1, true));
		triangle.renderOrder = 9;
		const stroke = new Mesh(triangle.geometry, material(dark, 1, true));
		stroke.scale.setScalar(1.33);
		stroke.renderOrder = 8;
		triangle.add(stroke);
		scene.add(triangle);
		return function (at: Spot, active: boolean, tint = color) {
			triangle.material.color.set(tint);
			triangle.visible = active;
			if (!active) return;
			const projected = point(at, 54).project(camera);
			const extent = Math.max(Math.abs(projected.x) / 0.88, Math.abs(projected.y) / 0.56);
			triangle.visible = Math.abs(projected.x) > 0.94 || Math.abs(projected.y) > 0.72;
			if (!triangle.visible) return;
			const angle = Math.atan2(projected.y, projected.x * camera.aspect);
			triangle.position.set(projected.x / extent, projected.y / extent, 0).unproject(camera);
			triangle.position.sub(camera.position).normalize().multiplyScalar(1050).add(camera.position);
			triangle.scale.setScalar(clamp(0.72 / camera.aspect, 1, 1.32));
			triangle.quaternion.copy(camera.quaternion);
			triangle.rotateZ(angle);
		};
	};
	const beacon = function () {
		const root = new Group();
		const box = pickup('case', ink),
			bridge = pickup('helm', ink);
		const diamond = new Mesh(new OctahedronGeometry(17), material(gold));
		const core = new Mesh(new OctahedronGeometry(8), material('#ffffe0'));
		core.position.set(0, 0, 13);
		diamond.add(core);
		const halo = ring(115, 6, gold, 0.57);
		const meter = ring(104, 11, '#fff7c2');
		const flag = pointer(gold);
		root.add(box, bridge, diamond, halo, meter);
		scene.add(root);
		return { root, box, bridge, diamond, halo, meter, flag };
	};
	const markers = Array.from({ length: 3 }, beacon);
	const vents = deck.vents.map(vent => {
		const outline = ring(vent.radius, 6, red, 0.82);
		const area = ring(vent.radius, vent.radius, red, 0.2);
		const countdown = ring(vent.radius, 4, '#ffdf95', 0.8);
		for (const m of [outline, area, countdown]) m.position.set(vent.x, 7, vent.z);
		return { outline, area, countdown, vent };
	});
	const traps = Array.from({ length: 2 }, () => {
		const halo = ring(138, 3, mint, 0.59);
		const charge = new Mesh(new OctahedronGeometry(19), material(mint));
		scene.add(charge);
		return { halo, charge };
	});
	const fields = function () {
		const aim = deck.target;
		focusRing.visible = !!aim && aim.hp > 0;
		if (aim) focusRing.position.set(aim.x, 6, aim.z);
		for (const { outline, area, countdown, vent } of vents) {
			const imminent = vent.until < 1.5;
			outline.material.opacity = imminent ? 1 : 0.44;
			area.material.opacity = imminent ? 0.42 + 0.14 * Math.cos(deck.time * 16) : 0.11;
			countdown.visible = imminent;
			countdown.scale.setScalar(vent.until / 1.5);
		}
		for (const [i, { halo, charge }] of traps.entries()) {
			const mine = deck.mines[i];
			halo.visible = charge.visible = !!mine;
			if (!mine) continue;
			halo.position.set(mine.x, 7, mine.z);
			charge.position.set(mine.x, 15, mine.z);
			charge.rotation.y = deck.time * 3;
		}
	};
	const medicine = deck.kits.map(function (kit) {
		const pack = pickup('kit', ink);
		const glow = ring(61, 4, green, 0.86);
		pack.position.set(kit.x, 6, kit.z);
		glow.position.set(kit.x, 4, kit.z);
		scene.add(pack);
		return { pack, glow, kit };
	});
	const targets = function () {
		for (const [i, mark] of markers.entries()) {
			const item = deck.points[i];
			mark.root.visible = !!item;
			const color = item?.job === 'cash' || item?.job === 'rescue' || item?.job === 'bypass' ? mint : gold;
			mark.flag(item ?? { x: 0, z: 0 }, !!item, color);
			mark.halo.material.color.set(item?.relay === 'contested' ? red : color);
			mark.halo.scale.setScalar(item?.relay ? 180 / 115 : 1);
			mark.meter.scale.copy(mark.halo.scale);
			mark.diamond.material.color.set(color);
			if (!item) continue;
			mark.root.position.set(item.x, 5, item.z);
			mark.box.visible = item.type === 'case';
			mark.bridge.visible = item.type === 'helm';
			mark.diamond.position.y = 113 + Math.sin(deck.time * 3.7) * 7;
			mark.diamond.rotation.y = deck.time * 1.7;
			mark.meter.geometry.setDrawRange(0, Math.floor(item.progress * 64) * 6);
			mark.halo.material.opacity = 0.76 + 0.23 * Math.sin(deck.time * 5);
		}
		for (const { pack, glow, kit } of medicine) {
			pack.visible = glow.visible = deck.kits.includes(kit);
			pack.position.y = 10 + Math.sin(deck.time * 2) * 4;
		}
	};
	const makePawn = function (p: Pawn) {
		const body = miniature(p, ink);
		const bar = new Mesh(new PlaneGeometry(81, 12), material(dark, 1, true));
		const hp = new Mesh(new PlaneGeometry(75, 6), material(p.hand ? mint : p.role === 'survivor' ? green : red, 1, true));
		hp.renderOrder = 7;
		bar.renderOrder = 6;
		bar.add(hp);
		const warning = new Mesh(new CylinderGeometry(1.8, 1.8, 1, 6), material(red, 0.72));
		const strike = ring(96, 5, red, 0.84);
		const charge = ring(54, 6, mint, 0.85);
		const flag = pointer(red);
		scene.add(body.root, bar, warning);
		return { ...body, bar, hp, warning, strike, flag, charge, spot: shadow(p, 31) };
	};
	const actors = new Map<Pawn, ReturnType<typeof makePawn>>();
	const animate = function (p: Pawn) {
		let actor = actors.get(p);
		if (!actor) {
			actor = makePawn(p);
			actors.set(p, actor);
		}
		const { root, legs, torso, head, weapon, bar, hp, warning, strike, flag, charge, spot } = actor;
		const alive = p.hp > 0;
		bar.visible = alive;
		const knife = p.role === 'blade';
		warning.visible = !knife && alive && p.aim > 0;
		strike.visible = knife && alive && p.aim > 0;
		charge.visible = alive && (p.hand || p === deck.survivor ? deck.shield > 0 : p.stun > 0);
		if (charge.visible) {
			charge.position.set(p.x, p.hand ? 17 : 108, p.z);
			charge.scale.setScalar((p.hand ? 1 : 0.46) + Math.cos(deck.time * 8) * 0.06);
		}
		flag(p, alive && !p.hand && p !== deck.survivor && (deck.kind === 'defense' || p.aim > 0 || p === deck.target));
		spot.visible = root.visible = alive || p.down < 0.65 || !!p.hand;
		if (!root.visible) return;
		const drop = Math.min(1, p.down * 4);
		const recoil = Math.sin(Math.PI * clamp(p.kick / 0.16, 0, 1));
		const flinch = Math.sin(Math.PI * clamp(p.hit / 0.21, 0, 1));
		const stride = Math.sin(p.stride) * p.moving;
		const aim = Math.min(1, p.aim * 12);
		root.position.set(p.x, 5 + Math.abs(stride) * 3 + drop * 15, p.z);
		root.rotation.set(-drop * 1.49, p.heading, stride * 0.04, 'YXZ');
		spot.position.set(p.x + 9, 2, p.z);
		torso.position.set(0, 39 + Math.sin(deck.time * 3.9 + p.x * 0.03), 0);
		torso.rotation.x = 0.13 * p.moving - 0.11 * recoil - 0.28 * flinch;
		head.rotation.y = -0.08 * stride;
		weapon.position.set(0, 10, 18 - recoil * 6);
		weapon.rotation.x = knife ? -0.83 * aim + 1.44 * recoil : -0.13 * recoil;
		for (const [i, leg] of legs.entries()) {
			leg.rotation.x = (i ? 1 : -1) * (0.18 + 0.72 * stride * Math.cos(p.facing - p.heading));
			leg.rotation.z = (i ? 1 : -1) * (0.07 + 0.55 * stride * Math.sin(p.facing - p.heading));
		}
		bar.position.set(p.x, 139, p.z);
		bar.quaternion.copy(camera.quaternion);
		hp.scale.x = p.hp / p.max;
		hp.position.x = (hp.scale.x - 1) * 37.5;
		if (warning.visible) {
			const start = actor.muzzle.getWorldPosition(new Vector3()),
				end = point(p.lock, 42);
			warning.position.copy(start).lerp(end, 0.5);
			warning.scale.y = start.distanceTo(end);
			warning.quaternion.setFromUnitVectors(axis, end.sub(start).normalize());
		}
		if (strike.visible) strike.position.set(p.x, 5, p.z);
	};
	const tracer = function () {
		const shot = new Mesh(new CylinderGeometry(3.8, 3.8, 1, 6), material(mint));
		const haze = new Mesh(new CylinderGeometry(8, 8, 1, 6), material('#fff2df', 0.35));
		haze.material.blending = AdditiveBlending;
		shot.add(haze);
		scene.add(shot);
		return shot;
	};
	const trails: ReturnType<typeof tracer>[] = [];
	const spark = function () {
		const star = new Mesh(new OctahedronGeometry(1), material('#ffb05c', 0.92));
		star.material.blending = AdditiveBlending;
		for (let i = 0; i < 4; i++) {
			const streak = new Mesh(star.geometry, star.material);
			streak.rotation.z = (i * Math.PI) / 4;
			streak.scale.set(0.26, 1.9, 0.22);
			star.add(streak);
		}
		scene.add(star);
		return star;
	};
	const sparks: ReturnType<typeof spark>[] = [];
	const fire = function () {
		for (const shot of trails) shot.visible = false;
		for (const [i, b] of deck.bolts.entries()) {
			const shot = trails[i] ?? tracer();
			trails[i] = shot;
			shot.visible = true;
			shot.material.color.set(b.ally ? mint : red);
			const velocity = new Vector3(b.dx, 0, b.dz).normalize();
			shot.scale.y = b.ally ? 69 : 44;
			shot.position.set(b.x, 51, b.z).addScaledVector(velocity, -shot.scale.y / 2);
			shot.quaternion.setFromUnitVectors(axis, velocity);
		}
		for (const star of sparks) star.visible = false;
		for (const [i, f] of deck.flares.entries()) {
			const star = sparks[i] ?? spark();
			sparks[i] = star;
			const power = 1 - f.age / 0.31;
			star.visible = true;
			star.position.set(f.x, 51 + 90 * f.age, f.z);
			star.rotation.set(f.age, 0, f.age * 2.8);
			star.scale.setScalar(power * 29 * f.scale);
			star.material.color.set(f.color);
			star.material.opacity = power;
			ink.flash(star.position, star.material.color, 164, power * 3 * f.scale);
		}
	};
	return {
		draw(renderer: WebGLRenderer, focus: Spot, lead?: Spot) {
			const aspect = renderer.domElement.width / Math.max(1, renderer.domElement.height);
			const zoom = clamp(0.83 / aspect, 1, 1.47);
			const x = clamp(focus.x, -615, 615),
				z = clamp(focus.z - 43, -503, 554);
			camera.aspect = aspect;
			camera.position.set(x, 781 * zoom, z + 592 * zoom);
			camera.lookAt(x, 0, z);
			camera.updateProjectionMatrix();
			camera.updateMatrixWorld();
			ink.reset();
			leaderRing.visible = !!lead;
			if (lead) leaderRing.position.set(lead.x, 5, lead.z);
			targets();
			fields();
			for (const p of [...deck.squad, ...deck.foes]) animate(p);
			if (deck.survivor) animate(deck.survivor);
			fire();
			renderer.render(scene, camera);
		},
		pick(at: { x: number; y: number }, foes: Pawn[]) {
			let chosen: Pawn | undefined,
				best = 0.13;
			for (const p of foes) {
				const location = point(p, 50).project(camera);
				const d = Math.hypot((at.x - (1 + location.x) * 0.5) * camera.aspect, at.y - (1 - location.y) * 0.5);
				if (d < best) {
					best = d;
					chosen = p;
				}
			}
			return chosen;
		},
		dispose() {
			disposeGeometry(scene);
			for (const m of materials) m.dispose();
			ink.dispose();
		},
	};
};
