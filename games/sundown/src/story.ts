import { bellfoundry, hasClaim, isSector, marketPorts, nightjar, tallOrder, type Sector } from './sectors';
import { clamp, distance, tell, type Point, type Site, type World } from './model';
import { portFaction } from './livelihood';

export const factions = ['Freeholds', 'Company', 'Runners'] as const;
export type Story = {
	sector: Sector;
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
		sector: 'Rim',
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
	const sector = 'sector' in v ? get('sector') : 'Rim';
	if (!isSector(sector)) return;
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
		!valid(receipts, 29) ||
		receipts.some(id => !marketPorts.includes(id)) ||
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
		sector,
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
export const belt = function (seed: number, sites: Site[], sector: Sector = 'Rim') {
	const rocks: (Point & { radius: number })[] = [];
	let n = seed + (sector === 'Rim' ? 4881 : sector === 'Frostline' ? 1723 : 7921);
	const random = function () {
		n = (Math.imul(1664525, n) + 1013904223) >>> 0;
		return n / 4294967296;
	};
	const clusters = [
		[-1800, 40, -3180],
		[2630, 160, -2810],
		[-6100, 120, -5400],
		[4630, -50, 2400],
		[-4020, 190, 2690],
		[1110, 60, -1450],
		[-7600, -50, -7420],
		[5400, 20, 5790],
		[-6900, -100, 1230],
	] as const;
	for (const [cx, y, cz] of clusters) {
		const x = sector === 'Frostline' ? cz * 0.85 : sector === 'Cinder Crown' ? -cx : cx;
		const z = sector === 'Frostline' ? cx * 0.85 : cz;
		for (let i = 0; i < (sector === 'Frostline' ? 15 : sector === 'Cinder Crown' ? 5 : 9); i++) {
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
export const destination = function (w: World) {
	return w.story.choice === 1 ? bellfoundry : tallOrder;
};
export const trainHome = function (w: World) {
	return !!w.story.choice && w.captain.visits.includes(destination(w));
};
// A broadcast or a stolen master roll does the work of the original
// freight / bounty route. Captains already working those routes keep all credit.
export const cleared = function (w: World) {
	if (trainHome(w)) return true;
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
	if (!hasClaim(w)) return 'I · The last water train';
	if (!w.captain.visits.includes(nightjar) && !cleared(w)) return 'II · A voice under ice';
	if (!w.story.choice) return 'III · A price on the truth';
	if (!cleared(w)) return w.story.choice === 1 ? 'IV · The water pact' : 'IV · Blood money';
	return 'V · Last payment';
};
export const lead = function (w: World) {
	const c = w.captain;
	if (c.freed) return w.story.warrant || undefined;
	if (!hasClaim(w)) return 5;
	if (!cleared(w)) {
		if (!c.visits.includes(nightjar)) return nightjar;
		if (!w.story.choice) return;
		return destination(w);
	}
	if (!c.defeated.includes(110)) return 110;
	return undefined;
};
export const objective = function (w: World) {
	const a = w.story;
	if (w.captain.freed)
		return a.warrant
			? 'Black star · ' + ([...w.ships, ...w.parked].find(s => s.id === a.warrant)?.name ?? 'Hunt')
			: 'Free captain · ' + a.cycle + (a.cycle === 1 ? ' warrant' : ' warrants') + ' · Open radio';
	switch (lead(w)) {
		case 5: return 'Survey Red Bluff → Frostline';
		case nightjar: return a.sector === 'Frostline' ? 'Salvage Nightjar → Cinder Crown' : 'Radio · Jump to Frostline';
		case bellfoundry: return a.sector === 'Cinder Crown' ? 'Broadcast at Bellfoundry' : 'Radio · Jump to Cinder Crown';
		case tallOrder: return a.sector === 'Cinder Crown' ? 'Steal the Tall Order rolls' : 'Radio · Jump to Cinder Crown';
		case 110: return a.sector === 'Rim' ? 'Bring down Foreclosure' : 'Radio · Hunt Foreclosure on the Rim';
	}
	if (!a.choice) return 'Radio · Choose who gets the water';
	if (w.captain.life.arrears) return 'Settle payroll at a port';
	return due(w) ? 'Radio · Clear the $' + due(w) + ' lien' : 'Title ready · Resume flight';
};

export const ending = function (w: World) {
	if (trainHome(w))
		return w.story.choice === 1
			? 'The train stops at every town. At the last one, June takes her mother off the engine and walks her home in the rain.'
			: 'The Company fills its furnaces. June’s mother sends one last telegram. “Delivered in full. Tell my girl I kept a barrel for her.”';
	return w.story.choice === 2
		? 'Company trains run through empty towns. Your cabin still smells of wet ink.'
		: 'Every pump on the line whistles your call sign at sunrise. The water belongs to the towns.';
};
// A successful expedition interrupts flight only when it changes the story.
export const beat = function (w: World) {
	const c = w.captain;
	if (c.freed) return 'afterword';
	if (!hasClaim(w)) return 'whistle';
	if (!cleared(w)) {
		if (!c.visits.includes(nightjar)) {
			if (w.story.choice === 1) return 'pledged';
			if (w.story.choice === 2) return 'sold';
			return evidence(w) ? 'proof' : 'key';
		}
		if (!w.story.choice) return 'mother';
		return w.story.choice === 1 ? 'relay' : 'heist';
	}
	if (c.defeated.includes(110)) return ready(w) ? 'deed' : 'note';
	if (!trainHome(w)) return w.story.choice === 1 ? 'freight' : 'ledger';
	return w.story.choice === 1 ? 'rain' : 'smelters';
};
const messages = {
	whistle: 'June · That’s Ma’s whistle. Seven years since her water train vanished. The Company holds our ship’s note. If Ma can prove they stole that water, we’ve got leverage.',
	pledged: 'June · The towns have our word. Ma’s out there somewhere. The Nightjar has the only route through the ice to Cinder Crown.',
	sold: 'Abel · The Company wired the money. June shut off the receiver. We still need the Nightjar’s route to reach the auction car in Cinder Crown.',
	proof: 'June · The wreck tape proves the Company stole our water. We can pledge it to the towns or sell it now. I want to hear Ma’s side first. Plot the Nightjar.',
	key: 'Abel · There’s a rail key pressed into the wax seal. Frostline’s open. The Nightjar froze solid up there, but her telegraph’s still tapping out that whistle.',
	mother: 'June · Ma’s alive. She’s been running water to the Company smelters under guard. The towns own every drop. We can bring her home or sell the proof and cut our debt.',
	relay: 'June · Ma’s got the engine turned around. Hold the Bellfoundry transmitter until all three towns hear the deeds. They’ll throw the switches for her.',
	heist: 'Abel · Tall Order carries both copies of the auction roll. Steal them and even Red Ledger can’t prove whose water it was. The train runs to the furnaces.',
	freight: 'June · Every town we supplied put its seal on the claim. Foreclosure still has our title. Capture her or crack the hull. Watch for boarding pods.',
	ledger: 'Abel · With Red Ledger gone and our tapes in Company hands, they’ve paid us off. Foreclosure still has our title. Capture her or crack the hull.',
	rain: 'June · Three bells. Three switches. She’s coming home. Foreclosure has our ship’s title locked in her vault. Let’s take it back.',
	smelters: 'June · The smelters got the water. Ma wouldn’t answer me. Foreclosure still has our title. Reckon they never meant to let us go.',
	deed: 'June · The title and release codes match. Take the helm, Captain. She’s ours.',
	note: 'Abel · We have the release codes. Settle the ship’s note and pay any wages due. We can go anywhere.',
};
export const dispatch = function (w: World) {
	const key = beat(w);
	return key === 'afterword' ? ending(w) : messages[key];
};
// Finishing the original freight / hunt route should never strand the
// convoy story. Keep a second beacon even after the ship is paid off.
export const trainLead = function (w: World) {
	if (!w.story.choice || !cleared(w) || trainHome(w)) return;
	return w.captain.visits.includes(nightjar) ? destination(w) : nightjar;
};
export const alternative = function (w: World) {
	const train = trainLead(w);
	if (train !== undefined) return train === nightjar
		? 'The train is still missing. The Nightjar in Frostline has the bearings for Cinder Crown.'
		: 'Finish the train’s run at ' + w.sites[train]?.name + ' in Cinder Crown.';
	if (cleared(w) || !w.story.choice || w.captain.freed) return '';
	return w.story.choice === 1
		? 'Or survey two planets and deliver freight to three different ports. Claims ' + Math.min(2, claims(w)) + '/2 · Ports ' + Math.min(3, w.story.receipts.length) + '/3.'
		: 'Or salvage two wrecks and hunt Red Ledger on the Rim. Tapes ' + Math.min(2, tapes(w)) + '/2 · ' + (w.captain.defeated.includes(106) ? 'Hunt complete.' : 'Hunt open.');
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
			? 'We pledged the deeds to the towns. The water pact starts here.'
			: 'We sold the originals. Our lien fell to $1,750. June shut off the radio.',
	);
	for (const hand of w.captain.crew) hand.loyalty = clamp(hand.loyalty + (choice === 1 ? 8 : -8), 0, 100);
};
export const record = function (w: World, id: number, paid: boolean) {
	const a = w.story;
	if (w.sites[id]?.kind === 'port' && paid) {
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
	else if (w.sites[id]?.kind === 'planet' || w.sites[id]?.kind === 'wreck') log(w, (w.sites[id]?.name ?? 'Survey') + ' · ' + dispatch(w));
};
export const scan = function (w: World) {
	for (const s of [...w.localSites, ...w.ships]) {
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
	const found = w.localSites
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
