import { mountGame } from '../../../shared/lifecycle';
import { createAudio } from './audio';
import { createDuel, drain, output, STEP, step, type Intent } from './duel';
import { createHud, type Screen } from './hud';
import { bindInput, element } from './input';
import { createScene } from './scene';

const start = async function (app: HTMLElement) {
	const events = new AbortController();
	const { signal } = events;
	const sound = createAudio();
	let frame = 0;
	const dispose = function () {
		events.abort();
		cancelAnimationFrame(frame);
		sound.dispose();
	};

	try {
		const canvas = element('world');
		if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing game canvas');
		const draw = createScene(canvas);
		const hud = createHud();
		const full = element('full');
		const volume = element('sound');
		full.hidden = !document.fullscreenEnabled || !app.requestFullscreen;
		let muted = false;
		let screen: Screen = 'title';
		let duel = createDuel();
		let time = 0;
		let last = 0;
		let accumulated = 0;
		let intent: Intent = { charge: false, push: false, burn: false };

		const show = function (next: Screen) {
			input.clear();
			if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
			screen = next;
			last = 0;
			accumulated = 0;
			sound.mute(muted || screen === 'paused');
			hud.show(screen, duel);
		};
		const restart = function () {
			if (screen !== 'paused' && screen !== 'result' && screen !== 'title') return;
			duel = createDuel();
			intent = { charge: false, push: false, burn: false };
			show('fight');
			sound.cue('start');
		};
		const confirm = function () {
			if (screen === 'paused') show('fight');
			else if (screen === 'help') show(duel.phase === 'end' ? 'result' : 'title');
			else restart();
		};
		const back = function () {
			if (screen === 'fight') show('paused');
			else if (screen === 'help' || screen === 'paused') confirm();
			else if (screen === 'result') {
				duel = createDuel();
				show('title');
			}
		};
		const guide = function () {
			if (screen === 'title' || screen === 'result') show('help');
			else if (screen === 'help') confirm();
			else back();
		};
		const toggleSound = function () {
			muted = !muted;
			sound.mute(muted || screen === 'paused');
			volume.classList.toggle('active', muted);
			volume.setAttribute('aria-label', muted ? 'Enable sound' : 'Mute sound');
		};
		const fullscreen = function () {
			if (full.hidden) return;
			const change = document.fullscreenElement ? document.exitFullscreen() : app.requestFullscreen();
			void change.catch(error => console.warn('Fullscreen unavailable', error));
		};
		document.addEventListener('fullscreenchange', function () {
			full.classList.toggle('active', document.fullscreenElement === app);
		}, { signal });

		const input = bindInput(app, {
			fighting: () => screen === 'fight', confirm, restart, guide, back,
			sound: toggleSound, fullscreen, unlock: sound.unlock,
		}, signal);
		volume.addEventListener('click', toggleSound, { signal });
		full.addEventListener('click', fullscreen, { signal });
		element('play').addEventListener('click', restart, { signal });
		element('guide').addEventListener('click', guide, { signal });
		element('resume').addEventListener('click', confirm, { signal });
		element('reset').addEventListener('click', restart, { signal });
		element('pause').addEventListener('click', back, { signal });
		const suspend = function () {
			if (screen === 'fight') show('paused');
			input.clear();
			last = 0;
		};
		window.addEventListener('blur', suspend, { signal });
		window.addEventListener('pagehide', suspend, { signal });
		document.addEventListener('visibilitychange', function () {
			if (document.hidden) suspend();
		}, { signal });

		const tick = function (now: number) {
			const dt = last ? Math.min(0.15, (now - last) / 1000) : 0;
			last = now;
			if (!document.hidden) input.samplePad();
			const playing = screen === 'fight';
			if (playing || screen === 'title' || screen === 'result') time += dt;
			const charging = function () {
				return duel.phase === 'gather' && intent.charge && !intent.push;
			};
			if (playing) {
				accumulated += dt;
				while (accumulated >= STEP) {
					intent = input.read();
					step(duel, intent, sound.cue);
					accumulated -= STEP;
				}
				hud.update(duel, intent);
				sound.update(charging() || duel.hero.excess > 0, duel.phase === 'clash',
					output(duel.hero), Math.min(1, drain(duel.hero) / 12), Math.max(0, -duel.front));
				if (duel.phase === 'end') show('result');
			}
			if (screen !== 'paused' && screen !== 'help') draw(duel, time, screen === 'title', charging());
			frame = requestAnimationFrame(tick);
		};
		show('title');
		frame = requestAnimationFrame(tick);
		return dispose;
	} catch (error) {
		dispose();
		throw error;
	}
};

void mountGame('app', start);
