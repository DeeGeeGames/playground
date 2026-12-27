import type { Battle, Unit, Shot, Melee, MeleeOption, Fist, Hex, Section, Order, Impact, Mode } from './combat-types';
import { frames, weapons } from './model';
import { heading, distance, neighbor, roll, same, sight, tileAt, trees, hex } from './combat-map';
import { crits, legsLost, mobile, moves, mp } from './combat-move';
import { event, fall, hit, location, log, type Arc } from './combat-damage';

const odds = [100,100,100,97,92,83,72,58,42,28,17,8,3];
export const chance = function (n: number) { return odds[Math.max(2, n)] ?? 0; };
const movement = {hold:0, walk:1, run:2, jump:3};
export const evasion = function (u: Unit) {
	const d = u.distance;
	return Number(u.mode === 'jump') + (d >= 25 ? 6 : d >= 18 ? 5 : d >= 10 ? 4 : d >= 7 ? 3 : d >= 5 ? 2 : d >= 3 ? 1 : 0);
};
export const arc = function (u: Unit, target: Hex, twist = 0): Arc {
	const dx = target.x - u.x + (target.y % 2 - u.y % 2) / 2;
	const dy = (target.y - u.y) * Math.sqrt(3) / 2;
	const angle = heading(Math.atan2(dy, dx) * 3 / Math.PI - u.facing - twist);
	if (angle <= 1.0001 || angle >= 4.9999) return 'front';
	if (angle > 2.5 && angle < 3.5) return 'rear';
	return angle < 3 ? 'right' : 'left';
};
const inArc = function (a: Arc, key: Section) {
	return a === 'front' || (a === 'right' && key === 'RA') || (a === 'left' && key === 'LA');
};
const targetMod = function (d: Unit, length: number) {
	return evasion(d) + (d.prone ? (length <= 1 ? -2 : 1) : 0) - (d.shutdown || d.unconscious ? 4 : 0);
};
const armPenalty = function (u: Unit, key: Section) {
	const p = u.parts[key];
	return p.crits.includes('Shoulder') ? 4 : p.crits.filter(c => c === 'Arm').length;
};
export const heatPenalty = function (h: number) { return h >= 24 ? 4 : h >= 17 ? 3 : h >= 13 ? 2 : h >= 8 ? 1 : 0; };
const signed = function (n: number) { return n < 0 ? String(n) : '+' + n; };

export const shots = function (b: Battle, u: Unit, d: Unit, twist = 0, secondary = false, aimed?: Section): Shot[] {
	const length = distance(u, d);
	const aim = arc(u, d, twist);
	const line = sight(b, u, d);
	const sensors = crits(u, 'Sensors');
	const sighted = line.blocked && b.units.some(ally =>
		ally.id !== u.id && ally.side === u.side && mobile(ally) && !sight(b, ally, d).blocked);
	const move = movement[u.mode] + (u.prone ? 2 : 0);
	const target = targetMod(d, length);
	const support = !u.parts.LA.structure ? 'RA' : 'LA';
	return u.mounts.map((mount, index) => {
		const {weapon, section} = mount;
		const w = weapons[weapon];
		const range = (length > w.range[1] ? 4 : length > w.range[0] ? 2 : 0) + Math.max(0, w.min + 1 - length);
		const indirect = sighted && w.rack > 0 && w.min > 0;
		const terrain = indirect ? trees(tileAt(b, d)) + 2 : line.modifier;
		const damage = 2 * sensors + armPenalty(u, section);
		const heat = heatPenalty(u.heat);
		const split = secondary ? (aim === 'front' ? 1 : 2) : 0;
		const aimAt = (d.shutdown || d.unconscious) && !w.rack ? aimed : undefined;
		// A head shot replaces the immobile target bonus (−4) with a +3 penalty.
		const head = aimAt === 'HD' ? 7 : 0;
		const needed = u.gunnery + move + target + terrain + range + damage + heat + split + head;
		let reason = '';
		if (d.dead || d.side === u.side || !mobile(u)) reason = 'No target';
		else if (mount.broken) reason = 'Broken';
		else if (mount.fired) reason = 'Fired';
		else if (w.ammo && !mount.ammo) reason = 'Empty';
		else if (sensors > 1) reason = 'Blind';
		else if (u.prone && (!u.parts[support].structure || section === support || twist)) reason = 'Prone';
		else if (!inArc(aim, section) || Math.abs(twist) > 1) reason = 'Arc';
		else if (length > w.range[2]) reason = 'Range';
		else if (line.blocked && !indirect) reason = 'Blocked';
		else if (needed > 12) reason = '13+';
		const detail = [
			'Gunnery ' + u.gunnery, 'Move ' + signed(move), 'Target ' + signed(target + head), aimAt && 'Aim ' + aimAt,
			(indirect ? 'Indirect ' : 'Terrain ') + signed(terrain), 'Range ' + signed(range),
			split && 'Split ' + signed(split), damage && 'Damage ' + signed(damage), heat && 'Heat ' + signed(heat),
		].filter(Boolean).join(' · ');
		return {index, weapon, section, aimed:aimAt, needed, chance: reason ? 0 : chance(needed), reason, detail};
	});
};

const cluster: Record<number, number[]> = {
	5: [1,2,2,3,3,3,3,4,4,5,5],
	6: [2,2,3,3,4,4,4,5,5,6,6],
	15: [5,5,6,9,9,9,9,12,12,15,15],
};
const resolveShot = function (b: Battle, u: Unit, d: Unit, shot: Shot) {
	const {weapon, needed} = shot;
	const w = weapons[weapon];
	const n = roll(b);
	const angle = arc(d, u);
	const cover = sight(b, u, d).cover;
	const count = n < needed ? 0 : w.rack ? (cluster[w.rack]?.[roll(b) - 2] ?? 1) : 1;
	const group = w.rack && w.damage === 1 ? 5 : w.damage;
	const hits = [];
	let damage = 0;
	for (let points = count * w.damage; points > 0; points -= group) {
		const precision = shot.aimed ? roll(b) : 0;
		const {key, bypass} = shot.aimed && precision >= 6 && precision <= 8
			? {key:shot.aimed, bypass:false} : location(b, angle);
		if (cover && (key === 'LL' || key === 'RL')) continue;
		const amount = Math.min(points, group);
		hits.push({key, bypass, amount});
		damage += amount;
	}
	const result = count === 0 ? 'Miss' : !damage ? 'Cover' :
		`${damage} · ${angle === 'rear' ? 'Rear ' : ''}${hits.map(h => h.key).join('/')}`;
	const report = `${n}/${needed}+ · ${result}`;
	event(b, 'shot', u, d, `${u.pilot} → ${d.pilot} · ${w.name} · ${report}`,
		{weapon, report, mount: shot.index, twist: u.twist, hit: damage > 0, damage});
	for (const h of hits) hit(b, d, u, h.key, h.amount, angle === 'rear', h.bypass);
};

const arms: Fist['arm'][] = ['LA', 'RA'];
const elevation = function (b: Battle, u: Unit) { return tileAt(b, u)?.height ?? 0; };

const grip = function (u: Unit) {
	return !u.prone && arms.every(key => u.parts[key].structure
		&& !u.parts[key].crits.some(name => name === 'Hand' || name === 'Shoulder'));
};

export const availableClub = function (b: Battle, u: Unit) {
	if (u.club || b.phase !== 'fire' || !grip(u)) return;
	const tile = tileAt(b, u);
	if (tile?.limb) return 'limb';
	if (trees(tile)) return 'tree';
	return;
};

export const meleeOptions = function (b: Battle, u: Unit, d: Unit): MeleeOption[] {
	if (!mobile(u) || u.prone || u.gathered || d.dead || d.side === u.side || distance(u, d) !== 1) return [];
	const diff = elevation(b, u) - elevation(b, d);
	if (Math.abs(diff) > 1 || (d.prone && (diff > 0 || elevation(b, d) < 0))) return [];
	const base = u.piloting + movement[u.mode] + targetMod(d, 1) + trees(tileAt(b, d));
	const out: MeleeOption[] = [];
	const add = function (kind: Melee['kind'], damage: number, needed: number) {
		if (needed <= 12) out.push({kind, damage, needed, chance: chance(needed)});
	};
	const tons = frames[u.frame].tons;
	if (!legsLost(u) && !crits(u, 'Hip') && diff >= 0 && arc(u, d) === 'front') {
		// Both legs carry the weight of a kick. Feet affect accuracy alone.
		const leg = crits(u, 'Leg');
		const damage = Math.floor(tons / 5 / (2 ** leg));
		add('kick', damage, base - 2 + 2 * leg + crits(u, 'Foot'));
	}
	const free = arms.filter(key => u.parts[key].structure && !u.mounts.some(m => m.section === key && m.fired));
	if (u.club && grip(u) && free.length === 2 && arc(u, d, u.twist) === 'front') {
		add('club', Math.floor(tons / 5), base - 1 + 2 * crits(u, 'Arm'));
	}
	if (diff <= 0 && (!d.prone || diff < 0)) {
		const angle = arc(u, d, u.twist);
		const fists: Fist[] = [];
		for (const arm of free) {
			const parts = u.parts[arm].crits;
			if (!inArc(angle, arm) || parts.includes('Shoulder')) continue;
			const injuries = armPenalty(u, arm);
			const needed = base + injuries * 2 + Number(parts.includes('Hand'));
			const damage = Math.max(1, Math.floor(Math.ceil(tons / 10) / (2 ** injuries)));
			if (needed <= 12) fists.push({arm, damage, needed, chance: chance(needed)});
		}
		if (fists.length) {
			const damage = fists.reduce((n, f) => n + f.damage, 0);
			const needed = Math.min(...fists.map(f => f.needed));
			out.push({kind:'punch', damage, needed, chance:chance(needed), fists});
		}
		if (free.length === 2 && !diff && same(neighbor(u, u.facing), d)
			&& !b.impacts.some(p => p.impact.target === d.id || p.source === d.id)
			&& !b.orders.some(o => o.target === d.id && o.melee?.kind === 'push')) {
			add('push', 0, base - 1 + 2 * crits(u, 'Shoulder'));
		}
	}
	return out;
};

const displace = function (b: Battle, u: Unit, d: Unit, modifier = 0) {
	d.checks.push(modifier);
	const next = neighbor(d, u.facing);
	const tile = tileAt(b, next);
	if (!tile || tile.terrain === 'rock' || tile.height > elevation(b, d) + 2 || b.units.some(t => !t.dead && same(next, t))) return;
	const drop = elevation(b, d) - tile.height;
	event(b, 'move', d, d, `${d.pilot} displaced`, {path:[hex(d),next],mode:'walk',pushed:true});
	Object.assign(d, next);
	if (drop >= 2) fall(b, d, 0, drop);
};

export const resolveOrders = function (b: Battle, orders: Order[]) {
	const pushes = [];
	for (const order of orders) {
		const u = b.units.find(t => t.id === order.source);
		const d = b.units.find(t => t.id === order.target);
		if (!u || !d) continue;
		for (const shot of order.shots) resolveShot(b, u, d, shot);
		const attack = order.melee;
		if (!attack) continue;
		const {kind, needed} = attack;
		const diff = elevation(b, u) - elevation(b, d);
		const n = roll(b);
		const success = n >= needed;
		const angle = arc(d, u);
		const table = d.prone || kind === 'club' ? 'normal' : kind === 'kick' ? (diff ? 'punch' : 'kick') : (diff ? 'kick' : 'punch');
		const {key} = location(b, angle, table);
		const damage = success ? attack.damage : 0;
		const result = !success ? 'Miss' : kind === 'push' ? 'Hit' : damage + ' ' + key;
		const label = order.arm ? order.arm + ' punch' : kind;
		event(b, 'strike', u, d, `${u.pilot} → ${d.pilot} · ${label} · ${n}/${needed}+ · ${result}`, {damage, hit: success});
		if (kind === 'club' && success && u.club === 'tree') u.club = null;
		if (kind === 'kick') (success ? d : u).checks.push(0);
		if (success && kind === 'push') pushes.push({u,d});
		else if (damage) hit(b, d, u, key, damage, angle === 'rear');
	}
	for (const {u,d} of pushes) {
		if (d.dead) continue;
		if (pushes.some(p => p.u === d && p.d === u)) {
			d.checks.push(0);
			continue;
		}
		const origin = hex(d);
		displace(b, u, d);
		if (u.dead || same(origin,d) || b.units.some(t => !t.dead && same(origin,t))) continue;
		event(b, 'move', u, u, `${u.pilot} advanced`, {path:[hex(u),origin],mode:'walk'});
		Object.assign(u, origin);
	}
};

export const submitOrder = function (b: Battle, u: Unit, d: Unit, volley: Shot[], melee: MeleeOption | null) {
	for (const shot of volley) {
		const m = u.mounts[shot.index];
		if (!m) continue;
		m.fired = true;
		if (m.ammo) m.ammo--;
		u.heatGain += weapons[m.weapon].heat;
	}
	const attacks = melee?.kind ?? volley.map(s => weapons[s.weapon].name + (s.aimed ? ' → ' + s.aimed : '')).join(', ');
	log(b, `${u.pilot} locks ${d.pilot} · ${attacks}`);
	// Both arms roll independently using their condition at declaration,
	// even if the pilot loses one before the blows resolve.
	if (melee?.fists || melee?.kind === 'push') u.club = null;
	if (melee?.fists) {
		for (const {arm, damage, needed, chance} of melee.fists) {
			b.orders.push({source:u.id, target:d.id, shots:[], arm, melee:{kind:'punch', damage, needed, chance}});
		}
	} else b.orders.push({source:u.id, target:d.id, shots:volley, melee});
};

// The attacker waits in the adjacent hex until simultaneous physical resolution.
// Reserve that staging space, and keep the victim's destination occupied meanwhile.
export const impacts = function (b: Battle, u: Unit, mode: Mode): Impact[] {
	if (b.phase !== 'move' || mode === 'hold' || u.prone || !mobile(u)) return [];
	const jump = mode === 'jump';
	const budget = mp(u, mode, b);
	if (!budget) return [];
	const eligible = b.units.filter(d => !d.dead && d.side !== u.side && !b.queue.includes(d.id)
		&& !b.impacts.some(p => p.source === d.id || p.impact.target === d.id));
	if (!eligible.length) return [];
	const available = moves(b, u, mode);
	const result: Impact[] = [];
	for (const d of eligible) {
		const step = tileAt(b, d);
		if (!step || (!jump && d.prone)) continue;
		const needed = u.piloting + movement[mode] + targetMod(d, 1) + (jump ? 0 : trees(step)) + u.piloting - d.piloting;
		if (needed > 12) continue;
		const tons = frames[u.frame].tons;
		for (const m of available) {
			if (!same(neighbor(m, m.facing), d) || same(u, m)) continue;
			const delta = Math.abs((tileAt(b, m)?.height ?? 0) - step.height);
			const cost = m.cost + 1 + (jump ? 0 : delta + trees(step) + Number(step.terrain === 'rough'));
			if (cost > budget || (!jump && (delta > 1 || step.terrain === 'water'))) continue;
			if (jump && (distance(u, d) !== cost || step.height + 2 > elevation(b, u) + budget)) continue;
			if (!jump && ('reverse' in m && m.reverse)) continue;
			const attack = {...m, ...hex(d), target:d.id, cost, path:[...m.path, hex(d)], needed, chance:chance(needed),
				heat: jump ? Math.max(3, cost) : m.heat, damage: jump ? Math.ceil(tons * 0.3) : Math.ceil(tons * m.distance / 10),
				self: jump ? Math.ceil(tons / 5) : Math.ceil(frames[d.frame].tons / 10)};
			result.push(attack);
		}
	}
	return result.sort((a,c) => c.damage - a.damage || a.cost - c.cost);
};

const crash = function (b: Battle, source: Unit, target: Unit, damage: number, table: 'punch' | 'normal' | 'kick') {
	const angle = target === source ? 'front' : arc(target, source);
	for (let n = damage; n > 0; n -= 5) {
		const {key, bypass} = location(b, angle, table);
		hit(b, target, source, key, Math.min(n, 5), angle === 'rear', bypass);
	}
};

export const resolveImpacts = function (b: Battle) {
	for (const {source, impact} of b.impacts) {
		const u = b.units.find(t => t.id === source);
		const d = b.units.find(t => t.id === impact.target);
		if (!u || !d || !mobile(u) || u.prone || !same(d, impact)) continue;
		const jump = impact.mode === 'jump';
		if (!jump && d.prone && !d.dead) continue;
		const n = roll(b);
		const success = n >= impact.needed && !d.dead;
		event(b, 'strike', u, d, `${u.pilot} → ${d.pilot} · ${jump ? 'Drop' : 'Charge'} · ${n}/${impact.needed}+ · ${success ? impact.damage : 'Miss'}`,
			{hit: success, damage: success ? impact.damage : 0});
		if (success) {
			crash(b, u, d, impact.damage, jump ? 'punch' : 'normal');
			crash(b, u, u, impact.self, jump ? 'kick' : 'normal');
			u.checks.push(jump ? 4 : 2);
			if (!d.dead) displace(b, u, d, 2);
		} else if (jump && !d.dead) fall(b, u, 0, 2);
		if (!u.dead && (d.dead || !same(impact, d)) && !b.units.some(t => !t.dead && same(impact, t))) {
			event(b, 'move', u, u, `${u.pilot} advanced`, {path:[hex(u),hex(impact)]});
			Object.assign(u, hex(impact));
		}
	}
	b.impacts = [];
};
