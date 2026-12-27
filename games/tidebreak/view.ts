import { html, nothing } from 'lit-html';
import { actions, controls, keyNames, padNames, type Device } from './input';
import { drills, dummies, grades, type Game } from './game';
import { chapter, levels, model, ports } from './roster';
import type { Fighter } from './fight';

const title = html`<div class="glints"></div><div class="logo"><img src="./title.svg" alt="Tidebreak"><div class="tag"><i></i>Pacific Circuit<i></i></div></div>`;

const guide = html`<div class="instructions">
	<div class="bindings">
		<strong>Action</strong><strong>Pad</strong><strong>Keys</strong>
		${actions.map((action, i) => html`<span>${action}</span><b>${padNames[i]}</b><b>${keyNames[i]}</b>`)}
		<span>Pause</span><b>Menu</b><b>Esc</b>
	</div>
	<div class="guide">
		<p><b>Chain punches</b> Tap jab again as it lands. Finish with another jab, a heavy or your skill.</p>
		<p><b>Block or parry</b> Hold guard to block. Tap on the glove flash to stagger the rival. A heavy on a staggered rival deals 50% extra.</p>
		<p><b>Break guard</b> Two blocked heavies can break a guard. Dash back to dodge grabs.</p>
		<p><b>Surge</b> Hits and parries fill the bottom bar. At full charge, unleash a long punch that cracks guard.</p>
		<p><b>Player 2</b> Use a second pad or arrows to move, down to guard, up to dash and 1–4 for jab, heavy, skill and Surge.</p>
	</div>
</div>`;

const description = function(g: Game) {
	const level = levels[g.data.level];
	const story = chapter(g.stage);
	switch (g.screen) {
		case 'leave': return html`<small>Pacific Circuit</small><h1>Leave Tidebreak?</h1><p>Return to the Playground launcher?</p>`;
		case 'chapters': return html`<small>Breaker’s story · ${level}</small><h1>Campaign</h1>`;
		case 'brief': return html`<small>0${g.stage + 1} / 06 &nbsp; · &nbsp; ${ports[g.stage]} </small><h1>${story.title}</h1>
			<p><b>${story.call}</b> &nbsp; ${story.line}</p><p><b>Breaker</b> &nbsp; ${story.reply}</p>
			<p class="hint">${story.hint}</p>`;
		case 'setup': return html`<small>${g.training ? 'Practice deck' : g.mode === 'survival' ? 'Best streak · ' + g.record : 'First to two rounds'}</small>
			<h1>${g.mode}</h1>`;
		case 'options': return html`<small>System</small><h1>Options</h1>`;
		case 'manual': return html`<h1>Controls</h1>${guide}`;
		case 'pause': return html`<small>${ports[g.stage]} / ${g.mode}</small><h1>Paused</h1>
			${g.notice ? html`<p>${g.notice}</p>` : nothing}`;
		case 'retire': return html`<h1>Quit match?</h1><p>${g.mode === 'survival' ? 'Your run will end.' : 'Progress in this match will be lost.'}</p>`;
		case 'credits': return html`<small>DeeGee Games</small><h1>Tidebreak</h1>
			<p>Design, programming, pixel art and original score<br><b>DeeGee Games · Codex</b></p>
			<p>Title illustration created with OpenAI image generation.</p>
			<p>Barlow and Barlow Condensed by Jeremy Tribby.<br>Made with TypeScript, Canvas, Web Audio and Lit.</p>`;
		case 'ending': return html`<small>Campaign complete · ${level}</small><h1>Low tide</h1>
			<p>At dawn the ferry comes back empty. It makes three trips before noon. On the last crossing, the children stand at the rail and count the giants holding up the pier.</p>
			<p>Six of them. Even Crown.</p>
			<p><b>Breaker</b> &nbsp; Harbor Control, you can bring them home.</p>`;
		case 'result': {
			const campaign = g.mode === 'campaign';
			const result = g.local ? 'Player ' + (g.won ? 1 : 2) + ' wins' : g.won ? 'Victory' : 'Defeat';
			return html`<small>${ports[g.stage]} · ${g.lives === 2 ? g.wins + ' – ' + g.losses : 'Streak ' + g.streak + ' / Best ' + g.record}</small>
				<h1>${result} ${campaign && g.won ? html`<em>${grades[g.grade]}</em>` : nothing}</h1>
				${campaign ? html`<p>${g.won ? story.after : story.hint}</p>` : nothing}
				${g.mode === 'survival' && g.won ? html`<p>Hull restored by up to 30% for the next fight.</p>` : nothing}
				<p class="hint">${g.local ? 'P1 · ' : ''}Best chain ${g.bestCombo} &nbsp; / &nbsp; Parries ${g.parries}
					${g.local ? html`<br>P2 · Best chain ${g.rivalCombo} &nbsp; / &nbsp; Parries ${g.rivalParries}` : nothing}
					${campaign && g.won ? html`<br>Average hull in wins · ${g.percent}% &nbsp; / &nbsp; S rank at 75%` : nothing}</p>`;
		}
		default: return nothing;
	}
};

const extra = function(g: Game) {
	if (g.screen === 'chapters') {
		const i = Math.min(g.cursor, g.unlocked);
		return html`<aside><small>${ports[i]}</small><h2>${chapter(i).call}</h2></aside>`;
	}
	if (g.screen !== 'setup') return nothing;
	const spec = model(g.mode === 'versus' && g.cursor === 2 ? g.right : g.left);
	return html`<aside>
		<h2>${spec.name} <small style="color:${spec.color}">${spec.style}</small></h2>
		<p><b>${spec.move}</b> &nbsp; ${spec.skill}</p>
	</aside>`;
};

const instructions = function(g: Game) {
	if (g.screen === 'setup') {
		if (g.local) return 'Use two pads, or arrows and 1–4 for Player 2.';
		if (g.mode === 'survival') return 'One round per rival. Recover 30% hull between fights. Lose once and the run ends.';
	}
	if (g.screen === 'chapters' && g.unlocked < 5) return 'Win to unlock the next chapter. Progress saves by difficulty.';
	return '';
};

export const menu = function(g: Game, device: Device) {
	const main = g.screen === 'title';
	const kb = device === 'keys';
	const detail = instructions(g);
	return html`<div class="page ${g.screen}">
		${main ? title : nothing}
		<div class="column">
			${description(g)}
			<nav>${g.rows.map((row, i) => html`
				<button data-index="${i}" class="${i === g.cursor ? 'selected' : ''}">
					<span>${row.label}</span>
					${row.change ? html`<strong><i data-dir="left">‹</i>${row.value}<i data-dir="right">›</i></strong>` : html`<b>${row.value}</b>`}
				</button>`)}
			</nav>
			${detail ? html`<p class="detail">${detail}</p>` : nothing}
		</div>
		${extra(g)}
		<footer>
			${device !== 'pointer' ? html`<span><kbd class="arrows">${kb ? '↑ ↓' : '✚'}</kbd> Navigate</span>` : nothing}
			${device === 'pointer' ? nothing : html`<button data-nav="ok"><kbd class="a">${kb ? 'Enter' : 'A'}</kbd> Select</button>`}
			<button data-nav="back"><kbd class="b">${device === 'pointer' ? '‹' : kb ? 'Esc' : 'B'}</kbd> ${main ? 'Playground' : 'Back'}</button>
			${!g.saved ? html`<span>Storage unavailable · Session only</span>` : nothing}
		</footer>
	</div>`;
};

const bar = function(value: number) { return 'transform:scaleX(' + value + ')'; };
const gauges = function(g: Game, f: Fighter, wins: number, keys: readonly string[]) {
	const rival = f.side < 0;
	const alt = g.mode === 'campaign' && rival;
	const label = rival ? g.local ? 'P2' : 'CPU' : 'P1';
	const color = rival ? '#ff8355' : '#58edff';
	const combo = f.hits >= 2 ? f.hits + ' hits' : '';
	const call = f.action === 'stagger' ? 'Staggered' : f.action === 'super' ? 'Surge!' : f.action === 'special' ? f.spec.move :
		f.counter ? 'Counter!' : f.parried ? 'Parry!' : combo;
	const key = function(i: number) { return rival || keys === actions ? '' : keys[i]; };
	return html`<section class="gauges ${rival ? 'right' : ''}" style="--color:${color}">
		<div class="identity"><strong>${label}</strong> ${alt ? chapter(g.stage).call : f.spec.name}
			${g.training || g.lives === 1 ? nothing : html`<div class="pips"><i class="${wins ? 'won' : ''}"></i><i class="${wins > 1 ? 'won' : ''}"></i></div>`}
		</div>
		<div class="life"><i style="${bar(f.trail / f.spec.hp)}"></i><i style="${bar(f.hp / f.spec.hp)}"></i></div>
		<div class="guard"><i style="${bar(f.guard / 100)}"></i></div>
		<div class="call">${g.outro ? nothing : call}</div>
		<div class="power ${f.meter >= 100 ? 'full' : ''}">
			<span>${key(7)} Surge</span><div><i style="${bar(f.meter / 100)}"></i></div>
			<b class="${f.cooldown ? 'cool' : ''}">${key(6)} ${f.cooldown ? Math.ceil(f.cooldown / 60) + 's' : f.spec.move}</b>
		</div>
	</section>`;
};

const lesson = function(g: Game, keys: readonly string[]) {
	const [, right, guard, dash, jab, heavy, skill, surge] = keys;
	if (g.success) return g.drill === 3 ? 'Counter! Your heavy dealt 50% extra.' : 'Next · ' + drills[g.drill + 1];
	if (g.drill === 3 && g.duel.q.action === 'stagger') return g.duel.p.action === 'heavy'
		? 'Land the heavy before the stagger ends.'
		: `Parry! Tap ${keys === actions ? 'Heavy' : heavy} now for a counter.`;
	if (keys === actions) return [
		'Move right or dash to get in range.',
		'Tap Jab three times, just as each punch lands.',
		'Land two Heavy punches on a blocking rival.',
		'Tap Guard on the flash, then Heavy to counter.',
		'Tap Skill to land ' + g.duel.p.spec.move + '.',
		'Your bar is full. Land a Surge.',
		'Rival · ' + dummies[g.dummy] + ' / Change behavior from pause.',
	][g.drill];
	return [
		`Move right (${right}) or dash (${dash}) to get in range.`,
		`Tap jab (${jab}) three times, just as each punch lands.`,
		`Land two heavy punches (${heavy}) on a blocking rival.`,
		`Tap guard (${guard}) on the flash, then heavy (${heavy}) to counter.`,
		`Hit with ${g.duel.p.spec.move} (${skill}). Step closer if you miss.`,
		`Your bar is full. Land a Surge (${surge}).`,
		`Rival · ${dummies[g.dummy]} / Change behavior from pause.`,
	][g.drill];
};

export const gaugesView = function(g: Game, device: Device) {
	const keys = device === 'keys' ? keyNames : device === 'pad' ? padNames : actions;
	const { p, q, time } = g.duel;
	// Use the largest open part of the shot for the knockout title.
	const space = [p.x, q.x - p.x, 640 - q.x];
	const open = Math.max(...space);
	const center = space[0] === open ? p.x / 2 : space[2] === open ? (640 + q.x) / 2 : (p.x + q.x) / 2;
	const banner = g.outro ? !g.winner ? 'Draw' : time === 0 ? 'Time' : 'K.O.' : g.count >= 29 ? 'Round ' + g.round : 'Fight!';
	return html`${gauges(g, p, g.wins, keys)}${gauges(g, q, g.losses, keys)}
		<div class="timer">${g.training ? '∞' : Math.ceil(time / 60)}</div>
		${g.count || g.outro > 66 ? html`<div class="banner" style="left:${g.outro ? center / 6.4 - 50 : 0}%;width:100%"><span>${banner}</span></div>` : nothing}
		${g.outro > 0 && g.outro <= 66 && g.winner ? html`<div class="round-win">${g.winner === 1 ? p.spec.name : g.mode === 'campaign' ? chapter(g.stage).call : q.spec.name} wins</div>` : nothing}
		${g.training ? html`<div class="lesson"><b>${g.success ? 'Complete!' : drills[g.drill]}</b> ${lesson(g, keys)}</div>` : nothing}
		${!g.training && !g.outro && device !== 'pointer' ? html`<div class="legend">
			${[4, 5, 3, 2].map(i => html`<span><kbd>${keys[i]}</kbd>${actions[i]}</span>`)}
		</div>` : nothing}`;
};

export const buttons = controls.map((action, i) => html`<button data-key="${action}">${i < 2 ? padNames[i] : actions[i]}</button>`);
