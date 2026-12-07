import { FIELD, WALL } from './field';

export interface WallSection {
	readonly x: number;
	integrity: number;
	opening: number;
}

export interface WallState {
	readonly sections: readonly WallSection[];
	revision: number;
}

export interface Opening {
	left: number;
	right: number;
}

export const createWall = function (): WallState {
	return {
		sections: Array.from({ length: FIELD.halfWidth * 2 / WALL.sectionWidth }, function (_, index) {
			return { x: -FIELD.halfWidth + (index + 0.5) * WALL.sectionWidth, integrity: 1, opening: 0 };
		}),
		revision: 0,
	};
};

export const wallOpenings = function (wall: WallState): readonly Opening[] {
	const openings: Opening[] = [];
	for (const section of wall.sections) {
		if (section.opening <= 0) continue;
		const left = section.x - section.opening / 2;
		const right = section.x + section.opening / 2;
		const previous = openings.at(-1);
		if (previous && left <= previous.right + 0.001) previous.right = right;
		else openings.push({ left, right });
	}
	return openings;
};
