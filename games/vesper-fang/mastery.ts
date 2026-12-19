import type { Battle, Relic } from './contract';
import { prompts, type Device } from './input';
import type { Run } from './journey';
import type { Route } from './techniques';

interface Feat {
	id: Relic;
	task: string;
	won: (run: Run, battle: Battle, bells: number) => boolean;
}

export const feats: readonly Feat[] = [
	{ id: 'echo', task: 'Ring all three bells', won: (_, __, bells) => bells === 3 },
	{ id: 'chain', task: 'Land 12 hits in a combo', won: (_, b) => b.best >= 12 },
	{ id: 'mirror', task: 'Parry 3 times in a room', won: (_, b) => b.parries >= 3 },
	{ id: 'tiger', task: 'Clear an Elite route', won: r => r.path === 'elite' },
	{ id: 'ghost', task: 'Defeat the Hollow Stag', won: r => r.stage === 0 && r.room === 4 },
	{ id: 'crescent', task: 'Defeat the Dusk Empress', won: r => r.stage === 3 && r.room === 4 },
	{ id: 'wolf', task: 'Finish a boss rush', won: r => r.stage === 3 && r.mode === 'rush' },
	{ id: 'heart', task: 'Win on Ascension 2 or higher', won: r => r.stage === 3 && r.room === 4 && r.threat >= 2 },
];

export class Dojo {
	private done = new Set<string>();
	private best = 0;
	readonly reps = new Map<Route, number>();

	observe(b: Battle) {
		this.best = Math.max(this.best, b.best);
		for (const e of b.events) {
			if (e.label) this.done.add(e.label);
			if (e.route) this.reps.set(e.route, (this.reps.get(e.route) ?? 0) + 1);
			if (e.cue === 'burst') this.done.add('burst');
		}
	}

	goal(device: Device, special: string) {
		const p = prompts[device];
		if (this.best < 3) return 'Hold ' + p.light + ' to chain three cuts';
		if (!this.done.has('Lift')) return 'Launch with ↑ + ' + p.heavy;
		if (!this.done.has('Skyfall')) return 'Skyfall    ↑ + ' + p.heavy + '  ›  ' + p.jump + '  ›  ' + p.light + '  ›  ' + p.heavy;
		if (!this.done.has('Riposte')) return 'Riposte    ' + p.parry + ' on impact, then ' + p.light;
		if (!this.done.has(special)) return special + '    ↓ + ' + p.heavy + ' with 25 focus';
		if (!this.done.has('burst')) return 'Burst    ' + p.burst + ' with 100 focus';
		return 'Training complete    ·    Free practice';
	}
}
