import { html } from 'lit-html';
import { chapter, timeText } from './chronicle';
import { power, drain, trialCompleted, type Duel } from './duel';
import { bindings, type Action, type Device } from './input';

export const binding = function (device: Device) {
	return function (action: Action) { return bindings[action][device === 'pad' ? 0 : device === 'keys' ? 1 : 2]; };
};
export const touchPanel = html`
	<button id="stick" data-touch="stick"><i></i></button>
	${Object.entries(bindings).map(([action, labels]) => html`<button data-touch=${action}>${labels[2]}</button>`)}
`;
const lesson = function (d: Duel, key: ReturnType<typeof binding>) {
	const tasks = [
		'Hold ' + key('rise') + ' to climb',
		'Tap ' + key('quick') + ' to quick boost',
		key('assault') + '  ·  Assault boost into Orun',
		'Get close and hold ' + key('strike') + ' to chain strikes',
		'Hold ' + key('beam') + ' to fire your beam',
		'Release beam and hold ' + key('focus') + ' to refill light',
		'Hold ' + key('beam') + ' to meet his beam',
	];
	return tasks[d.lesson];
};
export const hud = function (d: Duel, device: Device, pause: () => void) {
	const f = d.hero;
	const key = binding(device);
	const clash = d.phase === 'clash';
	const locked = clash || d.phase === 'impact';
	const warn = d.phase === 'tell';
	const threat = {
		salvo: 'Salvo  ·  Strafe', tide: 'Tide  ·  ' + key('rise') + ' Jump',
		rush: 'Rush  ·  ' + key('quick') + ' Dodge', lance: 'Lance  ·  ' + key('quick') + ' Dodge',
		sun: d.firing ? 'Hold beam to clash' : 'Sunfire  ·  Hold ' + key('beam') + ' to clash',
	};
	const warning = warn ? threat[d.attack] : '';
	const flight = f.quick ? 'Quick boost' : f.windup ? 'Ignition' : f.boosting ? 'Assault' : d.charging ? 'Focus' :
		f.rising ? 'Rising' : f.glide ? 'Glide' : !f.grounded ? 'Airborne' : f.velocity.length() > 8 ? 'Skating' : '';
	const push = d.excess > 0.1;
	const status = d.noticeTime ? d.notice : !f.energy && !push ? 'Light depleted' : flight;
	const meter = function (value: number) { return html`<i style=${'transform:scaleX(' + Math.min(1, value / 100) + ')'}></i>`; };
	const atSeal = d.hp <= 1 && !d.clashes;
	const duelHint = d.excess > 1.2 && d.front > 0 || d.front > 0.55 ? 'Ease off' : d.surge ? 'Second wind' :
		d.resist ? 'Keep pushing' : 'Hold ' + key('focus') + ' to push';
	const count = [d.rams + '/3 impacts', Math.floor(d.air) + '/12s aloft', d.dodges + '/2 dodges', d.finishers + '/2 finishers', 'Sacrifice to reverse'];
	const trial = trialCompleted(d) ? '◆ Memory  ·  Win the duel' : count[d.stage];
	const guidance = d.mode === 'training' ? lesson(d, key) :
		d.phase === 'broken' ? 'Guard broken  ·  Attack now' :
			d.firing && !push ? key('focus') + '  ·  Push with life' :
				d.time < 6 && !d.stage ? key('beam') + ' Beam     ' + key('assault') + ' Assault     ' + key('strike') + ' Strike' :
					atSeal ? 'Win a clash to break the chain' : d.mode === 'rematch' ? trial : '';
	return html`
	<div class="hud ${locked ? 'locked' : ''} ${d.life < 25 ? 'critical' : ''}">
		<div class="vitals">
			<div class="fighter">
				<div class="row"><span>Asha</span><b>${Math.ceil(d.life)}</b></div>
				<div class="bar">${meter(d.life)}</div>
				<div class="reserve"><span>Light</span><div class="bar">${meter(f.energy)}</div><b>${Math.ceil(f.energy)}</b></div>
			</div>
			<button class="clock" @click=${pause}><i>Ⅱ</i>${timeText(d.time)}</button>
			<div class="fighter rival">
				<div class="row"><b>${d.mode === 'training' ? 'Training' : d.clashes ? 'Unbound' : '◆ Chained'}</b><span>${chapter(d.stage).name}</span></div>
				<div class="bar">${meter(100 * d.hp / d.max)}</div>
				<div class="reserve"><div class="bar">${meter(d.armor)}</div><span>${d.phase === 'broken' ? 'Broken' : 'Guard'}</span></div>
			</div>
		</div>
		${locked ? html`<div class="front">
			<strong>${Math.round(power(d) * 100)}%</strong><div class="line">${meter((d.front + 1) * 50)}</div><strong>${Math.round(d.rival * 100)}%</strong>
		</div>` : ''}
		${warning ? html`<div class="warning ${d.attack}">${warning}${meter(100 * d.clock / d.duration)}</div>` : ''}
		<div class="prompt">
			<strong>${clash ? duelHint : status}</strong>
			${push ? html`<b>Overburn  ·  −${drain(d).toFixed(1)} life/s</b>` : ''}
			<span>${clash ? key('burn') + '  ·  Sacrifice 12 life' : locked ? '' : guidance}</span>
		</div>
	</div>`;
};
export const guide = function (device: Device) {
	const key = binding(device);
	const rows = [
		[device === 'pad' ? 'LS' : device === 'keys' ? 'WASD' : 'Stick', 'Orbit and skate. Land to recover light.'],
		[key('rise'), 'Jump for free. Hold to fly.'],
		[key('quick'), 'Dodge through a hit to recover light.'],
		[key('assault'), 'Rush into a target. Tap again to coast or pull back to brake.'],
		[key('strike'), 'Hold in reach to chain blows and refill light.'],
		[key('beam'), 'Fire. Meet Sunfire to start a clash.'],
		[key('focus'), 'Charge light. While firing, push with life.'],
		[key('burn'), 'Sacrifice 12 life for an instant surge.'],
	];
	return html`<div class="guide">${rows.map(([button, text]) => html`<div><kbd>${button}</kbd>${text}</div>`)}</div>
		<p>Win a clash to break the chain. Push against resistance for a second wind. Release before the drain kills you.</p>`;
};
