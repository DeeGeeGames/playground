import { keycap, symbols } from './art';
import { biteArc, biteCost, dodgeCost, moveName, pounceCost, radius, warning } from './combat';
import { closest, preyType, type Body, type Event, type Game } from './game';
import type { Device } from './input';
import { echoes, lands, packs, ranks } from './lore';
import { level, maxBreath, maxLife, points, type Settings } from './progress';
import type { Scene } from './scene';
import { canRead, echoWindow, reached } from './song';
import { angle, caches, clamp, distance, heading, hide, home, neck, offset, region, rim, source, stones, waters, type Point } from './world';

const gold = '#ffe19f', cyan = '#92f4ff', red = '#ff7451';
const tau = Math.PI * 2;
const touch = ['scent', 'sprint', 'lock', 'bite', 'leap', 'dodge', 'howl', 'use'];
const buttons = touch.map(function(name) {
	return '<button data-act="' + name + '" class="touch ' + name + '">' + name + '</button>';
}).join('');
const countdown = function(seconds: number) {
	return (seconds < 3 ? Math.ceil(seconds * 10) / 10 : Math.ceil(seconds)) + 's';
};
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
	let notice = '', remaining = 0, last = '', prev = '', controls = '';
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
	const labels: { x: number; y: number; width: number }[] = [];
	const mark = function(point: Point, dy: number, label: string, color: string, u: number, fraction = -1, urgent = false) {
		const { x, y, visible } = scene.project(point, dy);
		if (!visible || x < 0 || y < 0 || y > innerHeight || x > innerWidth) return;
		const danger = label.startsWith('!');
		// The alpha bar sits lower on short screens. Leave the whole warning visible.
		const bossBottom = danger ? container.querySelector('.boss')?.getBoundingClientRect().bottom ?? 0 : 0;
		const top = Math.max(bossBottom + 1.6 * u, innerWidth <= innerHeight ? innerHeight * 0.32 : Math.max(innerHeight * 0.19, 7.8 * u));
		if (y < top && !danger) return;
		draw.save();
		draw.font = font((urgent ? 1.2 : 1.06) * u);
		draw.textAlign = 'center';
		const width = draw.measureText(label).width + 1.1 * u;
		const cx = clamp(x, width / 2, innerWidth - width / 2);
		let cy = Math.max(top, y);
		// Keep clustered names readable, especially the family at the den.
		const overlaps = function() {
			return labels.some(p => Math.abs(cx - p.x) < (width + p.width) / 2 && Math.abs(cy - p.y) < 2 * u);
		};
		while (cy >= top && overlaps()) cy -= u * 2.1;
		if (cy < top) {
			if (!danger) { draw.restore(); return; }
			cy = top;
			while (overlaps()) cy += u * 2.1;
		}
		labels.push({ x: cx, y: cy, width });
		draw.translate(cx, cy);
		draw.fillStyle = urgent ? '#ffe19f' : '#0b111ade';
		draw.fillRect(-width / 2, -1.25 * u, width, 1.66 * u);
		draw.fillStyle = urgent ? '#231713' : color;
		draw.fillText(label, 0, -0.08 * u);
		draw.fillStyle = color;
		if (fraction >= 0) draw.fillRect(-width / 2, u * 0.4, width * fraction, u * (urgent ? 0.34 : 0.18));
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
	const threat = function(a: Body, game: Game, u: number, dodge: string) {
		if (a.hp <= 0) return;
		const attack = warning(a, game.hero);
		const urgent = attack?.urgent && game.evade <= 0 && game.breath >= dodgeCost
			&& (game.hero.move === 'idle' || game.hero.move === 'bite');
		const color = a.strike === 'frost' ? cyan : red;
		const name = a.kind === 'alpha' ? packs[game.site]?.alpha ?? 'Alpha' : a.kind === 'guard' ? 'Guard' : a.kind;
		if (attack) {
			const area = a.strike === 'quake';
			const target = area ? a.aim : a;
			const t = attack.fill;
			const r = radius(a.strike);
			if (a.strike === 'rush') {
				draw.lineWidth = u * 0.22;
				draw.strokeStyle = urgent ? gold : red;
				for (const side of [-1, 1]) {
					const start = scene.project(offset(a, a.yaw + side * Math.PI / 2, r), 0.12);
					const end = scene.project(offset(a.aim, a.yaw + side * Math.PI / 2, r), 0.12);
					if (start.visible && end.visible) line(start.x, start.y, end.x, end.y);
				}
			} else {
				const arc = area || a.strike === 'frost' ? Math.PI : biteArc;
				ring(target, r, color, color + '2a', a.yaw, arc);
				ring(target, r * t, urgent ? gold : color, color + '21', a.yaw, arc);
			}
		}
		if (game.locked === a) ring(a, 1.26, gold, '#ffcf8420');
		if (a.kind === 'guard' || a.kind === 'alpha' || a.hostile || attack || game.locked === a || a.hp < a.max || game.scent) {
			const text = attack ? '!  ' + (urgent && dodge ? dodge : moveName[a.strike]) : a.stun > 0 ? 'Stunned' : name;
			mark(a, a.kind === 'hare' ? 0.8 : a.kind === 'alpha' || a.kind === 'deer' ? 2.48 : 1.85,
				text, attack ? color : preyType(a.kind) || a.stun > 0 ? gold : '#fff4df', u, attack?.fill ?? a.hp / a.max, urgent);
			if (attack && distance(a, game.hero) < 12) {
				const v = scene.project(a, 1);
				if (!v.visible || v.x < 0 || v.x > innerWidth || v.y > innerHeight * 0.87) {
					const diff = angle(scene.camera.yaw - heading(game.hero, a));
					const x = innerWidth * (0.5 + 0.41 * Math.sin(diff));
					const y = innerHeight * (0.5 - 0.29 * Math.cos(diff));
					draw.font = font(u * 2);
					draw.fillStyle = urgent ? gold : color;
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
	const compass = function(game: Game, u: number, goal: Point, tracking: boolean) {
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
		const spring = closest(h, waters.filter(w => Math.abs(w.x) <= rim || reached(game.s, w.x < 0 ? 'gorge' : 'fen')));
		if (spring && (game.s.thirst < 30 || game.scent)) pin(spring, cyan, false);
		const quarry = closest(h, game.wildlife.filter(a => a.hp > 0));
		if (quarry && (game.s.hunger < 30 || game.scent)) pin(quarry, '#ffe387', false);
		// Aim through the cut before directing the player to a goal beyond it.
		const side = function(p: Point) { return Math.abs(p.x) > rim ? Math.sign(p.x) : 0; };
		const from = side(h), to = side(goal);
		const passage = from !== to ? { x: from ? from * (rim - 5) : to * (neck + 5), z: 0 } : goal;
		pin(passage, tracking ? red : gold, true);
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
		labels.length = 0;
		if (game.celebration > 0) {
			const sceneTitle = '<div class="cinema"><strong>' + (game.trial ? 'Night watch · ' + game.streak + ' / 9' : (packs[game.site]?.name ?? '') + ' claimed') + '</strong></div>';
			if (prev !== sceneTitle) { controls = ''; prev = sceneTitle; container.innerHTML = sceneTitle; }
			renderEffects(dt, u);
			return;
		}
		const hud = function(p: Point, dy: number, word: string, color: string) {
			if (distance(h, p) < (game.scent ? 50 : 12)) mark(p, dy, word, color, u);
		};
		const quest = game.story;
		const destination = !s.following && !game.note ? packs[s.tracked] : undefined;
		const point = destination ?? quest.point;
		if (game.site < 0) {
			for (const [i, c] of caches.entries()) if (!s.caches.includes(i)) hud(c, 2.4, 'Hidden cache', gold);
			if (s.trail === 'gorge' && distance(h, game.stag) < 54) mark(game.stag, 3.7, 'Pale stag', gold, u, game.stalking / 2);
			if (s.trail === 'summit' && s.thaw && distance(h, source) < 52) mark(source, 2.8, 'Mother’s Rest', gold, u);
			if (canRead(s) && distance(h, hide) < 45) mark(hide, 4.6, 'Red fur', gold, u);
			if (h.x > rim) {
				const stone = stones[game.note];
				if (stone) mark(stone, 7, 'Stone ' + (game.note + 1), gold, u);
			}
			for (const w of waters) hud(w, 1, 'Spring', cyan);
			for (const [i, e] of echoes.entries()) if (!s.memories.includes(i)) hud(e, 2.7, e.name, cyan);
			for (const [i, p] of packs.entries()) {
				if (s.wins.includes(i)) hud(p, 3.3, 'Refuge', gold);
				else if (distance(h, p) < 45 && (game.scent || point === p)) mark(p, 4.5, p.name, red, u);
			}
			for (const f of game.family) if (game.scent) hud(f, 2, f.kind === 'sister' ? 'Fern' : f.kind === 'pup' ? 'Pip' : 'Rowan', gold);
			if (distance(home, h) > 4) hud(home, 2, 'Hollow den', gold);
		}
		const pad = mode === 'pad', touchMode = mode === 'touch';
		const dodge = !settings.hints ? '' : pad ? 'B · Dodge' : touchMode ? 'Dodge' : 'Space · Dodge';
		for (const a of game.trial ? game.enemies : [...game.wildlife, ...game.enemies]) {
			if (distance(h, a) > (game.scent ? 42 : 24)) continue;
			if (a.hp <= 0 && a.respawn > 14) mark(a, 1.05, 'Meat', gold, u);
			else threat(a, game, u, dodge);
		}
		renderEffects(dt, u);
		if (!game.trial) compass(game, u, point, Boolean(destination));
		remaining -= dt;
		const land = packs[game.site];
		const alpha = game.enemies.find(a => a.kind === 'alpha' && a.hp > 0);
		const cap = function(p: string, k: string) { return keycap(pad ? p : k); };
		const prompt = game.interaction;
		const atIce = game.spring && region(h) === 'mountain' && !s.thaw && !game.trial;
		const danger = s.hunger < 20 || s.thirst < 20 || s.stores <= 0;
		const terrain = region(h);
		const dangerTip = s.hunger < 20 ? 'Hungry · Hunt and feast' : s.thirst < 20 ? 'Thirsty · Find a spring' : s.stores <= 0 ? 'Den empty · Hunt for your pack' : '';
		const tip = game.note ? 'Stone ' + (game.note + 1) + ' / 3 · ' + game.echoTime.toFixed(1) + 's' :
			destination ? 'Hunt ' + destination.alpha : quest.task;
		const nearStag = s.trail === 'gorge' && distance(h, game.stag) < 32;
		const stone = game.stone;
		const nearStone = stone >= 0;
		const call = (touchMode ? 'Howl · ' : cap('RB', 'R')) + (game.note ? 'Answer the stone' : 'Start echo run · ' + echoWindow(s) + 's');
		const away = game.note ? 'Sprint to stone ' + (game.note + 1) : s.trail === 'fen' ? 'Seek stone 1' : '';
		const prey = !land && settings.hints && h.move === 'idle' ? game.target : undefined;
		const hunting = prey && preyType(prey.kind) && !prey.hostile && (game.scent || !s.hunts && point === prey);
		const hunt = !hunting ? '' : distance(h, prey) <= 4 && game.breath >= biteCost ? (touchMode ? 'Bite' : cap('X', 'J') + 'Bite') + ' · ' + prey.kind :
			!s.hunts ? (touchMode ? '' : cap('LT', 'C')) + 'Hold Scent · Stalk within 4 m' : '';
		const rest = settings.hints && land && game.breath < dodgeCost ? 'Release Bite & Sprint to recover breath' : '';
		const cue = game.cut ? game.cut.name + ' sealed · See Map' :
			nearStone ? stone === game.note ? call : away :
			atIce ? level(s) < 3 ? 'Howl at level 3' : (touchMode ? 'Howl' : cap('RB', 'R')) + ' Break the ice' :
			hunt && prompt?.action === 'Rest' && h.hp >= h.max ? hunt :
			prompt ? (touchMode ? 'Use · ' : cap('A', 'E')) + prompt.action :
			nearStag ? (touchMode ? '' : cap('LT', 'C')) + (game.stalking > 0 ? 'Hold Scent · ' + Math.floor(game.stalking * 50) + '%' : 'Hold Scent · Get within 7 m') : rest || hunt;
		const task = game.trial ? 'Night watch · ' + (game.streak + 1) + ' / 9' : land ? (alpha ? 'Kill the alpha' : 'Guards slain  ' + s.guards[game.site] + ' / ' + land.guards) : tip;
		const rank = level(s);
		const wait = function(seconds: number, cost: number) {
			return seconds > 0 ? countdown(seconds) : game.breath < cost ? 'Low ⚡' : '';
		};
		const status = {
			bite: wait(0, biteCost), dodge: wait(game.evade, dodgeCost),
			leap: rank < 2 ? 'Lv 2' : wait(game.pounce, pounceCost),
			howl: rank < 3 ? 'Lv 3' : wait(nearStone ? 0 : game.howl, 0),
		};
		const hint = function(key: string, label: string, state = '') { return '<span>' + key + (state || label) + '</span>'; };
		const guide = land ? hint(cap('LB', 'F'), 'Focus') : hint(cap('LT', 'C'), 'Scent') + hint(cap('RT', 'Shift'), 'Sprint');
		// Timers and meters can change between pointer down and up. Keep the
		// controls attached for the lifetime of the current layout.
		const layout = `<div class="shade"></div>
			<div class="vitals"><button data-ui="growth" class="badge">${symbols.wolf}<b>${rank}</b></button><div></div></div>
			<div class="shortcuts">${label('pause', touchMode ? 'Ⅱ' : cap('☰', 'Esc') + 'Pause')}${game.trial ? '' : label('map', touchMode ? 'Map' : cap('View', 'M') + 'Map')}
			${points(s) && !game.trial ? label('growth', (touchMode ? '' : cap('↑', 'G')) + 'Grow +' + points(s)) : ''}</div>
			${touchMode ? '<div class="touchpad">' + buttons + '</div>' : ''}
			<div class="readout"></div>`;
		if (layout !== controls) {
			controls = layout;
			container.innerHTML = layout;
			prev = '';
		}
		if (touchMode) {
			for (const [action, state] of Object.entries(status)) {
				const button = container.querySelector<HTMLElement>('[data-act="' + action + '"]');
				if (button && button.dataset['wait'] !== state) button.dataset['wait'] = state;
			}
		}
		const shade = s.health < maxLife(s) * 0.24 || h.wound > 0 ? 'wounded' : game.scent ? 'smell' : '';
		const stats = `<strong>${s.wolf.name} <small>· ${ranks[s.wins.length]}</small></strong>${meter('life', s.health / maxLife(s))}${meter('breath', game.breath / maxBreath(s))}
			<div class="pair">${meter('food', s.hunger / 100)}${meter('water', s.thirst / 100)}</div>
			${game.counter > 0 ? '<div class="riposte">✦ Riposte ×2 · ' + countdown(game.counter) + '</div>' : ''}`;
		const content = `
			<div class="mission"><b>${land?.name ?? lands[terrain]}</b><span class="${destination || land ? '' : 'main-trail'}">${destination || land ? '' : '◇ '}${task}</span>
			${!land && !game.note ? '<span class="promise">' + (destination ? 'Map · Mother’s song' : quest.prize) + '</span>' : ''}
			${danger && !game.trial ? '<span class="alert">' + dangerTip + '</span>' : ''}
			<small>${symbols.den} ${Math.ceil(s.stores)}% &nbsp; ${symbols.gem} ${s.wins.length}/9</small></div>
			${alpha ? '<div class="boss">' + land?.alpha + '<i style="width:' + alpha.hp / alpha.max * 100 + '%"></i></div>' : ''}
			<div class="guidance"><div class="prompt">${cue ? '<strong>' + cue + '</strong>' : ''}
			${remaining > 0 ? '<span>' + notice + '</span>' : ''}</div>
			${!touchMode && settings.hints ? '<div class="moves">' + guide + hint(cap('X', 'J'), 'Bite', status.bite) + hint(cap('B', 'Space'), 'Dodge', status.dodge) +
			(rank > 1 ? hint(cap('Y', 'Q'), 'Pounce', status.leap) : '') + (rank > 2 ? hint(cap('RB', 'R'), 'Howl', status.howl) : '') + '</div>' : ''}</div>`;
		const next = shade + stats + content;
		if (prev === next) return;
		prev = next;
		const overlay = container.querySelector('.shade');
		if (overlay) overlay.className = 'shade ' + shade;
		const vitals = container.querySelector('.vitals>div');
		const readout = container.querySelector('.readout');
		if (vitals) vitals.innerHTML = stats;
		if (readout) readout.innerHTML = content;
	};
	return { show, fx, clear, render };
};
