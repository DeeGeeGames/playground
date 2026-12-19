import { keycap, symbols } from './art';
import { closest, moveName, preyType, radius, type Body, type Event, type Game } from './game';
import type { Device } from './input';
import { echoes, lands, packs, ranks, vows } from './lore';
import { level, maxBreath, maxLife, points, type Settings } from './progress';
import type { Scene } from './scene';
import { angle, biome, clamp, distance, heading, home, offset, waters, type Point } from './world';

const gold = '#ffe19f', cyan = '#92f4ff', red = '#ff7451';
const tau = Math.PI * 2;
const touch = ['scent', 'sprint', 'lock', 'bite', 'leap', 'dodge', 'howl', 'use'];
const buttons = touch.map(function(name) {
	return '<button data-act="' + name + '" class="touch ' + name + '">' + name + '</button>';
}).join('');
const meter = function(k: 'life' | 'breath' | 'food' | 'water', t: number) {
	return '<div class="meter ' + k + (t < 0.2 ? ' low' : '') + '">' + symbols[k] + '<div><i style="width:' + Math.ceil(t * 100) + '%"></i></div></div>';
};
const label = function(name: string, text: string, value = '') {
	return '<button data-ui="' + name + '">' + text + value + '</button>';
};
export const createHud = function(container: HTMLElement, canvas: HTMLCanvasElement, scene: Scene) {
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Missing canvas');
	const draw = ctx;
	const effects: (Extract<Event, {type: 'fx'}> & { life: number })[] = [];
	let notice = '', remaining = 0, last = '', prev = '';
	const font = function(size: number) { return '600 ' + size + 'px Barlow, sans-serif'; };
	const show = function(text: string, seconds = 3) { notice = text; remaining = seconds; };
	const fx = function(event: Extract<Event, {type: 'fx'}>) { effects.push({ ...event, life: 0 }); };
	const clear = function() {
		effects.length = 0;
		remaining = 0;
		draw.clearRect(0, 0, innerWidth, innerHeight);
	};
	const line = function(a: number, b: number, c: number, d: number) {
		draw.beginPath();
		draw.moveTo(a, b);
		draw.lineTo(c, d);
		draw.stroke();
	};
	const mark = function(point: Point, dy: number, label: string, color: string, u: number, fraction = -1) {
		const { x, y, visible } = scene.project(point, dy);
		if (!visible || x < 0 || y < 0 || y > innerHeight || x > innerWidth) return;
		if (y < innerHeight * 0.18 && !label.startsWith('!')) return;
		draw.save();
		draw.translate(x, Math.max(innerHeight * 0.19, y));
		draw.font = font(1.06 * u);
		draw.textAlign = 'center';
		draw.fillStyle = '#0b111ade';
		const width = draw.measureText(label).width + 1.1 * u;
		draw.fillRect(-width / 2, -1.25 * u, width, 1.66 * u);
		draw.fillStyle = color;
		draw.fillText(label, 0, -0.08 * u);
		if (fraction >= 0) draw.fillRect(-width / 2, u * 0.4, width * fraction, u * 0.18);
		draw.translate(0, u * 1.04);
		draw.rotate(0.7854);
		draw.fillRect(-u * 0.23, -u * 0.23, u * 0.46, u * 0.46);
		draw.restore();
	};
	const ring = function(p: Point, r: number, color: string, fill: string, yaw = 0, arc = Math.PI) {
		draw.beginPath();
		const vertex = function(pt: Point) {
			const screen = scene.project(pt, 0.09);
			if (!screen.visible) return false;
			draw.lineTo(screen.x, screen.y);
			return true;
		};
		if (arc < Math.PI && !vertex(p)) return;
		for (let i = 0; i <= 40; i++) if (!vertex(offset(p, yaw + arc * (i / 20 - 1), r))) return;
		draw.closePath();
		draw.fillStyle = fill;
		draw.fill();
		draw.lineWidth = 2;
		draw.strokeStyle = color;
		draw.stroke();
	};
	const threat = function(a: Body, game: Game, u: number) {
		if (a.hp <= 0) return;
		const warning = a.windup > 0;
		const color = a.strike === 'frost' ? cyan : red;
		const name = a.kind === 'alpha' ? packs[game.site]?.alpha ?? 'Alpha' : a.kind === 'guard' ? 'Guard' : a.kind;
		if (warning || a.move === 'leap' && a.strike === 'quake') {
			const area = a.strike === 'quake';
			const target = area ? a.aim : a;
			const t = clamp(1 - a.windup / a.tell, 0, 1);
			const r = radius(a.strike);
			if (a.strike === 'rush') {
				draw.lineWidth = u * 0.22;
				draw.strokeStyle = red;
				for (const side of [-1, 1]) {
					const start = scene.project(offset(a, a.yaw + side * Math.PI / 2, r), 0.12);
					const end = scene.project(offset(a.aim, a.yaw + side * Math.PI / 2, r), 0.12);
					if (start.visible && end.visible) line(start.x, start.y, end.x, end.y);
				}
			} else {
				const arc = area || a.strike === 'frost' ? Math.PI : 1.28;
				ring(target, r, color, color + '2a', a.yaw, arc);
				ring(target, r * t, color, color + '21', a.yaw, arc);
			}
		}
		if (game.locked === a) ring(a, 1.26, gold, '#ffcf8420');
		if (a.kind === 'guard' || a.kind === 'alpha' || a.hostile || warning || game.locked === a || a.hp < a.max || game.scent) {
			const text = warning ? '!  ' + moveName[a.strike] : a.stun > 0 ? 'Stunned' : name;
			mark(a, a.kind === 'hare' ? 0.8 : a.kind === 'alpha' || a.kind === 'deer' ? 2.48 : 1.85,
				text, warning ? color : preyType(a.kind) || a.stun > 0 ? gold : '#fff4df', u, warning ? 1 - a.windup / a.tell : a.hp / a.max);
			if (warning && distance(a, game.hero) < 12) {
				const v = scene.project(a, 1);
				if (!v.visible || v.x < 0 || v.x > innerWidth || v.y > innerHeight * 0.87) {
					const diff = angle(scene.camera.yaw - heading(game.hero, a));
					const x = innerWidth * (0.5 + 0.41 * Math.sin(diff));
					const y = innerHeight * (0.5 - 0.29 * Math.cos(diff));
					draw.font = font(u * 2);
					draw.fillStyle = color;
					draw.fillText('⚠', x, y);
				}
			}
		}
	};
	// Each mark opens from its upper tip, then tapers away along the same arc.
	const slash = function(size: number, life: number, hurt: boolean) {
		if (life >= 0.35) return;
		draw.save();
		draw.scale(hurt ? -size : size, size);
		draw.rotate(0.64);
		draw.globalAlpha = Math.min(1, (0.35 - life) / 0.19);
		for (let i = -1; i <= 1; i++) {
			const t = Math.max(0, life - (i + 1) * 0.012);
			const radius = 0.63 - Math.abs(i) * 0.12;
			const top = radius * (2 * clamp((t - 0.16) / 0.17, 0, 1) - 1);
			const bottom = radius * (2 * Math.min(1, t / 0.075) - 1);
			if (top >= bottom) continue;
			const x = i * 0.15;
			const half = (top + bottom) / 2;
			draw.beginPath();
			draw.moveTo(x, top);
			draw.quadraticCurveTo(x + 0.19, half, x, bottom);
			draw.quadraticCurveTo(x + 0.035, half, x, top);
			draw.fillStyle = hurt ? '#ff4328' : '#ff9938';
			draw.strokeStyle = '#711c15';
			draw.lineJoin = 'round';
			draw.lineWidth = 0.023;
			draw.stroke();
			draw.fill();
			draw.beginPath();
			draw.moveTo(x, top);
			draw.quadraticCurveTo(x + 0.15, half, x, bottom);
			draw.quadraticCurveTo(x + 0.074, half, x, top);
			draw.fillStyle = '#fff6dd';
			draw.fill();
		}
		draw.restore();
	};
	const renderEffects = function(dt: number, u: number) {
		for (let i = effects.length - 1; i >= 0; i--) {
			const item = effects[i];
			if (!item) continue;
			item.life += dt;
			const { effect, life, at, label } = item;
			if (life > 0.86) { effects.splice(i, 1); continue; }
			const pos = effect === 'slash' ? scene.hitPoint(at) : scene.project(at, 1);
			if (!pos || ('visible' in pos && !pos.visible)) continue;
			const hurt = effect === 'slash' && at.kind === 'hero';
			const hue = hurt ? red : effect === 'heal' ? cyan : gold;
			draw.save();
			draw.globalAlpha = Math.max(0, 1 - life * 1.22);
			if (effect === 'wave') ring(at, life * 10, '#fff9cf', '#ffdeb720');
			draw.translate(pos.x, pos.y);
			draw.lineWidth = u * 0.16;
			draw.strokeStyle = hue;
			if ('size' in pos) {
				slash(clamp(pos.size, u * 1.8, u * 9), life, hurt);
			} else {
				for (let j = 0; j < 14; j++) {
					const r = (1.2 + j % 5) * life * u * 2.9;
					const x = Math.cos(4 * j) * r, y = Math.sin(4 * j) * r + life * life * u * 5;
					line(x, y, x * 1.22, y * 1.22);
				}
			}
			if (label) {
				draw.font = font(u * 1.6);
				draw.fillStyle = hue;
				draw.shadowColor = '#000';
				draw.shadowBlur = 6;
				draw.textAlign = 'center';
				draw.fillText(label, u * (hurt ? -4 : 4.8), -u * (1.7 + 4 * life));
			}
			draw.restore();
		}
	};
	const compass = function(game: Game, u: number) {
		const w = Math.min(innerWidth * 0.34, 31 * u);
		const y = Math.max(innerHeight * 0.066, u * 2.2);
		const h = game.hero, yaw = scene.camera.yaw;
		draw.save();
		draw.translate(innerWidth / 2, y);
		draw.lineWidth = 1;
		draw.strokeStyle = '#fff1caa3';
		line(-w / 2, 0, w / 2, 0);
		draw.textAlign = 'center';
		draw.font = font(u * 1.02);
		draw.shadowColor = '#04101a';
		draw.shadowBlur = 4;
		for (let i = 0; i < 32; i++) {
			const x = angle(yaw - Math.PI + tau * i / 32) * w / 3.8;
			if (Math.abs(x) > w / 2) continue;
			draw.fillStyle = '#fff6dc';
			line(x, 0, x, -u * (i % 4 ? 0.2 : 0.48));
			if (i % 8 === 0) draw.fillText(['N', 'E', 'S', 'W'][i / 8] ?? '', x, -u * 0.7);
		}
		const pin = function(p: Point, color: string, detail: boolean) {
			const a = angle(yaw - heading(h, p));
			const x = clamp(a / 3.8, -0.5, 0.5) * w;
			draw.fillStyle = color;
			draw.font = font((detail ? 1.4 : 0.92) * u);
			draw.fillText(Math.abs(a) > 1.9 ? a < 0 ? '◀' : '▶' : '◆', x, u * 0.48);
			if (detail) {
				draw.font = font(u);
				draw.fillText(Math.round(distance(h, p)) + ' m', x, u * 1.7);
			}
		};
		const spring = closest(h, waters);
		if (spring && (game.s.thirst < 30 || game.scent)) pin(spring, cyan, false);
		const quarry = closest(h, game.wildlife.filter(a => a.hp > 0));
		if (quarry && (game.s.hunger < 30 || game.scent)) pin(quarry, '#ffe387', false);
		const destination = packs[game.s.tracked];
		const missing = !destination && game.s.hunts && (!game.s.salt || !game.s.thaw);
		const springGoal = missing ? closest(h, waters.filter(w => biome(w.z) === (!game.s.salt ? 'beach' : 'mountain'))) : undefined;
		const point = destination ?? (!game.s.hunts && !game.s.ended ? quarry : springGoal) ?? home;
		pin(point, point === springGoal ? cyan : destination ? red : gold, true);
		draw.restore();
	};
	const render = function(game: Game, settings: Settings, mode: Device, dt: number) {
		const s = game.s, h = game.hero;
		const size = [innerWidth, innerHeight, devicePixelRatio].join();
		const u = clamp(Math.min(innerHeight / 50, innerWidth / 80), 12, 32);
		if (size !== last) {
			last = size;
			const ratio = Math.min(2, devicePixelRatio);
			canvas.width = innerWidth * ratio;
			canvas.height = innerHeight * ratio;
			draw.scale(ratio, ratio);
		}
		draw.clearRect(0, 0, innerWidth, innerHeight);
		if (game.celebration > 0) {
			const sceneTitle = '<div class="cinema"><strong>' + (game.trial ? 'Night watch · ' + game.streak + ' / 9' : (packs[game.site]?.name ?? '') + ' claimed') + '</strong></div>';
			if (prev !== sceneTitle) { prev = sceneTitle; container.innerHTML = sceneTitle; }
			renderEffects(dt, u);
			return;
		}
		const hud = function(p: Point, dy: number, word: string, color: string) {
			if (distance(h, p) < (game.scent ? 50 : 12)) mark(p, dy, word, color, u);
		};
		if (game.site < 0) {
			for (const w of waters) hud(w, 1, 'Spring', cyan);
			for (const [i, e] of echoes.entries()) if (!s.memories.includes(i)) hud(e, 2.7, e.name, cyan);
			for (const [i, p] of packs.entries()) {
				if (s.wins.includes(i)) hud(p, 3.3, 'Refuge', gold);
				else if (distance(h, p) < 45 && (game.scent || s.tracked === i)) mark(p, 4.5, p.name, red, u);
			}
			for (const f of game.family) if (game.scent) hud(f, 2, f.kind === 'sister' ? 'Fern' : f.kind === 'pup' ? 'Pip' : 'Rowan', gold);
			if (distance(home, h) > 4) hud(home, 2, 'Hollow den', gold);
		}
		for (const a of game.trial ? game.enemies : [...game.wildlife, ...game.enemies]) {
			if (distance(h, a) > (game.scent ? 42 : 24)) continue;
			if (a.hp <= 0 && a.respawn > 14) mark(a, 1.05, 'Meat', gold, u);
			else threat(a, game, u);
		}
		renderEffects(dt, u);
		if (!game.trial) compass(game, u);
		remaining -= dt;
		const land = packs[game.site], destination = packs[s.tracked];
		const alpha = game.enemies.find(a => a.kind === 'alpha' && a.hp > 0);
		const pad = mode === 'pad', touchMode = mode === 'touch';
		const cap = function(p: string, k: string) { return keycap(pad ? p : k); };
		const prompt = game.interaction;
		const atIce = game.spring && biome(h.z) === 'mountain' && !s.thaw && !game.trial;
		const danger = s.hunger < 20 || s.thirst < 20 || s.stores <= 0;
		const terrain = biome(h.z);
		const done = s.wins.length === packs.length;
		const objective = !s.hunts ? vows[0] : !s.salt && (terrain === 'beach' || done) ? vows[1]
			: !s.thaw && (terrain === 'mountain' || done) ? vows[2] : undefined;
		const tip = s.hunger < 20 ? 'Hungry · Hunt and feast' : s.thirst < 20 ? 'Thirsty · Find a spring' : s.stores <= 0 ? 'Den empty · Hunt for your pack' :
			s.ended ? 'Night watch · Pause menu' : objective ? objective.goal : !s.drinks && !s.wins.length ? 'Drink from a spring' :
			destination ? 'Hunt ' + destination.alpha : 'Return to the den';
		const task = game.trial ? 'Night watch · ' + (game.streak + 1) + ' / 9' : land ? (alpha ? 'Kill the alpha' : 'Guards slain  ' + s.guards[game.site] + ' / ' + land.guards) : tip;
		const hint = function(key: string, label: string, cooldown = 0) { return '<span>' + key + (cooldown > 0 ? Math.ceil(cooldown) + 's' : label) + '</span>'; };
		const guide = land ? hint(cap('LB', 'F'), 'Focus') : hint(cap('LT', 'C'), 'Scent') + hint(cap('RT', 'Shift'), 'Sprint');
		const content = `<div class="shade ${s.health < maxLife(s) * 0.24 || h.wound > 0 ? 'wounded' : game.scent ? 'smell' : ''}"></div>
			<div class="vitals"><button data-ui="growth" class="badge">${symbols.wolf}<b>${level(s)}</b></button>
			<div><strong>${s.wolf.name} <small>· ${ranks[s.wins.length]}</small></strong>${meter('life', s.health / maxLife(s))}${meter('breath', game.breath / maxBreath(s))}
			<div class="pair">${meter('food', s.hunger / 100)}${meter('water', s.thirst / 100)}</div></div></div>
			<div class="mission"><b>${land?.name ?? lands[biome(h.z)]}</b><span class="${danger ? 'alert' : ''}">${task}</span>
			<small>${symbols.den} ${Math.ceil(s.stores)}% &nbsp; ${symbols.gem} ${s.wins.length}/9</small></div>
			${alpha ? '<div class="boss">' + land?.alpha + '<i style="width:' + alpha.hp / alpha.max * 100 + '%"></i></div>' : ''}
			<div class="shortcuts">${label('pause', touchMode ? 'Ⅱ' : cap('☰', 'Esc') + 'Pause')}${game.trial ? '' : label('map', touchMode ? 'Map' : cap('View', 'M') + 'Map')}
			${points(s) && !game.trial ? label('growth', (touchMode ? '' : cap('↑', 'G')) + 'Grow +' + points(s)) : ''}</div>
			${touchMode ? '<div class="touchpad">' + buttons + '</div>' : ''}
			<div class="prompt">${atIce ? '<strong>' + (level(s) < 3 ? 'Howl at level 3' : (touchMode ? 'Howl' : cap('RB', 'R')) + ' Break the ice') + '</strong>' : prompt ? '<strong>' + (touchMode ? 'Use · ' : cap('A', 'E')) + prompt.action + '</strong>' : ''}
			${remaining > 0 ? '<span>' + notice + '</span>' : ''}</div>
			${!touchMode && settings.hints ? '<div class="moves">' + guide + hint(cap('X', 'J'), 'Bite') + hint(cap('B', 'Space'), 'Dodge', game.evade) +
			(level(s) > 1 ? hint(cap('Y', 'Q'), 'Pounce', game.pounce) : '') + (level(s) > 2 ? hint(cap('RB', 'R'), 'Howl', game.howl) : '') + '</div>' : ''}`;
		if (prev !== content) {
			prev = content;
			const pad = container.querySelector('.touchpad');
			if (touchMode && pad) {
				const temp = document.createElement('div');
				temp.innerHTML = content;
				temp.querySelector('.touchpad')?.remove();
				for (const node of Array.from(container.children)) if (node !== pad) node.remove();
				container.append(...Array.from(temp.children));
			} else container.innerHTML = content;
		}
	};
	return { show, fx, clear, render };
};
