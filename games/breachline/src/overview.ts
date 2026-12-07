import { burrowPhase } from './burrows';
import { FIELD, WALL } from './field';
import type { Point } from './field';
import type { GameFrame } from './simulation';

export const drawOverview = function (
	canvas: HTMLCanvasElement, frame: GameFrame, footprint: { near: Point; far: Point },
) {
	const context = canvas.getContext('2d');
	if (!context) return;
	const width = FIELD.halfWidth * 2;
	const height = FIELD.near - FIELD.far;
	const x = function (world: number) { return (world + FIELD.halfWidth) / width * canvas.width; };
	const z = function (world: number) { return (world - FIELD.far) / height * canvas.height; };
	context.clearRect(0, 0, canvas.width, canvas.height);
	context.fillStyle = '#20353c';
	context.fillRect(0, 0, canvas.width, z(0));
	context.fillStyle = '#30474b';
	context.fillRect(0, z(0), canvas.width, canvas.height - z(0));
	for (const section of frame.session.wall.sections) {
		context.fillStyle = section.opening > 0 ? '#ff7654' : section.integrity < 0.85 ? '#eeb667' : '#9ab1b1';
		context.fillRect(x(section.x - WALL.sectionWidth / 2), z(0) - 2, WALL.sectionWidth, 4);
	}
	context.fillStyle = '#d97c53';
	for (const { components: { swarm, localTransform } } of frame.enemies) {
		if (!swarm.gone) context.fillRect(x(localTransform.x), z(localTransform.y), 1.5, 1.5);
	}
	for (const burrow of frame.session.burrows) {
		const phase = burrowPhase(burrow, frame.session.elapsed);
		if (!phase) continue;
		const bx = x(burrow.point.x);
		const by = z(burrow.point.z);
		context.beginPath();
		if (phase === 'collapsed') {
			context.moveTo(bx - 4, by - 4);
			context.lineTo(bx + 4, by + 4);
			context.moveTo(bx + 4, by - 4);
			context.lineTo(bx - 4, by + 4);
			context.lineWidth = 2;
			context.strokeStyle = '#9d9687';
			context.stroke();
			continue;
		}
		context.arc(bx, by, 6, 0, Math.PI * 2);
		context.fillStyle = '#172229';
		context.fill();
		context.lineWidth = 2;
		context.strokeStyle = phase === 'warning' ? '#ffc874' : '#f27f50';
		context.stroke();
		context.fillStyle = context.strokeStyle;
		context.font = 'bold 14px monospace';
		context.fillText(String(burrow.id), bx + 9, by + 4);
	}
	context.fillStyle = '#ffe782';
	for (const { components: { salvageCache } } of frame.caches) {
		const cx = x(salvageCache.x);
		const cy = z(salvageCache.z);
		context.beginPath();
		context.moveTo(cx, cy - 3);
		context.lineTo(cx + 3, cy);
		context.lineTo(cx, cy + 3);
		context.lineTo(cx - 3, cy);
		context.fill();
	}
	context.strokeStyle = '#91b9b999';
	context.lineWidth = 1.5;
	context.strokeRect(x(footprint.far.x), z(footprint.far.z), x(footprint.near.x) - x(footprint.far.x), z(footprint.near.z) - z(footprint.far.z));
	context.fillStyle = '#9ef6df';
	context.fillRect(x(0) - 4, z(FIELD.liftZ) - 4, 8, 8);
	const { rig } = frame.session;
	context.beginPath();
	context.arc(x(rig.x), z(rig.z), 3.5, 0, Math.PI * 2);
	context.fillStyle = '#f1fffb';
	context.fill();
};
