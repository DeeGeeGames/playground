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
