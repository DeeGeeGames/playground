import { html, nothing } from 'lit-html';
import { deadline, chapters, classes, cost, tonnage, factions, hulls, launch, modes, nations, skirmish, survivors } from './campaign';
import { abilityName, combatStats } from './combat';
import { count, damageScale, difficulties, duration, formations, next, pct, type Game, type Page } from './state';
import { plot } from './plot';
import { icon, wordmark, type Icon } from './insignia';
import { guide, lessons, roles, skills } from './guide';
import type { createAudio } from './audio';

interface Option {
	label: string;
	run(delta: number): void;
	icon?: Icon;
	value?: string;
}

const cycle = function (label: string, value: string, run: Option['run']): Option {
	return { label, value, run };
};
const button = function (label: string, icon: Icon, run: Option['run']): Option {
	return { label, icon, run };
};
const index = function (current: number, delta: number, length: number) { return (current + delta + length) % length; };
const fullscreen = async function (game: Game) {
	try {
		if (document.fullscreenElement) await document.exitFullscreen();
		else await document.documentElement.requestFullscreen();
		game.notice = '';
	} catch { game.notice = 'Use a tap or click to authorize fullscreen in this browser.'; }
};

export const createMenu = function (g: Game, audio: ReturnType<typeof createAudio>, clear: () => void) {
	const go = function (page: Page, row = 0) { return function () { g.show(page, row); }; };
	let previous = 0, creditsRow = 0;
	const home = function (row = 0) {
		g.sortie = undefined;
		g.notice = '';
		g.show('home', row);
	};
	const back = function () {
		switch (g.page) {
			case 'home': break;
			case 'controls': case 'settings': g.notice = ''; g.show(g.sortie ? 'pause' : 'home', previous); break;
			case 'credits': g.show('settings', creditsRow); break;
			case 'squadron': g.show('briefing', 1); break;
			case 'briefing': home(); break;
			case 'skirmish': home(1); break;
			case 'hangar': home(2); break;
			case 'tactics': case 'pause': g.show('battle'); break;
			case 'result': home(); break;
			case 'retreat': g.show('pause', 4); break;
			case 'restart': g.show('pause', 1); break;
			case 'battle': g.show('pause'); break;
		}
	};
	const start = function () {
		const m = g.isStory ? g.mission : skirmish(g.skirmish);
		if (!m) return;
		g.sector = g.isStory ? g.choice : g.skirmish.sector;
		g.sortie = launch(m, damageScale[g.prefs.difficulty]);
		g.orbit = { yaw: 0, pitch: 0 };
		g.camera = 'Chase';
		clear();
		audio.cue('launch');
		g.show('battle');
	};
	const options = function (): Option[] {
		const { page, prefs, skirmish: match, sortie: s, player, target } = g;
		const ret = button('Back', 'back', back);
		const settings = button('Settings', 'settings', function () { previous = g.row; g.show('settings'); });
		const controls = button('Flight manual', 'book', function () { previous = g.row; g.help = 0; g.show('controls'); });
		const level = cycle('Difficulty', prefs.difficulty, d => { prefs.difficulty = next(difficulties, prefs.difficulty, d); g.save(); });
		const resume = button('Resume', 'start', go('battle'));
		switch (page) {
			case 'home': return [
				button(prefs.completed > 0 && prefs.completed < chapters.length ? 'Continue campaign' : 'Campaign', 'campaign', function () {
					g.isStory = true;
					g.squadron = undefined;
					g.choice = Math.min(prefs.completed, chapters.length - 1);
					g.show('briefing');
				}),
				button('Skirmish', 'fight', function () { g.isStory = false; g.show('skirmish'); }),
				button('Fleet archive', 'fleet', go('hangar')),
				controls, settings,
				button('Playground', 'exit', function () { window.location.href = '../../'; }),
			];
			case 'squadron': {
				const used = tonnage(g.draft), max = tonnage(g.budget);
				const rows = g.draft.map(function (hull, i) {
					const choices = hulls.filter(h => used - cost[hull] + cost[h] <= max);
					const label = i === 0 ? 'Flagship' : 'Wing ' + i;
					return cycle(label, hull + ' · ' + cost[hull], function (d) {
						g.draft[i] = next(choices, hull, d);
					});
				});
				if (used + 2 <= max && g.draft.length < 4) rows.push(button('Add frigate', 'fleet', function () { g.draft.push('frigate'); }));
				if (g.draft.length > 2) rows.push(button('Release last ship', 'exit', function () { g.draft.pop(); g.row = 0; }));
				return [
					...rows,
					button('Confirm squadron', 'start', function () { g.squadron = g.draft.slice(); g.show('briefing'); }),
					button('Restore default', 'settings', function () { g.draft = g.budget.slice(); g.row = 0; }),
					button('Cancel', 'back', back),
				];
			}
			case 'briefing': return [
				button('Launch mission', 'start', start),
				button('Assign ships', 'fleet', function () { g.draft = g.mission?.fleet.hulls.slice() ?? []; g.show('squadron'); }),
				...(prefs.completed ? [cycle('Mission', count(g.choice + 1) + ' / 09', d => { g.choice = index(g.choice, d, Math.min(chapters.length, prefs.completed + 1)); g.squadron = undefined; })] : []),
				level, ret,
			];
			case 'skirmish': return [
				button('Launch battle', 'start', start),
				cycle('Engagement', match.mode, d => { match.mode = next(modes, match.mode, d); }),
				cycle('Fleet', nations[match.faction], d => { match.faction = next(factions, match.faction, d); }),
				cycle('Flagship', match.ship, d => { match.ship = next(hulls, match.ship, d); }),
				cycle('Opponent', nations[match.enemy], d => { match.enemy = next(factions, match.enemy, d); }),
				cycle('Enemy lead', match.rival, d => { match.rival = next(hulls, match.rival, d); }),
				cycle('Sector', chapters[match.sector]?.sector ?? 'Ilex', d => { match.sector = index(match.sector, d, chapters.length); }),
				level, ret,
			];
			case 'hangar': return [
				cycle('Navy', nations[g.faction], d => g.cycleFlag(d)),
				cycle('Class', g.hull, d => g.cycleHull(d)), ret,
			];
			case 'pause': return [resume, button('Restart mission', 'fight', go('restart')), controls, settings, button('Return to title', 'exit', go('retreat'))];
			case 'retreat': return [button('Keep playing', 'back', go('battle')), button('Leave battle', 'exit', () => home())];
			case 'restart': return [button('Keep playing', 'back', go('battle')), button('Restart', 'fight', start)];
			case 'result': {
				const win = s?.outcome === 'victory';
				const more = win && g.isStory && g.choice < chapters.length - 1;
				return [
					...(more ? [button('Next mission', 'start', function () { g.sortie = undefined; g.choice++; g.squadron = undefined; g.show('briefing'); })] : []),
					...(win && g.isStory && !more ? [button('Finish campaign', 'campaign', () => home())] : []),
					button(win ? 'Replay' : 'Retry', 'fight', start),
					...(g.isStory ? [button('Mission briefing', 'fleet', function () { g.sortie = undefined; g.show('briefing'); })] : []),
					...(g.isStory ? [] : [button('Edit skirmish', 'settings', function () { g.sortie = undefined; g.show('skirmish'); })]),
					...(win && g.isStory && !more ? [] : [button('Return to title', 'back', () => home())]),
				];
			}
			case 'controls': return [
				cycle('Page ' + (g.help + 1) + ' / ' + lessons.length, lessons[g.help]?.title ?? '', d => { g.help = index(g.help, d, lessons.length); }), ret,
			];
			case 'settings': {
				const range = function (label: string, key: 'music' | 'sound' | 'sensitivity') {
					return cycle(label, (prefs[key] * 10) + '%', function (d) { prefs[key] = index(prefs[key], d, 11); g.save(); });
				};
				return [
					range('Music', 'music'), range('Effects', 'sound'), range('Look speed', 'sensitivity'),
					cycle('Pitch', prefs.invert ? 'Inverted' : 'Standard', () => { prefs.invert = !prefs.invert; g.save(); }),
					...(document.fullscreenEnabled ? [button(document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen', 'fleet', () => { void fullscreen(g); })] : []),
					button('Credits', 'info', function () { creditsRow = g.row; g.show('credits'); }),
					...(!g.saved && g.loaded ? [button('Retry save', 'start', function () {
						g.save();
						g.notice = g.saved ? 'Flight log saved.' : 'Save failed. Keep this tab open.';
					})] : []), ret,
				];
			}
			case 'credits': return [ret];
			case 'tactics': {
				if (!player || !s) return [resume];
				const { battle, asset } = s;
				const system = battle.system;
				const strength = target && system !== 'hull' ? ' · ' + pct(target.systems[system]) : '';
				return [
					resume,
					...(g.canOrder ? [cycle('Helm', player.name + ' · ' + pct(player.hp / player.maxHp), d => g.command('transfer', d))] : []),
					cycle('Target', target ? target.name + ' · ' + pct(target.hp / target.maxHp) : 'Scanning', d => g.command('target', d)),
					cycle('Aim at', system + strength, d => g.command('system', d)),
					...(g.canOrder ? [cycle('Wing order', battle.order === 'guard' && asset ? 'Guard ' + asset.name : formations[battle.order], d => g.command('order', d))] : []),
					cycle('Power', player.power, d => g.command('power', d)),
					cycle('Repair', player.repair, d => g.command('repair', d)),
					cycle('Auto helm', battle.auto ? 'On' : 'Off', d => g.command('auto', d)),
					cycle('Camera', g.camera, d => g.command('camera', d)),
				];
			}
			case 'battle': return [];
		}
	};
	const choose = function (row: number, delta: number) {
		const entry = options()[row];
		if (!entry) return;
		g.row = row;
		audio.cue(entry.value ? 'move' : entry.label === 'Back' ? 'back' : 'select');
		entry.run(delta);
	};
	const action = function (command: string) {
		if (g.page === 'battle') {
			if (g.sortie?.outcome) return;
			g.command(command);
			audio.cue('order');
			return;
		}
		if (command === 'back') { audio.cue('back'); back(); return; }
		const rows = options();
		if (command === 'accept') choose(g.row, 1);
		if (command === 'up' || command === 'down') {
			g.row = index(g.row, command === 'down' ? 1 : -1, rows.length);
			audio.cue('move');
		}
		if (command === 'left' || command === 'right') {
			const delta = command === 'right' ? 1 : -1;
			if (g.page === 'home') { g.cycleFlag(delta); audio.cue('move'); }
			else if (rows[g.row]?.value) choose(g.row, delta);
			else if (g.page === 'briefing' && g.prefs.completed) choose(2, delta);
		}
	};
	const menu = function () {
		const title = g.page === 'home';
		const pad = g.device === 'pad';
		const rows = options();
		const footer = g.device === 'touch' ? nothing : html`
			<footer>
				<span><kbd>${pad ? '✛' : '↑ ↓'}</kbd> Navigate</span>
				<span><kbd>${pad ? 'A' : 'Enter'}</kbd> Select</span>
				${title ? html`<span><kbd>← →</kbd> Preview fleet</span>` : html`<span><kbd>${pad ? 'B' : 'Esc'}</kbd> Back</span>`}
			</footer>`;
		return html`<div class="menu ${g.page} ${g.sortie ? 'overlay' : ''}">
			<section><div class="page">
				${title ? wordmark : heading(g)}
				${audio.blocked && (title || g.page === 'briefing' || g.page === 'pause' || g.page === 'skirmish')
					? html`<button class="audio-prompt" @click=${audio.unlock}>Browser muted · Click or tap here for sound</button>` : nothing}
				${g.notice ? html`<p class="warning">${g.notice}</p>` : nothing}
				${!g.saved ? html`<p class="warning">${g.loaded
					? 'Progress is temporary. Retry saving in Settings.'
					: 'Could not read the flight log. Progress is temporary. Existing saves are untouched.'}</p>` : nothing}
				<nav>${rows.map((row, i) => html`
					${g.page === 'controls' && i === 1 ? html`<div class="guide">${guide(g.help)}</div>` : nothing}
					<button class="option ${i === g.row ? 'selected' : ''} ${row.value ? 'adjust' : ''}"
						@pointermove=${(e: PointerEvent) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && g.row !== i) { g.row = i; audio.cue('move'); } }}
						@click=${(e: MouseEvent) => choose(i, e.target instanceof Element && e.target.closest('.prev') ? -1 : 1)}>
						${row.icon ? icon(row.icon) : nothing}<span>${row.label}</span>
						${row.value ? html`<i class="prev">‹</i><b>${row.value}</b><i>›</i>` : html`<i class="chevron"></i>`}
					</button>`)}
				</nav>
			</div>${g.page === 'tactics' ? plot(g, rows[g.row]?.label ?? '') : nothing}</section>
			${title ? html`<div class="flag">
				<button @click=${() => action('left')}>‹</button>
				<div><small>${nations[g.faction]}</small><strong>${classes[g.faction].cruiser} <em> / </em> Cruiser</strong></div>
				<button @click=${() => action('right')}>›</button>
			</div>` : nothing}
			${footer}
		</div>`;
	};
	return { menu, action };
};

const titles = {
	squadron: 'Assign ships',
	home: '', briefing: 'Campaign', skirmish: 'Skirmish', controls: 'Flight manual', settings: 'Settings', credits: 'Credits', hangar: 'Fleet archive',
	battle: '', result: 'After action', pause: 'Paused', tactics: 'Orders', retreat: 'Leave battle?', restart: 'Restart?',
};
const commendation = function (rank: number) {
	const level = difficulties[rank - 1];
	return html`<div class="honor ${level ? 'earned' : ''}">
		<i>✦</i>${level ? 'All ships home · ' + level : 'Bring every squadron ship home to earn a star.'}
	</div>`;
};
const heading = function (g: Game) {
	const { page, mission: m, sortie: s, skirmish: match } = g;
	if (page === 'briefing' && m) return html`
		<small>Mission ${count(g.choice + 1)} / 09 &nbsp; · &nbsp; ${m.sector}</small>
		<h1>${m.title}</h1>
		<div class="route">${chapters.map((_, i) => html`<i class=${i === g.choice ? 'current' : i < g.prefs.completed ? 'done' : ''}>${g.prefs.honors[i] ? '✦' : ''}</i>`)}</div>
		<p>${m.brief}</p>
		<p class="objective">${m.objective}</p>
		${commendation(g.prefs.honors[g.choice] ?? 0)}
		<small>${nations[m.fleet.faction]} &nbsp; / &nbsp; ${m.fleet.hulls.length} ships</small>`;
	if (page === 'squadron' && m) {
		const focused = g.draft[g.row];
		return html`<small>${nations[m.fleet.faction]} · Mission ${count(g.choice + 1)}</small>
			<h1>Assign ships</h1>
			<small>Command points &nbsp; ${tonnage(g.draft)} / ${tonnage(g.budget)}</small>
			<p>${focused ? roles[focused] : 'Swap ships within budget. Keep two to four ships on duty.'}</p>
			<div class="loadout">${focused ? classes[m.fleet.faction][focused] + ' · ' + combatStats(focused, m.fleet.faction).hp + ' hull · ' + combatStats(focused, m.fleet.faction).shield + ' per arc' : g.draft.length + ' ships assigned'}</div>`;
	}
	if (page === 'hangar') {
		const stat = combatStats(g.hull, g.faction);
		return html`<small>Fleet archive &nbsp; / &nbsp; ${g.hull}</small>
			<h1>${classes[g.faction][g.hull]}</h1>
			<p>${roles[g.hull]} ${skills[g.faction]}</p>
			<dl>${[['Hull', stat.hp], ['Shield per arc', stat.shield], ['Top speed', stat.speed.toFixed(1) + ' km/s'], ['Beam', stat.beam.toFixed(1)], ['Torpedo', stat.torpedo.toFixed(1)]].map(([k,v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`;
	}
	if (page === 'result' && s) {
		const win = s.outcome === 'victory', survival = s.mission.goal === 'survival';
		const b = s.battle, finale = win && g.isStory && g.choice === chapters.length - 1;
		const returned = survivors(s).length;
		const losses = b.ships.filter(ship => ship.side === 'fleet' && ship.hp <= 0).map(ship => ship.name);
		const loss = s.asset && s.asset.hp <= 0 ? s.asset.name + ' was destroyed. ' + (b.order === 'guard'
			? 'Use the red lines in Orders to find attackers. Disable their weapons before they can fire again.'
			: 'Send your wing to Guard before attackers close. Check the red lock lines in Orders.') :
			s.mission.goal === 'hunt' && s.ended && s.ended >= deadline ? 'The extraction completed. Focus fire on The Bailiff.' :
			'Your last ship was lost. Turn a fresh blue arc into incoming fire or target weapons to silence the guns.';
		return html`<small>${s.mission.title} &nbsp; / &nbsp; ${duration(s.ended ?? b.time)}</small>
			<h1>${survival ? 'Wave ' + (s.wave + 1) : finale ? 'Campaign complete' : win ? 'Victory' : 'Defeat'}</h1>
			<p>${survival ? 'Waves cleared · ' + s.wave + ' / Best · ' + g.prefs.record : win ? s.mission.report : loss}</p>
			${win && g.isStory ? commendation(returned === s.mission.fleet.hulls.length ? g.rank : 0) : nothing}
			${finale ? html`<p class="objective">Campaign stars · ${g.prefs.honors.filter(Boolean).length} / ${chapters.length}
				&nbsp; · &nbsp; Admiral · ${g.prefs.honors.filter(rank => rank === difficulties.length).length}</p>` : nothing}
			${losses.length && !survival ? html`<p class="warning">Lost · ${losses.join(', ')}</p>` : nothing}
			<small>${returned} / ${s.mission.fleet.hulls.length} ships returned
			${g.isStory && win && g.saved ? ' · Progress saved' : ''}</small>`;
	}
	const p = g.player;
	return html`<small>Meridian Fall &nbsp; / &nbsp; ${s ? s.mission.sector : 'Fleet Command'}</small><h1>${titles[page]}</h1>
		${page === 'skirmish' ? html`<p>${({
			Duel: 'One ship against one. No reinforcements.',
			Squadron: 'Lead four ships against a rival squadron.',
			Armada: 'Eight ships per side. Command four with four allied escorts.',
			Survival: 'Repel waves with field repairs between fights. Best · ' + g.prefs.record,
		})[match.mode]}</p>` : nothing}
		${page === 'tactics' && p ? html`<small>${p.name} &nbsp; / &nbsp; ${pct(p.hp / p.maxHp)} hull · ${abilityText(p)}</small>
			<p class="systems">Engines ${pct(p.systems.engines)} · Shields ${pct(p.systems.shields)} · Weapons ${pct(p.systems.weapons)}</p>` : nothing}
		${page === 'credits' ? html`<p>Meridian Fall · DeeGee Games</p><p>Built with ECSpresso, Three.js and Lit. Barlow type by Jeremy Tribby, licensed under the <a href="./Barlow-OFL.txt" target="_blank">SIL Open Font License</a>.</p>` : nothing}
		${page === 'retreat' || page === 'restart' ? html`<p>This battle will be lost. Completed missions will stay unlocked.</p>` : nothing}`;
};

const abilityText = function (ship: NonNullable<Game['player']>) {
	return abilityName[ship.faction]
		+ (ship.active ? ' active' : ship.cooldown ? ' ' + Math.ceil(ship.cooldown) + 's' : ' ready');
};
