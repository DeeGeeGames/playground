import { html, nothing, type TemplateResult } from 'lit-html';
import { challenges, chapters, dayNumber, honors, modes, options, unlocked, type Mode } from './career';
import type { Fight } from './fight';
import { portrait } from './hud';
import { mapping, type Device } from './input';
import { genes, levels, monster, roster, rules, skins, stages } from './roster';
import { regulation, rivalSkin, type Session } from './session';

export type Page = 'home' | 'battle' | 'checkpoint' | 'replace' | 'pick' | 'rival' | 'stage' | 'brief' | 'mutation'
	| 'files' | 'records' | 'settings' | 'guide' | 'credits' | 'match' | 'pause' | 'exit' | 'result' | 'ending' | 'failure';

type Content = string | TemplateResult;
interface Menu {
	page: Page;
	data: Session;
	device: Device;
	fight: Fight | undefined;
	paused: boolean;
	go: (page: Page) => void;
	back: () => void;
	play: (mode: Mode) => void;
	refresh: () => void;
	commit: () => void;
	next: () => void;
	start: () => void;
	retry: () => void;
	pick: (id: number) => void;
	mutate: (id: number) => void;
	resume: () => void;
	fullscreen: () => void;
}

const glyphs = {
	storm: 'M13 1 3 14h7l-1 9 12-14h-8l3-8Z',
	battle: 'M2 2l5 1 12 14 2-2 2 2-6 6-2-2 2-2L3 7ZM22 2l-5 1-5 6 3 3 6-5ZM8 13l-3 4-2-2-2 2 6 6 2-2-2-2 4-3Z',
	target: 'M10 0h4v3a9 9 0 0 1 7 7h3v4h-3a9 9 0 0 1-7 7v3h-4v-3a9 9 0 0 1-7-7H0v-4h3a9 9 0 0 1 7-7ZM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm0 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
	paw: 'M6 13Q12 4 18 13Q26 24 14 21Q12 20 10 21Q-2 24 6 13ZM5 6C4 0 11-1 11 5S6 11 5 6ZM19 6C20 0 13-1 13 5S18 11 19 6ZM0 10C0 5 4 6 5 10S0 16 0 10ZM24 10C24 5 20 6 19 10S24 16 24 10Z',
	gear: 'M10 1h4l1 3 2 1 3-1 2 4-2 2v4l2 2-2 4-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-4 2-2v-4L2 8l2-4 3 1 2-1ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
	sound: 'M1 9h5l7-6v18l-7-6H1ZM16 7q6 5 0 10l-1-2q3-3 0-6ZM19 3q10 9 0 18l-1-2q7-7 0-14Z',
	mute: 'M1 9h5l7-6v18l-7-6H1ZM16 8l3 3 3-3 2 2-3 3 3 3-2 2-3-3-3 3-2-2 3-3-3-3Z',
	full: 'M1 1h8v3H4v5H1ZM23 1h-8v3h5v5h3ZM1 23h8v-3H4v-5H1ZM23 23h-8v-3h5v-5h3Z',
};
const icon = function(type: keyof typeof glyphs) {
	return html`<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d=${glyphs[type]} /></svg>`;
};
const button = function(label: Content, action: () => void, cls = '') {
	return html`<button class="btn ${cls}" @click=${action}>${label}</button>`;
};
const action = function(label: Content, click: () => void) { return button(label, click, 'primary'); };
const choose = function(label: string, value: string | number, cycle: (dir: number) => void) {
	return html`<div class="adjust"><span>${label}</span><button aria-label=${'Previous ' + label} @click=${() => cycle(-1)}>‹</button><b>${value}</b><button aria-label=${'Next ' + label} @click=${() => cycle(1)}>›</button></div>`;
};
const time = function(ticks: number) { return (ticks / 60).toFixed(1) + 's'; };
const navHint = function(device: Device) {
	return device === 'pad' ? html`<kbd>✚</kbd> Navigate <kbd>A</kbd> Select <kbd>B</kbd> Back` :
		device === 'touch' ? nothing : html`<kbd>↑↓</kbd> Navigate <kbd>Enter</kbd> Select <kbd>Esc</kbd> Back`;
};
const entry = function(name: string, glyph: keyof typeof glyphs, run: () => void) {
	return html`<button @click=${run} class="entry">${icon(glyph)}<span>${name}</span><i aria-hidden="true">›</i></button>`;
};
const home = function(m: Menu) {
	const p = m.data.profile;
	return html`<section class="home">
		<div class="mast">
			<h1 aria-label="Monster Mashup"><span data-title="Monster">Monster</span><span data-title="Mashup">Mashup</span></h1>
			<nav aria-label="Main menu">
				${entry('Storm circuit', 'storm', () => m.play('story'))}
				${entry('Battle', 'battle', () => m.go('battle'))}
				${entry('Training', 'target', () => m.play('training'))}
				${entry('Monster files', 'paw', () => m.go('files'))}
				${entry('Options', 'gear', () => m.go('settings'))}
			</nav>
		</div>
		<div class="tools">
			<button aria-label=${p.mute ? 'Unmute' : 'Mute'} @click=${function() { p.mute = !p.mute; m.commit(); }}>${icon(p.mute ? 'mute' : 'sound')}</button>
			${document.fullscreenEnabled ? html`<button aria-label="Toggle fullscreen" @click=${m.fullscreen}>${icon('full')}</button>` : nothing}
		</div>
		<div class="navhint">${navHint(m.device)}</div>
	</section>`;
};

const pick = function(m: Menu, info: boolean, difficulty: TemplateResult) {
	const s = m.data;
	const second = m.page === 'rival';
	const selected = second ? s.enemy : s.hero;
	const skin = second ? s.otherSkin : s.skin;
	const spec = monster(selected);
	const p = s.profile;
	const max = unlocked(p, selected);
	const record = p.clears[selected] ?? 0;
	const adjustSkin = function(dir: number) {
		const value = (skin + dir + 1 + max) % (max + 1);
		if (second) s.otherSkin = value;
		else s.skin = value;
		m.refresh();
	};
	return html`<div class="select">
		<div class="fighter">
			${portrait(selected, skin)}
			<div><small>${spec.title}</small><h3>${spec.name}</h3>
			${info ? html`<p>${spec.story}</p><small>${p.wins[selected]} wins · ${record ? levels[record - 1] + ' crown' : 'Uncrowned'}</small>
				${record ? html`<p>${spec.ending}</p>` : nothing}` :
				html`<div class="stats"><span>HP ${spec.hp}</span><span>Speed ${spec.speed}</span><span>Force ${Math.round(spec.force * 100)}</span></div>
				<p>${spec.trait}</p><p><strong>${spec.special}</strong> · ${spec.skill}</p>`}
			</div>
		</div>
		<div class="tiles">${roster.map((unit, id) => html`<button aria-label=${unit.name} aria-pressed=${selected === id} class=${selected === id ? 'chosen' : ''} @click=${() => m.pick(id)}>
			${portrait(id)}<b>${unit.name}</b></button>`)}</div>
		<div class="bar">
			${max > 0 ? choose('Color', skins[skin] ?? '', adjustSkin) : html`<span class="note">Aftershock color · ${p.wins[selected]}/3 wins</span>`}
			${!info && (s.mode === 'story' || s.mode === 'endless') ? difficulty : nothing}
			${info ? action('Trophy room', () => m.go('records')) : action(second ? 'Choose arena' : s.mode === 'versus' || s.mode === 'local' ? 'Choose rival' : 'Continue', m.next)}
		</div>
	</div>`;
};

const guide = function() {
	return html`<div class="guide">
		<div><h3>Controls</h3><table>
		<thead><tr><th>Action</th><th>Keys</th><th>Pad</th><th>P2</th></tr></thead>
		<tbody><tr><td>Move</td><td>WASD</td><td>Stick</td><td>Arrows</td></tr>
		${mapping.map(([, name, key, pad, second]) => html`<tr><td>${name}</td><td>${key}</td><td>${pad}</td><td>${second}</td></tr>`)}
		<tr><td>Pause</td><td>Esc</td><td>Start</td><td>P</td></tr></tbody></table>
		<p>Mouse left / right punch. Middle guards. P2 uses digits or the number pad. LS and RS mean click the stick.</p></div>
		<div><h3>How to fight</h3>
		<p><strong>Win</strong> by knockout or lead on health percentage at the bell. You always face your rival. Move up or down around their attacks.</p>
		<p><strong>Link blows.</strong> After a clean jab or lift kick, tap a different attack to skip recovery. Try jab → lift → slam. Throw beats guard.</p>
		<p><strong>Own the air.</strong> Tap Fly to rise or land. Lift kicks reach fliers. Slam dives through guard. Wingless monsters ride the storm field.</p>
		<p><strong>Defend.</strong> Dash to evade. Guard just before impact to parry and stun a melee attacker. Flight, guard and dash drain the thin stamina bar. Rest on land to refill it.</p>
		<p><strong>Charge.</strong> Every 25 charge adds 10% damage. Spend 25 on a signature, or 100 on an armored burst within 11 metres. Parry or throw to stop it.</p>
		</div></div>`;
};

export const menu = function(m: Menu) {
	const { page, data: s, fight, go, back, next, commit, refresh } = m;
	const p = s.profile;
	const shell = function(title: string, content: TemplateResult, small = false) {
		return html`<section class="screen ${m.paused ? 'overlay' : ''}">
			<article class=${small ? 'compact' : ''}>
				<header><h2>${title}</h2></header>
				${content}
				${page === 'result' || page === 'ending' || page === 'mutation' ? nothing : button(page === 'pause' ? 'Resume' : '‹ Back', back, 'back')}
			</article>
		</section>`;
	};
	const difficulty = choose('Difficulty', levels[s.level] ?? '', function(dir) { s.level = (s.level + dir + 3) % 3; refresh(); });
	const player = monster(s.hero);
	const chapter = chapters[s.index];
	const title = modes[s.mode][0];
	const rule = regulation(s);
	const available = rules.filter(r => r.stars <= p.stars.filter(Boolean).length);
	switch (page) {
		case 'home': return home(m);
		case 'pick': return shell((s.mode === 'local' ? 'P1' : title) + ' / Pick your monster', pick(m, false, difficulty));
		case 'rival': return shell(s.mode === 'local' ? 'P2 / Pick your monster' : 'Pick your rival', pick(m, false, difficulty));
		case 'files': return shell('Monster files', pick(m, true, difficulty));
		case 'records': return shell('Trophy room', html`
			<div class="medals">${honors(p).map(([name, value, goal]) => html`<div class=${value >= goal ? 'earned' : ''}>
				<b>★</b> ${name} <strong>${value} / ${goal}</strong></div>`)}</div>
			<p>Win three solo fights with a monster to earn Aftershock. Clear its circuit for Gilded and an ending in Monster files.</p>
			<p>Unlock battle rules with 1, 3, 6 and 9 circuit stars. You have ${available.length} of ${rules.length} rules.</p>
			<p>Survival · ${levels.map((level, i) => level + ' ' + p.best[i]).join(' / ')}</p>
			${action('View monsters', back)}`);
		case 'battle': return shell('Battle', html`<div class="modes">${(['versus', 'local', 'endless', 'daily'] as const).map((mode, i) =>
			html`<button class="mode" style="background-image:url(./stage-${[0, 3, 1, 4][i]}.webp)" @click=${() => m.play(mode)}>
				<span>${modes[mode][0]}<small>${modes[mode][1]}</small></span></button>`)}</div>`);
		case 'checkpoint': return shell('Storm circuit', html`<div class="stack">
			${p.run ? html`<div class="resume">${portrait(p.run.hero, p.run.skin)}<div><h3>${monster(p.run.hero).name}</h3>
			<p>${levels[p.run.level]} · Relay ${p.run.index + 1}/9</p></div></div>` : nothing}
			${action('Continue circuit', m.resume)}${button('New circuit', () => go('pick'))}</div>`, true);
		case 'stage': return shell('Choose arena', html`
			<div class="stadiums">${stages.map((stage, i) => html`<button class=${i === s.stage ? 'chosen' : ''} aria-pressed=${i === s.stage} @click=${function() { s.stage = i; refresh(); }}>
				<img alt="" src="./stage-${i}.webp"><b>${stage}</b></button>`)}</div>
			<div class="bar">
			${choose('Rules', rule.name, function(dir) { s.rule = (s.rule + dir + available.length) % available.length; refresh(); })}
			${s.mode === 'local' ? choose('Pad 1', s.partner ? 'Keys + pad' : 'Two pads', function() { s.partner = !s.partner; refresh(); }) : difficulty}
			${action('Continue', next)}</div>
			<p class="rule">${rule.description} ${available.length < rules.length ? 'Next rule at ' + rules[available.length]?.stars + ' ★ in Storm circuit.' : ''}</p>`);
		case 'brief': return shell(s.mode === 'story' ? 'Relay ' + (s.index + 1) + ' / ' + chapter?.[0] : title, html`
			<div class="versus" style="background-image:url(./stage-${s.stage}.webp)">
				<div>${portrait(s.hero, s.skin)}<b>${player.name}</b></div><span>VS</span><div>${portrait(s.enemy, rivalSkin(s))}<b>${monster(s.enemy).name}</b></div>
			</div>
			<div class="story"><small>${stages[s.stage]} ${s.mode === 'story' ? '· ' + levels[s.level] : ''}</small>
			<p>${s.mode === 'story' ? chapter?.[2] : modes[s.mode][1]}</p>
			${rule.name !== 'Classic' ? html`<p><strong>${rule.name}</strong> · ${rule.description}</p>` : nothing}
			${s.mode === 'story' ? html`<strong>★ ${challenges[s.index]?.[0]}${p.stars[s.index] ? ' · Star earned' : ''}</strong>` : nothing}
			${s.mode === 'daily' ? html`<strong>Fight ${s.index + 1}/3 · ${time(s.time)} · ${p.day === dayNumber() ? 'Best ' + time(p.time) : 'Resets at 00:00 UTC'}</strong>` : nothing}
			${s.mode === 'endless' ? html`<strong>Fight ${s.index + 1} · Health ${Math.round(s.health * 100)}% · Best ${p.best[s.level]}</strong>` : nothing}
			${s.mode === 'local' ? html`<strong>${s.partner ? 'Pad 1 → P2' : 'Pad 1 → P1 · Pad 2 → P2'} · P1 uses WASD or touch · P2 uses arrows + digits</strong>` : nothing}
			</div>
			<div class="bar">${button('How to play', () => go('guide'))}
				${s.mode === 'training' ? button('Free practice', function() { s.lesson = 9; m.start(); }) : nothing}
				${action(s.mode === 'training' ? 'Guided drills' : 'Fight!', m.start)}</div>`);
		case 'replace': return shell('New circuit?', html`<div class="stack">
			<p>Starting over replaces the saved relay. Your victories, trophies and colors stay.</p>
			${action('Keep current run', back)}${button('Replace save', next)}</div>`, true);
		case 'mutation': return shell('Choose a mutation', html`<p>This upgrade lasts for the rest of your circuit.</p>
			<div class="mutations">${p.run ? options(p.run).map(id => html`<button @click=${() => m.mutate(id)}>${icon('storm')}<b>${genes[id]?.[0]}</b><p>${genes[id]?.[1]}</p></button>`) : nothing}</div>
			${button('Save & exit', () => go('home'))}`);
		case 'guide': return shell('Field manual', guide());
		case 'settings': {
			const volume = function(key: 'music' | 'effects', delta: number) {
				p[key] = Math.min(10, Math.max(0, p[key] + delta));
				p.mute = false;
				commit();
			};
			return shell('Options', html`<div class="stack">
				${choose('Music', p.mute ? 'Muted' : p.music, dir => volume('music', dir))}
				${choose('Effects', p.mute ? 'Muted' : p.effects, dir => volume('effects', dir))}
				${choose('Touch', ['Auto', 'Always', 'Off'][p.touch] ?? '', function(dir) { p.touch = (p.touch + dir + 3) % 3; commit(); })}
				${choose('Motion', p.reduced ? 'Reduced' : 'Full', function() { p.reduced = !p.reduced; commit(); })}
				${choose('Combat tips', s.hints ? 'On' : 'Off', function() { p.hints = s.hints = !s.hints; commit(); })}
				${button('How to play', () => go('guide'))}
				${button('Credits', () => go('credits'))}</div>`, true);
		}
		case 'credits': return shell('Credits', html`<h3>Monster Mashup</h3><p>DeeGee Games · Original browser arena fighter</p>
			<p>Key art and portraits created with OpenAI image generation. Procedural models and animation in Three.js. UI powered by lit-html. Bangers and Barlow under the SIL Open Font License.</p>
			<h3>Original score</h3><p>Out of the Deep · Riptide · Fault Line · Glacier Run · Night Market · High Above · Crown Breaker · King of the Coast · Undertow</p>`, true);
		case 'pause': return shell('Paused', html`<div class="stack">
			<p><strong>${player.special}</strong> · ${player.skill}</p>
			${s.picks.length ? html`<small>${s.picks.map(id => genes[id]?.[0]).join(' · ')}</small>` : nothing}
			${fight?.practice ? html`${button(s.lesson < 9 ? 'Free practice' : 'Guided drills', function() { s.lesson = s.lesson < 9 ? 9 : 0; m.retry(); })}
				${s.lesson === 9 ? choose('Rival', ['Idle', 'Guard', 'Attack', 'CPU'][s.dummy] ?? '', function(dir) { s.dummy = (s.dummy + dir + 4) % 4; refresh(); }) : nothing}` : nothing}
			${button('How to play', () => go('guide'))}${button('Options', () => go('settings'))}
			${s.mode !== 'daily' && s.mode !== 'endless' ? button('Restart bout', m.retry) : nothing}
			${button('Leave fight', () => go('exit'))}</div>`, true);
		case 'exit': return shell('Leave fight?', html`<div class="stack"><p>${s.mode === 'story' && s.saved ? 'Your current relay and mutations are saved.' : 'This will end the current run.'}</p>
			${action('Keep fighting', m.resume)}${button('Main menu', () => go('home'))}</div>`, true);
		case 'result': {
			if (!fight) return nothing;
			const local = s.mode === 'local';
			const draw = fight.winner === 'draw';
			const win = fight.winner === 0;
			const a = fight.pair[fight.winner === 1 && local ? 1 : 0];
			const again = s.mode === 'daily' || s.mode === 'endless';
			const label = draw ? 'Draw' : local ? (win ? 'P1 wins!' : 'P2 wins!') : win ? 'Victory!' : 'Defeat';
			return shell(label, html`<div class="result">
				${portrait(a.id, a.skin)}
				<div><small>${title} · ${time(fight.frame)}</small><h3>${monster(a.id).name}</h3>
				<p>${a.stats.hits} hits · ${a.stats.maxCombo} best combo · ${a.stats.parries} parries</p>
				${s.bonus ? html`<strong>★ ${challenges[s.index]?.[0]}${p.stars[s.index] ? ' · Star earned' : ''}</strong>` : nothing}
				${s.reward ? html`<p class="reward">${s.reward}</p>` : nothing}
				${again ? html`<p>${s.index + Number(win)} wins · ${s.mode === 'daily' ? time(s.time) : 'Best ' + p.best[s.level]}</p>` : nothing}
				${!win && !local ? html`<p>${a.stats.parries === 0 ? 'Guard just before a hit to stun your rival.' : 'Try a throw when your rival guards.'}</p>` : nothing}</div>
			</div><div class="bar">
				${button('Main menu', () => go('home'))}
				${local || s.mode === 'versus' ? button('Reselect', () => m.play(s.mode)) : nothing}
				${action(win && s.mode === 'story' ? s.complete ? 'Epilogue' : 'Evolve' : again ? win && !s.complete ? 'Next fight' : 'New run' : win || local ? 'Rematch' : 'Retry', next)}</div>`);
		}
		case 'ending': return shell('The storm returns', html`<div class="result">${portrait(s.hero, 2)}
			<div><h3>${player.name}</h3><p>The nine relays sing together. The sky engine turns, and the coast wakes.</p><p>${player.ending}</p>
			<strong>Storm circuit cleared · ${levels[s.level]}</strong></div></div>
			${action('Main menu', () => go('home'))}`);
		case 'failure': return shell('Arena unavailable', html`<p>WebGL 2 is needed for battles. Restore graphics acceleration or try another browser. Your local records are unchanged.</p>
			${action('Main menu', () => go('home'))}`, true);
		case 'match': return nothing;
	}
};
