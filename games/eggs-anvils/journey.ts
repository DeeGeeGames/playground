import { Body, Box, Circle, World } from 'planck';
import { cells, cols, goods, rows, size, type Layout, type Order, type Parcel } from './orders';

export const hz = 100;
export const duration = 7.2;
export const stage = function(t: number) {
	return t < 2.4 ? 'belt' : t < 4.8 ? 'truck' : 'door';
};
export const stages = { belt: 'Sorting belt', truck: 'Delivery truck', door: 'Front porch' };

export interface CargoBody {
	parcel: Parcel;
	body: Body;
	broken: boolean;
}
export interface Impact {
	parcel: Parcel;
	t: number;
	x: number;
	y: number;
	what: string;
	against: string;
	power: number;
	broke: boolean;
}

export const route = function(order: Order, express: boolean) {
	const [belt, gas, brake, drop] = order.hits;
	const bump = Math.abs(brake);
	const factor = express ? 1.18 : 1;
	const hop = (bump <= 3 ? 0 : bump * .83) + (express ? 2 : 0);
	return [
		{ t: .83, x: belt * factor, y: 2.4 },
		{ t: 2.81, x: gas * factor, y: -hop },
		{ t: 3.96, x: brake * factor, y: -hop * .75 },
		{ t: 6.06, x: drop * factor, y: (bump > 4 ? 3.1 : 2.1) * factor },
	];
};

export const journey = function(order: Order, plan: Layout, express: boolean) {
	const world = new World({ gravity: { x: 0, y: 18 }, allowSleep: false });
	const wall = world.createBody();
	const divider = world.createBody();
	const surround = function(x: number, y: number, w: number, h: number) {
		wall.createFixture(new Box(w / 2, h / 2, { x, y }), { friction: .45 });
	};
	surround(cols / 2, -.5, cols + 2, 1);
	surround(cols / 2, rows + .5, cols + 2, 1);
	surround(-.5, rows / 2, 1, rows);
	surround(cols + .5, rows / 2, 1, rows);
	for (const card of plan.cards) {
		for (const { x, y } of cells(card)) {
			divider.createFixture(new Box(.495, .495, { x: x + .5, y: y + .5 }), { friction: .5 });
		}
	}
	const bodies = new Map<Body, CargoBody>();
	for (const parcel of plan.cargo) {
		const { kind, x, y, turn, wrap } = parcel;
		const { mass, w, h, limit } = goods[kind];
		const span = size(parcel);
		const body = world.createBody({
			type: wrap && !limit ? 'static' : 'dynamic',
			position: { x: x + span.w / 2, y: y + span.h / 2 },
			angle: turn * Math.PI / 2, angularDamping: .85, linearDamping: .18,
		});
		const shape = kind === 'ball' || kind === 'egg' ? new Circle(.467) : new Box(w / 2 - .04, h / 2 - .04);
		body.createFixture(shape, { density: mass / (shape instanceof Circle ? Math.PI * .467 ** 2 : (w - .08) * (h - .08)), friction: .42, restitution: wrap ? .01 : .11 });
		bodies.set(body, { body, parcel, broken: false });
	}

	const impacts: Impact[] = [];
	let frame = 0;
	const cargo = [...bodies.values()];
	const hits = route(order, express);
	const impact = function(piece: CargoBody, against: string, power: number, broke: boolean) {
		const { x, y } = piece.body.getPosition();
		impacts.push({ parcel: piece.parcel, t: frame / hz, x, y, what: goods[piece.parcel.kind].name, against, power, broke });
		if (broke) piece.broken = true;
	};

	world.on('post-solve', function(contact, impulse) {
		const a = contact.getFixtureA().getBody();
		const b = contact.getFixtureB().getBody();
		const kick = impulse.normalImpulses.reduce((sum, n) => sum + n, 0);
		// The change of speed per contact also captures crushing between a weight and a wall.
		const check = function(self: Body, other: Body) {
			const piece = bodies.get(self);
			if (!piece || !self.isDynamic() || piece.broken) return;
			const power = kick / self.getMass() * (other === divider ? .55 : .78);
			const { kind, wrap } = piece.parcel;
			const { limit } = goods[kind];
			const broke = limit > 0 && power >= limit * (wrap ? 2.45 : 1);
			if (!broke && power < 4.5) return;
			const partner = bodies.get(other);
			const source = partner ? goods[partner.parcel.kind].name : other === wall ? 'the box' : 'a support';
			impact(piece, source, power, broke);
		};
		check(a, b);
		check(b, a);
	});

	const step = function() {
		if (frame >= duration * hz) return;
		frame++;
		for (const hit of hits) {
			// Spread acceleration over the suspension travel. A snug bay arrests
			// motion early, loose freight has time to pick up speed.
			const elapsed = frame - Math.round(hit.t * hz);
			const span = hit.y < 0 ? 16 : 10;
			if (elapsed < 0 || elapsed >= span) continue;
			for (const { body } of cargo) {
				const v = body.getLinearVelocity();
				body.setLinearVelocity({ x: v.x + hit.x / span, y: v.y + hit.y / span });
			}
		}
		world.step(1 / hz, 10, 6);
		for (const piece of cargo) {
			if (piece.parcel.kind === 'plant' && !piece.broken && Math.cos(piece.body.getAngle()) < Math.cos(55 * Math.PI / 180)) {
				impact(piece, 'tipped pot', 0, true);
			}
		}
	};
	return { step, cargo, impacts, hits, get time() { return frame / hz; } };
};

export type Journey = ReturnType<typeof journey>;
