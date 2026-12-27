import { html } from 'lit-html';
import type { Records, Sound } from './campaign';
import { names } from './europe';
import {
	counterattack, defense, duration, held, maxDefense, minimumHeld, missions, reservePower, resolve,
	type Game, type Mission, type Report,
} from './game';
import { objective, turnNumber, type Device } from './panel';
import { icon, insignia } from './symbols';

export type Menu = 'title' | 'orders' | 'help' | 'history' | 'result' | 'commit' | 'operations' | 'restart' | 'settings';

const consequences = function (hit: Report, final: boolean) {
	const stopped = hit.power <= hit.defense;
	return html`
		${!final && hit.followUp ? html`<span class=${stopped ? 'secure' : 'risk'}>
			${stopped ? 'Offensive stalled · 1 fewer attack' : `Offensive advances on ${names[hit.followUp.to]}`}
		</span>` : ''}
		${hit.liberated ? html`<span class="secure">${names[hit.from]} liberated</span>` : ''}`;
};

export const summary = function (hits: readonly Report[], final = false) {
	return hits.map(hit => html`<span class=${hit.power <= hit.defense ? 'secure' : 'risk'}>
		${names[hit.to]} ${hit.power <= hit.defense ? 'held' : 'fell'}
	</span>${consequences(hit, final)}`);
};

const history = function (game: Game) {
	return html`
		<h2>Battle log</h2>
		${game.reports.length ? game.reports.map((report, i) => html`
			<h3>Turn ${turnNumber(i + 1)}</h3>
			${report.map(hit => html`<p>${names[hit.from]} (${hit.power}) → ${names[hit.to]} (${hit.defense})
				<strong class=${hit.power <= hit.defense ? 'secure' : 'risk'}>${hit.power <= hit.defense ? 'Held' : 'Fell'}</strong>
				${consequences(hit, game.result !== 'playing' && game.turn === i + 1)}</p>`)}
		`).reverse() : html`<p>End your first turn to see battle results.</p>`}`;
};

const manual = function (game: Game, device: Device) {
	return html`
		<h2>How to play</h2>
		<p>${objective(game)} and keep at least ${minimumHeld} countries through turn ${duration}.</p>
		<h3>${icon('alien')} Stop the spread</h3>
		<p>Select an attack to inspect its target. Match or beat the red attack number with the country's shield. All attacks resolve together. Fallen countries can attack across land borders.</p>
		<h3>${icon('signal')} Break an offensive</h3>
		<p>A dashed arrow shows where the aliens will strike next turn if the first country falls. Hold it and face one fewer attack next turn.</p>
		<h3>${icon('build')} Build a defense</h3>
		<p>Fortify adds 1 permanent defense for 1 supply, up to ${maxDefense} defense. You earn 1 supply each turn. Save unused supplies for later.</p>
		<h3>${icon('reserve')} Send the reserve</h3>
		<p>Your reserve adds ${reservePower} defense wherever it stands. Select a friendly neighbor to send it there for free, once per turn. If overrun, it retreats to an allied neighbor or is lost.</p>
		<h3>${icon('next')} Counterattack</h3>
		<p>Win by at least 1 with the reserve present. At turn end you can send it into the attacking country, restoring that country to 1 base defense. You can do this once per mission. The three starting infestations are permanent.</p>
		<h3>Operations</h3>
		<p>Retry repeats the same invasion if you give the same orders. Choose New mission for a fresh invasion. Win with 12, 15 or all 17 friendly countries to earn one, two or three stars.</p>
		<h3>Controls</h3>
		<p>${device === 'pad' ? 'D-pad or left stick selects · LB/RB cycle targets · A fortifies or confirms · X moves reserve · B undoes · Y ends turn · triggers zoom · L3 fits map · R3 help · View log · Start menu · Up/down select · Left/right scroll text' :
			device === 'touch' ? 'Tap a country or attack to select it. Drag to pan and pinch to zoom. Tap the curved arrow to undo an order.' :
			'Arrows or WASD select · Q/E cycle targets · F fortifies · M moves reserve · U undoes · Space ends turn · Enter confirms · Drag to pan · Scroll or +/− to zoom · 0 fits map · H help · L log · Esc menu · Left/right scroll text'}</p>
		<h3>Credits</h3>
		<p>Continental Defense by DeeGee Games. Map data and relief by Natural Earth. Barlow type by Jeremy Tribby.</p>`;
};

const stars = function (count: number) {
	return html`<span class="stars">${[minimumHeld, 15, 17].map(goal =>
		html`<span class=${count >= goal ? 'earned' : ''}>${icon('objective', 18)}</span>`)}</span>`;
};

const outcome = function (game: Game) {
	const lost = game.mission.protect.filter(id => game.infested.includes(id));
	const count = held(game);
	if (game.result !== 'lost') return `${count} countries held`;
	return [
		lost.length ? `${lost.map(id => names[id]).join(' and ')} lost` : '',
		count < minimumHeld ? `${count} held, ${minimumHeld} needed` : '',
	].filter(Boolean).join(' · ');
};

const debrief = function (game: Game, records: Records) {
	const won = game.result === 'won';
	const hits = game.reports.flat();
	const saved = game.reports.slice(0, -1).flat().find(hit => hit.liberated);
	const best = records[game.mission.reserve];
	const count = held(game);
	const stopped = hits.filter(hit => hit.followUp && hit.power <= hit.defense).length;
	const repelled = hits.filter(hit => hit.power <= hit.defense).length;
	return html`
		<div class="ribbon ${won ? 'secure' : 'risk'}">${insignia}
			<div>Operation ${game.mission.name} · Turn ${turnNumber(game.turn)}
				<h2>${won ? 'Line held' : 'Defense collapsed'}</h2>
			</div>
		</div>
		<p>${won ? `${game.mission.protect.map(id => names[id]).join(' and ')} survived all ${duration} turns.` : outcome(game)}</p>
		<div class="record">${stars(won ? count : 0)} <b>${count} held</b> ${best ? `Best ${best}/17` : 'Win to earn stars'}</div>
		<p>${repelled} attack${repelled === 1 ? '' : 's'} repelled · ${stopped} offensive${stopped === 1 ? '' : 's'} stopped</p>
		${saved ? html`<p class="liberation">${names[saved.from]} liberated by the reserve</p>` : ''}
		<div class="results">${summary(game.reports.at(-1) ?? [], true)}</div>
		<p class="next-goal">${won ? count === 17 ? 'All 17 countries secured.' : `Hold ${count < 15 ? 15 : 17} countries for the next star.`
			: 'Retry the same invasion to change your orders.'}</p>`;
};

const commitment = function (game: Game) {
	const attack = counterattack(game);
	const hold = resolve(game);
	const counter = resolve(game, 'counterattack');
	return html`<div class="dialog-copy">
		<div class="eyebrow">Turn ${turnNumber(game.turn)}${attack ? ' · Once per mission' : ''}</div>
		<h2>${attack ? 'Counterattack?' : 'Defense will collapse'}</h2>
		${attack ? html`
			<div class="counter-route">${icon('reserve')} ${names[attack.to]} ${icon('arrow')} ${names[attack.from]}</div>
			<p>${names[attack.to]} holds ${defense(game, attack.to)}–${attack.power}. Advancing restores
				${names[attack.from]} to 1 base defense and moves your reserve’s +${reservePower} there.</p>
			<p class=${counter.result === 'lost' ? 'risk' : 'secure'}>Retake · ${outcome(counter)}</p>` : ''}
		<p class=${hold.result === 'lost' ? 'risk' : ''}>${attack ? 'Hold · ' : ''}${outcome(hold)}</p>
		${hold.result === 'lost' && counter.result === 'lost' ? html`<p>These orders will end the mission.</p>` : ''}
	</div>
	<div class="menu-actions">
		${attack ? html`<button class="end" data-action="counterattack">Retake ${names[attack.from]}</button>` : ''}
		<button data-action="hold">${attack ? 'Hold position' : 'End mission in defeat'}</button>
		<button data-action="close">Back to orders</button>
	</div>`;
};

const operations = function (records: Records) {
	return html`<div class="dialog-copy">
		<h2>New mission</h2>
		<p>Choose an operation for a fresh invasion. Win with 12, 15 or 17 countries held to earn stars.</p>
	</div>
	<div class="menu-actions">
		${missions.map(mission => html`<button class="operation" data-action=${mission.reserve}>
			<span>${mission.name}<small>${mission.protect.map(id => names[id]).join(' & ')}</small></span>
			<span>${stars(records[mission.reserve] ?? 0)}<small>${records[mission.reserve] ? `Best ${records[mission.reserve]}/17` : 'No victory yet'}</small></span>
		</button>`)}
		<button data-action="close">Back</button>
	</div>`;
};

interface Options {
	device: Device;
	sound: Sound;
	fullscreen: string | undefined;
	records: Records;
	volume: number;
	blocked: boolean;
	pending: Mission | undefined;
	local: boolean;
	inProgress: boolean;
}

const storageWarning = html`<p class="risk">Progress is temporary. Your last save is untouched.</p>`;

const contents = function (menu: Menu, game: Game, options: Options) {
	const { device, sound, fullscreen, records, pending, local } = options;
	if (menu === 'title') {
		const { mission, turn, result } = game;
		const [first, second] = mission.opening;
		const resume = options.inProgress;
		return html`<div class="dialog-copy">
			<img class="cover" src="./cover.webp">
			<h2>Continental Defense</h2>
			<div class="operation-name">${mission.name} · Turn ${turn} / ${duration}</div>
			${!local ? storageWarning : ''}
			${result !== 'playing' ? html`<p>${outcome(game)} · ${result === 'won' ? 'Victory' : 'Defeat'}</p>`
				: html`<p>Hold at least ${minimumHeld} countries for ${duration} turns, including ${mission.protect.map(id => names[id]).join(' and ')}.</p>
					${resume ? html`<p>${held(game)} countries held · ${game.supplies} ${game.supplies === 1 ? 'supply' : 'supplies'} left</p>
						<p>${game.reserve ? 'Reserve in ' + names[game.reserve] : 'Reserve lost'} · ${game.attacks.length} incoming attacks</p>`
						: html`<p>Aliens are attacking ${names[first.to]} and ${names[second.to]}. Match their strength to stop them.</p>
							<p class="secure">Send the reserve from ${names[mission.reserve]} to add ${reservePower} defense on one front. Fortify the other with supplies.</p>`}`}
		</div>
		<div class="menu-actions">
			<button class="end" data-action="start">${result !== 'playing' ? 'View result' : resume ? 'Continue mission' : 'Begin defense'}</button>
			<button data-action="new">Choose operation</button>
			<button data-action="help">How to play</button>
			<button data-action="settings">Sound &amp; display</button>
			<a href="../../">Back to Playground</a>
		</div>`;
	}
	if (menu === 'commit') return commitment(game);
	if (menu === 'operations') return operations(records);
	if (menu === 'settings') return html`<div class="dialog-copy">
		<h2>Sound &amp; display</h2>
		${!local ? storageWarning : ''}
		${options.blocked ? html`<p>Tap or press a key to enable browser audio.</p>` : ''}
	</div><div class="menu-actions">
		<button data-action="mix">${icon(sound === 'muted' ? 'muted' : 'sound', 18)}
			${sound === 'full' ? 'Music + effects' : sound === 'effects' ? 'Effects only' : 'Sound off'}</button>
		<button data-action="volume">Volume · ${options.volume}%</button>
		${fullscreen ? html`<button data-action="fullscreen">${fullscreen}</button>` : ''}
		<button class="end" data-action="close">Back</button>
	</div>`;
	if (menu === 'restart') return html`<div class="dialog-copy">
		<h2>Replace this mission?</h2>
		<p>Turn ${game.turn} and your current orders will be lost. ${pending
			? `Begin ${pending.name} with a fresh invasion?` : 'Retry the same invasion from turn one?'}</p>
	</div><div class="menu-actions">
		<button class="end" data-action="close">Go back</button>
		<button data-action="replace">${pending ? 'Start mission' : 'Retry mission'}</button>
	</div>`;
	const end = menu === 'result';
	return html`
		<div class="dialog-copy">
			${menu === 'help' ? manual(game, device) : menu === 'history' ? history(game) : end ? debrief(game, records)
				: html`<img class="cover" src="./cover.webp"><h2>${game.mission.name}</h2><p>Turn ${game.turn} of ${duration} · ${objective(game)}</p>
					<p>${missions.filter(m => records[m.reserve]).length} of ${missions.length} operations won</p>`}
			${!local ? storageWarning : ''}
		</div>
		<div class="menu-actions">
			${end ? '' : html`<button class="end" data-action="close">${menu === 'orders' ? 'Resume' : 'Back'}</button>`}
			${menu === 'orders' ? html`<button data-action="help">How to play</button>` : ''}
			${menu === 'orders' || end ? html`
				<button class=${end ? 'end' : ''} data-action="retry">Retry mission</button>
				<button data-action="new">New mission</button>
				<button data-action="history">Battle log</button>
				<button data-action="settings">Sound &amp; display</button>
				<button data-action="title">Title screen</button>` : ''}
		</div>`;
};

export const dialog = function (menu: Menu, game: Game, options: Options) {
	return html`<div class="scrim"><section class="dialog ${menu}">${contents(menu, game, options)}</section></div>`;
};
