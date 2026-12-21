import { clamp, distance, tell, type Point, type Site, type World } from './model';
import { portFaction } from './livelihood';

export const factions = ['Freeholds', 'Company', 'Runners'] as const;
export type Story = {
	seed: number;
	danger: number;
	cycle: number;
	reputation: [number, number, number];
	known: number[];
	receipts: number[];
	choice: 0 | 1 | 2;
	paid: number;
	training: number;
	rescues: number;
	lost: number;
	warrant: number;
	issued: number;
	archive: string[];
};
export const freshStory = function (seed: number, danger: number): Story {
	return {
		seed,
		danger,
		cycle: 0,
		reputation: [0, 0, 0],
		known: [0, 1, 2, 3, 4],
		receipts: [],
		choice: 0,
		paid: 0,
		training: 0,
		rescues: 0,
		lost: 0,
		warrant: 0,
		issued: 0,
		archive: [],
	};
};
export const readStory = function (v: unknown): Story | undefined {
	if (!v || typeof v !== 'object' || Array.isArray(v)) return;
	const integer = function (n: unknown, max = 1e9, min = 0): n is number {
		return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
	};
	const valid = function (a: unknown, max: number, min = 0): a is number[] {
		return Array.isArray(a) && a.every(n => integer(n, max, min));
	};
	const get = function (k: string): unknown {
		return Object.getOwnPropertyDescriptor(v, k)?.value;
	};
	const seed = get('seed'),
		danger = get('danger'),
		cycle = get('cycle'),
		reputation = get('reputation'),
		known = get('known'),
		receipts = get('receipts'),
		choice = get('choice'),
		paid = get('paid'),
		training = get('training'),
		rescues = get('rescues'),
		lost = get('lost'),
		warrant = get('warrant'),
		issued = get('issued'),
		archive = get('archive');
	if (
		!integer(seed) ||
		!integer(danger, 2) ||
		!integer(cycle) ||
		!valid(reputation, 100, -100) ||
		!valid(known, 1e9) ||
		!valid(receipts, 4) ||
		new Set(receipts).size !== receipts.length ||
		(choice !== 0 && choice !== 1 && choice !== 2) ||
		!integer(paid, 3000) ||
		!integer(training, 255) ||
		!integer(rescues) ||
		!integer(lost) ||
		!integer(warrant) ||
		typeof issued !== 'number' ||
		!Number.isFinite(issued) ||
		!Array.isArray(archive) ||
		archive.length > 12 ||
		!archive.every(s => typeof s === 'string' && s.length <= 240)
	)
		return;
	const [a, b, c] = reputation;
	if (a === undefined || b === undefined || c === undefined) return;
	return {
		seed,
		danger,
		cycle,
		reputation: [a, b, c],
		known,
		receipts,
		choice,
		paid,
		training,
		rescues,
		lost,
		warrant,
		issued,
		archive,
	};
};
export const belt = function (seed: number, sites: Site[]) {
	const rocks: (Point & { radius: number })[] = [];
	let n = seed + 4881;
	const random = function () {
		n = (Math.imul(1664525, n) + 1013904223) >>> 0;
		return n / 4294967296;
	};
	for (const [x, y, z] of [
		[-1800, 40, -3180],
		[2630, 160, -2810],
		[-6100, 120, -5400],
		[4630, -50, 2400],
		[-4020, 190, 2690],
		[1110, 60, -1450],
		[-7600, -50, -7420],
		[5400, 20, 5790],
		[-6900, -100, 1230],
	] as const) {
		for (let i = 0; i < 9; i++) {
			const rock = {
				x: x + random() * 2100 - 1050,
				y: clamp(y + random() * 760 - 380, -340, 340),
				z: z + random() * 2100 - 1050,
				radius: 55 + random() * 111,
			};
			if (
				Math.hypot(rock.x, rock.z) < 1220 ||
				sites.some(s => distance(rock, s) < 630) ||
				rocks.some(s => distance(s, rock) < 365)
			)
				continue;
			rocks.push(rock);
		}
	}
	return rocks;
};
export const log = function (w: World, text: string) {
	w.story.archive = [text, ...w.story.archive].slice(0, 12);
};
export const standing = function (w: World, i: 0 | 1 | 2, delta: number) {
	w.story.reputation[i] = clamp(w.story.reputation[i] + delta, -100, 100);
};
export const reveal = function (w: World, id: number) {
	if (!w.story.known.includes(id)) w.story.known.push(id);
};
const claims = function (w: World) {
	return w.captain.visits.filter(id => w.sites[id]?.kind === 'planet').length;
};
const tapes = function (w: World) {
	return w.captain.visits.filter(id => w.sites[id]?.kind === 'wreck').length;
};
export const evidence = function (w: World) {
	return !!claims(w) && !!tapes(w);
};
export const cleared = function (w: World) {
	return w.story.choice === 1
		? w.story.receipts.length >= 3 && claims(w) >= 2
		: w.story.choice === 2 && tapes(w) >= 2 && w.captain.defeated.includes(106);
};
export const due = function (w: World) {
	return Math.max(0, (w.story.choice === 2 ? 1750 : 2500) - w.story.paid);
};
export const ready = function (w: World) {
	return cleared(w) && w.captain.defeated.includes(110) && !due(w) && !w.captain.life.arrears;
};
export const chapter = function (w: World) {
	if (w.captain.freed) return 'Afterword · Open range';
	if (!evidence(w)) return 'I · Dead letters';
	if (!w.story.choice) return 'II · A price on the truth';
	if (!cleared(w)) return w.story.choice === 1 ? 'III · The water pact' : 'III · Blood money';
	return 'IV · Last payment';
};
export const objective = function (w: World) {
	const a = w.story;
	if (w.captain.freed)
		return a.warrant
			? 'Black star · ' + (w.ships.find(s => s.id === a.warrant)?.name ?? 'Hunt')
			: 'Free captain · ' + a.cycle + (a.cycle === 1 ? ' warrant' : ' warrants') + ' · Open radio';
	if (!evidence(w))
		return !claims(w) ? 'Land on a planet · Bring back the claim' : 'Salvage a wreck · Find the missing mail';
	if (!a.choice) return 'Two offers · Open the radio';
	if (!cleared(w)) {
		if (a.choice === 1)
			return claims(w) < 2 ? 'Survey a second planet' : 'Deliver freight to towns · ' + a.receipts.length + '/3';
		return tapes(w) < 2 ? 'Recover a second wreck tape' : 'Hunt Red Ledger';
	}
	if (!w.captain.defeated.includes(110)) return 'Bring down Foreclosure';
	if (w.captain.life.arrears) return 'Settle payroll at a port';
	return due(w) ? 'Radio · Clear the $' + due(w) + ' lien' : 'Title ready · Resume flight';
};
export const lead = function (w: World) {
	const c = w.captain;
	if (c.freed) return w.story.warrant || undefined;
	if (!claims(w)) return 5;
	if (!tapes(w)) return 8;
	if (!w.story.choice) return;
	if (!cleared(w)) {
		if (w.story.choice === 1) return claims(w) < 2 ? (c.visits.includes(6) ? 7 : 6) : undefined;
		return tapes(w) < 2 ? (c.visits.includes(10) ? 9 : 10) : 106;
	}
	if (!c.defeated.includes(110)) return 110;
	return undefined;
};
export const dispatch = function (w: World) {
	if (w.captain.freed)
		return w.story.choice === 2
			? 'Company trains run through empty towns. Your cabin still smells of wet ink.'
			: 'Every pump on the line whistles your call sign at sunrise. The water belongs to the towns.';
	if (!claims(w))
		return 'June · The company holds our ship’s note. Find a land claim on Red Bluff. It might be our ticket out.';
	if (!tapes(w)) return 'Abel · They sold the same well twice. Pull the original deed off the Mayflower. Or any mail wreck.';
	if (!w.story.choice)
		return 'June · The wells were stolen. Broadcast the proof to the towns or take hush money from the Company.';
	if (!cleared(w))
		return w.story.choice === 1
			? 'Abel · Two claims make a case. Carry copies in freight to three different ports after signing.'
			: 'June · Pull another wreck tape. Then silence Red Ledger before he tells the whole belt what we did.';
	if (!w.captain.defeated.includes(110))
		return 'June · Foreclosure has our title in her vault. Take the ship or crack her hull. Watch the pods.';
	if (ready(w)) return 'June · The title and release codes match. Take the helm, Captain. She’s ours.';
	return 'Abel · We have the release codes. Settle the ship’s note and pay any wages due. We can go anywhere.';
};
export const sign = function (w: World, choice: 1 | 2) {
	if (!evidence(w) || w.story.choice) return;
	w.story.choice = choice;
	standing(w, 0, choice === 1 ? 35 : -30);
	standing(w, 1, choice === 2 ? 40 : -30);
	standing(w, 2, choice === 1 ? 15 : -10);
	if (choice === 2) w.captain.cash += 450;
	else w.captain.life.supplies = Math.min(24, w.captain.life.supplies + 6);
	log(
		w,
		choice === 1
			? 'We put the deeds on open radio. The water pact starts here.'
			: 'We sold the originals. Our lien fell to $1,750. June shut off the radio.',
	);
	for (const hand of w.captain.crew) hand.loyalty = clamp(hand.loyalty + (choice === 1 ? 8 : -8), 0, 100);
};
export const record = function (w: World, id: number, paid: boolean) {
	const a = w.story;
	if (id < 5 && paid) {
		standing(w, portFaction(id), 6);
		if (a.choice === 1 && !a.receipts.includes(id)) a.receipts.push(id);
	} else if (id >= 100) {
		standing(w, 2, 3);
		standing(w, 0, 2);
		a.known = a.known.filter(n => n !== id);
		if (id === a.warrant) {
			const fast = w.time - a.issued < 120;
			w.captain.cash += fast ? 1300 : 650;
			a.cycle++;
			a.warrant = 0;
			log(
				w,
				'Black star ' + a.cycle + ' · ' + (fast ? 'Beat the two-minute clock. $1,300 paid.' : 'Claim filed. $650 paid.'),
			);
		}
	} else {
		standing(w, 2, 4);
		reveal(w, id);
	}
	if (id === 110) log(w, 'The title survived. We have the release codes.');
	else if (id >= 5 && id <= 10) log(w, (w.sites[id]?.name ?? 'Survey') + ' · ' + dispatch(w));
};
export const scan = function (w: World) {
	for (const s of [...w.sites, ...w.ships]) {
		if (('faction' in s && s.faction !== 'raider') || w.story.known.includes(s.id)) continue;
		const cache = 'kind' in s && s.kind === 'cache';
		if (distance(s, w.player) > (cache ? 880 : 2200)) continue;
		reveal(w, s.id);
		if (!cache && 'kind' in s) {
			log(w, s.name + ' · ' + s.story);
			if (w.time > w.until) tell(w, 'New signal · ' + s.name + ' · Chart updated');
		}
	}
};

// A long-range sweep works in free flight. The signed manifest is untouched.
export const sweep = function (w: World) {
	w.pulse = 6;
	w.story.training |= 32;
	const found = w.sites
		.filter(s => !s.taken && distance(s, w.player) < 5400 && !w.story.known.includes(s.id))
		.sort((a, b) => distance(w.player, a) - distance(w.player, b));
	for (const s of found) reveal(w, s.id);
	for (const s of w.ships) if (s.faction === 'raider' && distance(s, w.player) < 4200) reveal(w, s.id);
	const target = found.find(s => s.kind !== 'cache') ?? found[0];
	if (!target) {
		tell(w, 'Sweep clear · Chart up to date', 2);
		return;
	}
	const text = 'Sweep · ' + found.length + ' new · ' + target.name;
	if (!w.pilot) w.nav = target.id;
	tell(w, text + ' · ' + (w.pilot ? 'Chart updated' : 'Beacon marked'), 4);
	log(w, target.name + ' · ' + target.story);
};
