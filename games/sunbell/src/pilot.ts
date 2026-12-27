import { BoardArt } from './board-art';
import { launch, ring, inRing, step, MAX_ANGLE, aimAt, type Flight, type FlightEvent } from './flight';
import type { Controls } from './input';
import type { Soundtrack } from './audio';
import type { Journal } from './journal';
import { icon, pretty } from './print';

type Actions = {
	pause: () => void,
	checkpoint: (angle: number, launching?: boolean) => void,
	finish: () => void,
	results: () => void,
};
const clamp = function(angle: number) { return Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, angle)); };
const buttonHint = function(controls: Controls) {
	switch (controls.device) {
		case 'pad': return 'A';
		case 'keys': return 'Space';
		case 'pointer': return 'Click';
		case 'touch': return 'Tap';
	}
};
const inputTip = function(controls: Controls) {
	switch (controls.device) {
		case 'pad': return 'Stick to aim · Hold LT for focus';
		case 'keys': return '← → Aim · Hold Shift for focus';
		case 'pointer': return 'Point to aim · Hold Shift for focus';
		case 'touch': return 'Drag to aim · Release to fire';
	}
};

export class Pilot {
	private art = new BoardArt();
	private screen = document.createElement('section');
	private canvas = document.createElement('canvas');
	private ctx: CanvasRenderingContext2D;
	private flight: Flight;
	private audio: Soundtrack;
	private controls: Controls;
	private book: Journal;
	private bank: number | undefined;
	private actions: Actions;
	private aim = 0;
	private dragging: number | undefined;
	private slow = false;
	private holding: number | undefined;
	private heldTime = 0;
	private after = 0;
	private ringLock = 0;
	private lastHud = '';
	private status = document.createElement('div');
	private fire = document.createElement('button');
	private prompt = document.createElement('div');
	private focus = document.createElement('button');
	private paused = false;

	constructor(f: Flight, title: string, bank: number | undefined, book: Journal, controls: Controls, audio: Soundtrack, actions: Actions, aim = 0) {
		this.aim = aim;
		this.actions = actions;
		this.flight = f;
		this.book = book;
		this.bank = bank;
		this.controls = controls;
		this.audio = audio;
		const ctx = this.canvas.getContext('2d', { alpha: false });
		if (!ctx) throw new Error('Canvas unavailable');
		this.ctx = ctx;
		this.screen.className = 'cockpit';
		this.screen.innerHTML = `
			<div class="manifest"><small>${title}</small><h3>${f.board.name}</h3></div>
			<div class="rail"></div>
			<div class="tips"><span class="stamp">${icon('mail')}</span><p>${f.board.hint}</p></div>
			<button class="round stop">${icon('pause')}</button>`;
		this.screen.querySelector('.rail')?.append(this.canvas);
		this.screen.querySelector('.stop')?.addEventListener('click', actions.pause);
		this.status.className = 'readout';
		this.fire.className = 'btn gold fire';
		this.focus.className = 'round focus';
		this.focus.innerHTML = '<em>¼</em> Focus';
		this.prompt.className = 'prompt';
		this.screen.append(this.status, this.prompt, this.fire, this.focus);
		this.bindPointers();
		this.updateHud();
	}
	mount(root: HTMLElement) {
		root.replaceChildren(this.screen);
		this.paused = false;
		this.draw(0);
	}
	suspend() {
		if (!this.paused) this.actions.checkpoint(this.aim);
		this.paused = true;
		this.slow = false;
		this.holding = undefined;
		this.heldTime = 0;
		this.dragging = undefined;
	}
	private pointerAim(e: PointerEvent) {
		const box = this.canvas.getBoundingClientRect();
		this.aim = aimAt({
			x: (e.clientX - box.left) * 720 / box.width,
			y: (e.clientY - box.top) * 800 / box.height,
		});
	}
	private bindPointers() {
		const press = (target: HTMLElement, e: PointerEvent) => {
			if (this.holding !== undefined || e.button !== 0) return;
			target.setPointerCapture(e.pointerId);
			this.holding = e.pointerId;
			this.act();
		};
		const release = (e: PointerEvent) => {
			if (this.holding === e.pointerId) this.holding = undefined;
			if (this.dragging === e.pointerId) this.dragging = undefined;
		};
		this.canvas.onpointerdown = e => {
			if (e.button !== 0 || this.paused || this.dragging !== undefined) return;
			if (this.flight.phase === 'aim') {
				this.pointerAim(e);
				this.canvas.setPointerCapture(e.pointerId);
				this.dragging = e.pointerId;
			} else press(this.canvas, e);
		};
		this.canvas.onpointermove = e => {
			if (this.flight.phase === 'aim' && (this.dragging === e.pointerId ||
				(e.pointerType === 'mouse' && this.dragging === undefined))) this.pointerAim(e);
		};
		this.canvas.onpointerup = e => {
			if (this.dragging !== e.pointerId) return;
			this.dragging = undefined;
			const box = this.canvas.getBoundingClientRect();
			if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) return;
			this.pointerAim(e);
			this.act();
		};
		this.canvas.onlostpointercapture = release;
		this.fire.onpointerdown = e => press(this.fire, e);
		this.fire.onlostpointercapture = release;
		this.focus.onpointerdown = e => {
			this.focus.setPointerCapture(e.pointerId);
			this.slow = true;
		};
		this.focus.onlostpointercapture = () => { this.slow = false; };
		this.focus.onpointerup = () => { this.slow = false; };
	}
	act() {
		if (this.paused) return;
		const f = this.flight;
		if (f.phase === 'aim' && this.dragging === undefined) {
			this.actions.checkpoint(this.aim, true);
			launch(f, this.aim);
			this.ringLock = 0.055;
		} else if (f.phase === 'flying' && this.ringLock <= 0 && ring(f)) {
			this.actions.checkpoint(this.aim);
		}
	}
	private event(e: FlightEvent) {
		this.art.event(e);
		const sound = this.audio;
		const buzz = (ms: number, power: number) => {
			if (this.book.rumble) this.controls.buzz(ms, power);
		};
		switch (e.type) {
			case 'hit':
				if (e.kind === 'bell') { sound.cue('bell', e.combo); buzz(45, .4); }
				if (e.kind === 'peg') sound.cue('hit', e.combo);
				break;
			case 'bounce': if (e.kind === 'bumper') sound.cue('bumper'); break;
			case 'ring': sound.cue('burst'); buzz(95, .55); break;
			case 'catch':
				if (!this.flight.board.rally) this.book.catches++;
				sound.cue('catch');
				break;
			case 'launch': sound.cue('launch'); buzz(50, .25); break;
			case 'scored': sound.cue('unlock'); break;
			case 'won': sound.cue('win'); buzz(200, .65); break;
			case 'lost': sound.cue('lose'); break;
			case 'miss': if (!e.combo) sound.cue('miss'); break;
			default: sound.cue(e.type, e.combo);
		}
	}
	private updateHud(fast = false) {
		const f = this.flight;
		const focus = this.slow || this.controls.focus;
		const lit = f.canRing && this.ringLock <= 0 && f.pegs.some(peg => inRing(f, peg));
		const id = [f.score, f.shots, f.remaining, f.phase, f.canRing, lit, f.refunded, focus, fast, this.controls.device].join();
		if (id === this.lastHud) return;
		this.lastHud = id;
		const [silver, gold] = f.board.thresholds;
		// Give the final medal its own stretch of the meter, even when
		// the score thresholds are close together.
		const fill = f.score < silver ? 72 * f.score / silver : 72 + 28 * (f.score - silver) / (gold - silver);
		const progress = f.board.rally ? '<small class="target">Basket · +550</small>' : this.bank !== undefined ? `<small class="bank">Bank · ${pretty(this.bank)}</small>` : `
			<div class="meter"><i style="width:${Math.min(100, fill)}%"></i>
			<span style="left:72%">${icon('star')}</span><span>${icon('star')}</span></div>
			<small class="target">${f.score < silver ? '2 stars · ' + pretty(silver) : '3 stars · ' + pretty(gold)}</small>`;
		this.status.innerHTML = `
			<div class="score"><small>Score</small><b>${pretty(f.score)}</b>
				${progress}
			</div>
			<div class="stat">${icon('bell')}<b>${f.board.rally ? f.bestCombo : f.remaining}</b><small>${f.board.rally ? 'Combo' : 'Bells'}</small></div>
			<div class="stat">${icon('shot')}<b>${f.shots}</b><small>Shots</small></div>`;
		const ready = f.phase === 'aim';
		const ended = !ready && f.phase !== 'flying';
		const label = ready ? 'Launch' : lit ? 'Ring!' : f.canRing ? 'Ring' : fast ? '3× Speed' : 'Hold 3×';
		const key = ready || f.canRing || !['touch', 'pointer'].includes(this.controls.device) ? `<kbd>${buttonHint(this.controls)}</kbd>` : '';
		this.fire.disabled = ended;
		this.fire.innerHTML = ended ? f.phase === 'won' ? 'Delivered!' : 'Landed' : `${key} ${label}`;
		this.fire.classList.toggle('ring', lit);
		this.focus.classList.toggle('pressed', focus);
		const basket = f.board.rally ? 'Basket bonus · 550 points' : 'Moving basket · Catch for +1 shot';
		this.prompt.textContent = ready ? inputTip(this.controls) : f.canRing ? 'Ring when targets light up!' :
			f.refunded ? f.board.rally ? 'Basket caught · +550!' : 'Basket caught · +1 shot!' : basket;
	}
	private draw(dt: number) {
		const width = Math.min(1440, Math.max(360, Math.round(this.canvas.clientWidth * devicePixelRatio)));
		if (width !== this.canvas.width) {
			this.canvas.width = width;
			this.canvas.height = Math.round(width * 800 / 720);
			this.ctx.setTransform(width / 720, 0, 0, this.canvas.height / 800, 0, 0);
		}
		this.art.draw(this.ctx, this.flight, this.aim, dt);
	}
	tick(dt: number) {
		const f = this.flight;
		const focus = this.slow || this.controls.focus;
		if (f.phase === 'aim') {
			const speed = (.62 + this.book.speed * .33) * (focus ? .2 : 1);
			this.aim = clamp(this.aim + dt * speed * this.controls.aim);
		}
		this.ringLock -= dt;
		const flying = f.phase === 'flying';
		// Wait for a deliberate hold so tapping Ring plays the impact at full length.
		const held = this.holding !== undefined || this.controls.accelerate;
		this.heldTime = flying && !f.canRing && held && !focus ? this.heldTime + dt : 0;
		const fast = this.heldTime > .22;
		const elapsed = fast ? dt * 3 : flying && focus ? dt * .25 : dt;
		if (flying || f.phase === 'aim') step(f, elapsed);
		for (const e of f.events) this.event(e);
		f.events.length = 0;
		if (flying && f.phase === 'aim') this.actions.checkpoint(this.aim);
		this.updateHud(fast);
		this.draw(fast ? Math.min(elapsed, .06) : elapsed);
		if (f.phase !== 'flying' && f.phase !== 'aim') {
			if (flying) this.actions.finish();
			this.after += dt;
			if (this.after > 1.24) this.actions.results();
		}
	}
}
