import { html, nothing } from 'lit-html';
import { chassis, classes, roster, spec, systems, weapons, weight } from './arsenal';
import { Battle, difficulties, modes, objective } from './battle';
import type { Action, Device } from './input';
import { mapNames } from './maps';
import type { Profile } from './profile';

type Page = 'title' | 'setup' | 'settings' | 'guide' | 'record' | 'pause' | 'battle' | 'result' | 'leave' | 'restart';
type Row = { label: string; run: (change: number) => void; value?: string; sub?: string; disabled?: boolean };
const wrap = function (n: number, max: number) { return (n + max) % max; };
const seconds = function (t: number) { return (t / 10).toFixed(1) + ' s'; };
const badge = html`<svg class="badge" viewBox="0 0 60 42"><path fill="currentColor" d="M1 3h13l16 20L46 3h13L30 40zM21 3h18l-9 11z"/></svg>`;
export const medal = function (map: number, mode: number) { return 1 << (mode * 3 + map); };

export const createMenu = function (pilot: Profile, signal: (nav: boolean) => void, clear: () => void) {
	const { setup, settings, records } = pilot;
	let page: Page = 'title', row = 0, previous = 0;
	let battle: Battle | undefined;
	let note = '', help = 0;
	let seed = 1, reward = '';
	const show = function (next: Page, index = 0) {
		row = index;
		page = next;
		note = '';
		if (page === 'title' || page === 'setup') battle = undefined;
		clear();
	};
	const back = function () {
		if (page === 'pause') show('battle');
		else if (page === 'leave' || page === 'restart') show('pause', page === 'leave' ? 4 : 3);
		else if (page === 'result') show('setup');
		else if (page === 'setup') show('title');
		else if (page !== 'title') show(battle ? 'pause' : 'title', previous);
	};
	const submenu = function (to: Page) {
		previous = row;
		show(to);
	};
	const deploy = function (retry = false) {
		if (!retry) seed = Math.floor(Math.random() * 4294967295);
		pilot.save();
		battle = new Battle({ ...setup }, seed);
		show('battle');
	};
	const record = function (b: Battle) {
		if (b.outcome === 'won') {
			reward = records.medals & medal(setup.map, setup.mode) ? 'Sector defended' : 'Sector insignia earned';
			records.wins++;
			records.medals |= medal(setup.map, setup.mode);
			const ticks = Math.ceil(b.time * 10);
			if (setup.mode === 0 && (!records.best || ticks < records.best)) {
				if (records.best) reward += ' • New personal best';
				records.best = ticks;
			}
		}
		records.kills += b.kills;
		records.captures += b.captures;
		pilot.save();
	};
	const full = async function () {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
			note = '';
		} catch { note = 'For fullscreen, click or tap this row.'; }
	};
	const guide: Row = { label: 'Pilot manual', run: () => { help = 0; submenu('guide'); } };
	const options: Row = { label: 'Settings', run: () => submenu('settings') };
	const exit: Row = { label: 'Back', run: back };
	const rows = function (): Row[] {
		switch (page) {
			case 'title': return [
				{ label: 'Instant Action', run: () => show('setup') },
				{ label: 'Campaign', sub: 'Coming soon', disabled: true, run: () => {} },
				guide, options,
				{ label: 'Service record', run: () => submenu('record') },
				{ label: 'Playground', run: () => location.assign('../../') },
			];
			case 'setup': return [
				{ label: 'Deploy', run: () => deploy() },
				{ label: 'Operation', value: modes[setup.mode] ?? '', run: d => { setup.mode = wrap(setup.mode + d, 3); } },
				{ label: 'Arena', value: mapNames[setup.map] ?? '', run: d => { setup.map = wrap(setup.map + d, 3); } },
				{ label: 'Chassis', value: spec(setup.frame).name, run: d => { setup.frame = wrap(setup.frame + d, roster.length); } },
				{ label: 'Class', value: classes[weight(setup.frame)], run: d => { setup.frame = [0, 8, 14, 24, 32, 34][wrap(weight(setup.frame) + d, classes.length)] ?? 14; } },
				...(setup.mode === 1 ? [{ label: 'Rival', value: spec(setup.rival).name, run: (d: number) => { setup.rival = chassis[wrap(chassis.indexOf(setup.rival) + d, chassis.length)] ?? 24; } }] : []),
				{ label: 'Eject suit', value: spec(setup.suit).name, run: () => { setup.suit = setup.suit === 32 ? 33 : 32; } },
				{ label: 'Difficulty', value: difficulties[setup.level] ?? '', run: d => { setup.level = wrap(setup.level + d, 3); } },
				exit,
			];
			case 'settings': return [
				{ label: 'Effects', value: settings.volume * 10 + '%', run: d => { settings.volume = wrap(settings.volume + d, 11); } },
				{ label: 'Music', value: settings.music * 10 + '%', run: d => { settings.music = wrap(settings.music + d, 11); } },
				{ label: 'Aim speed', value: settings.sensitivity + ' / 10', run: d => { settings.sensitivity = wrap(settings.sensitivity - 1 + d, 10) + 1; } },
				{ label: 'Invert Y', value: settings.invert ? 'On' : 'Off', run: () => { settings.invert = !settings.invert; } },
				{ label: 'Pilot tips', value: settings.hints ? 'On' : 'Off', run: () => { settings.hints = !settings.hints; } },
				...(document.fullscreenEnabled ? [{ label: document.fullscreenElement ? 'Windowed' : 'Fullscreen', run: () => { void full(); } }] : []),
				exit,
			];
			case 'guide': return [
				{ label: 'Page', value: ['Controls', 'Gunnery', 'Capture', 'Operations'][help] ?? '', run: d => { help = wrap(help + d, 4); } }, exit,
			];
			case 'record': return [exit];
			case 'pause': return [
				{ label: 'Resume', run: back }, guide, options,
				{ label: 'Restart', run: () => show('restart') },
				{ label: 'End sortie', run: () => show('leave') },
			];
			case 'restart': case 'leave': return [
				{ label: 'Cancel', run: back },
				{ label: page === 'leave' ? 'Leave battle' : 'Restart battle', run: () => page === 'leave' ? show('title') : deploy(true) },
			];
			case 'result': return [
				{ label: 'Rematch', run: () => deploy(true) },
				{ label: 'Change setup', run: () => show('setup') },
				{ label: 'Main menu', run: () => show('title') },
			];
			case 'battle': return [];
		}
	};
	const choose = function (item: Row, index: number, d: number) {
		if (item.disabled) return;
		row = index;
		signal(!!item.value);
		item.run(d);
		if (item.value && (page === 'settings' || page === 'setup')) pilot.save();
	};
	const action = function (a: Action) {
		if (page === 'battle') {
			if (!battle?.outcome && (a === 'pause' || a === 'disconnect')) {
				if (battle) {
					battle.player.charge = 0;
					battle.board = 0;
				}
				show('pause');
				if (a === 'disconnect') note = 'Controller disconnected';
			}
			return;
		}
		if (a === 'back') { signal(false); back(); return; }
		const choices = rows();
		if (a === 'up' || a === 'down') {
			do { row = wrap(row + (a === 'up' ? -1 : 1), choices.length); } while (choices[row]?.disabled);
			signal(true);
			return;
		}
		const item = choices[row];
		if (item && (a === 'ok' || item.value && (a === 'right' || a === 'left'))) choose(item, row, a === 'left' ? -1 : 1);
	};
	const heading = function () {
		switch (page) {
			case 'setup': return 'Instant Action';
			case 'settings': return 'Settings';
			case 'guide': return 'Pilot manual';
			case 'record': return 'Service record';
			case 'pause': return 'Paused';
			case 'result': return battle?.outcome === 'won' ? 'Sector won' : 'Pilot lost';
			case 'restart': return 'Restart?';
			case 'leave': return 'Withdraw?';
			default: return '';
		}
	};
	const guideBody = function (device: Device) {
		const touch = device === 'touch', pad = device === 'pad';
		const binds = pad ? ['LS / RS', 'LT / RT', 'LB / RB', 'X / B', 'Hold Y', 'Menu'] :
			touch ? ['Left / drag right', 'Auto / Fire', 'Jets / Swap', 'System / ↶', 'Hold Eject or Board', 'Ⅱ'] :
				['WASD / mouse or arrows', 'Right / left click • K / J', 'Space / Q or wheel', 'E / Shift', 'Hold F', 'Esc or P'];
		switch (help) {
			case 0: return html`<h3>${pad ? 'Gamepad' : touch ? 'Touch' : 'Keyboard + mouse'}</h3>
				${['Move / Aim', 'Track / Fire', 'Jets / Weapon', 'System / U-turn', 'Eject / Board', 'Pause'].map((name, i) => html`<div class="binding">${name}<b>${binds[i]}</b></div>`)}
				<p>${pad ? 'Use the D-pad to change rows and values. A selects. B returns.' : touch ? 'Drag while firing to adjust aim. Use both thumbs to dodge and fire.' : 'Click in battle to capture the pointer. Drag to aim if capture is unavailable.'}</p>`;
			case 1: return html`<h3>Keep moving</h3><p>Turn toward a red contact. Track it, strafe, then fire when the brackets close. Release charged shots at full power.</p>
				<p>Stop firing to vent heat. Overheating locks all three guns. Use jets for a clear shot over cover and land to refill.</p>
				<p>Blow up red tanks near rivals. Collect green wreck cores in a mech to repair 72 armor and boost firepower for 7 seconds.</p>`;
			case 2: return html`<h3>Take their seat</h3><p>Eject by holding ${pad ? 'Y' : touch ? 'Eject' : 'F'}. A destroyed mech ejects you automatically with a brief shield. Losing your suit ends the battle.</p>
				<p>Bring a rival to half armor. Close to 15 m with a clear path, release, then hold ${pad ? 'Y' : touch ? 'Board' : 'F'} until linked. Captured mechs regain armor. An empty mech can be boarded at any health.</p>`;
			default: return html`<h3>Win all nine sectors</h3><p>Strike • Defeat three waves, including an assault ace. Use the lull between waves to recover.</p>
				<p>Duel • Pick a single rival. Steal their mech or destroy it.</p><p>Uplink • Reach the blue circle and hold it for 40 seconds total. Leave to repair if needed.</p>`;
		}
	};
	const body = function (device: Device) {
		switch (page) {
			case 'setup': return html`<p class="goal">${objective(setup)}</p>`;
			case 'pause': return html`<p>${objective(setup)}</p>`;
			case 'guide': return guideBody(device);
			case 'restart': case 'leave': return html`<p>This sortie’s progress will be lost. Completed results are safe.</p>`;
			case 'record': return html`<h3>${records.wins} wins · ${records.kills} kills · ${records.captures} captures</h3>
				<p>Best Strike • ${records.best ? seconds(records.best) : 'Unranked'}</p>
				${modes.map((mode, i) => html`<div class="binding">${mode}<div>${mapNames.map((map, j) =>
					html`<span class=${records.medals & medal(j, i) ? 'earned' : 'blank'}>${map}</span>`)}</div></div>`)}
				<p>Win each operation in every arena. Results save locally after battle.</p>
				<h3>Credits</h3><p>DeeGee Games · Three.js · ECSpresso · Lit<br>Russo One · Chakra Petch · Barlow<br>Original score generated with Sound</p>`;
			case 'result': return battle ? html`<h3>${modes[setup.mode]} / ${mapNames[setup.map]} / ${difficulties[setup.level]}</h3>
				<p>${battle.outcome === 'won' ? reward : 'Your powered suit was destroyed'} • ${seconds(Math.ceil(battle.time * 10))}</p>
				<div class="binding">Mechs destroyed <b>${battle.kills}</b></div><div class="binding">Captured <b>${battle.captures}</b></div>
				<p>${setup.mode === 2 ? Math.floor(battle.held) + ' s on uplink' : setup.mode === 0 ? 'Wave ' + battle.wave + ' of 3' : spec(setup.rival).name + ' duel'} · ${battle.outcome === 'won' ? 'See your service record for medals.' : 'Try a fresh chassis or take a weakened target.'}</p>` : nothing;
			default: return nothing;
		}
	};
	const loadout = function () {
		const s = spec(setup.frame);
		return html`<aside><h3>${s.role} / ${s.hp} ARM · ${s.speed} M/S · ${s.jets} S JETS</h3>
			${s.guns.map(g => html`<div><b>${weapons[g].name}</b> ${weapons[g].detail}</div>`)}
			<div><b>${s.system}</b> ${systems[s.system]}</div></aside>`;
	};
	const menu = function (device: Device, suspended: boolean) {
		const title = page === 'title';
		return html`<div class="menu ${page}">
			<section>
				${title ? html`<div class="mark">${badge} DEEGEE GAMES</div><h1>BREAK<span>IRON</span></h1>` :
					html`<div class="mark">${badge} BREAKIRON</div><h2>${heading()}</h2>`}
				${body(device)}
				${note || pilot.warning || suspended ? html`<p class="warning">${note || pilot.warning || 'Click or tap to enable browser audio.'}</p>` : nothing}
				<nav>${rows().map((item, index) => html`<button ?disabled=${item.disabled} class="${index === row ? 'selected' : ''}"
					@pointerenter=${(e: PointerEvent) => { if (e.pointerType === 'mouse' && !item.disabled) row = index; }}
					@click=${(e: MouseEvent) => choose(item, index, e.target instanceof Element && e.target.closest('.prev') ? -1 : 1)}>
					${item.label}${item.value ? html`<strong><i class="prev">‹</i>${item.value}<i>›</i></strong>` :
					item.sub ? html`<small>${item.sub}</small>` : html`<i class="arrow">››</i>`}</button>`)}</nav>
				${page === 'setup' ? loadout() : nothing}
			</section>
			<footer>${device === 'pad' ? '✚  Navigate    A  Select    B  Back' : device === 'touch' ? 'Tap to select' : '↑ ↓  Navigate    ← →  Change    Enter  Select    Esc  Back'}</footer>
		</div>`;
	};
	return { action, record, result: () => show('result'), menu, get page() { return page; }, get row() { return row; }, get battle() { return battle; } };
};
