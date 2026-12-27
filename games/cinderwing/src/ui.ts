import { html, type TemplateResult } from 'lit-html';
import { digits, guns, kits, missionAt, missions, modes, names, points, type Line } from './campaign';
import { guardians } from './paint';
import { challenges, countCrew, grade, type Flight } from './flight';
import { cleared, saved, type Profile } from './profile';
import type { Device } from './input';
import type { Portrait } from './portraits';

export type Screen = 'title' | 'chart' | 'hangar' | 'story' | 'ready' | 'flying' | 'paused' | 'results'
	| 'options' | 'manual' | 'ending' | 'credits' | 'rush' | 'loading' | 'retire';
export interface View {
	page: Screen;
	device: Device;
	profile: Profile;
	level: number;
	beat: number;
	flight: Flight | undefined;
	unlocks: string[];
	rush: boolean;
	total: number;
	writable: boolean;
}
export type Command = 'campaign' | 'chart' | 'hangar' | 'story' | 'ready' | 'takeoff' | 'retry' | 'resume' | 'continue'
	| 'next' | 'back' | 'title' | 'retire' | 'mode' | 'gun' | 'kit' | 'music' | 'sound' | 'full' | 'mute'
	| 'options' | 'manual' | 'ending' | 'credits' | 'rush' | 'playground' | 'line' | 'chapter' | 'again';
export type Dispatch = (command: Command, index?: number) => void;

const mark = html`<svg class="wing" viewBox="0 0 120 38" fill="currentColor">
	<path d="M0 3H42L50 11H13ZM16 15H48L53 22H27ZM31 26H53L56 32H40ZM120 3H78L70 11H107ZM104 15H72L67 22H93ZM89 26H67L64 32H80ZM60 0L65 12L78 13L68 21L71 34L60 27L49 34L52 21L42 13L55 12Z"/>
</svg>`;
const chev = html`<svg viewBox="0 0 24 24" class="chev"><path fill="currentColor" d="M2 4h6l6 8-6 8H2l6-8zm9 0h6l6 8-6 8h-6l6-8z"/></svg>`;

export const actionBar = function (go: Dispatch, muted: boolean) {
	return html`<button title="Sound (M)" @click=${() => go('mute')}>
		<svg viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3z"/>${muted ? html`<path d="m17 9 5 6m0-6-5 6"/>` : html`<path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>`}</svg></button>
		${document.fullscreenEnabled ? html`<button title="Fullscreen (F)" @click=${() => go('full')}><svg viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/></svg></button>` : ''}`;
};
const tips = {
	keys: ['WASD or arrows', 'Space', 'Esc'],
	mouse: ['Move pointer', 'Left click', 'Pause icon'],
	pad: ['Left stick or D-pad', 'A or RT', 'Start'],
	touch: ['Drag to steer', 'Field', 'Pause icon'],
} as const;

export const endLines = function (p: Profile): Line[] {
	const full = saved(p) === 18;
	return [
		[0, 'I’ll tow the lamp. You count the turns.'],
		[2, 'One. Two. Three!'],
		[3, 'VISION RESTORED. FIRE COUNT ZERO. WELCOME HOME, CINDERWING.'],
		[1, 'All boats accounted for. The school ferry’s flashing its cabin lights. Two short, three long.'],
		full ? [2, 'You got all eighteen back! I set places for everyone. We’re eating on the roof.']
			: [0, 'Leave the light on, Pip. I’m going back for the rest of the crew.'],
		...(full ? [[0, 'What roof?'] as const, [2, 'Fine. The lawn.'] as const] : []),
	];
};

const flyby = function (v: View) {
	const friendly = v.page === 'story' || v.page === 'hangar';
	return html`<div class="exhibit ${friendly ? 'friendly' : 'target'}">
		<div class="scope"></div>
		${friendly ? html`<div class="formation">
			<svg class="craft" viewBox="0 0 1837 856">
				<defs>
					<linearGradient id="cw-jet">
						<stop stop-color="#fff"/>
						<stop offset=".34" stop-color="#66ecff" stop-opacity=".8"/>
						<stop offset="1" stop-color="#30aaff" stop-opacity="0"/>
					</linearGradient>
					<g id="cw-plume" fill="url(#cw-jet)">
						<path d="M0 -44Q90 -60 590 0Q90 60 0 44Z"/>
						<path d="M0 -29Q110 -16 355 0Q110 16 0 29Z"/>
					</g>
					<radialGradient id="cw-glow">
						<stop stop-color="#fff"/>
						<stop offset=".24" stop-color="#fffbd1" stop-opacity=".85"/>
						<stop offset="1" stop-color="#ffedbb" stop-opacity="0"/>
					</radialGradient>
				</defs>
				<g transform="translate(1468 295)"><use class="plume" href="#cw-plume"/></g>
				<g transform="translate(1510 509)"><use class="plume" href="#cw-plume"/></g>
				<image href="./cinderwing.webp" width="1837" height="856"/>
				<g class="wing-lights" fill="url(#cw-glow)">
					<circle cx="1056" cy="27" r="43"/>
					<circle cx="1089" cy="830" r="43"/>
				</g>
				<g transform="translate(594 341)">
					<g class="canopy-glint">
						<circle r="84" fill="url(#cw-glow)"/>
						<path d="M-144 0L-9 -5L0 -66L8 -6L144 0L8 5L0 66L-9 5Z" transform="rotate(-13)" fill="white"/>
					</g>
				</g>
			</svg>
			${saved(v.profile) >= 6 ? html`<svg class="craft" viewBox="0 0 900 391">
				<g transform="translate(874 221) scale(.6 .85)"><use class="plume" href="#cw-plume"/></g>
				<image href="./wingmate.webp" width="900" height="391"/>
			</svg>` : ''}
		</div>` : html`<svg class="craft" viewBox=${guardians[v.level]?.frame.join(' ')}>
			<image href="./guardians.webp" width="1568" height="1024"/>
		</svg>`}
		<h3>${friendly ? 'Cinderwing' : missionAt(v.level).boss}</h3>
	</div>`;
};
const objective = function (v: View, flight?: Flight) {
	const challenge = challenges[v.level];
	if (!challenge || v.rush) return '';
	const earned = flight ? flight.state === 'clear' && challenge.earned(flight) : v.profile.book[v.level]?.medal;
	const paused = v.page === 'paused' && flight;
	const progress = flight && v.level === 1 ? ` · Best chain ${flight.best}`
		: paused && v.level === 0 ? ` · ${paused.caught} caught`
		: paused && v.level === 3 ? ` · ${countCrew(paused.rescued)} aboard`
		: paused && v.level === 4 ? ` · ${paused.hits} hit${paused.hits === 1 ? '' : 's'}` : '';
	return html`<div class="challenge ${earned ? 'earned' : ''}">
		<b>${earned ? '★' : '☆'} &nbsp;${challenge.name}</b> &nbsp; ${challenge.goal}${progress}
	</div>`;
};

const advice = function (f: Flight) {
	if (f.lastHit === 'beam') return 'A beam cut through your armor. Leave the red lane before it fires and wait for it to fade.';
	if (f.lastHit === 'collision') return 'Hull collision. Your field only catches pink shots. Leave room to dodge ships and mines.';
	if (f.exhausted) return 'Your field ran dry. Release to rearm it, even if the gauge has filled again.';
	return 'A pink shot got through. Raise the field just before impact, then release to send missiles back.';
};

const details = function (p: Profile) {
	return html`<div class="spec">${modes[p.mode].name} <i></i> ${guns[p.gun].name} <i></i> ${kits[p.kit].name} ${saved(p) >= 6 ? html`<i></i> Wingmate` : ''}</div>`;
};

export const menu = function (v: View, go: Dispatch, speaker: Portrait): TemplateResult | string {
	const talk = function (line: Line) {
		const face = speaker.cue(line, !speaker.face.isConnected);
		return html`<div class="talk">${face}<div><h3>${names[line[0]]}</h3><p>${line[1]}</p></div></div>`;
	};
	const { profile: p, level, device, page, flight: f } = v;
	const m = missionAt(level);
	const done = cleared(p);
	const all = done === missions.length;
	const total = saved(p);
	const [move, field, pause] = tips[device];
	const button = function (command: Command, label: string, extra = '', style = '') {
		return html`<button data-nav=${command} class="action ${style}" @click=${() => go(command)}>
			${chev}<span>${label}</span>${extra ? html`<em>${extra}</em>` : ''}</button>`;
	};
	const back = button('back', 'Back', '', 'minor');
	const audio = [
		button('music', 'Music', p.music * 10 + '%  ›'), button('sound', 'Effects', p.sound * 10 + '%  ›'),
		button('mute', 'Audio', p.muted ? 'Off' : 'On'),
	];
	const chapter = html`<div class="eyebrow">Flight ${digits(level + 1)} <i></i> ${m.time}</div>`;
	const wrapper = function (label: string, heading: string, body: TemplateResult, extra = '') {
		return html`<section class="panel ${extra}">${page === 'hangar' || page === 'ready' ? flyby(v) : ''}<div class="eyebrow">${label}</div><h2>${heading}</h2>${body}</section>`;
	};
	const list = function (...items: (string | TemplateResult)[]) { return html`<nav>${items}</nav>`; };
	switch (page) {
		case 'title':
			return html`<section class="title">
				<div class="logo">${mark}<h1>Cinder<span>wing</span></h1><div class="rule"></div></div>
				${list(
					button('campaign', done ? all ? 'Flight log' : 'Continue' : 'Start campaign', done && !all ? digits(done + 1) + ' / 06' : ''),
					all ? button('rush', 'Boss rush') : '',
					button('manual', 'How to fly'), button('options', 'Options'), button('credits', 'Credits'),
				)}
			</section>
			<footer><button data-nav="playground" @click=${() => go('playground')}>‹ &nbsp; Playground</button>
			<span>${!v.writable ? 'Saving unavailable · Session only' : device === 'pad' ? 'D-pad   Move     ·     A   Select     ·     B   Back' : device === 'touch' ? 'Tap to select' : '↑ ↓   Move     ·     Enter   Select     ·     Esc   Back'}</span></footer>`;
		case 'chart': {
			const r = p.book[level];
			return html`<section class="panel chart">${flyby(v)}
				<div class="eyebrow">Rescue route &nbsp; / &nbsp; ${total} of 18 aboard</div>
				<div class="route">${missions.map((entry, i) => html`<button title=${entry.name} class=${i === level ? 'here' : ''} ?disabled=${i > done}
					@click=${() => go('chapter', i)}>${digits(i + 1)}<small>${p.book[i]?.medal ? '★ ' : ''}${p.book[i]?.grade || (i > done ? '—' : '◆')}</small></button>`)}</div>
				<h2>${m.name}</h2>
				<div class="scoreline">${r?.grade ? 'Best rank ' + r.grade + '    /    ' + points(r.score) + ' pts' : 'Guardian    /    ' + m.boss}</div>
				${objective(v)}<div class="roster">${m.crew.map((name, i) => html`<div class=${(r?.rescued ?? 0) & 1 << i ? 'saved' : ''}>${name}</div>`)}</div>
				${details(p)}
				${list(button('story', r?.grade ? 'Replay flight' : 'Start flight'), button('hangar', 'Hangar'), all ? button('ending', 'See ending') : '', button('title', 'Main menu', '', 'minor'))}
				${done && device !== 'touch' ? html`<p class="note">← → &nbsp; Choose flight</p>` : ''}
			</section>`;
		}
		case 'hangar':
			return wrapper('Cinderwing   /   Equipment', 'Hangar', html`
				<div class="fitting"><h3>${guns[p.gun].name} cannon</h3><p>${guns[p.gun].info}</p>
				<h3>${kits[p.kit].name} kit</h3><p>${kits[p.kit].info}</p>
				<h3>Wingmate</h3><p>${total >= 6 ? 'On your wing. Fires guided rounds.' : 'Rescue six crew for a permanent escort.   ' + total + ' / 6'}</p></div>
				${list(button('gun', 'Cannon', guns[p.gun].name + '  ›'), button('kit', 'Kit', kits[p.kit].name + '  ›'), button('mode', 'Difficulty', modes[p.mode].name + '  ›'), back)}
				<p class="note">${done < 4 ? 'Clear flights 01, 02 and 04 to unlock equipment.' : 'All equipment unlocked.'}</p>
			`);
		case 'story': {
			const line = m.opening[v.beat];
			return html`<section class="cinema">${flyby(v)}${chapter}<h2>${m.name}</h2>
				${line ? talk(line) : ''}
				${list(button('line', 'Next', (v.beat + 1) + ' / ' + m.opening.length), button('ready', 'Skip briefing', '', 'minor'))}
			</section>`;
		}
		case 'ready':
			return wrapper('Flight ' + digits(level + 1) + '   /   Target    ' + m.boss, m.name, html`
				<div class="brief">
					<div><h3>Fly &nbsp; / &nbsp; ${move}</h3><p>Guns fire ahead automatically. Fly into SOS pods to rescue crew and repair armor.</p></div>
					<div><h3>Hold ${field} &nbsp; / &nbsp; Catch</h3><p>Catch pink shots in your field. Release to launch missiles. Dodge red beams and ships.</p></div>
				</div>
				${objective(v)}
				${details(p)}
				${list(button('takeoff', 'Launch'), button('mode', 'Difficulty', modes[p.mode].name + '  ›'), done ? button('hangar', 'Hangar') : '', button('chart', 'Flight log', '', 'minor'))}
			`);
		case 'manual':
			return wrapper('Pilot handbook   /   ' + (device === 'pad' ? 'Controller' : device === 'keys' ? 'Keyboard' : device), 'How to fly', html`
				<div class="brief">
					<div><h3>${move} &nbsp; / &nbsp; Fly</h3><p>Line up for automatic fire. Fly into SOS pods for armor and a rescue. Avoid ships and red beams.</p></div>
					<div><h3>Hold ${field} &nbsp; / &nbsp; Catch</h3><p>Guns go quiet while your field catches pink shots. Release to fire homing missiles and recharge.</p></div>
					<div><h3>Chain kills &nbsp; / &nbsp; Score</h3><p>Five kills raise your multiplier. Keep it alive with catches. For S, save all three, catch 12 shots and take at most two hits without a guardian retry.</p></div>
					<div><h3>${pause} &nbsp; / &nbsp; Pause</h3><p>${v.writable ? 'Clear a flight to save its rescues, score and rank on this device.' : 'Saving is unavailable. Progress lasts for this session.'}</p></div>
				</div>${list(back)}
			`);
		case 'options':
			return wrapper('Flight systems', 'Options', html`
				<p class="intro">${modes[p.mode].hint} &nbsp; ×${modes[p.mode].score} score.</p>
				${list(button('mode', 'Difficulty', modes[p.mode].name + '  ›'), ...audio,
					document.fullscreenEnabled ? button('full', 'Fullscreen', document.fullscreenElement ? 'On' : 'Off') : '', back)}
			`);
		case 'paused':
			return wrapper(v.rush ? 'Boss rush' : m.name, 'Paused', html`
				${details(p)}
				${objective(v, f)}
				${list(button('resume', 'Resume'), button('manual', 'How to fly'), ...audio,
					document.fullscreenEnabled ? button('full', 'Fullscreen') : '', button('retire', 'End flight', '', 'minor'))}
			`);
		case 'retire':
			return wrapper(m.name, 'End flight?', html`<p class="intro">You’ll lose this ${v.rush ? 'boss rush' : 'flight'}’s progress.</p>
				${list(button('resume', 'Keep flying'), button(v.rush ? 'title' : 'chart', 'End flight'))}`);
		case 'results': {
			if (!f) return '';
			const win = f.state === 'clear';
			if (v.rush) return wrapper('Boss rush    /    ' + (level + Number(win)) + ' of 6', win ? 'Sky clear' : 'Grounded', html`
				${win ? '' : html`<p class="intro">${advice(f)}</p>`}
				<p class="intro">${points(v.total)} pts &nbsp; / &nbsp; Best ${points(p.bestRush)} pts</p>
				${list(button('again', 'Fly again'), button('title', 'Main menu'))}
			`);
			return wrapper(m.name + '    /    ' + modes[p.mode].name, win ? 'Flight clear' : 'Mayday', html`
				${win ? talk(m.close) : html`<p class="intro">${advice(f)}
					${f.checkpoint ? 'Retry the guardian with full armor for up to a B rank.' : f.rescued ? 'Clear the flight to bring the crew home.' : ''}</p>`}
				<div class="report">${win ? html`<b>${grade(f)}</b>` : ''}<div><h3>${points(f.score)} pts &nbsp; / &nbsp; ${countCrew(f.rescued)} rescued</h3>
					<p>${f.kills} kills &nbsp; · &nbsp; ${f.caught} caught &nbsp; · &nbsp; ${f.hits} ${f.hits === 1 ? 'hit' : 'hits'}</p></div></div>
				${win ? objective(v, f) : ''}
				${v.unlocks.length ? html`<div class="spec">Unlocked &nbsp; ${v.unlocks.join('  /  ')}</div>` : ''}
				${list(win ? button('next', level === 5 ? 'Light the beacon' : 'Next flight') : f.checkpoint ? button('continue', 'Retry guardian') : '',
					button('retry', win ? 'Fly again' : 'Restart flight'), button('chart', 'Flight log', '', 'minor'))}
			`, 'results');
		}
		case 'ending': {
			const lines = endLines(p);
			const line = lines[v.beat];
			return html`<section class="cinema">
				<div class="eyebrow">Lantern Rock &nbsp; / &nbsp; ${v.beat < 2 ? '05:46' : 'Dusk'}</div>
				<h2>${v.beat < 2 ? 'First light' : 'Homeward'}</h2>
				${v.beat === 2 ? html`<div class="beacon"></div>` : ''}
				${line ? talk(line) : ''}${list(button('line', v.beat + 1 === lines.length ? 'Credits' : 'Next', (v.beat + 1) + ' / ' + lines.length))}
			</section>`;
		}
		case 'credits':
			return wrapper(all ? 'End of campaign    /    ' + total + ' of 18 rescued' : 'A DeeGee Games flight', 'Cinderwing', html`
				<div class="brief">
					<div><h3>Design, code & music</h3><p>OpenAI Codex for DeeGee Games</p></div>
					<div><h3>Illustrations</h3><p>OpenAI image generation</p></div>
					<div><h3>Type</h3><p>Barlow by Jeremy Tribby</p></div>
					${all ? html`<div><h3>Thanks for flying, Captain.</h3><p>${total === 18 ? 'Everyone made it home.' : 'Replay flights to bring the whole crew home.'} Boss rush is open.</p></div>` : ''}
				</div>${list(button('title', 'Main menu'))}
			`);
		case 'rush':
			return wrapper('Flight challenge   /   Record ' + points(p.bestRush), 'Boss rush', html`
				<p class="intro">Six guardians. One plane. Recover one armor after each victory. No retries.</p>
				${details(p)}${list(button('takeoff', 'Launch'), button('hangar', 'Hangar'), back)}
			`);
		case 'loading': return html`<div class="loading">${mark} Preparing flight</div>`;
		case 'flying': return '';
	}
};
