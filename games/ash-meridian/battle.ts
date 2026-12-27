import { html } from 'lit-html';
import {
	activate, auto, bearing, distance, drop, evasion, gather, goal, impacts, meleeOptions, move, moves, mp,
	pass, salvo, shots, sinks, strike, type Battle, type BattleEvent, type Hex, type Impact,
	type Mode, type Move, type Section, type Unit,
} from './combat';
import { arc, availableClub, heatPenalty } from './combat-attacks';
import { heading, hex, same, tileAt } from './combat-map';
import { drawField, pickHex } from './field';
import { fieldCamera, maxZoom } from './framing';
import { gestures } from './gestures';
import { playback, type Cue } from './playback';
import { frames, weapons } from './model';
import { lesson } from './drill';
import { icon } from './icons';
import { condition, journal, manifest, personnel, type Dialog } from './records';

interface Bridge {
	training: boolean;
	update(preferred?: string): void;
	save(): void;
	menu(): void;
	help(): void;
	open(dialog: Dialog): void;
	impact(cue: Cue): void;
	debrief(): void;
	speed(): number;
}

const modes: Mode[] = ['walk', 'run', 'jump'];
const zones: Section[] = ['HD', 'CT', 'LT', 'RT', 'LA', 'RA', 'LL', 'RL'];
const headings = ['E →', 'SE ↘', 'SW ↙', 'W ←', 'NW ↖', 'NE ↗'];
const phaseName = { move: 'Movement', fire: 'Weapons', physical: 'Physical', end: 'Complete' };
const coord = function (h: Hex) { return String.fromCharCode(65 + h.x) + (h.y + 1); };
const group = function (events: BattleEvent[]) {
	const sequence: BattleEvent[][] = [];
	for (const e of events) {
		const row = sequence.at(-1);
		const previous = row?.[0];
		if (row && previous && e.kind === 'shot' && previous.kind === 'shot' && e.source === previous.source && e.target === previous.target) row.push(e);
		else if (row && (e.kind === 'critical' || e.kind === 'kill') && previous?.target === e.target) row.push(e);
		else sequence.push([e]);
	}
	return sequence;
};

export const command = function (battle: Battle, api: Bridge) {
	const b = battle;
	const find = function (id: string) { return b.units.find(u => u.id === id); };
	const live = function (h: Hex) { return b.units.find(u => !u.dead && same(u, h)); };
	const hostiles = function () { return b.units.filter(u => u.side === 'enemy' && !u.dead); };
	let cursor: Hex = b.beacon;
	let mode: Mode = 'walk';
	let routes: Move[] = [];
	let collisions: Impact[] = [];
	let route: Move | Impact | undefined;
	let target: Unit | undefined;
	let twist = 0;
	let selected: number[] = [];
	let aimed: Section | undefined;
	let primary: {target: string; indices: number[]; aimed: Section | undefined} | undefined;
	let message = '';
	const camera = fieldCamera(b);
	let replay: ReturnType<typeof playback> | undefined;
	let previousUnits: Unit[] = [];
	let queue: BattleEvent[][] = [];
	let batch: BattleEvent[] = [];
	let pending: BattleEvent[] = [];
	let elapsed = 0;
	let revealed = 0;
	let lastTick = performance.now();
	let lastRound = b.round;
	let lastInitiative = b.initiative;
	let delay = 0;
	let waiting = false;
	let canvas: HTMLCanvasElement | undefined;
	const update = function () { api.update(); };
	const inspect = function (unit = live(cursor) ?? find(b.active) ?? b.units[0]) {
		if (unit) api.open(manifest(b, unit, update, api.save));
	};
	const reset = function () {
		if (waiting && camera.tracking) camera.toggle();
		camera.reset();
		update();
	};
	const shift = function (dx: number, dy: number, factor: number, x: number, y: number) {
		if (!canvas) return;
		const tracking = camera.tracking;
		const zoom = camera.frame.zoom;
		camera.shift(canvas, dx, dy, factor, x, y);
		if (tracking !== camera.tracking || zoom !== camera.frame.zoom) update();
	};
	const pan = function (dx: number, dy: number) { shift(dx, dy, 1, 0, 0); };
	const zoom = function (dir: number) {
		if (!canvas) return;
		const followCursor = !waiting && camera.tracking && dir > 0;
		shift(0, 0, 1.35 ** dir, canvas.clientWidth / 2, canvas.clientHeight / 2);
		if (followCursor) camera.reveal(canvas, cursor, true);
	};
	const changeMode = function (u: Unit, next: Mode) {
		mode = next;
		routes = moves(b, u, mode);
		collisions = impacts(b, u, mode);
		route = undefined;
		message = !routes.length ? 'No route available. Try another mode or hold.' : '';
	};
	const aim = function (u: Unit, enemy: Unit, section?: Section) {
		aimed = section;
		target = enemy;
		cursor = hex(enemy);
		message = '';
		const choices = shots(b, u, enemy, twist, !!primary, aimed);
		selected = choices.filter(s => !s.reason && !primary?.indices.includes(s.index)).map(s => s.index);
	};
	const prepare = function () {
		const u = find(b.active);
		route = target = primary = undefined;
		selected = [];
		twist = 0;
		message = '';
		routes = [];
		collisions = [];
		if (!u) return;
		cursor = hex(u);
		if (u.side === 'enemy') return;
		if (b.phase === 'move') changeMode(u, 'walk');
		else {
			const score = function (d: Unit) {
				if (b.phase === 'physical') return meleeOptions(b, u, d).length;
				return shots(b, u, d).reduce((sum, s) => sum + s.chance * weapons[s.weapon].damage * (weapons[s.weapon].rack || 1), 0);
			};
			const enemy = hostiles().sort((a, d) => score(d) - score(a) || distance(u, a) - distance(u, d))[0];
			if (enemy) aim(u, enemy);
		}
	};
	const play = function () {
		batch = queue.shift() ?? [];
		pending = queue.flat();
		replay = batch.length ? playback(b, batch, previousUnits, pending) : undefined;
		// Ease onto the new shooter before the first muzzle flash. Ease back
		// out only once, after all the orders for this phase have resolved.
		const follow = camera.tracking && !replay?.hold;
		const returning = !queue.length && find(b.active)?.side !== 'enemy';
		elapsed = replay && follow ? -130 : 0;
		revealed = 0;
		delay = replay ? replay.duration + (returning && follow ? 205 : 0) : 350;
		waiting = true;
		update();
	};
	const act = function (action: () => void) {
		if (waiting || b.result) return;
		lastRound = b.round;
		lastInitiative = b.initiative;
		previousUnits = structuredClone(b.units);
		action();
		api.save();
		queue = group(b.events);
		route = target = undefined;
		routes = [];
		collisions = [];
		play();
	};
	const next = function () {
		prepare();
		waiting = find(b.active)?.side === 'enemy';
		replay = undefined;
		elapsed = 0;
		delay = 370;
		batch = [];
		api.update(b.phase === 'move' ? 'canvas' : '[data-order]');
	};
	const choose = function (u: Unit, h: Hex) {
		cursor = hex(h);
		const unit = live(h);
		if (unit?.side === 'ally' && unit !== u && b.queue.includes(unit.id)) {
			activate(b, unit.id);
			api.save();
			next();
			return;
		}
		if (b.phase !== 'move') {
			if (unit?.side === 'enemy' && primary?.target !== unit.id) {
				aim(u, unit);
				api.update('[data-order]');
			} else if (unit) inspect(unit);
			return;
		}
		const options = routes.filter(r => same(r, h));
		const facing = bearing(h, hostiles().sort((a, d) => distance(h, a) - distance(h, d))[0] ?? b.beacon);
		const rating = function (m: Move) {
			return Math.min(heading(m.facing - facing), heading(facing - m.facing)) * 15 + m.cost;
		};
		route = collisions.find(r => same(r, h)) ?? options.sort((a, d) => rating(a) - rating(d))[0];
		message = route ? '' : 'Outside this route. Try running or jumping.';
		if (unit && unit !== u && !route) return inspect(unit);
		api.update(route ? '[data-order]' : 'canvas');
	};
	const select = function (fromPointer = false) {
		const u = find(b.active);
		if (waiting || !u || b.result) return;
		if (canvas && !fromPointer) camera.reveal(canvas, cursor, false);
		choose(u, cursor);
	};
	const board = function (dx: number, dy: number) {
		if (!canvas || waiting || b.result) return false;
		canvas.focus({preventScroll: true});
		const moved = { x: cursor.x + dx, y: cursor.y + dy };
		if (tileAt(b, moved)) cursor = moved;
		camera.reveal(canvas, cursor, !dx && !dy);
		update();
		return true;
	};
	const point = function (e: PointerEvent) {
		if (waiting || !canvas || b.result) return;
		const h = pickHex(canvas, e.clientX, e.clientY);
		if (h) { cursor = h; select(true); }
	};
	const gesture = gestures(shift, point);
	const rotate = function (u: Unit, step: number) {
		const cell = route ?? u;
		const available = [...routes, ...collisions].filter(m => same(cell, m));
		for (let i = 1; i <= 6; i++) {
			const facing = heading((route?.facing ?? u.facing) + step * i);
			const plan = available.find(m => m.facing === facing);
			if (plan) { route = plan; message = ''; cursor = hex(plan); break; }
		}
		update();
	};
	const movement = function (u: Unit) {
		const plan = route;
		const crash = plan && 'target' in plan ? plan : undefined;
		const tile = tileAt(b, cursor);
		const turn = plan?.facing ?? u.facing;
		const options = [...routes, ...collisions].filter(r => same(r, plan ?? u));
		const roll = function (dir: number) { return function () { rotate(u, dir); }; };
		return html`
			<div class="choices">${modes.map(m => html`<button ?disabled=${!mp(u, m, b)} class=${mode === m ? 'chosen' : ''}
				@click=${() => { changeMode(u, m); update(); }}>${m} ${mp(u, m, b)}</button>`)}</div>
			<div class="readout">
				<div class="eyebrow">${coord(cursor)} · ${tile?.terrain} · Elev ${tile?.height}</div>
				${message || (plan ? html`<strong>${coord(plan)} · ${plan.cost}/${mp(u, mode, b)} MP · +${plan.heat} heat</strong>`
					: u.prone ? 'Prone. Choose a route to attempt to stand.' : 'Select a lit hex to plot a route.')}
				${crash ? html`<p class="danger">${crash.chance}% · ${crash.damage} hit / ${crash.self} self. Risk of falling. Replaces fire.</p>`
					: html`<small>${collisions.length ? 'Select a marked hostile to ram.' : mode === 'jump' ? 'Free facing on landing' : 'Turning one side costs 1 MP'}</small>`}
			</div>
			<div class="facing">
				<button ?disabled=${options.length < (plan ? 2 : 1)} @click=${roll(-1)}>↶</button>
				<span>Face ${headings[turn]}</span>
				<button ?disabled=${options.length < (plan ? 2 : 1)} @click=${roll(1)}>↷</button>
			</div>
			<div class="choices commit"><button @click=${() => act(() => pass(b))}>Hold</button>
				${!u.prone && mp(u, 'walk') ? html`<button @click=${() => act(() => drop(b))}>Prone</button>` : ''}
				<button data-order class="primary" ?disabled=${!plan} @click=${() => { if (plan) act(() => move(b, plan)); }}>
					${crash ? mode === 'jump' ? 'Drop attack' : 'Charge' : plan && same(plan, u) ? u.prone ? 'Stand' : 'Pivot' : 'Move'}</button>
			</div>`;
	};
	const targets = function (u: Unit, d: Unit) {
		const others = hostiles().filter(t => t.id !== primary?.target);
		const cycle = function (dir: number) {
			return function () {
				const ally = others[(others.indexOf(d) + dir + others.length) % others.length];
				if (ally) { aim(u, ally); if (canvas) camera.reveal(canvas, ally, false); update(); }
			};
		};
		return html`<div class="target">
			<button ?disabled=${others.length < 2} @click=${cycle(-1)}>‹</button>
			<button @click=${() => inspect(d)}><span>${d.pilot} · ${frames[d.frame].name}
				<small>${condition(d)} · ${distance(u, d)} hex · ${arc(d, u)}</small></span></button>
			<button ?disabled=${others.length < 2} @click=${cycle(1)}>›</button>
		</div>`;
	};
	const gunnery = function (u: Unit, d: Unit) {
		const club = availableClub(b, u);
		const row = shots(b, u, d, twist, !!primary, aimed);
		const fire = {target: d.id, indices: selected, aimed};
		const volley = primary ? [primary, fire] : [fire];
		const count = volley.flatMap(v => v.indices);
		const heat = count.reduce((sum, i) => {
			const mount = u.mounts[i];
			return sum + (mount ? weapons[mount.weapon].heat : 0);
		}, u.heat + u.heatGain);
		const after = Math.max(0, heat - sinks(b, u));
		const walk = mp({...u, heat: after}, 'walk');
		const aimCost = heatPenalty(after);
		const ammo = u.mounts.some((mount, i) => mount.ammo > Number(count.includes(i)));
		const split = function () {
			if (primary) {
				const old = find(primary.target);
				primary = undefined;
				if (old) aim(u, old);
			} else {
				const next = hostiles().find(t => t !== d);
				if (next) { primary = fire; aim(u, next); }
			}
			update();
		};
		const odds = function () {
			api.open({title:'Firing solution', view() {
				return html`<p>Roll the target number or higher on 2d6. Values include your current torso twist.</p>
					${row.map(s => html`<h3>${weapons[s.weapon].name} · ${s.reason || s.needed + '+'}</h3><p>${s.detail}</p>`)}`;
			}});
		};
		return html`${targets(u, d)}
			<div class="choices twist">${[-1,0,1].map(n => html`<button ?disabled=${!!primary || (u.prone && n !== 0)}
				class=${twist === n ? 'chosen' : ''} @click=${() => { twist = n; aim(u, d, aimed); update(); }}>
				${n === 0 ? 'Center' : n === -1 ? '↶ Twist' : 'Twist ↷'}</button>`)}</div>
			${d.unconscious || d.shutdown ? html`<div class="zones"><button @click=${() => { aim(u, d); update(); }}>Aim</button>
				${zones.map(zone => html`<button ?disabled=${!d.parts[zone].structure} class=${aimed === zone ? 'chosen' : ''}
					@click=${() => { aim(u, d, zone); update(); }}>${zone}</button>`)}</div>` : ''}
			<div class="mounts">${row.map(s => {
				const w = weapons[s.weapon];
				const on = selected.includes(s.index);
				const locked = primary?.indices.includes(s.index);
				return html`<button class=${on ? 'armed' : ''} ?disabled=${locked || !!s.reason} @click=${() => {
					selected = on ? selected.filter(i => i !== s.index) : [...selected, s.index]; update();
				}}><b>${locked ? '◆' : on ? '▣' : '□'}</b>
					<span>${w.name} <small>${s.section} · ${w.rack ? w.rack + '×' : ''}${w.damage} dmg · +${w.heat}° · ${w.ammo ? u.mounts[s.index]?.ammo : '∞'}</small></span>
					<strong>${locked ? find(primary?.target ?? '')?.pilot : s.reason || s.chance + '%'}</strong>
				</button>`;
			})}</div>
			<div class="forecast"><span class=${after >= 8 ? 'danger' : ''}>Heat ${heat} − ${sinks(b, u)} = ${after}</span>
				<button @click=${odds}>Odds</button>
				${hostiles().length > 1 ? html`<button ?disabled=${!primary && (!selected.length || selected.length === row.length)}
					@click=${split}>${primary ? 'Reset' : 'Split'}</button>` : ''}
			</div>
			${after < 30 ? html`<small>Next round · Walk ${walk} MP · ${aimCost ? 'Aim penalty +' + aimCost : 'No heat penalty to aim'}</small>` : ''}
			${after >= 14 ? html`<small class="danger">${after >= 30 ? 'Shutdown certain' : 'Shutdown risk'}${after >= 19 && ammo ? ' · Magazine risk' : ''}</small>` : ''}
			<div class="choices commit"><button ?data-default=${!count.length} @click=${() => act(() => salvo(b, [], twist))}>Hold fire</button>
				<button data-order data-default class="primary" ?disabled=${!count.length} @click=${() => act(() => salvo(b, volley, twist))}>
					Commit ${count.length}</button></div>
			${club ? html`<button @click=${() => act(() => gather(b))}>Take ${club} club · Skip attacks</button>` : ''}`;
	};
	const physical = function (u: Unit, d: Unit) {
		const attacks = meleeOptions(b, u, d);
		return html`${targets(u, d)}
			<p>${attacks.length ? 'Missing a kick can cause a fall. Push to displace a target.' : 'Choose an adjacent target in arc.'}</p>
			${attacks.map(a => html`<button class="wide" data-order data-default @click=${() => act(() => strike(b, d.id, a.kind))}>
				${a.kind} · ${a.fists ? a.fists.map(f => f.arm + ' ' + f.damage + ' dmg ' + f.chance + '%').join(' / ') :
						a.damage + ' dmg · ' + a.chance + '%'}</button>`)}
			<button @click=${() => act(() => pass(b))}>Pass</button>`;
	};
	const sidebar = function (u: Unit) {
		const ready = b.units.filter(t => t.side === 'ally' && b.queue.includes(t.id));
		const nextUnit = ready[(ready.indexOf(u) + 1) % ready.length];
		return html`
			<div class="active"><button class="pilot" @click=${() => inspect(u)}>
				${personnel(u)}<span>${condition(u)}<small>${u.heat}° · EVA ${evasion(u)}</small></span></button>
				${nextUnit && nextUnit !== u ? html`<button @click=${() => {
					choose(u, nextUnit);
				}}>Swap</button>` : ''}
			</div>
			${api.training ? html`<div class="lesson"><b>Live drill</b> · ${lesson(b, u, mode, route, selected)}</div>` : ''}
			${b.phase === 'move' ? movement(u) : !target ? '' : b.phase === 'fire' ? gunnery(u, target) : physical(u, target)}
			${route && !('target' in route) ? html`<div class="sight">
				<div class="eyebrow">Fire lanes · Before torso twist</div>
				${hostiles().map(d => {
					const hypothetical = {...u, ...route, prone: false};
					const ready = shots(b, hypothetical, d).filter(s => !s.reason);
					return html`<span>${d.pilot} · ${distance(hypothetical, d)} hex <b>${ready.length ? ready.length + ' in arc' : 'No shot'}</b></span>`;
				})}
			</div>` : ''}
			<button class="auto" @click=${() => act(() => auto(b))}>Delegate this order</button>`;
	};
	const summary = function () {
		const first = batch[0];
		if (first?.kind !== 'shot' || !replay) return first?.text;
		const target = find(first.target);
		return `${find(first.source)?.pilot} → ${target?.pilot} · ${replay.shots.length} ${replay.shots.length === 1 ? 'weapon' : 'weapons'}`;
	};
	const resolution = function (speaker: Unit | undefined) {
		if (!replay?.shots.length || !speaker) return batch.map(e => html`<p>${e.text}</p>`);
		const {shots, impact} = replay;
		return html`<div class="salvo">
			${shots.map(({event, start, impact}) => {
				const mount = event.mount === undefined ? undefined : speaker.mounts[event.mount];
				const state = elapsed < start ? 'ready' : elapsed < impact ? 'firing' : event.hit ? 'hit' : 'miss';
				return html`<div class=${state}><b>${mount?.section}</b>
					<span>${event.weapon ? weapons[event.weapon].name : ''}</span>
					<strong>${elapsed >= impact ? event.report : state}</strong>
				</div>`;
			})}
		</div>${elapsed < impact ? '' : batch.filter(e => e.kind !== 'shot').map(e => html`<p>${e.text}</p>`)}`;
	};
	const turnOrder = function () {
		const active = find(b.active);
		return html`<div class="turn-order">
			<b>${batch.length ? 'Resolving' : 'Order'}</b>
			${batch.length ? html`<strong>${summary()}</strong>` : b.queue.map(id => {
				const unit = find(id);
				if (!unit) return '';
				return html`<button class=${id === b.active ? 'current' : unit.side}
					@click=${() => {
						if (active && !waiting && active !== unit && unit.side === 'ally') choose(active, unit);
						else inspect(unit);
					}}>${unit.pilot}</button>`;
			})}
		</div>`;
	};
	const view = function () {
		const u = find(b.active);
		const first = batch[0];
		const speaker = first ? find(first.source) : u;
		return html`<section class="battle">
			<header>
				<button @click=${api.menu}>${icon('pause')}</button>
				<div class="round-label"><strong>Round ${batch.length ? lastRound : b.round}/${b.limit}</strong><small>${(batch.length ? lastInitiative : b.initiative) === 'ally' ? 'Allied' : 'Enemy'} initiative</small></div>
				<div class="objective"><strong>${goal(b)}</strong><small>${b.biome} · ${first ? 'Resolution' : phaseName[b.phase]}</small></div>
				<button @click=${() => inspect()}>${icon('orders')}<span> Roster</span></button>
				<button @click=${() => api.open(journal(b))}>${icon('log')}<span> Log</span></button>
				<button @click=${api.help}>?</button>
			</header>
			${turnOrder()}
			<div class="map">
				<canvas ?data-default=${b.phase === 'move'} tabindex="0"
					@pointerdown=${gesture.down} @pointermove=${gesture.move} @pointerup=${gesture.up}
					@pointercancel=${gesture.cancel} @lostpointercapture=${gesture.cancel} @wheel=${gesture.wheel}></canvas>
			</div>
			<div class="command-shell"><aside class="orders">
				<div class="eyebrow">${waiting ? first ? 'Resolving orders' : u?.side === 'enemy' ? 'Enemy orders' : 'Orders locked'
					: 'Your orders / ' + phaseName[b.phase]}</div>
				${u && !waiting ? sidebar(u) : html`<div class="comms">
					${speaker ? html`<div class="pilot">${personnel(speaker)}</div>` : ''}
					${resolution(speaker)}
				</div>`}
			</aside></div>
			<div class="ticker"><span>${summary() ?? b.log.at(-1)}</span>
				<small class="pad-tip">RS Pan · LT / RT Zoom · X Map · Y Roster</small>
				<small class="keys-tip">WASD Pan · + / − Zoom · M Map · P Pause</small>
				<div class="zoom">
					<button class=${camera.tracking ? 'following' : ''} title="Follow movement and gunfire"
						@click=${() => { camera.toggle(); update(); }}>${icon('combat')} ${camera.tracking ? 'Follow' : 'Free'}</button>
					<button @click=${() => zoom(-1)} ?disabled=${!camera.tracking && camera.frame.zoom <= 1}>−</button>
					<button title="Fit battlefield" @click=${reset}>${camera.tracking ? 'Fit' : camera.frame.zoom.toFixed(1) + '×'}</button>
					<button @click=${() => zoom(1)} ?disabled=${camera.frame.zoom >= maxZoom}>+</button>
				</div>
			</div>
		</section>`;
	};
	const tick = function (root: HTMLElement, now: number, paused: boolean) {
		canvas = root.querySelector('canvas') ?? undefined;
		if (!canvas) return;
		const dt = Math.max(0, Math.min(100, now - lastTick)) * api.speed();
		lastTick = now;
		if (paused) return;
		if (waiting) elapsed += dt;
		if (waiting && elapsed >= delay) {
			if (queue.length) play();
			else if (b.result) { waiting = false; api.debrief(); return; }
			else if (!batch.length && find(b.active)?.side === 'enemy') {
				waiting = false;
				act(() => auto(b));
			} else next();
		}
		const sample = replay?.sample(elapsed, api.impact);
		if (replay?.shots.length) {
			const count = replay.shots.reduce((n, shot) => n + Number(elapsed >= shot.start) + Number(elapsed >= shot.impact),
				Number(elapsed >= replay.impact));
			if (count !== revealed) { revealed = count; update(); }
		}
		if (replay && !replay.hold && elapsed < replay.duration) camera.follow(canvas, dt, sample?.subject, sample?.target);
		else if (camera.tracking && !waiting) camera.reset();
		else if (batch.length || find(b.active)?.side !== 'enemy') camera.follow(canvas, dt);
		drawField(canvas, {
			battle: b, cursor: waiting ? undefined : cursor, target: waiting ? undefined : target,
			active: waiting ? batch[0]?.source ?? b.active : b.active, reachable: [...routes, ...collisions],
			path: route?.path ?? [], frame: camera.frame, shake: sample?.shake ?? 0,
			events: batch, elapsed: Math.max(0, elapsed),
			pendingEvents: pending, previousUnits,
			...(!waiting && b.phase === 'fire' ? {previewTwist: twist} : {}),
			...(route ? {previewFacing: route.facing} : {}),
		}, now);
	};
	prepare();
	waiting = !!b.result || find(b.active)?.side === 'enemy';
	delay = 380;
	return { view, board, select, tick, inspect, zoom, pan, reset };
};
