import { html } from 'lit-html';
import { dossier, missions, objectives } from './career-data';
import { createBattle } from './combat';
import { drawField, portrait } from './field';
import { frameList, frames, weapons, type BattleConfig, type Biome, type Deployment, type Frame, type Objective } from './model';
import { planetArt } from './planets';
import { icon } from './icons';

const biomes: Biome[] = ['desert', 'tundra', 'marsh'];
const landscape = { desert: 'Glass Valley', tundra: 'Frost Relay', marsh: 'Briar Delta' };
const difficulties = ['Cadet', 'Regular', 'Veteran', 'Elite'];
const seed = function () { return Math.floor(Math.random() * 100000); };
const wing = function (framesIn: Frame[], enemy: boolean, skill: number): Deployment[] {
	return framesIn.map((frame, i) => {
		const face = enemy ? 8 + i : i;
		return { id: (enemy ? 'e' : 'a') + i, frame, pilot: dossier(face).name, portrait: face, condition: 100,
			loadout: [...frames[frame].loadout], gunnery: skill, piloting: skill + 1 };
	});
};

export const instant = function (update: () => void, start: (config: BattleConfig) => void, back: () => void) {
	let terrain: Biome = 'desert';
	let goal: Objective = 'destroy';
	let difficulty = 1;
	let layout = seed();
	const allies: Frame[] = ['rook', 'anvil'];
	const enemies: Frame[] = ['anvil', 'rook'];
	let selected = 0;
	let side = allies;
	const edit = function (fn: () => void) {
		return function () { fn(); update(); };
	};
	const roster = function (list: Frame[], enemy: boolean) {
		const tons = list.reduce((sum, id) => sum + frames[id].tons, 0);
		return html`<div class=${enemy ? 'wing enemy' : 'wing'}>
			<h3>${enemy ? 'Enemy' : 'Your squad'} <span>${tons} t</span></h3>
			${list.map((id, i) => html`<button class=${side === list && i === selected ? 'chosen' : ''}
				@click=${edit(() => { side = list; selected = i; })}>
				<img src=${portrait(id, enemy)}>
				<span>${frames[id].name}<small>${frames[id].role}</small></span><b>${frames[id].tons} t</b>
			</button>`)}
			${list.length < 4 ? html`<button class="add" @click=${edit(() => {
				side = list; selected = list.length; list.push('kite');
			})}>＋ Add mech</button>` : ''}
		</div>`;
	};
	const change = function (id: Frame) { side[selected] = id; };
	const config = function (): BattleConfig {
		return { biome: terrain, objective: goal, seed: layout, allies: wing(allies, false, 3), enemies: wing(enemies, true, 5 - difficulty) };
	};
	let last = '';
	let width = 0;
	let previous: HTMLCanvasElement | undefined;
	const preview = function (root: HTMLElement) {
		const canvas = root.querySelector('canvas');
		if (!canvas) return;
		const key = [terrain, goal, layout, allies.join(), enemies.join()].join('/');
		if (canvas === previous && last === key && canvas.clientWidth === width) return;
		previous = canvas;
		width = canvas.clientWidth;
		last = key;
		const battle = createBattle(config());
		drawField(canvas, { battle, active: '', cursor: undefined, target: undefined, reachable: [], path: [],
			zoom: 1, panX: 0, panY: 0, events: [], elapsed: 0 }, 0);
	};
	const view = function () {
		const frame = side[selected] ?? 'kite';
		const info = frames[frame];
		return html`<section class="setup">
			<header><button @click=${back}>${icon('back')} Back</button><h2>Instant action</h2>
				<button class="primary" data-default @click=${() => start(config())}>Deploy ${icon('play')}</button>
			</header>
			<div class="briefing">
				<div class="mission">
					<div class="eyebrow">01 / Mission</div>
					<div class="choices">${objectives.map(id => html`<button class=${goal === id ? 'chosen' : ''}
						@click=${edit(() => { goal = id; })}>${id}</button>`)}</div>
					<p>${missions[goal].summary}</p>
					<div class="eyebrow">02 / Drop zone</div>
					<div class="biomes">${biomes.map((id, i) => html`<button class=${terrain === id ? 'chosen' : ''}
						@click=${edit(() => { terrain = id; })}><img src=${planetArt(i)}><span>${landscape[id]}<small>${id}</small></span></button>`)}</div>
					<button class="wide" @click=${edit(() => { layout = seed(); })}>Roll terrain · ${layout}</button>
					<div class="eyebrow">03 / Enemy pilots</div>
					<div class="choices">${difficulties.map((label, i) => html`<button class=${difficulty === i ? 'chosen' : ''}
						@click=${edit(() => { difficulty = i; })}>${label}</button>`)}</div>
					<p>Gunnery ${5 - difficulty} · Piloting ${6 - difficulty}. Your pilots fly at 3 / 4. Lower is better.</p>
				</div>
				<div class="squads"><div class="eyebrow">04 / Select a slot to refit</div>
					<div>${roster(allies, false)}${roster(enemies, true)}</div>
					<canvas class="recon"></canvas>
				</div>
				<div class="refit">
					<div class="eyebrow">${side === allies ? 'Allied' : 'Enemy'} / 0${selected + 1} · ${info.role}</div>
					<div class="turntable"><img src=${portrait(frame, side === enemies)}></div>
					<h2>${info.name} <small>${info.tons} t</small></h2>
					<p>${info.armor} armor · ${info.walk} walk · ${info.jump} jump · ${info.sinks} sinks</p>
					<div class="payload">${info.loadout.map(w => weapons[w].name).join(' / ')}</div>
					<div class="choices">${frameList.map(id => html`<button class=${frame === id ? 'chosen' : ''}
						@click=${edit(() => change(id))}>${frames[id].name}</button>`)}</div>
					<button class="wide" ?disabled=${side.length === 1} @click=${edit(() => {
						side.splice(selected, 1); selected = 0;
					})}>Remove slot</button>
				</div>
			</div>
		</section>`;
	};
	return {view, preview};
};
