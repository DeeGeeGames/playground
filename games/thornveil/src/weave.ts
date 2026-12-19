import { html, svg } from 'lit-html';
import { at, empty } from './journey';
import { adjacent, isSolved, puzzles, type Paths } from './puzzles';
import type { createAudio } from './audio';

const colors = ['#ff4760', '#3ddaff', '#ffba23', '#da70ff', '#8cf749', '#fff7d6'];
const jewel = (cell: number, size: number) => [cell % size * 100 + 50, Math.floor(cell / size) * 100 + 50] as const;

const strand = function (path: readonly number[], size: number, index: number) {
	if (path.length < 2) return null;
	const points = path.map(cell => jewel(cell, size));
	const [x, y] = at(points, 0);
	let trail = `M${x} ${y}`;
	const leaves = points.slice(1).map(function ([bX, bY], i) {
		const [aX, aY] = at(points, i);
		const mx = (aX + bX) / 2;
		const my = (aY + bY) / 2;
		trail += ` Q${aX} ${aY} ${mx} ${my}`;
		const angle = Math.atan2(bY - aY, bX - aX) * 180 / Math.PI;
		return svg`<path transform=${`translate(${mx} ${my}) rotate(${angle}) scale(1 ${i%2 ? 1 : -1})`}
			fill="currentColor" opacity=".9" d="M-9 0 Q-4 -17 14 -18 Q8 -3 -9 0 M1 0 Q9 16 25 13 Q14 0 1 0"/>`;
	});
	trail += ` L${at(points, points.length - 1).join(' ')}`;
	return svg`<g stroke=${at(colors, index)} style=${`color:${at(colors, index)}`}>
		<path d=${trail} stroke-width="22" opacity=".24"/>
		<path d=${trail} stroke-width="12" class="thread"/>
		${leaves}
		<path d=${trail} stroke-width="3" stroke="white" opacity=".65"/>
		<path d=${trail} stroke-width="6" stroke="white" stroke-dasharray="1 58" class="shimmer"/>
	</g>`;
};

const briar = html`<svg viewBox="0 0 100 100" class="briar">
	<g fill="#ad694f" stroke="#281522" stroke-width="3" stroke-linejoin="round">
		<path d="M6 85 Q33 51 77 28 L94 6 89 35 74 35 Q38 56 23 90 Z M51 51 L53 16 64 46 M47 54 L72 58 31 66"/>
		<path d="M18 3 Q20 42 56 56 L86 49 66 61 Q79 73 87 98 L69 81 42 86 56 72 Q12 50 18 3 Z M31 51 L5 45 40 63"/>
	</g>
</svg>`;

export class Weave {
	readonly board;
	readonly level;
	readonly audio;
	readonly history: { paths: Paths; assisted: boolean }[] = [];
	paths: Paths;
	selected = -1;
	cursor: number;
	assisted: boolean;
	solved: boolean;
	pointer: number | null = null;

	constructor(level: number, paths: Paths, assisted: boolean, audio: Pick<ReturnType<typeof createAudio>, 'play'>) {
		this.level = level;
		this.board = at(puzzles, level);
		this.cursor = at(this.board.pairs, 0)[0];
		this.paths = paths;
		this.solved = isSolved(this.board, paths);
		this.assisted = assisted;
		this.audio = audio;
	}

	connected(i: number): boolean {
		const path = at(this.paths, i);
		const end = path.at(-1);
		return path.length > 1 && end !== undefined && at(this.board.pairs, i).includes(end);
	}

	get count() {
		return this.paths.filter((_, i) => this.connected(i)).length;
	}

	get vacant() {
		return this.board.size ** 2 - this.board.thorns.length - this.paths.flat().length;
	}

	private remember() {
		this.history.push({ paths: this.paths, assisted: this.assisted });
		if (this.history.length > 100) this.history.shift();
	}

	undo() {
		const snapshot = this.history.pop();
		if (!snapshot) return;
		this.selected = -1;
		this.paths = snapshot.paths;
		this.assisted = snapshot.assisted;
		this.audio.play('erase');
	}

	reset() {
		this.remember();
		this.paths = empty(this.level);
		this.assisted = false;
		this.selected = -1;
		this.audio.play('erase');
	}

	hint() {
		const { solution } = this.board;
		const index = solution.findIndex((route, i) => {
			const drawn = at(this.paths, i);
			return drawn.length !== route.length || route.some((cell, j) =>
				cell !== drawn[route[0] === drawn[0] ? j : route.length - 1 - j]);
		});
		if (index === -1) return;
		const route = at(solution, index);
		this.remember();
		this.assisted = true;
		this.selected = -1;
		this.paths = this.paths.map(function (path, i) {
			if (i === index) return route;
			const collision = path.findIndex(cell => route.includes(cell));
			return collision < 0 ? path : path.slice(0, collision);
		});
		this.cursor = at(route, 0);
		this.audio.play('hint');
		this.solved = isSolved(this.board, this.paths);
	}

	private start(cell: number) {
		const flower = this.board.pairs.findIndex(pair => pair.includes(cell));
		const index = flower < 0 ? this.paths.findIndex(path => path.includes(cell)) : flower;
		if (index < 0) return;
		this.remember();
		this.cursor = cell;
		this.selected = index;
		this.paths = this.paths.map(function (path, i) {
			if (i !== index) return path;
			return flower < 0 ? path.slice(0, path.indexOf(cell) + 1) : [cell];
		});
		this.audio.play('note', index);
	}

	private extend(cell: number): boolean {
		const path = this.paths[this.selected];
		const tail = path?.at(-1);
		if (!path || tail === undefined || !adjacent(this.board.size, tail, cell) || this.board.thorns.includes(cell)) return false;
		const next = path.indexOf(cell);
		if (next < 0 && (this.paths.some(other => other.includes(cell)) ||
			this.board.pairs.some((pair, i) => this.selected !== i && pair.includes(cell)))) return false;
		const line = next < 0 ? [...path, cell] : path.slice(0, next + 1);
		this.paths = this.paths.map((old, i) => i === this.selected ? line : old);
		if (this.connected(this.selected)) {
			this.selected = -1;
			this.audio.play('bloom', this.count);
			this.solved = isSolved(this.board, this.paths);
		} else this.audio.play(next < 0 ? 'note' : 'erase', line.length);
		return true;
	}

	confirm() {
		if (this.selected >= 0) this.selected = -1;
		else this.start(this.cursor);
	}

	move(dx: number, dy: number) {
		const { size } = this.board;
		const dest = this.cursor + dy * size + dx;
		if (!adjacent(size, this.cursor, dest)) return;
		if (this.selected < 0 || this.extend(dest)) this.cursor = dest;
	}

	// Fast swipes may skip multiple cells. Fill straight gaps, never cut diagonally.
	draw(cell: number, initial: boolean) {
		if (cell < 0 || this.solved) return;
		const tail = this.paths[this.selected]?.at(-1);
		const { size } = this.board;
		if (initial && (this.board.pairs.some((pair, i) => i !== this.selected && pair.includes(cell))
			|| this.paths.some((path, i) => i !== this.selected && path.includes(cell)))) {
			this.start(cell);
			return;
		}
		if (tail !== undefined && cell !== tail &&
			(cell % size === tail % size || Math.floor(cell / size) === Math.floor(tail / size))) {
			const step = Math.sign(cell - tail) * (cell % size === tail % size ? size : 1);
			for (let pos = tail + step; ; pos += step) {
				if (!this.extend(pos)) break;
				this.cursor = pos;
				if (pos === cell || this.selected < 0) return;
			}
		}
		if (initial) this.start(cell);
	}

	view(showCursor: boolean, pointer: (event: PointerEvent) => void) {
		const { size, thorns, pairs } = this.board;
		return html`<div class="frame ${this.solved ? 'complete' : ''}">
			<div class="grid" style=${`--side:${size}`}
				@pointerdown=${pointer} @pointermove=${pointer} @pointerup=${pointer} @pointercancel=${pointer}>
				<svg class="strands" viewBox=${`0 0 ${size * 100} ${size * 100}`} fill="none" stroke-linejoin="round" stroke-linecap="round">
					${this.level === 0 && !this.paths.some(path => path.length)
						? svg`<path class="guide" d="M50 50 H350" stroke="#ffab97" stroke-width="6"/>` : null}
					${this.paths.map((line, i) => strand(line, size, i))}
				</svg>
				${Array.from({length: size * size}, (_, cell) => {
					const i = pairs.findIndex(pair => pair.includes(cell));
					const current = this.paths[this.selected]?.at(-1) === cell;
					const focus = (showCursor && cell === this.cursor) || current;
					const blocked = thorns.includes(cell);
					const linked = i >= 0 && this.connected(i);
					return html`<div class="tile ${focus ? 'cursor' : ''} ${blocked ? 'blocked' : ''} ${linked ? 'linked' : ''}"
						style=${`--tint:${colors[i >= 0 ? i : this.selected] ?? 'gold'}`}>
						${blocked ? briar : i < 0 ? null : html`<img draggable="false" alt="" src=${`./flower${i}.webp`}>`}
					</div>`;
				})}
			</div>
		</div>`;
	}
}
