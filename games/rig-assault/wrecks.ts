import { castShape3D } from 'ecspresso/plugins/physics/collision3D';
import { isRig, specs } from './armory';
import type { Battle, Kind, Position, Unit, Weapon, Wreck, WreckPart } from './types';

export const canCrush = function (kind: Kind) {
	return kind === 'vanguard' || kind === 'bastion';
};

// Approximate the solid masses of the settled pose. Leave barrels, rotors
// and other thin projections out of both movement and ballistic collision.
export const leaveWreck = function (unit: Unit) {
	const { kind, terrain, hull } = unit;
	if (kind === 'soldier' || kind === 'turret') return;
	const scale = isRig(kind) ? specs[kind].height / 12 : 1;
	const part = function (back: number, radius: number, height: number, right = 0): WreckPart {
		const x = unit.x + scale * (right * Math.cos(hull) - back * Math.sin(hull));
		const z = unit.z + scale * (back * Math.cos(hull) + right * Math.sin(hull));
		return { x, z, r: radius * scale, top: terrain.ground(x, z) + height * scale };
	};
	const parts = kind === 'tank'
		? [part(0, 2.4, 2.65), part(-1.9, 2.42, 1.32), part(1.9, 2.42, 1.32)]
		: kind === 'heli'
			? [part(-2, 1.7, 2.1, 1.4), part(.4, 1.85, 2.4, 1.4)]
			: [part(.8, 2.2, 1.45), part(3, 2.3, 2.7), part(5.5, 2.65, 4.65),
				part(5.5, 1.45, 3.6, -2.55), part(5.5, 1.45, 3.6, 2.55)];
	const { x, z } = part(isRig(kind) ? 3.5 : 0, 0, 0);
	const r = Math.max(...parts.map(p => Math.hypot(p.x - x, p.z - z) + p.r));
	const top = Math.max(...parts.map(p => p.top));
	terrain.wrecks.push({ unit, x, z, r, top, parts, integrity: 1, collapsedAt: null });
	terrain.wreckIndex.rebuild();
	terrain.wreckRevision++;
};

export const traceWreck = function (wreck: Wreck, from: Position, to: Position) {
	const low = Math.min(from.y, to.y);
	if (!wreck.integrity || low > wreck.top) return Infinity;
	let time = Infinity;
	for (const { x, z, top, r } of wreck.parts) {
		if (low > top) continue;
		const height = top - low + 1;
		const hit = castShape3D({ from, to }, {
			position: { x, y: top - height / 2, z }, shape: { radius: r, height },
		});
		if (hit) time = Math.min(time, hit.fraction);
	}
	return time;
};

export const collapse = function (battle: Battle, wreck: Wreck, source = wreck.unit) {
	if (!wreck.integrity) return;
	wreck.collapsedAt = battle.time;
	wreck.integrity = 0;
	battle.terrain.wreckRevision++;
	battle.effects.push({ type: 'collapse', x: wreck.x, y: battle.terrain.ground(wreck.x, wreck.z), z: wreck.z,
		kind: 'cannon', unit: source.id, team: source.team, target: wreck.unit.id });
};

export const damageWreck = function (battle: Battle, wreck: Wreck, weapon: Weapon) {
	// About two cannon hits or a dozen rockets. Rifle rounds mostly ricochet.
	const factor = weapon.kind === 'rifle' ? .05 : weapon.kind === 'auto' || weapon.kind === 'laser' ? .5 : 1;
	const damage = weapon.damage * factor / 300;
	if (damage >= wreck.integrity) collapse(battle, wreck);
	else wreck.integrity -= damage;
};

export const decayWrecks = function (battle: Battle, dt: number) {
	const { wrecks, wreckIndex } = battle.terrain;
	let keep = 0;
	for (const wreck of wrecks) {
		if (wreck.collapsedAt !== null) {
			if (battle.time - wreck.collapsedAt >= 10) continue;
		} else if (wreck.integrity <= dt / 90 + 1e-10) collapse(battle, wreck);
		else wreck.integrity -= dt / 90;
		wrecks[keep++] = wreck;
	}
	if (keep < wrecks.length) {
		wrecks.length = keep;
		wreckIndex.rebuild();
	}
};
