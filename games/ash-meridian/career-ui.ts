import { html, svg } from 'lit-html';
import { factions, type Flag } from './career-data';
import { advance, navigate, type Career, type Section } from './career-sim';
import { frames, weapons, type BattleConfig, type Frame, type Weapon } from './model';

export interface CareerApi {
	update(c: Career): void;
	launch(c: Career, config: BattleConfig): void;
	menu(): void;
	help(): void;
	options(): void;
	train(): void;
}

export const commands = function (career: Career, api: CareerApi) {
	const change = function (edit: (next: Career) => void, notice = '', days = 0) {
		return function (event?: Event) {
			const control = event?.currentTarget;
			const shell = control instanceof HTMLElement ? control.closest('.am-career') : null;
			const next = structuredClone(career);
			next.notice = notice;
			edit(next);
			if (days) advance(next, days, next.location === career.location ? 'ship' : 'transit');
			api.update(next);
			if (career.panel !== next.panel || career.status !== next.status || career.dispatch !== next.dispatch) shell?.scrollTo({ top: 0 });
		};
	};
	return {
		...api, change,
		go: (panel: Section, selected?: number) => change(next => navigate(next, panel, selected)),
		select(index: number) {
			return function (event: MouseEvent) {
				const control = event.currentTarget;
				change(next => navigate(next, next.panel, index))();
				// A phone stacks the list above its detail pane. Keep controller focus on the list.
				if (!event.detail || !(control instanceof HTMLElement) || !matchMedia('(max-width:800px)').matches) return;
				const pane = control.closest('.am-split')?.lastElementChild;
				if (pane?.classList.contains('am-port')) {
					// Leave the plotted course visible above the jump order when space allows.
					pane.querySelector('.primary')?.scrollIntoView({ block: 'nearest' });
				} else if (pane && pane.getBoundingClientRect().top > innerHeight * .65) pane.scrollIntoView({ block: 'start' });
			};
		},
	};
};
export type Actions = ReturnType<typeof commands>;

export const sigil = function (flag: Flag) {
	const paths = {
		kiln: 'M1 4 7 10 12 0 17 10 23 4 20 17 12 24 4 17Z M12 9 9 15 12 19 15 15Z',
		vela: 'M1 1 12 6 23 1 12 23Z M8 9 12 17 16 9 12 11Z',
		oriel: 'M12 0 24 12 12 24 0 12Z M12 4 4 12 12 20 20 12Z M12 8 16 12 12 16 8 12Z',
	};
	return svg`<svg class="am-stamp" viewBox="0 0 24 24" fill=${factions[flag].color}><path d=${paths[flag]} fill-rule="evenodd"/></svg>`;
};

export const sponsor = function (flag: Flag) {
	return html`<span class="am-sponsor" style=${`color:${factions[flag].color}`}>${sigil(flag)}${factions[flag].name}</span>`;
};

export const gunStats = function (id: Weapon) {
	const w = weapons[id];
	return html`<div class="am-stats">
		<span>Damage <b>${w.rack ? `${w.rack} × ` : ''}${w.damage}</b></span>
		<span>Heat <b>${w.heat}</b></span>
		<span>Range <b>${w.range.join('/')}</b></span>
		<span>Min <b>${w.min || '—'}</b></span>
		<span>Ammo <b>${w.ammo || '∞'}</b></span>
		<span>Mass <b>${w.tons} t</b></span>
	</div>`;
};

export const chassisStats = function (id: Frame) {
	const m = frames[id];
	return html`<div class="am-stats">
		<span>Armor <b>${m.armor}</b></span>
		<span>Walk <b>${m.walk}</b></span>
		<span>Jump <b>${m.jump || '—'}</b></span>
		<span>Sinks <b>${m.sinks}</b></span>
		<span>Payload <b>${m.capacity} t</b></span>
	</div>`;
};

export const rail = function (title: string, caption: string) {
	return html`<div class="am-rail"><h3>${title}</h3><span>${caption}</span></div>`;
};
