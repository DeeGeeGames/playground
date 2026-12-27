import { expect, test } from 'bun:test';
import { brace, fire, shunt } from '../src/combat';
import { boot, course, simulate } from '../src/flight';
import { buildWorld, flagship, near } from '../src/frontier';
import { distance, relative } from '../src/model';

const silent = function () {};
const dt = 1 / 60;

test('the first plotted flight stays in the open gap between high and low rocks and reaches Red Bluff intact', function () {
	const w = buildWorld(20);
	const destination = w.sites[5];
	if (!destination) throw new Error('Red Bluff missing');
	course(w, destination.id);
	const helm = { yaw: 0, thrust: 0, lift: 0, fire: false };
	for (let i = 0; i < 60 * 60 && w.pilot; i++) simulate(w, helm, dt, silent);
	expect(w.pilot).toBe(false);
	expect(near(w, destination)).toBe(true);
	expect(w.player.hp).toBe(w.player.max);
});

test('tactical orders commit without advancing the patrol, salvo or shield clock until resume', async function () {
	const w = buildWorld();
	const { ecs } = await boot(w, silent);
	try {
		const target = w.ships[0];
		if (!target) throw new Error('No raider');
		Object.assign(target, { x: 675, y: 0, z: 50 });
		ecs.update(dt);
		await ecs.setScreen('pause', {});
		const time = w.time,
			range = distance(w.player, target);
		shunt(w, 0);
		fire(w, silent);
		brace(w, silent);
		const charge = w.player.charge,
			shield = w.player.brace;
		expect(charge).toBeGreaterThan(0);
		expect(shield).toBeGreaterThan(0);
		for (let i = 0; i < 360; i++) ecs.update(dt);
		expect([w.time, distance(w.player, target), w.player.charge, w.player.brace, w.shots.length]).toEqual([
			time,
			range,
			charge,
			shield,
			0,
		]);
		await ecs.setScreen('helm', {});
		for (let i = 0; i < 360; i++) ecs.update(dt);
		expect(w.player.brace).toBe(0);
		expect(target.hp).toBeLessThan(target.max);
	} finally {
		await ecs.dispose();
	}
});

test('the flagship answers long range rail fire even when the attacker is outside patrol range', function () {
	const w = buildWorld();
	const boss = w.ships.find(s => s.id === flagship);
	if (!boss) throw new Error('Flagship absent');
	Object.assign(w.player, { x: boss.x, y: boss.y, z: boss.z + 1900, weapon: 4 });
	w.captain.fitted = [0, 4];
	w.captain.tiers[4] = 2;
	shunt(w, 0);
	shunt(w, 0);
	for (let i = 0; i < 60 * 20; i++) simulate(w, { yaw: 0, thrust: 0, lift: 0, fire: true }, dt, silent);
	expect(boss.hp).toBeLessThan(boss.max);
	expect(w.player.hp).toBeLessThan(w.player.max);
});

test('changing altitude after a lock and bracing guided impacts spares the exposed gunner', function () {
	const engage = function (evade: boolean) {
		const w = buildWorld(),
			p = w.player;
		const boss = w.ships.find(s => s.id === flagship);
		if (!boss) throw new Error('Flagship absent');
		Object.assign(p, { x: boss.x, y: boss.y, z: boss.z + 730, yaw: -Math.PI / 2 });
		w.captain.tiers[0] = 3;
		shunt(w, 0);
		shunt(w, 0);
		for (let i = 0; i < 60 * 60 && boss.hp > 0 && p.hp > 0 && !w.invasion; i++) {
			const yaw = Math.min(1, Math.max(-1, (relative(p, boss) - Math.PI / 2) * 4));
			const lift = evade && boss.charge > 0.33 && boss.weapon !== 2 ? (p.y < 0 ? 1 : -1) : 0;
			if (evade && w.shots.some(s => s.hostile && (s.type === 'pod' || s.type === 'torpedo') && distance(p, s) < 250))
				brace(w, silent);
			simulate(w, { yaw, thrust: 0, lift, fire: true }, dt, silent);
		}
		return w;
	};
	const exposed = engage(false),
		defended = engage(true);
	expect(exposed.captain.crew[0]?.hp).toBeLessThan(100);
	expect(exposed.captain.crew[1]?.hp).toBe(100);
	expect(defended.captain.crew[0]?.hp).toBe(100);
	expect(defended.captain.defeated).toContain(flagship);
});
