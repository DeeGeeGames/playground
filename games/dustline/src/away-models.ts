import { BoxGeometry, CylinderGeometry, DodecahedronGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { Expedition, Fighter } from './away';
import { bake, type Ink } from './cel';

const steel = '#36455a';
const dark = '#172537';
const charcoal = '#262238';
const cream = '#fff2cd';
const gold = '#ffb73f';
const scarlet = '#e33e27';
const teal = '#54f2ed';
type Position = [number, number, number];

// Each assembly is welded into one cel-shaded surface before its joints are attached.
const assemble = function(root: Group) {
	const add = function(geometry: BoxGeometry | DodecahedronGeometry | CylinderGeometry, color: string, x: number, y: number, z: number, glow = false) {
		const mesh = new Mesh(geometry, new MeshBasicMaterial({ color }));
		mesh.position.set(x, y, z);
		if (glow) mesh.userData['glow'] = 1;
		root.add(mesh);
		return mesh;
	};
	return {
		box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, glow = false) {
			return add(new BoxGeometry(w, h, d), color, x, y, z, glow);
		},
		gem(color: string, x: number, y: number, z: number, w: number, h: number, d: number) {
			const m = add(new DodecahedronGeometry(1), color, x, y, z);
			m.scale.set(w / 1.85, h / 1.85, d / 1.85);
			return m;
		},
		taper(color: string, x: number, y: number, z: number, top: number, bottom: number, h: number, depth = 1) {
			const m = add(new CylinderGeometry(top, bottom, h, 8), color, x, y, z);
			m.scale.z = depth;
			return m;
		},
		rod(color: string, radius: number, from: Position, to: Position, tip = radius) {
			const delta = new Vector3(...to).sub(new Vector3(...from));
			const mid = delta.clone().multiplyScalar(.5).add(new Vector3(...from));
			const m = add(new CylinderGeometry(tip, radius, delta.length(), 7), color, mid.x, mid.y, mid.z);
			m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), delta.normalize());
			return m;
		},
	};
};
type Parts = ReturnType<typeof assemble>;

const complexion = ['#dc8457','#935234','#ffc38c','#d68d54','#e8a871','#a95a3c'];
const jackets = ['#b6472e','#35628d','#f9eed0','#a27035','#487356','#2e558d'];
const crewHead = function(p: Parts, id: number, color: string) {
	const skin = complexion[id] ?? '#d68d54';
	p.gem(skin, 0, 0, 1, 32, 33, 30);
	p.box(dark, 0, 0, 13, 28, 8, 5);
	p.box(teal, 0, 1, 16, 20, 2.8, 1, true);
	p.taper(color, 0, -11, 2, 16, 10, 10);
	if (id === 3) {
		for (const s of [-1, 1]) {
			p.gem('#d7bb98', 9 * s, -7, 14, 21, 8, 9).rotation.z = -.42 * s;
			p.gem('#aa9483', 15 * s, 0, -4, 7, 19, 18);
		}
		return;
	}
	const hair = id === 2 ? '#e6ceae' : '#352537';
	p.gem(hair, 0, 8, -4, 39, 30, 35);
	if (id === 5) {
		p.taper(cream, 0, 9, 0, 31, 29, 4, .81);
		p.taper(cream, 0, 17, 0, 14, 18, 15);
		p.taper('#693126', 0, 13, 0, 18, 19, 5);
		p.box(gold, 0, 13, 18, 7, 5, 2);
		for (const x of [-12, -5, 6, 14]) p.rod(hair, 5, [x, 7, -10], [x * 1.22, -22, -19]);
		return;
	}
	for (const s of [-1, 1]) {
		p.gem(hair, s * 10, 16, 6, 22, 18, 18).rotation.z = s * -.48;
		p.gem(hair, s * 16, 5, 6, 9, 20, 13);
	}
	if (id === 0) {
		p.taper('#fa652b', 0, 10, 0, 20, 20, 7, .93).rotation.z = -.1;
		p.rod('#ff7735', 5, [-12, 10, -7], [-19, 6, -30], 2);
		p.rod('#dd4024', 6, [-12, 10, -7], [-21, -7, -22], 1);
	} else if (id === 1) {
		p.gem(hair, 0, -10, 8, 31, 17, 18);
		for (const x of [-9, 9]) {
			p.rod(gold, 9, [x, 11, 10], [x, 12, 19]);
			p.rod(dark, 6, [x, 12, 18], [x, 12, 21]);
			p.box(cream, x - 2, 14, 21, 4, 3, 2, true);
		}
	} else if (id === 2) {
		for (let i = 0; i < 5; i++) p.gem(hair, -10 + (i % 2) * 3, -i * 7, -14 - 3 * i, 12, 14, 16);
		p.gem(hair, -6, 13, 14, 28, 11, 9).rotation.z = .48;
	} else {
		for (const x of [-18, 18]) {
			p.rod(dark, 11, [x * .82, 2, 0], [x, 2, 0]);
			p.rod(cream, 8, [x, 2, 0], [x * 1.21, 2, 0]);
		}
		p.rod(dark, 2, [-20, -1, 0], [-10, -6, 19]);
	}
};

const enemyHead = function(p: Parts, role: Fighter['role']) {
	const heavy = role === 'warden';
	p.gem('#891e2f', 0, 0, 0, 40, 38, 36);
	p.taper(heavy ? steel : scarlet, 0, 10, 0, 12, 22, 15, .96);
	p.box(charcoal, 0, 0, 14, 34, 12, 9);
	p.box('#ff612b', 0, 1, 19, 30, 4, 2, true);
	p.box('#fff5a1', 0, 1, 20.2, 15, 2, 1, true);
	p.box(steel, 0, -9, 16, 18, 11, 7);
	for (const x of [-5, 0, 5]) p.box(dark, x, -9, 20, 3, 8, 2);
	if (role === 'blade') {
		for (let i = 0; i < 4; i++) p.rod('#ffcd78', 7, [0, 12, 10 - i * 6], [0, 23 + i, 6 - i * 9], .1);
	} else if (heavy) {
		p.box(gold, 0, 17, 1, 6, 4, 22);
		for (const x of [-17, 17]) p.box('#c93d2a', x, 0, 6, 7, 19, 14);
	}
};

export const miniature = function(unit: Fighter, ink: Ink) {
	const hand = unit.role === 'hand';
	const knife = unit.role === 'blade';
	const heavy = unit.role === 'warden';
	const coat = hand ? jackets[unit.portrait] ?? steel : '#882536';
	const accent = hand ? unit.vitals.color : scarlet;
	const root = new Group();
	const torso = new Group();
	const body = assemble(torso);
	body.taper(coat, 0, 12, 0, heavy ? 24 : 19, 16, 24, .74);
	body.taper(dark, 0, 4, 0, 17, 18, 6, .81);
	body.box(gold, 0, 4, 13, 8, 6, 3);
	body.box(steel, 0, 16, -11, 27, 21, 12);
	body.box(accent, 0, 21, -17, 18, 4, 2);
	if (hand) {
		body.box(coat, 0, 1, -13, 33, 30, 7).rotation.x = .46;
		body.rod(accent, 4, [-12, 22, -9], [-12, 13, -38], 1);
	}
	for (const s of [-1, 1]) {
		body.gem(hand ? coat : scarlet, s * (heavy ? 22 : 17), 19, 2, heavy ? 30 : 18, heavy ? 24 : 16, 22);
		body.rod(coat, 7, [s * 17, 17, 1], [s * 20, 8, 10]);
		body.rod(steel, 6, [s * 20, 8, 10], [s * 6, 12, 20]);
		if (heavy) body.box(gold, s * 25, 27, 3, 7, 4, 16);
	}
	body.taper(accent, 0, 24, 0, 13, 19, 9, .95);
	bake(torso, ink);
	const head = new Group();
	if (hand) crewHead(assemble(head), unit.portrait, accent);
	else enemyHead(assemble(head), unit.role);
	bake(head, ink);
	head.position.set(0, 41, 1);
	head.rotation.x = -.31;
	const weapon = new Group();
	const gun = assemble(weapon);
	gun.box('#4b3434', 0, -3, 1, 9, 16, 7);
	if (knife) {
		gun.box(gold, 0, 3, 6, 8, 15, 4);
		gun.rod('#f99931', 6, [0, 3, 6], [0, 17, 33], .2);
		gun.rod(cream, 2.5, [0, 7, 5], [0, 17, 33], .1);
	} else {
		gun.box(dark, 0, 2, 6, 11, 12, 29);
		gun.box('#b6c0c0', 0, 8, 8, 8, 4, 22);
		gun.box(gold, 0, 2, 18, 12, 10, 4);
		gun.rod(dark, 5, [0, 2, 18], [0, 2, 31]);
		gun.box(hand ? teal : scarlet, 0, 6, 28, 5, 2, 5, true);
	}
	bake(weapon, ink);
	const muzzle = new Group();
	muzzle.position.set(0, knife ? 17 : 2, 31);
	weapon.add(muzzle);
	const legs = [-1, 1].map(function(s) {
		const leg = new Group();
		const boot = assemble(leg);
		boot.rod(steel, 8, [0, 0, 0], [s * 4, -14, 1]);
		boot.rod(dark, 8, [s * 4, -14, 0], [s * 5, -23, 0]);
		boot.box(dark, s * 5, -23, 4, 15, 10, 23);
		boot.box(hand ? '#aa6336' : scarlet, s * 5, -15, 2, 15, 4, 13);
		bake(leg, ink);
		leg.position.set(s * 8, 28, 0);
		root.add(leg);
		return leg;
	});
	torso.add(weapon, head);
	root.add(torso);
	return { root, torso, head, weapon, legs, muzzle };
};

const palette = {
	planet: { tiles: ['#af5740','#c86a44'], trim: '#8d402e', metal: '#713e34', lamp: '#ffb355' },
	wreck: { tiles: ['#244450','#2d5061'], trim: '#385e6c', metal: '#263446', lamp: '#69dcda' },
	boarding: { tiles: ['#493043','#56394a'], trim: '#963342', metal: '#342537', lamp: '#ff5037' },
	defense: { tiles: ['#36496a','#465c79'], trim: '#57718a', metal: '#22304b', lamp: '#78d0ff' },
} as const;

// A camera elevation with sin(angle)=2/3 gives 106 pixels of depth per 159-unit tile.
export const xAt = function(i: number) { return (i % 7 - 3) * 116; };
export const zAt = function(i: number) { return (Math.floor(i / 7) - 2) * 159; };
const rock = function(p: Parts, variant: number) {
	p.gem('#733831', 0, 13, 15, 100, 48, 82).rotation.y = .35;
	p.gem('#d67643', 5, 26, 14, 76, 56, 67).rotation.y = -.41;
	p.taper('#ed9653', 5, 44, 16, 17, 30, 20, .91);
	p.gem('#a34428', 28, 14, 37, 37, 36, 32);
	if (variant === 0) {
		p.gem('#b24f31', -21, 28, 1, 43, 70, 47);
		p.gem('#faa25b', -18, 57, 6, 34, 18, 38);
		return;
	}
	if (variant === 2) return;
	p.rod('#47634d', 7, [-23, 21, 19], [-23, 79, 19], 6);
	for (const d of [-1,1]) {
		const h = 52 + d * 5;
		const arm = -23 + d * 14;
		p.rod('#679258', 5, [-23, h, 19], [arm, h + 6, 19]);
		p.rod('#679258', 5, [arm, h + 4, 19], [arm, h + 20, 19], 4);
	}
};
const container = function(p: Parts, paint: string) {
	p.box(dark, 0, 20, 16, 84, 45, 80);
	p.box(paint, 0, 24, 16, 88, 40, 76);
	for (const s of [-1, 1]) {
		p.box('#9ca093', s * 31, 24, 16, 9, 45, 82);
		p.box(steel, s * 31, 22, 59, 13, 13, 8);
	}
	p.box('#142131', 0, 24, 56, 48, 18, 2);
	p.box('#202c3d', 0, 44, 16, 42, 4, 46);
	for (const i of [-1, 0, 1]) p.box('#db9246', i * 13, 24, 58, 8, 12, 2).rotation.z = -.44;
	p.box('#ff7342', 0, 47, 31, 20, 2, 5, true);
};

const tanks = function(p: Parts, lamp: string) {
	for (const [x, z] of [[0, -10], [-23, 32], [23, 32]] as const) {
		p.taper(steel, x, 25, z, 20, 20, 48);
		for (const y of [6, 41]) p.taper(dark, x, y, z, 22, 22, 7);
		p.taper('#99735c', x, 48, z, 15, 17, 5);
		p.box(dark, x, 52, z, 16, 4, 7);
		p.box(lamp, x, 24, z + 20, 11, 16, 1, true);
	}
};

export const landscape = function(kind: Expedition, map: string, seed: number, ink: Ink) {
	const root = new Group();
	const p = assemble(root);
	const theme = palette[kind];
	const planet = kind === 'planet';
	p.box(theme.metal, 0, -24, 0, 838, 26, 832);
	for (const d of [-1, 1]) {
		p.box(dark, 415 * d, -4, 0, 16, 20, 824);
		for (let i = 0; i < 7; i++) {
			const x = xAt(i), z = d * 415;
			p.box(theme.metal, x, 0, z, 112, 22, 31);
			p.box(theme.trim, x, 11, z, 99, 4, 19);
			if (i % 2 === 0) p.box(theme.lamp, x, 14, z, 48, 2, 6, true);
		}
	}
	for (let i = 0; i < map.length; i++) {
		const x = xAt(i), z = zAt(i);
		const n = i * 71 + seed * 13;
		p.box(theme.tiles[i % 2 ? 1 : 0], x, -6, z, 114, 12, 156);
		if (planet) {
			for (let k = 0; k < 6; k++) {
				const s = Math.sin(n + k * 3);
				const stone = p.gem(k % 3 ? theme.trim : '#e38853', x + Math.cos(n * 3 + k) * 47, .8, z + 62 * s, 6 + s * 4, 2.5, 5);
				stone.userData['outline'] = false;
			}
			if (n % 4 === 1) {
				p.rod(theme.trim, 1.2, [x - 55, 0, z + 31], [x - 22, 0, z + 14]).userData['outline'] = false;
				p.rod(theme.trim, 1.2, [x - 22, 0, z + 14], [x + 8, 0, z + 24]).userData['outline'] = false;
			}
		} else {
			for (const d of [-1, 1]) {
				p.box(theme.metal, x + 46 * d, 0, z + d * 29, 3, 1, 71).userData['outline'] = false;
				p.box(theme.trim, x + 29 * d, 0, z + d * 64, 31, 1, 4).userData['outline'] = false;
			}
			if (kind === 'wreck' && n % 5 === 0) {
				for (const offset of [0, 14]) {
					const shade = offset ? '#af603b' : dark;
					p.rod(shade, 3, [x - 57, 4, z + offset], [x - 23, 4, z + 21 + offset]);
					p.rod(shade, 3, [x - 23, 4, z + 21 + offset], [x - 25 + offset, 4, z + 78]);
				}
			} else if (n % 4 === 0) {
				for (let k = -2; k <= 2; k++) p.box(theme.metal, x, 0, z + k * 11, 55, 1, 5).userData['outline'] = false;
			}
		}
		if (map[i] === '#') {
			const prop = new Group();
			root.add(prop);
			prop.position.set(x, 0, z);
			prop.rotation.y = Math.sin(n) * (planet ? .65 : .22);
			const variant = (i + Math.floor(i / 7) + seed) % 3;
			if (planet) rock(assemble(prop), variant);
			else if (kind === 'wreck' && variant !== 1) tanks(assemble(prop), theme.lamp);
			else container(assemble(prop), theme.trim);
		} else if (map[i] === '=') {
			p.box(steel, x, 10, z - 30, 96, 20, 21);
			p.box('#91a6a3', x, 21, z - 30, 94, 4, 20);
			p.box(teal, x, 13, z - 19, 79, 3, 2, true);
		}
	}
	bake(root, ink);
	return root;
};

export const pickup = function(type: 'kit' | 'case' | 'helm', ink: Ink) {
	const root = new Group();
	const p = assemble(root);
	if (type === 'kit') {
		p.box('#165540', 0, 13, 0, 52, 26, 37);
		p.box('#589668', 0, 27, 0, 54, 5, 39);
		for (const vertical of [true, false]) {
			p.box('#9bff9d', 0, 31, 0, vertical ? 8 : 27, 2, vertical ? 27 : 8, true);
			p.box('#9bff9d', 0, 13, 19, vertical ? 7 : 20, vertical ? 20 : 7, 1, true);
		}
	} else if (type === 'case') {
		p.box('#b76122', 0, 14, 0, 54, 28, 43);
		p.box(gold, 0, 28, 0, 55, 13, 44);
		p.box(cream, 0, 19, 23, 10, 13, 3);
		for (const x of [-17, 17]) p.box('#55272a', x, 18, 0, 6, 36, 46);
	} else {
		p.taper(steel, 0, 15, 0, 17, 28, 30);
		p.box(gold, 0, 31, 0, 66, 8, 34).rotation.x = .38;
		p.box(dark, 0, 37, 2, 58, 5, 28).rotation.x = .38;
		for (let i = -2; i <= 2; i++) p.box(i % 2 ? cream : gold, i * 10, 41, 4, 6, 2, 15, true).rotation.x = .38;
	}
	bake(root, ink);
	return root;
};
