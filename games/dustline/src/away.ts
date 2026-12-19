import type { WebGLRenderer } from 'three';
import { makeBoard, tileAt } from './away-art';
import { hands } from './frontier';
import { randomSequence } from './universe';

export { awayWidth, awayHeight } from './away-art';
export type Expedition = 'planet' | 'wreck' | 'boarding' | 'defense';
type Hand = { name: string; hp: number; level: number; color: string };
type Cue = 'move' | 'select' | 'hit' | 'shot' | 'explode' | 'deny' | 'pay';
type Role = 'hand' | 'gunner' | 'blade' | 'warden';

export type Fighter = {
	role: Role;
	vitals: { hp: number; color: string };
	portrait: number;
	index: number;
	at: number;
	max: number;
	range: number;
	damage: number;
	spent: boolean;
	guard: boolean;
};

export type Effect = {
	kind: 'fire';
	unit: Fighter;
	victim: Fighter;
	start: number;
	end: number;
	amount: number;
	delay: number;
} | {
	kind: 'heal' | 'take';
	unit: Fighter;
	end: number;
	amount: number;
	delay: number;
} | {
	kind: 'stride';
	unit: Fighter;
	path: number[];
	delay: number;
};

// 1–3 are crew positions. A–E are raiders in order of arrival.
// # blocks foot traffic, = gives cover, + is medicine, * is a mission target.
const sites = {
	planet: {
		title: 'The dry diggings',
		map: [
			'..=#.*.',
			'2#..A=#',
			'1.+#..C',
			'3=..=#.',
			'.#D.B.*',
		],
	},
	wreck: {
		title: 'The last transmission',
		map: [
			'...=#D.',
			'2#..A..',
			'1=.#.=*',
			'3..=B#.',
			'.#C.+..',
		],
	},
	boarding: {
		title: 'Bridge takeover',
		map: [
			'2..#B..',
			'.#=..#.',
			'1..AD=*',
			'.#=..#.',
			'3.+#C..',
		],
	},
	defense: {
		title: 'Hull breach',
		map: [
			'.=..#B.',
			'2.#...D',
			'1.+..A=',
			'3..#..C',
			'.=#...E',
		],
	},
};

const column = function(at: number) { return at % 7; };
const row = function(at: number) { return Math.floor(at / 7); };
const distance = function(a: number, b: number) {
	return Math.abs(column(a) - column(b)) + Math.abs(row(a) - row(b));
};
const alive = function(unit: Fighter) { return unit.vitals.hp > 0; };
const ready = function(unit: Fighter) { return alive(unit) && !unit.spent; };
const inReach = function(unit: Fighter, at: number) {
	return distance(unit.at, at) <= unit.range;
};
const aimDamage = function(unit: Fighter, at: number, cover: boolean, guard: boolean) {
	const close = distance(unit.at, at) === 1;
	const aimed = close && unit.role === 'hand' ? unit.damage * 1.45 : unit.damage;
	return Math.ceil(aimed * (cover && !close ? .5 : 1) * (guard ? .5 : 1));
};

// Keep the approach and extraction column open. One isolated obstacle
// per interior column cannot seal a passage, even diagonally.
export const landing = function (kind: 'planet' | 'wreck', seed: number) {
	const random = randomSequence(seed);
	const cells = Array<string>(35).fill('.');
	cells[7] = '2'; cells[14] = '1'; cells[21] = '3';
	const place = function (tile: string, available: (x: number, y: number) => boolean) {
		const options = cells.flatMap((c,i) => c === '.' && available(column(i),row(i)) ? [i] : []);
		const at = options[Math.floor(random() * options.length)];
		if (at === undefined) throw new Error('No available landing tile');
		cells[at] = tile;
		return row(at);
	};
	let previous = -2;
	for (let col = 1; col <= 5; col++) {
		previous = place('#', (x,y) => x === col && Math.abs(y - previous) > 1);
	}
	if (kind === 'planet') {
		place('*', (x,y) => x >= 5 && y < 2);
		place('*', (x,y) => x >= 5 && y > 2);
	} else place('*', x => x === 6);
	place('A', (x,y) => (x === 4 || x === 5) && y < 2);
	place('B', (x,y) => (x === 4 || x === 5) && y > 2);
	place('C', x => x === 3);
	place('D', x => x >= 5);
	place('+', x => x === 2 || x === 3);
	for (let col = 1; col <= 4; col++) place('=', x => x === col);
	return cells.join('');
};

export const createAway = function(kind: Expedition, squad: Hand[], difficulty: number, seed: number, terrain?: number) {
	const site = sites[kind];
	const map = terrain !== undefined && (kind === 'planet' || kind === 'wreck') ? landing(kind,terrain) :
		(seed % 2 ? site.map : [...site.map].reverse()).join('');
	const targets = new Set<number>();
	const kits = new Set<number>();
	for (let i = 0; i < map.length; i++) {
		if (map[i] === '*') targets.add(i);
		if (map[i] === '+') kits.add(i);
	}
	const crew: Fighter[] = squad.map(function(hand, index) {
		return {
			role: 'hand', index, vitals: hand, at: map.indexOf(String(index + 1)),
			portrait: hands.findIndex(person => person.name === hand.name),
			max: 100, range: 4, damage: 37 + 5 * hand.level, spent: false, guard: false,
		};
	});
	const raiders: Fighter[] = [];
	const spawn = function(at: number, role: Exclude<Role, 'hand'>) {
		const max = (role === 'warden' ? 58 : role === 'blade' ? 31 : 37) + difficulty * 3;
		raiders.push({
			role, at, max, index: -1, portrait: -1, vitals: { hp: max, color: '#ff654c' },
			range: role === 'blade' ? 1 : role === 'warden' ? 2 : 3,
			damage: (role === 'blade' ? 23 : 13) + difficulty * 3, spent: false, guard: false,
		});
	};
	const count = crew.length + (difficulty >= 3 ? 1 : 0) + (kind === 'defense' ? 1 : 0);
	for (let i = 0; i < count; i++) {
		const at = map.indexOf('ABCDE'.charAt(i));
		const armored = (kind === 'boarding' && !i) || (difficulty >= 3 && i === 1);
		spawn(at, armored ? 'warden' : (i + seed) % 3 === 1 ? 'blade' : 'gunner');
	}
	let paint: ReturnType<typeof makeBoard> | undefined;
	const effects: Effect[] = [];
	const cues: Cue[] = [];
	let active = crew.find(ready);
	let cursor = active?.at ?? 0;
	let turn = 1;
	let carrier: Fighter | undefined;
	let sprung = false;
	let outcome: 'won' | 'lost' | null = active ? null : 'lost';
	let lastFrame: number | undefined;
	let busyUntil = -Infinity;
	const busy = function() { return lastFrame !== undefined && lastFrame < busyUntil; };

	const occupant = function(at: number) {
		return [...crew, ...raiders].find(function(f) { return alive(f) && f.at === at; });
	};

	// Walking paths include detours around occupied squares. A rifle can fire
	// over equipment, but closing to the adjacent square defeats cover.
	const paths = function(unit: Fighter, limit: number) {
		const steps = new Map([[unit.at, [unit.at]]]);
		for (const [at, path] of steps) {
			if (path.length > limit) break;
			for (const next of [at - 1, at + 1, at - 7, at + 7]) {
				if (next < 0 || next >= 35 || distance(at, next) !== 1 || steps.has(next)) continue;
				if (map[next] === '#' || occupant(next)) continue;
				steps.set(next, [...path, next]);
			}
		}
		return steps;
	};

	const hurt = function(from: Fighter, victim: Fighter, delay: number, counter = false) {
		const damage = aimDamage(from, victim.at, map[victim.at] === '=', victim.guard);
		const amount = Math.min(victim.vitals.hp, counter ? Math.ceil(damage / 3) : damage);
		victim.vitals.hp -= amount;
		effects.push({ kind: 'fire', unit: from, victim, start: from.at, end: victim.at, amount, delay });
		if (!alive(victim) && victim === carrier) {
			targets.add(victim.at);
			carrier = undefined;
		}
	};

	const stride = function(unit: Fighter, path: number[], delay: number) {
		effects.push({ kind: 'stride', unit, path, delay });
		unit.at = path.at(-1) ?? unit.at;
	};

	const enemyTurn = function() {
		let attacked = false;
		const counters = new Set<Fighter>();
		for (const foe of raiders.filter(alive)) {
			const defenders = crew.filter(alive);
			const nearest = function(at: number) {
				return Math.min(...defenders.map(function(unit) { return distance(unit.at, at); }));
			};
			if (!defenders.length) break;
			const delay = .12 + .06 * raiders.indexOf(foe);
			const advance = nearest(foe.at) > foe.range;
			if (advance) {
				let best: number[] = [];
				let score = Infinity;
				for (const [at, path] of paths(foe, foe.role === 'blade' ? 3 : 2)) {
					const value = nearest(at) - (map[at] === '=' ? .4 : 0) - path.length * .02;
					if (value < score) { best = path; score = value; }
				}
				if (best.length > 1) stride(foe, best, delay);
				if (foe.role !== 'blade') continue;
			}
			const victim = defenders.filter(function(hand) { return inReach(foe, hand.at); })
				.sort(function(a, b) { return distance(foe.at, a.at) - distance(foe.at, b.at); })[0];
			if (!victim) continue;
			const strike = delay + (advance ? .25 : .12);
			hurt(foe, victim, strike);
			attacked = true;
			if (alive(victim) && victim.guard && !counters.has(victim)) {
				counters.add(victim);
				hurt(victim, foe, strike + .08, true);
			}
		}
		if (attacked) cues.push('hit');
		for (const unit of crew) {
			unit.spent = false;
			unit.guard = false;
		}
		turn++;
	};

	let reach = active ? paths(active, 3) : new Map<number, number[]>();
	const focus = function(unit: Fighter) {
		active = unit;
		cursor = unit.at;
		reach = paths(unit, 3);
	};
	const cycle = function() {
		if (!active || outcome) return;
		const next = crew.find(function(h) { return ready(h) && h.index > (active?.index ?? -1); }) ?? crew.find(ready);
		if (next) {
			focus(next);
			cues.push('move');
		}
	};
	const secured = function() {
		if (kind === 'defense') return !raiders.some(alive);
		if (kind === 'wreck') return carrier && column(carrier.at) === 0;
		return targets.size === 0;
	};
	const finishAction = function(unit: Fighter) {
		unit.spent = true;
		const endOfRound = !secured() && !crew.some(ready);
		if (endOfRound) enemyTurn();
		// Preserve cursor navigation while the actors finish their moves.
		if (lastFrame !== undefined) {
			const lastBeat = effects.reduce((last, e) => Math.max(last, e.delay), 0);
			busyUntil = lastFrame + Math.max(endOfRound ? .35 : .2, lastBeat + .08);
		}
		if (!crew.some(alive)) outcome = 'lost';
		else if (secured()) outcome = 'won';
		if (outcome) reach.clear();
		else cycle();
	};

	const moveTo = function(hand: Fighter, path: number[]) {
		stride(hand, path, 0);
		const at = hand.at;
		if (hand.vitals.hp < 100 && kits.delete(at)) {
			const amount = Math.min(100 - hand.vitals.hp, 35);
			hand.vitals.hp += amount;
			effects.push({ kind: 'heal', unit: hand, end: at, amount, delay: .1 });
			cues.push('pay');
		}
		if (targets.delete(at)) {
			if (kind === 'wreck') carrier = hand;
			if (kind === 'wreck' && !sprung) {
				sprung = true;
				const flanker = [...map].findIndex(function(tile, i) {
					return tile !== '#' && column(i) === 2 && !occupant(i);
				});
				if (flanker >= 0) spawn(flanker, 'gunner');
			}
			effects.push({ kind: 'take', unit: hand, end: at, amount: 0, delay: .1 });
			cues.push('pay');
		}
	};
	const confirm = function() {
		if (!active || outcome || busy()) return;
		const other = occupant(cursor);
		const path = reach.get(cursor);
		if (!other && path) {
			cues.push('select');
			moveTo(active, path);
		} else if (other && other.role !== 'hand' && inReach(active, cursor)) {
			cues.push('shot');
			hurt(active, other, 0);
		} else if (other && other.role === 'hand' && ready(other)) {
			focus(other);
			cues.push('select');
			return;
		} else {
			cues.push('deny');
			return;
		}
		finishAction(active);
	};

	const objective = function() {
		switch (kind) {
			case 'planet': return `Collect both gold cases · ${2 - targets.size}/2`;
			case 'wreck': return carrier ? 'Bring the box to any gold exit' : 'Retrieve the black box';
			case 'boarding': return 'Capture the gold helm';
			case 'defense': return `Stop the boarders · ${raiders.filter(alive).length} left`;
		}
	};
	const hint = function() {
		if (!active || outcome) return outcome === 'won' ? 'Site secured' : 'Crew down';
		const other = occupant(cursor);
		if (other === active) return 'Move 3 on blue · Fire up to 4 at red';
		if (other?.role === 'hand') return other.spent ? 'Already acted this round' : 'Switch to this hand';
		if (other) {
			const title = other.role === 'blade' ? 'Knife' : other.role === 'warden' ? 'Warden' : 'Gunner';
			const attack = inReach(active, cursor) ? `Fire · ${aimDamage(active, cursor, map[cursor] === '=', false)} dmg` : 'Out of range';
			return `${title} · ${other.vitals.hp} HP · ${attack}`;
		}
		if (map[cursor] === '#') return 'Blocked · Rifles can shoot over it';
		if (!reach.has(cursor)) return 'Too far · Move up to 3 steps';
		if (targets.has(cursor)) return 'Move here to secure the target';
		if (kits.has(cursor)) return active.vitals.hp < 100 ? 'First aid · Restore 35 HP' : 'First aid · Already healthy';
		if (carrier && column(cursor) === 0) return carrier === active ? 'Return the black box' : 'Only the carrier can extract';
		const cover = map[cursor] === '=';
		const incoming = raiders.reduce(function(sum, foe) {
			return alive(foe) && inReach(foe, cursor) ? sum + aimDamage(foe, cursor, cover, false) : sum;
		}, 0);
		if (incoming) return (cover ? 'Cover' : 'Exposed') + ' · In range of ' + incoming + ' damage';
		if (cover) return 'Cover · Half damage except up close';
		return 'Move here · One order per hand';
	};

	return {
		move(dx: number, dy: number) {
			if (outcome) return;
			const x = column(cursor) + dx;
			const y = row(cursor) + dy;
			if (x < 0 || x >= 7 || y < 0 || y >= 5) return;
			cursor = y * 7 + x;
			cues.push('move');
		},
		tap(x: number, y: number) {
			const tile = tileAt(x, y);
			if (tile === undefined || outcome || busy()) return;
			cursor = tile;
			confirm();
		},
		confirm,
		actions() {
			return [
				{ label: 'Next hand', run: cycle },
				{ label: 'Guard', run() {
					if (!active || outcome || busy()) return;
					active.guard = true;
					cues.push('select');
					finishAction(active);
				} },
			];
		},
		info() {
			return { title: site.title, objective: objective(), hint: hint(), turn, active: active?.index ?? 0 };
		},
		draw(renderer: WebGLRenderer, time: number) {
			lastFrame = time;
			paint ??= makeBoard(kind, map, seed);
			paint.draw(renderer, time, {
				crew, raiders, targets, kits, carrier, effects, cursor, active, reach,
				inRange: function(at: number) { return !!active && inReach(active, at); },
			});
			effects.length = 0;
		},
		overlay(ctx: CanvasRenderingContext2D) { paint?.overlay(ctx); },
		dispose() {
			paint?.dispose();
			paint = undefined;
		},
		result() { return outcome; },
		sounds() { return cues.splice(0); },
	};
};
