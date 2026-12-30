import type { Command } from './command';
import type { Input } from './input';
import { clamp } from './sim-space';

export const gold = '#ffbf57', white = '#f4f3e4', cyan = '#72e5ff', red = '#ff7966', dim = '#baccd0', ink = '#08151f';
export const teamColor = function(team: number | null) { return team === 0 ? cyan : team === 1 ? red : white; };
export const graphics = function(ctx: CanvasRenderingContext2D, c: Command, input: Input) {
	const w = c.width, h = c.height;
	const compact = w < 780 || h < 540;
	const small = compact ? 13 : clamp(Math.round(h / 45), 15, 21);
	const pad = input.device === 'pad', touch = input.device === 'touch';
	const text = function(label: string, x: number, y: number, size = small, color = white, align: CanvasTextAlign = 'left', limit = w) {
		ctx.font = size + 'px Condensed, sans-serif';
		ctx.fillStyle = color;
		ctx.textAlign = align;
		ctx.textBaseline = 'middle';
		ctx.fillText(label.toUpperCase(), x, y, limit);
	};
	const rect = function(x: number, y: number, width: number, height: number, color: string) {
		ctx.fillStyle = color;
		ctx.fillRect(x, y, width, height);
	};
	const line = function(x: number, y: number, a: number, b: number, color: string, size = 1) {
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(a, b);
		ctx.lineWidth = size;
		ctx.strokeStyle = color;
		ctx.stroke();
	};
	const circle = function(x: number, y: number, r: number, color: string, thick = 0) {
		ctx.beginPath();
		ctx.arc(x, y, r, 0, Math.PI * 2);
		if (thick) { ctx.lineWidth = thick; ctx.strokeStyle = color; ctx.stroke(); }
		else { ctx.fillStyle = color; ctx.fill(); }
	};
	const panel = function(x: number, y: number, width: number, height: number, color = '#091723e6', stroke = '#c1dde449') {
		const cut = Math.min(10, height * .26, width * .2);
		ctx.beginPath();
		ctx.moveTo(x + cut, y);
		ctx.lineTo(x + width, y);
		ctx.lineTo(x + width, y + height - cut);
		ctx.lineTo(x + width - cut, y + height);
		ctx.lineTo(x, y + height);
		ctx.lineTo(x, y + cut);
		ctx.closePath();
		ctx.fillStyle = color;
		ctx.fill();
		ctx.lineWidth = 1;
		ctx.strokeStyle = stroke;
		ctx.stroke();
	};
	const button = function(key: string, label: string, x: number, y: number, width: number, height: number, hot = false) {
		panel(x, y, width, height, hot ? gold : '#0a1a26ee', hot ? '#ffe8ba' : '#b6daeb88');
		text(label, x + width / 2, y + height / 2, small + 1, hot ? ink : white, 'center', width - 8);
		c.hits.push({ x, y, w: width, h: height, key });
	};
	return { ctx, c, input, w, h, compact, small, pad, touch, text, rect, line, circle, button, panel };
};
export type Graphics = ReturnType<typeof graphics>;
