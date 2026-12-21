import { BoxGeometry, CylinderGeometry, DodecahedronGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { Deck, Pawn } from './away';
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
const assemble = function (root: Group) {
	const add = function (
		geometry: BoxGeometry | DodecahedronGeometry | CylinderGeometry,
		color: string,
		x: number,
		y: number,
		z: number,
		glow = false,
	) {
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
			const mid = delta
				.clone()
				.multiplyScalar(0.5)
				.add(new Vector3(...from));
			const m = add(new CylinderGeometry(tip, radius, delta.length(), 7), color, mid.x, mid.y, mid.z);
			m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), delta.normalize());
			return m;
		},
	};
};
type Parts = ReturnType<typeof assemble>;

const complexion = ['#dc8457', '#935234', '#ffc38c', '#d68d54', '#e8a871', '#a95a3c'];
const jackets = ['#b6472e', '#35628d', '#f9eed0', '#a27035', '#487356', '#2e558d'];
const crewHead = function (p: Parts, id: number, color: string) {
	const skin = complexion[id] ?? '#d68d54';
	p.gem(skin, 0, 0, 1, 32, 33, 30);
	p.box(dark, 0, 0, 13, 28, 8, 5);
	p.box(teal, 0, 1, 16, 20, 2.8, 1, true);
	p.taper(color, 0, -11, 2, 16, 10, 10);
	if (id === 3) {
		for (const s of [-1, 1]) {
			p.gem('#d7bb98', 9 * s, -7, 14, 21, 8, 9).rotation.z = -0.42 * s;
			p.gem('#aa9483', 15 * s, 0, -4, 7, 19, 18);
		}
		return;
	}
	const hair = id === 2 ? '#e6ceae' : '#352537';
	p.gem(hair, 0, 8, -4, 39, 30, 35);
	if (id === 5 || id === 0) {
		p.taper(id === 5 ? cream : '#bb5826', 0, 9, 0, 31, 29, 4, 0.81);
		p.taper(id === 5 ? cream : '#d58137', 0, 17, 0, 14, 18, 15);
		p.taper('#693126', 0, 13, 0, 18, 19, 5);
		p.box(gold, 0, 13, 18, 7, 5, 2);
		for (const x of [-12, -5, 6, 14]) p.rod(hair, 5, [x, 7, -10], [x * 1.22, -22, -19]);
		return;
	}
	for (const s of [-1, 1]) {
		p.gem(hair, s * 10, 16, 6, 22, 18, 18).rotation.z = s * -0.48;
		p.gem(hair, s * 16, 5, 6, 9, 20, 13);
	}
	if (id === 1) {
		p.gem(hair, 0, -10, 8, 31, 17, 18);
		for (const x of [-9, 9]) {
			p.rod(gold, 9, [x, 11, 10], [x, 12, 19]);
			p.rod(dark, 6, [x, 12, 18], [x, 12, 21]);
			p.box(cream, x - 2, 14, 21, 4, 3, 2, true);
		}
	} else if (id === 2) {
		for (let i = 0; i < 5; i++) p.gem(hair, -10 + (i % 2) * 3, -i * 7, -14 - 3 * i, 12, 14, 16);
		p.gem(hair, -6, 13, 14, 28, 11, 9).rotation.z = 0.48;
	} else {
		for (const x of [-18, 18]) {
			p.rod(dark, 11, [x * 0.82, 2, 0], [x, 2, 0]);
			p.rod(cream, 8, [x, 2, 0], [x * 1.21, 2, 0]);
		}
		p.rod(dark, 2, [-20, -1, 0], [-10, -6, 19]);
	}
};

const enemyHead = function (p: Parts, role: Pawn['role']) {
	const heavy = role === 'warden';
	p.gem('#891e2f', 0, 0, 0, 40, 38, 36);
	p.taper(heavy ? steel : scarlet, 0, 10, 0, 12, 22, 15, 0.96);
	p.box(charcoal, 0, 0, 14, 34, 12, 9);
	p.box('#ff612b', 0, 1, 19, 30, 4, 2, true);
	p.box('#fff5a1', 0, 1, 20.2, 15, 2, 1, true);
	p.box(steel, 0, -9, 16, 18, 11, 7);
	for (const x of [-5, 0, 5]) p.box(dark, x, -9, 20, 3, 8, 2);
	if (role === 'blade') {
		for (let i = 0; i < 4; i++) p.rod('#ffcd78', 7, [0, 12, 10 - i * 6], [0, 23 + i, 6 - i * 9], 0.1);
	} else if (heavy) {
		p.box(gold, 0, 17, 1, 6, 4, 22);
		for (const x of [-17, 17]) p.box('#c93d2a', x, 0, 6, 7, 19, 14);
	}
};

export const miniature = function (unit: Pawn, ink: Ink) {
	const survivor = unit.role === 'survivor';
	const hand = unit.role === 'hand' || survivor;
	const knife = unit.role === 'blade';
	const heavy = unit.role === 'warden';
	const coat = survivor ? '#299861' : hand ? (jackets[unit.hand?.id ?? 0] ?? steel) : '#882536';
	const accent = survivor ? '#aaffb0' : hand ? unit.color : scarlet;
	const root = new Group();
	const torso = new Group();
	const body = assemble(torso);
	body.taper(coat, 0, 12, 0, heavy ? 24 : 19, 16, 24, 0.74);
	body.taper(dark, 0, 4, 0, 17, 18, 6, 0.81);
	body.box(gold, 0, 4, 13, 8, 6, 3);
	body.box(steel, 0, 16, -11, 27, 21, 12);
	body.box(accent, 0, 21, -17, 18, 4, 2);
	if (hand) {
		body.box(coat, 0, 1, -13, 33, 30, 7).rotation.x = 0.46;
		body.rod(accent, 4, [-12, 22, -9], [-12, 13, -38], 1);
	}
	for (const s of [-1, 1]) {
		body.gem(hand ? coat : scarlet, s * (heavy ? 22 : 17), 19, 2, heavy ? 30 : 18, heavy ? 24 : 16, 22);
		body.rod(coat, 7, [s * 17, 17, 1], [s * 20, 8, 10]);
		body.rod(steel, 6, [s * 20, 8, 10], [s * 6, 12, 20]);
		if (heavy) body.box(gold, s * 25, 27, 3, 7, 4, 16);
	}
	body.taper(accent, 0, 24, 0, 13, 19, 9, 0.95);
	bake(torso, ink);
	const head = new Group();
	if (survivor) {
		const h = assemble(head);
		h.gem('#b5704f', 0, 0, 0, 33, 33, 32);
		h.taper(cream, 0, 8, 0, 30, 28, 5);
		h.taper(gold, 0, 15, 0, 13, 17, 14);
		h.box(dark, 0, 0, 13, 31, 10, 8);
		h.box('#92ffa5', 0, 0, 18, 22, 4, 2, true);
	} else if (hand) crewHead(assemble(head), unit.hand?.id ?? 0, accent);
	else enemyHead(assemble(head), unit.role);
	bake(head, ink);
	head.scale.setScalar(0.74);
	head.position.set(0, 39, 1);
	head.rotation.x = -0.31;
	const weapon = new Group();
	weapon.visible = !survivor;
	const gun = assemble(weapon);
	gun.box('#4b3434', 0, -3, 1, 9, 16, 7);
	if (knife) {
		gun.box(gold, 0, 3, 6, 8, 15, 4);
		gun.rod('#f99931', 6, [0, 3, 6], [0, 17, 33], 0.2);
		gun.rod(cream, 2.5, [0, 7, 5], [0, 17, 33], 0.1);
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
	const legs = [-1, 1].map(function (s) {
		const leg = new Group();
		const boot = assemble(leg);
		boot.rod(steel, 8, [0, 0, 0], [s * 4, -14, 1]);
		boot.rod(dark, 8, [s * 4, -14, 0], [s * 5, -23, 0]);
		boot.box(dark, s * 5, -23, 4, 15, 10, 23);
		boot.box(hand ? '#aa6336' : scarlet, s * 5, -15, 2, 15, 4, 13);
		bake(leg, ink);
		leg.scale.y = 1.4;
		leg.position.set(s * 8, 39, 0);
		root.add(leg);
		return leg;
	});
	torso.add(weapon, head);
	torso.scale.y = 1.1;
	root.add(torso);
	return { root, torso, head, weapon, legs, muzzle };
};

const palette = {
	frozen: { tiles: ['#295581', '#346896'], trim: '#638bcf', metal: '#213551', lamp: '#8afffa' },
	auction: { tiles: ['#62273f', '#743447'], trim: '#cb7a35', metal: '#341b38', lamp: '#ffcc69' },
	ice: { tiles: ['#4679b7', '#76b9ca'], trim: '#4461ac', metal: '#1a3153', lamp: '#99fff2' },
	bells: { tiles: ['#92323c', '#b4403d'], trim: '#f0792a', metal: '#422638', lamp: '#ffcc45' },
	planet: { tiles: ['#c76d48', '#d87a49'], trim: '#8d402e', metal: '#713e34', lamp: '#ffb355' },
	wreck: { tiles: ['#244450', '#2d5061'], trim: '#385e6c', metal: '#263446', lamp: '#69dcda' },
	post: { tiles: ['#34586c', '#406376'], trim: '#a35e32', metal: '#253650', lamp: '#ffbb60' },
	brig: { tiles: ['#344248', '#39494c'], trim: '#315361', metal: '#20293d', lamp: '#95ffe7' },
	payroll: { tiles: ['#604346', '#533a43'], trim: '#995337', metal: '#342738', lamp: '#ffbd65' },
	boarding: { tiles: ['#493043', '#56394a'], trim: '#963342', metal: '#342537', lamp: '#ff5037' },
	defense: { tiles: ['#36496a', '#465c79'], trim: '#57718a', metal: '#22304b', lamp: '#78d0ff' },
} as const;

const geology = function (danger: number) {
	if (danger === 0) return ['#4889b7', '#84d5eb', '#2c4c87', '#4c89b8', '#b2faf6', '#386fa4'] as const;
	if (danger === 4) return ['#993043', '#c05645', '#391a44', '#8b2858', '#ff873c', '#6a2a3c'] as const;
	if (danger === 2) return ['#458c97', '#89cbb5', '#313957', '#436c81', '#a7f4d5', '#2f626f'] as const;
	if (danger >= 3) return ['#ac5a40', '#db8445', '#472333', '#a63c24', '#ffc04d', '#84482b'] as const;
	return ['#c76d48', '#df8655', '#672d35', '#a84228', '#eb833e', '#ad5639'] as const;
};

const rock = function (p: Parts, variant: number, danger: number) {
	const [, sand, base, layer, peak] = geology(danger);
	p.gem(base, 0, 13, 15, 100, 48, 82).rotation.y = 0.35;
	p.gem(sand, 5, 26, 14, 76, 56, 67).rotation.y = -0.41;
	p.taper(peak, 5, 44, 16, 17, 30, 20, 0.91);
	p.gem(layer, 28, 14, 37, 37, 36, 32);
	if (variant === 0) {
		p.gem(layer, -21, 28, 1, 43, 70, 47);
		p.gem(peak, -18, 57, 6, 34, 18, 38);
		return;
	}
	if (variant === 2 || danger === 0 || danger === 4) return;
	p.rod('#47634d', 7, [-23, 21, 19], [-23, 79, 19], 6);
	for (const d of [-1, 1]) {
		const h = 52 + d * 5;
		const arm = -23 + d * 14;
		p.rod('#679258', 5, [-23, h, 19], [arm, h + 6, 19]);
		p.rod('#679258', 5, [arm, h + 4, 19], [arm, h + 20, 19], 4);
	}
};
const container = function (p: Parts, paint: string) {
	p.box(dark, 0, 20, 16, 84, 45, 80);
	p.box(paint, 0, 24, 16, 88, 40, 76);
	for (const s of [-1, 1]) {
		p.box('#9ca093', s * 31, 24, 16, 9, 45, 82);
		p.box(steel, s * 31, 22, 59, 13, 13, 8);
	}
	p.box('#142131', 0, 24, 56, 48, 18, 2);
	p.box('#202c3d', 0, 44, 16, 42, 4, 46);
	for (const i of [-1, 0, 1]) p.box('#db9246', i * 13, 24, 58, 8, 12, 2).rotation.z = -0.44;
	p.box('#ff7342', 0, 47, 31, 20, 2, 5, true);
};

const tanks = function (p: Parts, lamp: string) {
	for (const [x, z] of [
		[0, -10],
		[-23, 32],
		[23, 32],
	] as const) {
		p.taper(steel, x, 25, z, 20, 20, 48);
		for (const y of [6, 41]) p.taper(dark, x, y, z, 22, 22, 7);
		p.taper('#99735c', x, 48, z, 15, 17, 5);
		p.box(dark, x, 52, z, 16, 4, 7);
		p.box(lamp, x, 24, z + 20, 11, 16, 1, true);
	}
};

export const pickup = function (type: 'kit' | 'case' | 'helm', ink: Ink) {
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
		p.box(gold, 0, 31, 0, 66, 8, 34).rotation.x = 0.38;
		p.box(dark, 0, 37, 2, 58, 5, 28).rotation.x = 0.38;
		for (let i = -2; i <= 2; i++) p.box(i % 2 ? cream : gold, i * 10, 41, 4, 6, 2, 15, true).rotation.x = 0.38;
	}
	bake(root, ink);
	return root;
};

// Silhouettes double as readable ballistic cover. Each fixture fits the same
// footprint as the rocks and sealed freight it replaces.
const fixture = function (p: Parts, field: Deck['field'], lamp: string) {
	switch (field) {
		case 'frozen':
		case 'ice':
			for (const i of [-1, 0, 1]) {
				const height = i === 0 ? 116 : 81;
				const ice = i === 0 ? '#a2f8ff' : '#43b9e5';
				p.taper(ice,i*23,height*.32,15,13,23,height*.64).rotation.z = -.13*i;
				p.taper(ice,i*26,height*.78,15,1,14,height*.38).rotation.z = -.13*i;
			}
			return;
		case 'bells':
			for (const s of [-1,1]) p.box(dark,40*s,52,16,9,104,18);
			p.box(steel,0,103,16,100,10,25);
			p.rod(gold,8,[0,32,16],[0,100,16]);
			p.taper(gold,0,62,16,18,28,43);
			p.taper('#ffad25',0,41,16,26,35,12);
			p.taper(lamp,0,35,16,35,35,5,1);
			return;
		case 'mine':
			p.taper(steel, 0, 13, 16, 31, 40, 18);
			for (const s of [-1, 1]) p.rod('#a75123', 6, [s * 29, 12, 16], [s * 11, 95, 16]);
			p.box(dark, 0, 94, 16, 44, 13, 28);
			p.rod(steel, 7, [0, 12, 16], [0, 91, 16]);
			for (let y = 18; y < 82; y += 11) p.box(gold, 0, y, 16, 32, 4, 6).rotation.z = 0.31;
			return;
		case 'solar':
			p.taper(dark, 0, 19, 16, 11, 21, 38);
			p.box(steel, 0, 41, 16, 95, 5, 77).rotation.x = 0.42;
			for (let i = -2; i <= 2; i++)
				for (let j = -2; j <= 2; j++) {
					p.box((i + j) % 3 ? '#245fa1' : '#3874ae', i * 18, 45 - j * 6, 16 + j * 13, 16.5, 3, 12).rotation.x = 0.42;
				}
			p.box(teal, 0, 28, 51, 91, 3, 4, true);
			return;
		case 'sulfur':
		case 'home':
			p.taper(dark, 0, 14, 16, 38, 44, 24);
			p.taper(steel, 0, 35, 16, 27, 33, 33);
			for (const y of [27, 38, 49]) p.taper(lamp, 0, y, 16, 32, 32, 5, 1);
			p.taper(dark, 0, 57, 16, 23, 34, 12);
			p.taper(lamp, 0, 63, 16, 16, 16, 3);
			for (const x of [-35, 35]) p.rod(steel, 8, [x, 1, 41], [x, 41, 16]);
			return;
		case 'post':
			p.box(dark, 0, 32, 16, 77, 62, 62);
			p.box('#ac6033', 0, 63, 16, 83, 6, 65);
			for (let i = -1; i <= 1; i++)
				for (let j = 0; j < 3; j++) {
					p.box((i + j) % 4 ? '#907058' : '#d59445', i * 24, 13 + j * 19, 48, 21, 16, 10);
					p.box(cream, i * 24, 15 + j * 19, 54, 11, 4, 2);
				}
			for (const s of [-1, 1]) p.box(cream, s * 11, 67, 14, 28, 2, 4).rotation.y = s * -0.55;
			return;
		case 'brig':
			p.box(dark, 0, 5, 16, 73, 10, 65);
			p.box(steel, 0, 70, 16, 79, 9, 67);
			p.box(lamp, 0, 74, 16, 52, 3, 8, true);
			for (const s of [-1, 1])
				for (let j = -2; j <= 2; j++) {
					p.box('#8d9ba5', j * 16, 36, 16 + s * 28, 5, 62, 5);
					p.box('#647381', s * 32, 36, 16 + j * 12, 5, 62, 5);
				}
			return;
		case 'auction':
		case 'payroll':
			p.box(dark, 0, 31, 16, 78, 63, 73);
			p.box(steel, 0, 31, 52, 66, 56, 7);
			p.rod(gold, 18, [0, 30, 53], [0, 30, 61]);
			p.rod(charcoal, 12, [0, 30, 61], [0, 30, 65]);
			for (const s of [-1, 1]) p.box('#c3995a', 0, 31, 71, 42, 4, 6).rotation.z = s * 0.72;
			for (let i = -1; i <= 1; i++) p.box('#d4994c', i * 21, 68, 16, 19, 9, 45);
			return;
		case 'raider':
			container(p, '#9c3c39');
			p.box(steel, 0, 53, 16, 61, 13, 44);
			for (const x of [-22, 0, 22]) p.rod(gold, 7, [x, 52, -8], [x, 64, 44]);
	}
};

// Deck plating and canyon ground extend beyond the playable plane so the
// camera can follow the squad all the way to the perimeter.
export const terrain = function (deck: Deck, ink: Ink) {
	const { kind, field, walls, final } = deck;
	const danger = field === 'ice' ? 0 : field === 'bells' ? 4 : field === 'solar' ? 2 : field === 'sulfur' ? 3 : 1;
	const root = new Group();
	const p = assemble(root);
	const theme = field === 'mine' || field === 'solar' || field === 'sulfur' || field === 'home' || field === 'raider'
		? palette[kind] : palette[field];
	const planet = kind === 'planet';
	p.box(theme.metal, 0, -32, 0, 3100, 50, 2900);
	if (planet) {
		const [ground, sand, base, layer, peak, dust] = geology(danger);
		p.box(ground, 0, -11, 0, 2600, 22, 2500);
		for (let i = 0; i < 32; i++) {
			// Long ribbons of wind-scoured dirt.
			const x = Math.cos(i * 11.52) * 699,
				z = Math.sin(i * 23.6) * 740;
			p.gem(i % 2 ? sand : dust, x, 0.11 + i * 0.03, z, 130 + Math.cos(i) * 73, 1, 32).rotation.y = -0.42;
		}
		// Riveted ore-cart tracks across the cut.
		for (let i = -10; i <= 10; i++) {
			const x = i * 82;
			p.box('#864733', x, 1.2, -288 + x * 0.1, 22, 2.4, 112).rotation.y = -0.1;
			for (const z of [-31, 31]) p.box('#5d4143', x, 2.3, -288 + z + x * 0.1, 82.5, 2.6, 9).rotation.y = -0.1;
		}
		for (let i = 0; i < 150; i++) {
			const x = Math.cos(i * 253.4) * 780,
				z = Math.sin(i * 171.2) * 760;
			const size = 7 + Math.sin(i * 645.3) * 5;
			p.gem(i % 2 ? sand : dust, x, 0.3, z, size * 2.2, 3, size).rotation.y = i;
		}
		const colors = [base, layer, peak];
		for (let n = 0; n < 6; n++) {
			for (const s of [-1, 1]) {
				const x = (n - 2.5) * 296;
				const y = s === 1 ? 60 : 110 + Math.cos(n * 3.7) * 68;
				for (const layer of [0, 1, 2]) {
					const color = colors[layer] ?? gold;
					p.taper(color, x, ((layer + 0.5) * y) / 3, s * 998, 214 - layer * 24, 204 - layer * 24, y / 3, 0.86);
					p.taper(color, s * 1010, ((layer + 0.5) * y) / 3, x, 205 - layer * 24, 196 - layer * 24, y / 3);
				}
			}
		}
		// Cable hoist from the abandoned prospect.
		if (field === 'mine') {
			for (const x of [-320, 320]) {
				for (const d of [-1, 1]) p.rod(steel, 9, [x + d * 90, 0, -765], [x, 247, -765], 6);
				p.box(theme.trim, x, 212, -765, 156, 48, 62);
				p.box(theme.lamp, x, 218, -731, 84, 11, 4, true);
			}
			p.box(dark, 0, 243, -765, 1060, 12, 16);
			for (const x of [-220, 171, 350]) {
				p.rod(dark, 3, [x, 240, -765], [x, 127, -765]);
				p.box(theme.metal, x, 121, -765, 106, 41, 83);
				p.box(gold, x, 144, -765, 116, 6, 89);
			}
		} else {
			for (let i = -3; i <= 3; i++) {
				const prop = new Group();
				root.add(prop);
				prop.position.set(i * 242, 0, -844);
				prop.scale.setScalar(2.2);
				fixture(assemble(prop), field, theme.lamp);
			}
		}
	} else {
		for (let i = -4; i <= 4; i++)
			for (let j = -4; j <= 4; j++) {
				const x = i * 190,
					z = j * 167;
				p.box(theme.tiles[j % 2 ? 1 : 0], x, -6, z, 188, 12, 165);
				for (const d of [-1, 1]) {
					p.box(theme.metal, x + 83 * d, 0, z, 3, 1, 90);
					p.box(theme.trim, x + 57 * d, 0, z + 75 * d, 45, 1, 4);
				}
				if (i % 2) for (let k = -2; k <= 2; k++) p.box(theme.metal, x, 0.3, z + k * 10, 54, 1, 4);
				if (kind === 'wreck' && (i + j) % 3 === 0)
					for (const offset of [0, 14]) {
						p.rod(offset ? '#bf6036' : dark, 3, [x - 91, 3, z + offset], [x - 23, 3, z + offset + 31]);
					}
			}
		for (let j = -4; j <= 4; j++) {
			const x = j * 190;
			p.box(dark, x, 30, -792, 183, 129, 98);
			p.box(theme.trim, x, 113, -790, 182, 43, 80);
			if (kind !== 'boarding' || !final || Math.abs(j) > 3) p.box(theme.lamp, x, 117, -748, 112, 12, 4, true);
			p.box(steel, x, 5, 762, 187, 41, 70);
			for (const s of [-1, 1]) {
				p.box(steel, s * 892, 24, j * 164, 108, 101, 157);
				p.box(dark, s * 873, 90, j * 164, 104, 32, 155);
				p.box(theme.lamp, s * 866, 108, j * 164, 18, 3, 90, true);
				p.box(theme.lamp, s * 121, 1.5, j * 165, 7, 2, 57, true);
				for (const z of [338, -454]) {
					p.box('#eeb058', x + 44 * s, 1, z, 25, 2, 34).rotation.y = -0.53;
				}
			}
		}
		for (const s of [-1, 1]) {
			p.box(theme.trim, s * 121, 0.5, 0, 10, 1, 1420);
			for (const z of [-475, -433, 317, 359]) p.box('#f6c070', 0, 1, z, 1600, 2, 4);
			for (let k = -1; k <= 1; k++) {
				for (const z of [-276, 124, 572]) p.box(theme.trim, s * 27, 1, z + k * 20, 62, 2, 9).rotation.y = -s * 0.42;
			}
		}
		if (kind === 'boarding' && final) {
			// Continuous bridge glass with a star field behind the consoles.
			p.box('#0e1c36', 0, 71, -757, 1360, 222, 34);
			for (let i = 0; i < 80; i++)
				p.box(i % 3 ? '#7795ca' : cream, Math.cos(i * 7) * 615, 93 + Math.sin(i * 21.37) * 85, -738, 4, 3, 2, true);
			for (let i = -3; i <= 3; i++) {
				p.box(steel, i * 196, 101, -745, 28, 222, 33).rotation.z = -i * 0.13;
				p.box(theme.trim, i * 196, 32, -704, 124, 65, 50);
				p.box(theme.lamp, i * 196, 68, -704, 102, 4, 27, true);
			}
		}
	}
	for (const s of [-1, 1]) {
		for (let k = -8; k <= 8; k++) {
			p.box(theme.lamp, k * 96, 3, 721 * s, 46, 2, 5, true);
			p.box(theme.lamp, 819 * s, 3, k * 86, 5, 2, 43, true);
		}
	}
	for (const [i, wall] of walls.entries()) {
		const prop = new Group();
		root.add(prop);
		prop.position.set(wall.x, 0, wall.z - 18);
		prop.scale.setScalar(wall.radius / 49);
		prop.rotation.y = Math.sin(i * 321) * (planet ? 0.65 : 0.22);
		if ((i + (final ? 1 : 0)) % 3 === 0 || (final && i % 2 === 0)) fixture(assemble(prop), field, theme.lamp);
		else if (planet) rock(assemble(prop), i % 3, danger);
		else if ((i + (final ? 1 : 0)) % 2 === 0) tanks(assemble(prop), theme.lamp);
		else container(assemble(prop), theme.trim);
	}
	bake(root, ink);
	return root;
};
