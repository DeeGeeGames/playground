import {
	AdditiveBlending, Color, DataTexture, LinearFilter, Mesh, MeshBasicMaterial, NormalBlending, OrthographicCamera, PlaneGeometry,
	Scene, Sprite, SpriteMaterial, Vector3, type WebGLRenderer,
} from 'three';
import type { Effect, Expedition, Fighter } from './away';
import { landscape, miniature, pickup, xAt, zAt } from './away-models';
import { createInk, disposeGeometry } from './cel';

export const awayWidth = 840;
export const awayHeight = 580;
const slope = 2 / 3;
const rise = Math.sqrt(1 - slope * slope);
const sx = function(i: number) { return awayWidth / 2 + xAt(i); };
const sy = function(i: number) { return awayHeight / 2 + zAt(i) * slope; };
export const tileAt = function(x: number, y: number) {
	const col = Math.floor((x - 14) / 116);
	const row = Math.floor((y - 25) / 106);
	if (col < 0 || col >= 7 || row < 0 || row >= 5) return;
	return row * 7 + col;
};

const navy = '#091522';
const cream = '#fff1d6';
const gold = '#ffc15c';
const red = '#ff654c';
const aqua = '#60e6d6';

type Board = {
	crew: Fighter[];
	raiders: Fighter[];
	targets: Set<number>;
	kits: Set<number>;
	carrier: Fighter | undefined;
	active: Fighter | undefined;
	cursor: number;
	reach: Map<number, number[]>;
	inRange: (at: number) => boolean;
	effects: Effect[];
};
type Actor = ReturnType<typeof miniature> & { hp: number };
type Context = CanvasRenderingContext2D;
const clamp = function(t: number) { return Math.min(1, Math.max(0, t)); };
const wave = function(t: number) { return Math.sin(Math.PI * clamp(t)); };

// Shared soft falloff for contact shadows, muzzle flashes and drifting smoke.
const plume = function(smoke: boolean) {
	const data = new Uint8Array(64 * 64 * 4).fill(255);
	for (let y = 0; y < 64; y++) {
		for (let x = 0; x < 64; x++) {
			const r = Math.hypot(x - 31.5, y - 31.5) / 32;
			const noise = smoke ? .24 * Math.cos(x * .39 + y * .14) * Math.sin(y * .46) + .13 * Math.cos(x * .45 - y * .31) : 0;
			data[(y * 64 + x) * 4 + 3] = 255 * clamp((1 - r) * (1 + noise)) ** (smoke ? 1.15 : 2);
		}
	}
	const texture = new DataTexture(data, 64, 64);
	texture.magFilter = texture.minFilter = LinearFilter;
	texture.needsUpdate = true;
	return texture;
};

const choreography = function(actor: Actor, unit: Fighter, events: Effect[], age: number, time: number) {
	const { root, torso, head, weapon, legs } = actor;
	const friendly = unit.role === 'hand';
	const face = friendly ? 1 : -1;
	const breath = Math.sin(time * 3.8 + unit.index * 1.4 + unit.at * .21);
	let x = xAt(unit.at), z = zAt(unit.at), stride = 0, step = 0;
	let impact = Infinity, firing = Infinity;
	let yaw = face * .77;
	const swivel = function(from: number, to: number, mix: number) {
		const direction = Math.atan2(xAt(to) - xAt(from), zAt(to) - zAt(from));
		yaw += Math.atan2(Math.sin(direction - yaw), Math.cos(direction - yaw)) * mix;
	};
	// Orders resolve immediately. Reconstruct each body's pose and visible HP
	// at this instant, including guard counters and move-then-slash attacks.
	actor.hp = unit.vitals.hp;
	for (const effect of events) {
		const t = age - effect.delay;
		if (effect.kind === 'stride' && effect.unit === unit) {
			const progress = clamp(t * 4) * (effect.path.length - 1);
			const part = Math.floor(progress);
			const f = progress - part;
			const prev = effect.path[part] ?? unit.at;
			const next = effect.path[part + 1] ?? unit.at;
			x = xAt(prev) * (1 - f) + xAt(next) * f;
			z = zAt(prev) * (1 - f) + zAt(next) * f;
			step = wave(f);
			stride = Math.sin(progress * Math.PI);
			if (prev !== next) swivel(prev, next, wave(t * 4));
		} else if (effect.kind === 'fire') {
			if (effect.unit === unit && t >= -.12 && t < .34) {
				swivel(effect.start, effect.end, Math.min(clamp(1 + t / .12), clamp((.34 - t) / .18)));
				firing = t;
			}
			if (effect.victim === unit) {
				if (t < .04) actor.hp += effect.amount;
				else impact = t - .04;
			}
		}
	}
	root.visible = actor.hp > 0 || impact < .24;
	if (!root.visible) return;
	const flinch = wave(impact / .24);
	const kick = wave(firing / .21);
	root.position.set(x - face * (6 + flinch * 5), 1.5 + step * 6 + flinch * 3, z + 37);
	root.rotation.set(0, yaw, .08 * stride);
	torso.position.set(0, 28 + breath * 1.45 - (unit.guard ? 6 : 0), 0);
	torso.rotation.x = step * .24 - .12 * kick - flinch * .36 - (actor.hp <= 0 ? clamp(impact * 4) * 1.35 : 0);
	head.rotation.y = -.12 * face - stride * .2;
	weapon.position.set(0, 10, 18 - 7 * kick);
	weapon.rotation.x = -.14 * kick + (unit.role === 'blade' ? .96 * kick : 0);
	for (const [i, leg] of legs.entries()) leg.rotation.x = (i ? -1 : 1) * (.16 + stride * .79);
};

const makeHud = function(map: string, actors: Map<Fighter, Actor>) {
	const brackets = new Path2D('M-53 -29V-48H-30M30 -48H53V-29M53 29V48H30M-30 48H-53V29');
	const cover = new Path2D('M-13 -7L0 -12L13 -7L11 5L0 14L-11 5Z');
	const check = new Path2D('M-10 0L-3 7L11 -8');
	const arrow = new Path2D('M-24 0L-4 -16V-7H11V7H-4V16Z');
	const diamond = new Path2D('M0 -9L10 0L0 9L-10 0Z');
	return function(ctx: Context, board: Board, events: Effect[], age: number, time: number) {
		const symbol = function(path: Path2D, color: string, x: number, y: number, width: number, fill = '') {
			ctx.save();
			ctx.translate(x, y);
			if (fill) { ctx.fillStyle = fill; ctx.fill(path); }
			ctx.strokeStyle = navy; ctx.lineWidth = width + 3; ctx.stroke(path);
			ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(path);
			ctx.restore();
		};
		ctx.save();
		ctx.lineJoin = ctx.lineCap = 'round';
		const pulse = Math.sin(time * 4);
		for (let at = 0; at < map.length; at++) {
			const x = sx(at), y = sy(at);
			if (board.reach.has(at) && at !== board.active?.at) symbol(brackets, aqua, x, y, 3);
			if (board.targets.has(at)) symbol(diamond, cream, x, y - 39 + pulse * 2, 2, gold);
			if (map[at] === '=') symbol(cover, aqua, x - 33, y - 27, 3, '#153c51');
			if (at % 7 === 0 && board.carrier) symbol(arrow, gold, x - 11 + pulse * 2, y, 2, gold);
		}
		const path = board.reach.get(board.cursor);
		if (path && path.length > 1) {
			ctx.beginPath();
			for (const at of path) ctx.lineTo(sx(at), sy(at));
			ctx.strokeStyle = cream; ctx.setLineDash([2, 11]); ctx.lineWidth = 4; ctx.stroke(); ctx.setLineDash([]);
		}
		for (const [unit, actor] of actors) {
			if (!actor.root.visible) continue;
			const x = actor.root.position.x + 420 + (unit.role === 'hand' ? 6 : -6);
			const y = (actor.root.position.z - 37) * slope + 290;
			if (unit === board.active) symbol(brackets, aqua, x, y, 5);
			else if (unit.role !== 'hand' && board.inRange(unit.at)) symbol(brackets, red, x, y, 4);
			if (unit === board.carrier) symbol(diamond, gold, x - 39, y, 2, gold);
			if (unit.guard) symbol(cover, aqua, x + 35, y + 13, 4, '#153c51');
			if (unit.spent) symbol(check, aqua, x - 34, y + 18, 4);
			ctx.fillStyle = navy; ctx.fillRect(x - 40, y + 34, 80, 12);
			ctx.fillStyle = '#65222b'; ctx.fillRect(x - 37, y + 37, 74, 6);
			ctx.fillStyle = unit.role === 'hand' ? aqua : red; ctx.fillRect(x - 37, y + 37, 74 * actor.hp / unit.max, 6);
			ctx.fillStyle = navy;
			for (let n = 20; n < unit.max; n += 20) ctx.fillRect(x - 37 + 74 * n / unit.max, y + 37, 2, 7);
		}
		symbol(brackets, cream, sx(board.cursor), sy(board.cursor), 6 + pulse);
		for (const event of events) {
			const t = age - event.delay - .04;
			if (event.kind === 'stride' || !event.amount || t < 0 || t > .5) continue;
			const offset = event.kind === 'fire' && event.unit.role !== 'hand' ? 26 * (event.start % 3 - 1) : 0;
			const x = sx(event.end) + offset, y = sy(event.end) + 3 - t * 78;
			const label = (event.kind === 'heal' ? '+' : '−') + event.amount;
			ctx.font = '900 32px sans-serif'; ctx.textAlign = 'center';
			ctx.globalAlpha = clamp(2 - t * 4); ctx.lineWidth = 7; ctx.strokeStyle = navy; ctx.strokeText(label, x, y);
			ctx.fillStyle = event.kind === 'heal' ? '#84f591' : event.unit.role === 'hand' ? aqua : red;
			ctx.fillText(label, x, y);
		}
		ctx.restore();
	};
};

export const makeBoard = function(kind: Expedition, map: string, seed: number) {
	const ink = createInk();
	const scene = new Scene();
	const camera = new OrthographicCamera(-420, 420, 290, -290, 1, 2400);
	camera.position.set(0, 1200 * slope, 1200 * rise);
	camera.lookAt(0, 0, 0);
	scene.add(landscape(kind, map, seed, ink));
	const actors = new Map<Fighter, Actor>();
	const hud = makeHud(map, actors);
	const muzzlePoints = new WeakMap<Effect, Vector3>();
	const loot = pickup(kind === 'boarding' ? 'helm' : 'case', ink);
	const cases = [loot, loot.clone()];
	const medicine = pickup('kit', ink);
	scene.add(...cases, medicine);

	const falloff = plume(false), smoke = plume(true);
	const pad = new PlaneGeometry(1, 1);
	const shadow = new MeshBasicMaterial({ map: falloff, color: 0x020817, transparent: true, depthWrite: false });
	const reach = new MeshBasicMaterial({ color: 0x008eb1, transparent: true, opacity: .45, depthWrite: false });
	const ground = function(material: MeshBasicMaterial, w: number, depth: number) {
		const mesh = new Mesh(pad, material);
		mesh.rotation.x = -Math.PI / 2;
		mesh.scale.set(w, depth, 1);
		scene.add(mesh);
		return mesh;
	};
	const moves = [...map].map(function(tile, i) {
		if (tile === '#') ground(shadow, 164, 147).position.set(xAt(i) + 7, 2, zAt(i) + 16);
		const mesh = ground(reach, 110, 149);
		mesh.position.set(xAt(i), 1, zAt(i));
		return mesh;
	});
	const shadows = new Map<Fighter, ReturnType<typeof ground>>();
	const sprites: Sprite[] = [];
	let used = 0;
	const light = function(at: Vector3, color: string, intensity: number, size: number, haze = false) {
		const sprite = sprites[used] ?? new Sprite(new SpriteMaterial({ depthWrite: false }));
		if (!sprites[used]) { sprites.push(sprite); scene.add(sprite); }
		used++;
		sprite.visible = true;
		sprite.material.map = haze ? smoke : falloff;
		sprite.material.blending = haze ? NormalBlending : AdditiveBlending;
		sprite.material.opacity = intensity;
		sprite.material.color.set(color);
		sprite.position.copy(at);
		sprite.scale.setScalar(size);
		return sprite;
	};
	let events: Effect[] = [];
	let since = 0;
	let overlay: ((ctx: Context) => void) | undefined;
	return {
		draw(renderer: WebGLRenderer, time: number, board: Board) {
			if (board.effects.length) { events = board.effects.slice(); since = time; }
			const age = time - since;
			if (age > 1.35) events = [];
			ink.reset();
			used = 0;
			for (const [i, mesh] of moves.entries()) mesh.visible = board.reach.has(i) && board.active?.at !== i;
			const targets = [...board.targets];
			for (const [i, item] of [...cases, medicine].entries()) {
				const at = item === medicine ? board.kits.values().next().value : targets[i];
				item.visible = at !== undefined;
				if (at === undefined) continue;
				const pulse = Math.sin(time * 4 + i);
				item.position.set(xAt(at), 9 + pulse * 3, zAt(at) + 19);
				item.rotation.y = .23 * Math.sin(time * 1.3 + i);
				const halo = light(item.position, item === medicine ? '#43ff66' : gold, .62 + .1 * pulse, 122);
				halo.position.y += 31;
				halo.position.z += 10;
			}
			for (const unit of [...board.crew, ...board.raiders]) {
				let actor = actors.get(unit);
				if (!actor) {
					actor = { ...miniature(unit, ink), hp: unit.max };
					actors.set(unit, actor);
					shadows.set(unit, ground(shadow, 132, 84));
					scene.add(actor.root);
				}
				choreography(actor, unit, events, age, time);
				const contact = shadows.get(unit);
				if (contact) {
					contact.visible = actor.root.visible;
					contact.position.set(actor.root.position.x + 7, 2, actor.root.position.z);
				}
			}
			for (const event of events) {
				const t = age - event.delay;
				if (event.kind === 'stride' || t < 0 || t > .57) continue;
				const color = event.kind === 'heal' ? '#80ff99' : event.kind === 'take' ? gold : event.unit.role === 'hand' ? aqua : '#ff6328';
				const target = new Vector3(xAt(event.end), 42, zAt(event.end) + 37);
				if (event.kind === 'fire' && event.unit.role !== 'blade') {
					const origin = muzzlePoints.get(event) ?? actors.get(event.unit)?.muzzle.getWorldPosition(new Vector3());
					if (origin) {
						muzzlePoints.set(event, origin);
						const fire = clamp(1 - t * 6);
						if (fire) {
							ink.flash(origin, new Color(color), 145, 2 * fire);
							light(origin, cream, fire * 2, 75);
							const beam = light(origin.clone().lerp(target, .5), color, fire * 2, 1);
							const dx = target.x - origin.x, dy = rise * (target.y - origin.y) - slope * (target.z - origin.z);
							beam.material.rotation = Math.atan2(dy, dx);
							beam.scale.set(Math.hypot(dx, dy) * 1.6, 18, 1);
						}
						const puff = light(origin, '#d8b8ab', .86 - t * 1.5, 32 + t * 109, true);
						puff.position.y += t * 70;
						puff.material.rotation = t * 2;
					}
				}
				if (t < .04) continue;
				const hit = clamp(1.2 - t * 4.6);
				// Move the billboards in front of the victim, leaving the
				// point light centered on the body.
				const bloom = new Vector3(target.x, target.y + 19, target.z + 20);
				if (hit) {
					ink.flash(target, new Color(color), 150, hit * 3.6);
					light(bloom, color, hit * 1.8, 135);
					light(bloom, cream, hit * 2, 88);
				}
				if (event.kind === 'fire') {
					for (const drift of [-1, 1]) {
						const puff = light(bloom, '#d2bdab', wave((t - .04) / .53) * .6, 26 + 125 * t, true);
						puff.position.x += drift * t * 39;
						puff.position.y += t * (65 + 23 * drift);
						puff.material.rotation = drift * t * 3;
					}
				}
			}
			for (let i = used; i < sprites.length; i++) {
				const sprite = sprites[i];
				if (sprite) sprite.visible = false;
			}
			renderer.render(scene, camera);
			overlay = function(ctx) { hud(ctx, board, events, age, time); };
		},
		overlay(ctx: Context) { overlay?.(ctx); },
		dispose() {
			disposeGeometry(scene);
			for (const sprite of sprites) sprite.material.dispose();
			shadow.dispose(); reach.dispose(); smoke.dispose(); falloff.dispose(); ink.dispose();
		},
	};
};
