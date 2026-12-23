import { colors, glow, planetArt } from './art';
import { drawUnit } from './sprites';
import type { Session } from './state';

// Keep the task force in the space beside the orders, or between the masthead
// and the controls on a phone. The title has no campaign clock.
export const titleScene = function (ctx: CanvasRenderingContext2D, s: Session, w: number, h: number) {
	const home = s.c.planets[0];
	if (!home) return;
	const t = s.time;
	const tall = w < h && w <= 820;
	const size = tall ? Math.min(w * 0.95, h * 0.53) : Math.min(w * 0.55, h * 1.04);
	const x = tall ? w * 0.5 : w * 0.72;
	const y = tall ? h * 0.397 : h * 0.5;
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(size / 1000, size / 1000);
	planetArt(ctx, home, 155, -165, 215);

	// Distant ships cross the limb of the planet behind the lead cruiser.
	for (let i = 0; i < 4; i++) {
		const d = ((t * 0.022 + i * 0.078) % 1.35) - 0.16;
		ctx.globalAlpha = Math.max(0, Math.min(1, (d + 0.16) * 9, (1.18 - d) * 5));
		drawUnit(ctx, 'frigate', colors[1], 510 - 1000 * d, 90 - d * 220 + i * 66, 74, 3.38, t);
	}
	ctx.globalAlpha = 1;
	const ship = function (cx: number, cy: number, width: number, offset: number) {
		const px = cx + Math.sin(t * 0.54 + offset) * 14;
		const py = cy + Math.sin(t * 0.89 + offset) * 10;
		const heading = -0.35;
		const sternX = px - width * 0.36;
		const sternY = py + width * 0.12;
		glow(ctx, sternX, sternY, width * 0.65, '#3873ff9e');
		ctx.save();
		ctx.translate(sternX, sternY);
		ctx.rotate(heading);
		const trail = ctx.createLinearGradient(-width, 0, 0, 0);
		trail.addColorStop(0, '#428dff00');
		trail.addColorStop(1, '#91faffba');
		ctx.fillStyle = trail;
		for (const side of [-1, 1]) ctx.fillRect(-width, side * width * 0.069, width, width * 0.015);
		ctx.restore();
		drawUnit(ctx, offset ? 'frigate' : 'cruiser', colors[0], px, py, width, heading, t);
	};
	ship(-300, -190, 180, 2);
	ship(95, 315, 240, 4);
	ship(-120, 65, 510, 0);
	ctx.restore();
};
