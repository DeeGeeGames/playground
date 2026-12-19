import { bosses, type Actor } from './contract';
import type { Enemy } from './encounters';
import { drawHero } from './hero';
import { drawKeeper } from './keepers';
import { Ink, black, clamp, gold } from './ink';
import { drawYokai } from './yokai';

const costume = function(ctx: CanvasRenderingContext2D, actor: Actor, time: number) {
	const p = new Ink(ctx);
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	if (actor.grounded) {
		ctx.beginPath();
		ctx.rect(-320, -320, 640, 324);
		ctx.clip();
	}
	if (actor.kind === 'hero') return drawHero(p, actor, time);
	if (bosses.some(kind => kind === actor.kind)) return drawKeeper(p, actor, time);
	if (actor.elite) {
		const small = actor.kind === 'hound';
		const large = actor.kind === 'brute';
		p.part(0, small ? -36 : large ? -82 : -53, 0, small ? 0.55 : large ? 0.83 : 1.13);
		for (let i = 0; i < 5; i++) {
			p.part(0, 0, (i - 2) * 0.39);
			p.part(0, -59 + Math.sin(time * 5 + i) * 3);
			p.shape(gold, 'M-4 0 L0 -12 4 0 0 8Z', black, 1.4);
			p.end();
			p.end();
		}
		p.end();
	}
	drawYokai(p, actor, time);
};

// A single scratch surface isolates hit flashes from the scenery, including
// adjacent fighters. The normal draw path stays vector at every resolution.
let surface: CanvasRenderingContext2D | null | undefined;
const flashLayer = function() {
	if (surface !== undefined) return surface;
	const canvas = document.createElement('canvas');
	canvas.width = 640;
	canvas.height = 440;
	surface = canvas.getContext('2d');
	return surface;
};

type VisibleActor = Actor & Partial<Pick<Enemy, 'burn' | 'frost'>>;

const drawAilments = function(p: Ink, actor: VisibleActor, time: number) {
	const size = bosses.some(kind => kind === actor.kind) ? 1.62 : actor.kind === 'hound' ? 0.78 : 1;
	p.part(0, actor.kind === 'wisp' ? -30 : -4, 0, size);
	if (actor.burn) {
		for (let i = 0; i < 6; i++) {
			const rise = (time * 2 + i / 6) % 1;
			const x = (i % 2 ? 1 : -1) * (20 + Math.sin(time * 8 + i) * 11);
			p.part(x, -10 - rise * 72, Math.sin(i + time * 10) * 0.32, 1 - rise * 0.6);
			p.ctx.globalAlpha *= Math.sin(rise * Math.PI) * clamp(actor.burn * 6);
			p.shape('#ff5124', 'M-1 -15 Q6 -11 4 -5 L6 -8 Q8 1 0 4 Q-7 2 -3 -8 L-1 -5Z', '#ff9827', 1);
			p.shape('#fff1a6', 'M0 -8 L3 0 -1 4 -2 -1Z');
			p.end();
		}
	}
	if (actor.frost) {
		for (let i = 0; i < 4; i++) {
			p.part((i - 1.5) * 13, -9 + 3 * Math.sin(time * 5 + i), (i - 1.5) * 0.36);
			p.ctx.globalAlpha *= 0.85 * clamp(actor.frost * 6);
			p.shape('#6acbff', 'M-5 0 L0 -14 5 0 0 8Z', '#154575', 1);
			p.shape('#dbffff', 'M0 -14 L5 0 0 5Z');
			p.end();
		}
	}
	p.end();
};

export const drawActor = function(ctx: CanvasRenderingContext2D, actor: VisibleActor, time: number) {
	ctx.save();
	ctx.translate(actor.x, actor.y);
	ctx.scale(actor.face, 1);
	const layer = actor.hp > 0 && actor.flash > 0 && flashLayer();
	if (layer) {
		layer.clearRect(0, 0, 640, 440);
		layer.save();
		layer.translate(320, 290);
		costume(layer, actor, time);
		layer.restore();
		layer.save();
		layer.globalCompositeOperation = 'source-atop';
		layer.globalAlpha = clamp(actor.flash * 13) * 0.91;
		layer.fillStyle = actor.kind === 'hero' ? '#ff8d79' : '#fffce3';
		layer.fillRect(0, 0, 640, 440);
		layer.restore();
		ctx.drawImage(layer.canvas, -320, -290);
	} else {
		if (actor.guard > 0 && actor.move === 'idle') ctx.globalAlpha *= 0.78 + 0.22 * Math.cos(time * 36);
		costume(ctx, actor, time);
	}
	if (actor.burn || actor.frost) drawAilments(new Ink(ctx), actor, time);
	ctx.restore();
};
