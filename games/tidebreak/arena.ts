import { drawCoast } from './coast';
import { animator, drawMech, type Point } from './mech';
import { isAttack, strike, type Fighter, type Impact } from './fight';
import { chapter } from './roster';
import type { Game } from './game';

const floor = 293;
type Brush = CanvasRenderingContext2D;
const context = function(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('No drawing context');
	ctx.imageSmoothingEnabled = false;
	return ctx;
};
const ellipse = function(ctx: Brush, x: number, y: number, rx: number, ry: number, color: string) {
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
	ctx.fill();
};

const foam = function(ctx: Brush, x: number, y: number, t: number, scale: number) {
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(scale, scale);
	for (let i = 0; i < 80; i++) {
		const angle = i * 3.85 + .23 * t;
		const size = (i * .79 + t * .84) % 1;
		const u = Math.sin(angle) * (45 + 48 * size);
		const v = Math.cos(angle) * (3 + 10 * size);
		ctx.fillStyle = i % 3 ? '#edffff' : '#70d6ff';
		ctx.globalAlpha = 1 - size;
		ctx.fillRect(Math.round(u), Math.round(v), 4 + (i % 12), 1 + i % 2);
	}
	ctx.restore();
};

const tell = function(ctx: Brush, f: Fighter, t: number, hand: Point) {
	const move = f.action;
	const x = Math.round(f.x);
	if (isAttack(move) && move !== 'jab') {
		const until = strike(f.id, move).windup - f.frame;
		const color = move === 'super' ? '#ffdb3b' : move === 'heavy' ? '#ff622d' : f.spec.color;
		if (until >= 1) {
			const size = until <= 12 ? 21 : 9;
			const u = hand.x;
			const v = floor + hand.y;
			ctx.save();
			ctx.globalCompositeOperation = 'lighter';
			ellipse(ctx, u, v, size * 1.5, size * 1.5, color + '42');
			ctx.translate(u, v);
			ctx.rotate(t * 5);
			for (let i = 0; i < 8; i++) {
				ctx.rotate(Math.PI / 4);
				ctx.fillStyle = i % 2 ? color : 'white';
				ctx.fillRect(-1, -size * (i % 2 ? 1 : 1.8), 2, size * 1.8);
			}
			ctx.restore();
		}
		if (until < 4 && until >= -8) {
			ctx.save();
			ctx.translate(x, floor - 108);
			ctx.scale(f.side, 1);
			const opacity = Math.min(1, (9 + until) * .12);
			if (f.id === 4 && move === 'special') {
				// An arc at the leading edge, leaving the rival visible through the wake.
				const distance = Math.round(Math.min(336, f.extension + 18) * (1 - Math.max(0, until) * .14));
				for (let y = -60; y <= 60; y += 2) {
					const lead = distance - Math.round(y * y / 94);
					const width = Math.round((60 - Math.abs(y)) * .22);
					ctx.globalAlpha = opacity * .34;
					ctx.fillStyle = '#864aff';
					ctx.fillRect(lead - width * 3, y, width * 3 + 4, 2);
					ctx.globalAlpha = opacity;
					ctx.fillStyle = '#ff58dc';
					ctx.fillRect(lead - width, y, width + 2, 2);
					ctx.fillStyle = '#fff5ff';
					ctx.fillRect(lead - Math.ceil(width * .54), y, 1 + Math.ceil(width * .54), 2);
					if (y % 10 === 0) {
						ctx.globalAlpha = .65 * opacity;
						ctx.fillRect(lead - width * 6, y, width * 4, 1);
					}
				}
			} else {
				ctx.translate((hand.x - x) * f.side, 108 + hand.y);
				ctx.globalAlpha = opacity * .8;
				for (let i = 0; i < 7; i++) {
					ctx.fillStyle = i % 3 ? color : '#fffcde';
					ctx.fillRect(-12 - i * 4, (i - 3) * 7, 8 + i * 3, i % 2 ? 2 : 1);
				}
			}
			ctx.restore();
		}
	} else if (move === 'guard') {
		ctx.save();
		ctx.translate(x, floor - 104);
		ctx.scale(f.side, 1);
		ctx.strokeStyle = f.parry ? '#f9ffff' : '#56edff9e';
		ctx.lineWidth = f.parry ? 4 : 2;
		ctx.beginPath();
		ctx.arc(0, 0, 76, -.93, .93);
		ctx.stroke();
		ctx.restore();
	}
};

interface Particle { x: number; y: number; dx: number; dy: number; age: number; life: number; color: string; water: boolean }
export const arena = function(canvas: HTMLCanvasElement) {
	const ctx = context(canvas);
	const layer = document.createElement('canvas');
	layer.width = 640;
	layer.height = 360;
	const actor = context(layer);
	let particles: Particle[] = [];
	let shake = 0;
	let clock = 0;
	let pan = 0;
	let flash = 0;
	let ring = 0;
	let ringX = 0;
	let ringColor = '';
	const burst = function(x: number, y: number, n: number, color: string, water = false) {
		for (let i = 0; i < n; i++) {
			const speed = 2 + Math.random() * 10;
			const a = Math.random() * Math.PI * (water ? 1 : 2);
			particles.push({
				x, y, dx: Math.cos(a) * speed * .8, dy: -Math.sin(a) * speed * (water ? .58 : 1),
				color: i % 3 ? color : '#ffffff', age: 0, life: 8 + Math.random() * 17, water,
			});
		}
	};
	let left = animator();
	let right = animator();
	const paint = function(f: Fighter, alt: boolean) {
		ellipse(ctx, f.x, floor, 75, 9, '#020b256e');
		foam(ctx, f.x, floor, clock, 1.15);
		const animate = f.side === 1 ? left : right;
		return animate(actor, {
			x: f.x, y: floor, facing: f.side, id: f.id, action: f.action,
			progress: f.action === 'walk' ? f.stride : Math.min(1, f.frame / f.length),
			time: clock, flash: f.flash * .63, alt, extension: f.extension,
		});
	};
	return {
		reset() {
			particles = [];
			left = animator();
			right = animator();
			shake = flash = ring = 0;
		},
		impact({ cue, source, x }: Impact) {
			if (cue === 'dash' || cue === 'super' || cue === 'special') burst(x, floor, 28, '#92deff', true);
			const block = cue === 'block' || cue === 'parry';
			if (!block && cue !== 'hit' && cue !== 'smash' && cue !== 'break') return;
			shake = cue === 'hit' || cue === 'block' ? 2 : source.action === 'super' ? 9 : 5;
			if (source.counter && cue === 'smash') shake = 8;
			flash = shake;
			ringX = x;
			ring = cue === 'hit' ? 0 : 18;
			ringColor = block ? '#89ffff' : '#ffc742';
			burst(x, floor - 108, 9 * shake, block ? '#50eaff' : '#ffbe32');
			burst(x, floor - 108, 12, block ? '#ddfffe' : '#ff582a');
		},
		tick(game: Game) {
			clock += 1 / 60;
			ring = Math.max(0, ring - 1);
			shake = Math.max(0, shake - .48);
			flash = Math.max(0, flash - 1.4);
			for (const f of [game.duel.p, game.duel.q]) {
				if (f.action === 'walk' && !game.duel.freeze) {
					const phase = f.stride * 2;
					if (phase - Math.floor(phase) < f.spec.speed / 34) {
						const heel = (Math.floor(phase) % 2 === 0 ? 48 : -24) * f.side;
						burst(f.x + heel, floor, 11, '#95e7ff', true);
					}
				}
				const thrust = f.action === 'special' && f.id === 2 && f.frame < 16;
				if (f.action === 'dash' || thrust || Math.abs(f.push) > 3 && !game.outro) {
					burst(f.x - f.side * 32, floor, 4, '#95e7ff', true);
				}
				if (f.action === 'ko' && f.frame === 26) burst(f.x - f.side * 45, floor, 125, '#7bdcff', true);
			}
			particles = particles.filter(function(p) {
				p.x += p.dx;
				p.y += p.dy;
				p.dy += .34;
				p.dx *= .95;
				return ++p.age < p.life && p.y < floor + 6;
			});
		},
		menu(game: Game, time: number) {
			const chapters = game.screen === 'chapters';
			const setup = game.screen === 'setup';
			const stage = chapters ? Math.min(game.cursor, game.unlocked) : game.stage;
			const result = game.screen === 'result';
			const previewRival = setup && game.cursor === 2 && game.mode === 'versus';
			const id = result ? (game.won ? game.left : game.right) : setup ? (previewRival ? game.right : game.left) : chapter(stage).rival;
			const alt = result || setup ? (previewRival || result && !game.won) && game.right === game.left : id === 0;
			drawCoast(ctx, stage, time, 0);
			ctx.save();
			ctx.translate(480, setup ? 235 : 292);
			const scale = setup ? 1.2 : result ? 1.20 : 1.52;
			ctx.scale(scale, scale);
			ellipse(ctx, 0, 0, 83, 10, '#06153180');
			drawMech(ctx, { id, x: 0, y: 0, facing: -1, time, flash: 0, action: result ? 'victory' : 'idle', progress: result ? 1 : 0, alt });
			foam(ctx, 0, 0, time, 1);
			ctx.restore();
		},
		draw(game: Game) {
			const { p, q } = game.duel;
			if (!game.paused) pan += ((p.x + q.x) / 2 - 320 - pan) * .05;
			drawCoast(ctx, game.stage, clock, pan);
			ctx.save();
			const surge = [p, q].some(f => f.action === 'super' && f.frame < 34);
			if (surge) {
				ctx.fillStyle = '#090928ba';
				ctx.fillRect(0, 0, 640, 360);
				ctx.fillStyle = '#ffdc693b';
				for (let i = 0; i < 50; i++) ctx.fillRect((i * 631 + clock * 1460) % 810 - 170, i * 97 % 360, 46 + i * 19 % 126, 2);
			}
			ctx.translate(Math.round(Math.sin(clock * 326) * shake), Math.round(Math.cos(clock * 233) * shake));
			actor.clearRect(0, 0, 640, 360);
			const mirror = p.id === q.id;
			const [front, back] = isAttack(q.action) ? [q, p] : [p, q];
			const rearHand = paint(back, mirror && back === q);
			const frontHand = paint(front, mirror && front === q);
			ctx.globalAlpha = .27;
			for (let i = 0; i < 64; i += 2) {
				const wave = Math.round(Math.sin(i * 19 + clock * 4) * (3 + i * .18));
				ctx.drawImage(layer, 0, floor - i * 2, 640, 3, wave, floor + i, 640, 2);
			}
			ctx.globalAlpha = 1;
			ctx.drawImage(layer, 0, 0);
			for (const f of [p, q]) {
				tell(ctx, f, clock, f === front ? frontHand : rearHand);
				foam(ctx, f.x, floor - 2, clock, .82);
			}
			if (ring) {
				ctx.save();
				ctx.translate(ringX, floor - 106);
				ctx.scale(.82, 1);
				ctx.globalAlpha = ring / 18;
				ctx.strokeStyle = ringColor;
				ctx.lineWidth = ring / 3;
				ctx.beginPath();
				ctx.arc(0, 0, 108 - ring * 5, 0, Math.PI * 2);
				ctx.stroke();
				ctx.restore();
			}
			for (const p of particles) {
				ctx.globalAlpha = Math.min(1, (p.life - p.age) / 6);
				ctx.fillStyle = p.color;
				if (p.water) ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 2);
				else {
					ctx.beginPath();
					ctx.moveTo(p.x, p.y);
					ctx.lineTo(p.x - p.dx * 1.55, p.y - p.dy * 1.55);
					ctx.strokeStyle = p.color;
					ctx.lineWidth = 2;
					ctx.stroke();
				}
			}
			ctx.restore();
			if (flash > 0) {
				ctx.fillStyle = 'rgba(255,238,192,' + flash * .045 + ')';
				ctx.fillRect(0, 0, 640, 360);
			}
		},
	};
};
