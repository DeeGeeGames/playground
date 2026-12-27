import { html, nothing, type TemplateResult } from 'lit-html';
import { bindings, type Device } from './controls';
import { power, bosses, goal, medals, pairs, type Combat, type Upgrade } from './combat';
import { episodeAt, episodes, levels, modeName, pendingCharm, soundtrack, type Season } from './season';
import { endingLines, openingLines } from './show';

export type Screen = 'title' | 'levels' | 'episodes' | 'brief' | 'opening' | 'flight' | 'pause' | 'quit'
	| 'guide' | 'options' | 'won' | 'lost' | 'upgrade' | 'ending' | 'curtain' | 'wardrobe' | 'music' | 'rush' | 'record' | 'credits';
export interface View {
	screen: Screen;
	season: Season;
	episode: number;
	device: Device;
	guide: Device;
	combat: Combat;
	time: number;
	rush: number | null;
	saveIssue: string;
	fromPause: boolean;
	track: number;
}
export type Action = Screen | 'back' | 'next' | 'retry' | 'continue' | 'fullscreen' | 'begin' | 'pick' | 'option'
	| 'swap' | 'read' | 'startRush' | 'song' | 'replay' | 'difficulty';
export type Dispatch = (action: Action, index?: number) => void;
const charm = function (id: Upgrade) { return './' + (id === 'fairy' ? 'fairyCharm' : id) + '.webp'; };
const medalsView = function (count: number) {
	return html`<span class="medals" aria-label=${count + ' of 3 stars'}>${[1, 2, 3].map(i =>
		html`<span class=${i <= count ? 'lit' : ''}>★</span>`)}</span>`;
};
const guideLabels = ['Fly', 'Cast', 'Twirl', 'Burst', 'Pause'];
const devices = { keys: 'Keyboard', pad: 'Controller', mouse: 'Mouse', touch: 'Touch' };
const actions = ['Music', 'Sound effects', 'Auto-cast', 'Reduced motion'];
const sparkle = html`<span aria-hidden="true" class="spark">✦</span>`;

export const menus = function (v: View, send: Dispatch) {
	const { screen, season, episode, combat: c, rush } = v;
	const ep = episodeAt(episode);
	const mode = modeName(season.difficulty);
	const records = season.best[season.difficulty];
	const claim = pendingCharm(season) ? season.choices.length + 1 : -1;
	const recent = records[episode];
	const best = season.rush[season.difficulty];
	const button = function (text: string | TemplateResult, action: Action, i = 0, style = '') {
		return html`<button class=${'choice ' + style} @click=${function () { send(action, i); }}>${text}</button>`;
	};
	const back = button('Back', 'back', 0, 'small');
	const frame = function (eyebrow: string, title: string, content: TemplateResult, style = '') {
		const warning = v.saveIssue && ['episodes', 'brief', 'pause', 'options', 'won', 'wardrobe', 'record'].includes(screen);
		return html`<section class=${'panel ' + style}>
			${warning ? html`<strong>${v.saveIssue}</strong>` : html`<div class="kicker">${sparkle} ${eyebrow} ${sparkle}</div>`}
			<h1>${title}</h1>${content}
		</section>`;
	};
	const pair = pairs[episode];
	const summary = html`<div class="stats">
		<span><b>${c.score.toLocaleString('en-US')}</b>Score</span>
		<span><b>${c.reflections}</b>Reflected</span>
		<span><b>${c.bestChain}</b>Best chain</span>
		<span><b>${c.damage}</b>Hits taken</span>
	</div>`;
	const difficulty = button('Difficulty · ' + mode, 'difficulty', 0, 'small');
	const nav = function (body: TemplateResult) { return html`<div class="row">${body}</div>`; };
	const tray = function (body: TemplateResult) { return html`<div class="stack">${body}</div>`; };
	const tip = bindings[v.device];
	const directions = v.device === 'touch' ? 'Slide to steer and cast. Tap Twirl as danger closes in.'
		: v.device === 'mouse' ? 'Drag to fly and cast. Right-click to twirl.'
			: tip[0] + ' to fly. Hold ' + tip[1] + ' to cast. ' + tip[2] + ' to twirl.';
	switch (screen) {
		case 'title': {
			const next = season.choices.length;
			const ready = levels.some(l => (season.best[l.id][0]?.medals ?? 0) > 0);
			return html`<section class="title">
				<img class="logo" src="./logo.webp" alt="Princess Starbell" draggable="false">
				${tray(html`
					${season.finished ? button('Crown Rush', 'rush') : ready ?
						button('Continue', 'continue', next) : button('Start Show', 'levels')}
					${button('Episodes', 'episodes')}
					${button('How to Play', 'guide')}
					${button('Options', 'options')}`)}
			</section>
			${v.saveIssue ? html`<div class="notice">${v.saveIssue}</div>` : nothing}
			${document.fullscreenEnabled ? html`<button class="round expand" aria-label="Toggle fullscreen" @click=${() => send('fullscreen')}>
				<svg viewBox="0 0 24 24"><path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/></svg></button>` : nothing}`;
		}
		case 'levels':
			return frame('Season one', 'Choose a difficulty', html`
				${tray(html`${levels.map((level, i) => button(html`<b>${level.name}</b><small>${level.text}</small>`, 'begin', i, 'detail'))}`)}
				${back}`);
		case 'episodes':
			return frame('Season one', 'Episodes', html`
				<div class="episodes">${episodes.map((e, i) => html`
					<button ?disabled=${i > season.choices.length && i !== claim} class="choice episode" @click=${() => send(i === claim ? 'continue' : 'replay', i)}>
						<img alt="" src=${'./scene' + i + '.webp'}>
						<b>${i + 1} · ${e.title}</b>
						${i === claim ? html`<small>Choose charm ›</small>` : i > season.choices.length ? html`<small>Locked</small>` : html`<small class="music-count">♫ ${season.notes[i] ?? 0}/3</small>${medalsView(records[i]?.medals ?? 0)}`}
					</button>`)}</div>
				${nav(html`${difficulty}${season.choices.length > 0 ? button('Wand', 'wardrobe', 0, 'small') : nothing}${back}`)}
			`, 'wide');
		case 'brief':
			return frame('Episode ' + (episode + 1) + ' · ' + ep.place, ep.title, html`
				<div class="dialog"><img src="./idle.webp" alt="Starbell"><p>“${ep.line}”</p></div>
				<p class="hint">${episode === 0 ? directions : ep.warning}</p>
				<div class="goal">${medalsView(recent?.medals ?? 0)} Best ${(recent?.score ?? 0).toLocaleString('en-US')} · ${mode}</div>
				<small>★ Finish · ★ ${goal(episode).toLocaleString('en-US')} points · ★ Both with 2 hits or fewer</small>
				${nav(html`${button('Take Flight', 'flight')}${button('How to Play', 'guide', 0, 'small')}${button('Title', 'title', 0, 'small')}`)}
			`, 'wide');
		case 'guide': {
			const keys = bindings[v.guide];
			return frame('Wand lessons', 'How to Play', html`
				<div class="lessons"><div class="keys">
					${guideLabels.map((name, i) => html`<span>${name}</span><b>${keys[i]}</b>`)}
				</div><div class="tips">
					<p>Fly level with foes and cast to the right. Protect the jewel at your waist.</p>
					<p><strong>Twirl</strong> through red shots to reflect them. Three reflections mend a heart. Each lost heart costs 12% wand power.</p>
					<p>Collect gold stars to fill <strong>Burst</strong>. Release it to hit every foe and clear shots. Fly out of thorn rings before they bloom!</p>
				</div></div>
				${nav(html`${button(devices[v.guide] + '  ›', 'read', 0, 'small')}${back}`)}
			`, 'wide');
		}
		case 'options': {
			const values = [Math.round(season.music * 100) + '%', Math.round(season.sound * 100) + '%', season.cast ? 'On' : 'Off', season.reduced ? 'On' : 'Off'];
			return frame('Backstage', 'Options', html`
				${tray(html`${actions.map((name, i) => button(html`<span>${name}</span><strong>${values[i]} ›</strong>`, 'option', i, 'setting'))}`)}
				${nav(html`${!v.fromPause ? nav(html`${button('Music Box', 'music', 0, 'small')}${button('Credits', 'credits', 0, 'small')}`) : nothing}${back}`)}
			`);
		}
		case 'opening':
		case 'ending': {
			const scene = screen === 'opening' ? openingLines : endingLines;
			const line = [...scene].reverse().find(l => l[0] <= v.time) ?? scene[0];
			return html`<div class="caption" aria-live="polite"><b>${line[1]}</b>${line[2]}</div>
				<button class="skip" @click=${() => send('next')}>Skip ›</button>`;
		}
		case 'flight':
			return html`<button class="round pause" data-action="pause" aria-label="Pause" @click=${() => send('pause')}>Ⅱ</button>
				<div class="mobile-hud"></div>
				<div class="stick"><i></i></div>
				<div class="touch">
					<button data-action="twirl">Twirl</button>
					<button data-action="burst">Burst</button>
				</div>
				<div class="flight-tip"></div>`;
		case 'pause':
			return frame(ep.place, 'Intermission', html`
				<p class="hint">${rush !== null ? 'Crown Rush · ' + mode : 'Gold star goal · ' + goal(episode).toLocaleString('en-US') + ' points · 2 hits or fewer'}</p>
				${tray(html`${button('Resume', 'flight')}${button('How to Play', 'guide')}${button('Options', 'options')}${button('Leave Flight', 'quit')}`)}`);
		case 'quit':
			return frame('Intermission', 'Leave this flight?', html`
				<p>${rush !== null ? 'Your current time will be lost.' : 'You’ll restart this episode. Your charms and best scores stay.'}</p>
				${nav(html`${button('Keep Flying', 'flight')}${button('Leave', 'title', 0, 'small')}`)}`);
		case 'lost':
			return frame(rush !== null ? 'Crown Rush' : ep.place, 'One more take?', html`
				${summary}<p>${c.boss ? ep.warning : 'Twirl through red shots. Reflect three to mend a heart.'}</p>
				${nav(html`${button(rush !== null ? 'Restart Rush' : 'Try Again', 'retry')}${button('Title', 'title', 0, 'small')}`)}`);
		case 'won':
			return frame('Episode ' + (episode + 1) + ' complete', ep.title, html`
				<div class="prize">${medalsView(medals(c))}</div>
				${summary}
				<p class="hint">★ Finish · ★ ${goal(episode).toLocaleString('en-US')} points · ★ Both with 2 hits or fewer</p>
				<small class="music-count">♫ ${c.notes}/3 notes · ${c.notes === 3 ? 'Both tracks unlocked' : c.notes > 0 ? 'Episode theme unlocked' : 'Find blue notes for the Music Box'}</small>
				${nav(html`${button(episode < 4 ? 'Upgrade Wand' : 'Rescue Pip', 'next')}${button('Replay', 'retry', 0, 'small')}${button('Episodes', 'episodes', 0, 'small')}`)}`);
		case 'upgrade':
			return frame('A gift for Starbell', 'Choose a charm', html`
				<div class="gifts">${pair?.map((item, i) => button(html`
					<img src=${charm(item.id)} alt=""><b>${item.name}</b><small>${item.text}</small>`, 'pick', i, 'gift'))}</div>
				<p class="hint">Swap unlocked charms in Episodes → Wand.</p>${button('Episodes', 'episodes', 0, 'small')}`, 'wide');
		case 'wardrobe':
			return frame('Choose again to swap', 'Wand charms', html`
				${tray(html`${season.choices.map((id, i) => {
					const item = pairs[i]?.find(o => o.id === id);
					return button(html`<img alt="" src=${charm(id)}><span><b>${item?.name}</b><small>${item?.text}</small></span>`, 'swap', i, 'equipped');
				})}`)}
				${back}`, 'wide');
		case 'curtain':
			return frame('Season finale', 'Happily ever after', html`
				<p>With Pip safe, the orchestra played on until dawn.</p>
				<div class="cast">${bosses.map(name => html`<img src=${'./' + name + '.webp'} alt="">`)}</div>
				<p class="hint">Crown Rush unlocked! Race the entire monster family.</p>
				${nav(html`${button('Crown Rush', 'rush')}${button('Title', 'title', 0, 'small')}`)}`, 'wide');
		case 'rush':
			return frame('Bonus special', 'Crown Rush', html`
				<div class="cast">${bosses.map(name => html`<img src=${'./' + name + '.webp'} alt="">`)}</div>
				<p>Five bosses against the clock. Hearts refill between battles. One defeat ends your run.</p>
				<p class="hint">${mode} best · ${best ? (best / 1000).toFixed(2) + ' s' : 'No time yet'}</p>
				${nav(html`${button('Start Rush', 'startRush')}${difficulty}${back}`)}`, 'wide');
		case 'record':
			return frame('Crown Rush · ' + mode, 'Take a bow!', html`
				<h2>${rush?.toFixed(2)} s</h2>
				<p>Personal best · ${(best / 1000).toFixed(2)} s</p>
				${nav(html`${button('Race Again', 'startRush')}${button('Title', 'title', 0, 'small')}`)}`);
		case 'music': {
			const songs = soundtrack(season);
			return frame('Music Box · ' + songs.length + ' of 13', songs[v.track]?.title ?? '', html`
				<div class="music-art"><img alt="" src="./ribbon.webp"></div>
				<p class="hint">Follow Pip’s blue notes. Finish an episode with one for its theme or three for its boss music.</p>
				${nav(html`${button('‹ Previous', 'song', -1, 'small')}${button('Next ›', 'song', 1, 'small')}${back}`)}`);
		}
		case 'credits':
			return frame('A DeeGee Games adventure', 'Princess Starbell', html`
				<p>Starring Starbell, Prince Pip and Sticky Tongue</p>
				<p class="hint">Original illustrations created with OpenAI image generation. Music features the Versilian Studios Community Orchestra. Set in Nunito and Lora.</p>
				${back}`);
	}
};

export const mobileHud = function (c: Combat, rushTime: number | null) {
	const h = c.hero;
	const ep = episodeAt(c.episode);
	return html`
		<div class="vitals"><span class="hearts">${'♥'.repeat(h.hp)}<i>${'♥'.repeat(h.maxHp - h.hp)}</i></span>
			<span>Wand ${Math.round(power(c) * 100)}%</span>
			<span class="music-count">${rushTime === null ? '♫ ' + c.notes + '/3' : ''}</span>
			<span>${rushTime === null ? c.score : rushTime.toFixed(1) + ' s'}</span></div>
		<div class="gauges">
			<label>Twirl ${c.reflections ? html`<span class="music-count">${h.mend}/3 ♥</span>` : nothing}<progress value=${1 - h.cooldown / h.recharge}></progress></label>
			<label>Burst<progress value=${h.charge / 100}></progress></label>
			<label>${c.boss ? ep.villain : ep.place}<progress value=${c.boss ? c.boss.hp / c.boss.maxHp : c.progress}></progress></label>
		</div>`;
};
