import { BURN_COST, SUSTAIN, WINDUP, drain, output, type Duel, type Fighter, type Intent } from './duel';
import { element } from './input';

export type Screen = 'title' | 'help' | 'fight' | 'paused' | 'result';

const write = function (target: HTMLElement, content: string) {
	if (target.textContent !== content) target.textContent = content;
};

const gauge = function (id: string) {
	const life = element(id + '-life');
	const bar = element(id + '-bar');
	const energy = element(id + '-energy');
	const force = element(id + '-force');
	return function (fighter: Fighter, showOutput: boolean) {
		write(life, String(Math.ceil(fighter.life)));
		bar.style.transform = `scaleX(${fighter.life / 100})`;
		bar.parentElement?.classList.toggle('critical', fighter.life <= 25);
		energy.style.transform = `scaleX(${fighter.energy / 100})`;
		write(force, (showOutput ? Math.round(output(fighter) * 100) : 0) + '%');
	};
};

const message = function (d: Duel) {
	if (d.phase === 'impact') return d.burnout ? 'Life exhausted' : d.struck === 'hero' ? 'Oni lands a hit' : 'Direct hit';
	if (d.hero.burn > 0) return 'Life sacrificed · Power spikes instantly';
	if (d.rival.burn > 0) return 'Oni sacrificed life for a final surge';
	if (d.phase === 'gather') {
		if (d.hero.excess > 0) return 'Pushing costs life · Release to ease off';
		return d.hero.energy >= 99 ? 'Full energy · Beams fire automatically' : 'Hold Charge to gather energy before firing';
	}
	if (d.hero.surge > 0) return 'Under pressure · Your power rises faster';
	if (d.hero.life <= BURN_COST) return 'Low life · Burn will kill you';
	if (d.hero.energy < SUSTAIN) return 'Too little energy to trigger a surge';
	if (d.hero.excess > 1) return 'Life draining fast · Ease off or risk burnout';
	if (d.rival.excess > 0.05) return 'Oni is pushing back · Watch your life';
	if (d.front < -0.5 && d.velocity < 0) return 'Losing ground · Tap Burn for instant power';
	if (d.velocity > 0.05) return 'Drive the beam into Oni';
	return 'Hold Push to break your limit';
};

const announcement = function (d: Duel) {
	if (d.phase === 'impact') {
		if (d.burnout) return 'Burnout';
		return d.struck === 'hero' ? 'Hit!' : 'Strike!';
	}
	if (d.hero.burn > 0) return 'Burn!';
	if (d.rival.burn > 0) return 'Oni burns!';
	if (d.hero.surge > 0) return 'Surge!';
	return d.elapsed < 0.8 ? 'Clash' : '';
};

export const createHud = function () {
	const hero = gauge('hero');
	const rival = gauge('rival');
	const call = element('call');
	const hint = element('hint');
	const rate = element('drain');
	const charge = element('charge');
	const push = element('push');
	const burn = element('burn');
	const price = element('price');
	const play = element('play');
	const countdown = document.createElement('span');
	const caption = document.createElement('small');
	caption.textContent = 'Fire in';
	element('hero').style.setProperty('--sustain', SUSTAIN + '%');
	element('cost').textContent = String(BURN_COST);
	if (play instanceof HTMLButtonElement) play.disabled = false;

	return {
		show(screen: Screen, duel: Duel) {
			element('app').dataset['screen'] = screen;
			element('fight').hidden = screen !== 'fight';
			element('menu').hidden = screen !== 'title' && screen !== 'result';
			element('help').hidden = screen !== 'help' && screen !== 'paused';
			element('reset').hidden = screen !== 'paused';
			element('heading').textContent = screen === 'paused' ? 'Paused' : 'How to play';
			element('resume').textContent = screen === 'paused' ? 'Resume' : 'Got it';
			element('verdict').hidden = screen !== 'result';
			const title = document.querySelector('h1');
			if (title) title.hidden = screen !== 'title';
			element('action').textContent = screen === 'result' ? 'Rematch' : 'Start duel';
			if (screen === 'result') {
				element('outcome').textContent = duel.hero.life ? 'Victory' : duel.burnout ? 'Burnout' : 'Defeat';
				const result = duel.hero.life ? `${Math.ceil(duel.hero.life)} life left` : duel.burnout ? 'Life force exhausted' : 'Oni broke through';
				element('record').textContent = `${result} · ${Math.round(duel.peak * 100)}% peak power`;
			}
		},
		update(d: Duel, intent: Intent) {
			const gathering = d.phase === 'gather';
			const live = gathering || d.phase === 'clash';
			hero(d.hero, live);
			rival(d.rival, live);
			write(rate, d.hero.excess > 0 ? `−${Math.ceil(drain(d.hero))} life/s` : '');
			write(price, d.hero.life <= BURN_COST ? 'Lethal' : '−' + BURN_COST + ' life');
			charge.classList.toggle('active', gathering && intent.charge && !intent.push);
			charge.setAttribute('aria-disabled', String(!gathering));
			push.setAttribute('aria-disabled', String(!live));
			burn.setAttribute('aria-disabled', String(!live || d.hero.burn > 0));
			push.classList.toggle('active', live && intent.push);
			burn.classList.toggle('active', d.hero.burn > 0);
			if (gathering) {
				if (!call.contains(countdown)) call.replaceChildren(caption, countdown);
				write(countdown, (WINDUP - d.elapsed).toFixed(1));
			} else {
				write(call, announcement(d));
			}
			write(hint, message(d));
		},
	};
};
