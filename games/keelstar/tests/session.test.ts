import { expect, test } from 'bun:test';
import { endTurn, newCampaign } from '../campaign';
import { Game } from '../game';
import { Session } from '../state';

const campaignKey = 'keelstar.v1';
const storage = function (campaign: string) {
	const slots = new Map([[campaignKey, campaign]]);
	const access = {
		readable: true,
		writable: true,
		getItem(key: string) {
			if (key === campaignKey && !access.readable) throw Error('Read failed');
			return slots.get(key) ?? null;
		},
		setItem(key: string, value: string) {
			if (!access.writable) throw Error('Write failed');
			slots.set(key, value);
		},
	};
	return access;
};

test('only an explicit change of lead alters the landing formation across orbit and reload', function () {
	const invade = function (changeLead: boolean) {
		const store = storage(JSON.stringify(newCampaign(56502658)));
		const game = new Game(new Session(() => store));
		for (const id of ['continue', 'route', 'deploy', 'minusfrigate']) game.command(id);
		if (changeLead) game.command('leadground');
		for (const id of ['plusfrigate', 'minusscout', 'plusscout', 'send']) game.command(id);
		expect(game.s.battle?.units[0]?.kind).toBe('frigate');
		for (const id of ['auto', 'resolve', 'settle']) game.command(id);
		const resumed = new Game(new Session(() => store));
		resumed.command('continue');
		expect(resumed.s.battle?.theater).toBe('ground');
		expect(resumed.s.battle?.units[0]?.kind).toBe(changeLead ? 'titan' : 'scout');
		for (const id of ['auto', 'resolve', 'settle']) resumed.command(id);
		return resumed.s.planet;
	};
	expect(invade(false).owner).toBe(-1);
	expect(invade(true).owner).toBe(0);
});

test('safe delegation preserves command of costly battles and never takes over a saved turn', function () {
	const store = storage(JSON.stringify(newCampaign(25)));
	const game = new Game(new Session(() => store));
	for (const id of ['continue', 'route', 'deploy', 'send']) game.command(id);
	expect(game.s.battle?.winner).toBeNull();
	game.command('menu');
	game.command('settings');
	game.command('delegateSafe');
	const resumed = new Game(new Session(() => store));
	resumed.command('continue');
	expect(JSON.stringify(resumed.s.c)).toBe(JSON.stringify(game.s.c));
	expect(resumed.s.battle?.winner).toBeNull();
	for (const id of ['auto', 'resolve', 'settle']) resumed.command(id);
	expect(resumed.s.battle).toMatchObject({ theater: 'ground', winner: 0 });
	expect(resumed.s.modal).toBe('result');
	expect(resumed.s.planet.owner).toBe(-1);
	store.setItem(campaignKey, JSON.stringify(newCampaign(56502658)));
	const risky = new Game(new Session(() => store));
	for (const id of ['continue', 'route', 'deploy', 'send']) risky.command(id);
	expect(risky.s.battle?.winner).toBeNull();
	expect(risky.s.ready).toBe(true);
	for (const id of ['auto', 'resolve', 'settle']) risky.command(id);
	expect(risky.s.c.log.join(' ')).toContain('4 credits to rebuild');
	expect(risky.s.battle?.winner).toBeNull();
});

test('a failed read, preference change and retry preserve the original campaign', function () {
	const campaign = newCampaign(137, 12, 'admiral');
	const checkpoint = JSON.stringify(campaign);
	const store = storage(checkpoint);
	store.readable = false;
	const game = new Game(new Session(() => store));
	expect(game.s.slot).toBe('failed');
	game.command('settings');
	game.command('fast');
	game.back();
	store.readable = true;
	game.command('retry');
	expect(game.s.modal).toBe('title');
	expect(game.s.c).toEqual(campaign);
	expect(store.getItem(campaignKey)).toBe(checkpoint);
	expect(new Session(() => store).fast).toBe(true);
});

test('a temporary game cannot overwrite malformed progress without explicit replacement', function () {
	for (const broken of ['{', JSON.stringify({ ...newCampaign(49), orders: 500 })]) {
		const store = storage(broken);
		const game = new Game(new Session(() => store));
		expect(game.s.slot).toBe('failed');
		game.command('new');
		game.command('temporary');
		game.command('end');
		game.command('pass');
		game.update(1);
		expect(game.s.saved).toBe(false);
		expect(store.getItem(campaignKey)).toBe(broken);
		game.command('menu');
		game.command('new');
		game.command('start');
		expect(game.s.modal).toBe('replace');
		expect(store.getItem(campaignKey)).toBe(broken);
		game.command('replace');
		expect(store.getItem(campaignKey)).toBe(JSON.stringify(game.s.c));
	}
});

test('the title and nested pause menus hold a restored rival turn until explicit resume', function () {
	const campaign = newCampaign(25);
	endTurn(campaign);
	const checkpoint = JSON.stringify(campaign);
	const store = storage(checkpoint);
	const game = new Game(new Session(() => store));
	game.update(2);
	expect(game.s.c).toEqual(campaign);
	game.command('continue');
	game.command('menu');
	for (const id of ['help', 'new', 'settings']) {
		game.s.focus = id;
		game.command(id);
		if (id === 'settings') {
			game.command('help');
			game.back();
			expect(game.s.modal).toBe('settings');
		}
		game.back();
		expect(game.s.modal).toBe('menu');
		expect(game.s.focus).toBe(id);
		game.update(2);
	}
	expect(game.s.c).toEqual(campaign);
	store.writable = false;
	game.command('resume');
	game.update(2);
	expect(game.s.c).not.toEqual(campaign);
	expect(game.s.saved).toBe(false);
	expect(store.getItem(campaignKey)).toBe(checkpoint);
	store.writable = true;
	game.command('menu');
	game.command('save');
	expect(game.s.saved).toBe(true);
	expect(store.getItem(campaignKey)).toBe(JSON.stringify(game.s.c));
});

test('a stale turn and manual save cannot replace a battle started in another tab', function () {
	const initial = JSON.stringify(newCampaign(25));
	const store = storage(initial);
	const first = new Game(new Session(() => store));
	const other = new Game(new Session(() => store));
	other.command('continue');
	for (const id of ['continue', 'route', 'deploy', 'send']) first.command(id);
	const battle = store.getItem(campaignKey);
	expect(battle).not.toBe(initial);
	for (const id of ['end', 'pass', 'menu', 'save']) other.command(id);
	expect(other.s.saved).toBe(false);
	expect(other.s.changedElsewhere).toBe(true);
	expect(store.getItem(campaignKey)).toBe(battle);
});
