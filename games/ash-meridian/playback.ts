import type { Battle, BattleEvent, Unit } from './combat-types';
import { frames, weapons, type Weapon } from './model';
import { movement } from './motion';
import { eventPosition, volleyTiming } from './ordnance';

export type Cue =
	| { kind: 'step' | 'turn' | 'land' | 'launch'; tons: number; water: boolean }
	| { kind: 'fire'; weapon: Weapon }
	| { kind: 'hit'; damage: number }
	| { kind: 'kill' };

export const playback = function (battle: Battle, events: readonly BattleEvent[], previous: readonly Unit[], pendingEvents: readonly BattleEvent[] = []) {
	const first = events[0];
	const source = battle.units.find(u => u.id === first?.source);
	const dest = battle.units.find(u => u.id === first?.target);
	const route = first?.kind === 'move' ? movement(battle, first, previous.find(u => u.id === first.source)) : undefined;
	const volley = volleyTiming(events);
	const from = source && eventPosition({battle, pendingEvents}, source);
	const to = dest && eventPosition({battle, pendingEvents}, dest);
	const cues: { at: number; sound: Cue; weight: number }[] = [];
	if (route && source) {
		const tons = frames[source.frame].tons;
		for (const {at, kind, water} of route.beats) {
			const weight = kind === 'turn' ? 0 : kind === 'land' ? 3.6 : kind === 'step' ? 1.5 : .7;
			cues.push({at, sound: {kind, tons, water}, weight: weight * tons / 75});
		}
	}
	for (const {event, start, impact} of volley.shots) {
		if (!event.weapon) continue;
		const weapon = weapons[event.weapon];
		const weight = weapon.ammo && !weapon.rack ? weapon.damage / 12 : 0;
		cues.push({at: start, sound: {kind: 'fire', weapon: event.weapon}, weight});
		if (event.hit) cues.push({at: impact, sound: {kind: 'hit', damage: event.damage}, weight: Math.min(2.5, event.damage / 7)});
	}
	if (first && !route && !volley.shots.length && first.kind !== 'heat' && first.kind !== 'kill') {
		cues.push({at: volley.impact, sound: {kind: 'hit', damage: first.damage}, weight: first.hit || first.kind === 'fall' ? 2 : 0});
	}
	if (events.some(e => e.kind === 'kill')) {
		cues.push({at: volley.impact + 70, sound: {kind: 'kill'}, weight: 4});
	}
	// Advance through the animation's actual contact times. No sounds are queued
	// ahead on the audio clock, so pausing or changing playback speed stays in sync.
	let last = -1;
	const sample = function (elapsed: number, play: (sound: Cue) => void) {
		let shake = 0;
		for (const {at, sound, weight} of cues) {
			const age = elapsed - at;
			if (age < 0) continue;
			if (at > last) play(sound);
			if (age < 160) shake += weight * Math.sin(age / 13) * (1 - age / 160) ** 2;
		}
		last = elapsed;
		const pose = route?.pose(elapsed);
		const subject = pose ? {x: pose.x, y: pose.y - pose.leap * .48} : from;
		const target = pose ? subject : to;
		return { shake, subject, target };
	};
	const hold = first?.kind === 'move' && first.mode === 'hold' && !first.pushed;
	return { duration: route?.duration ?? volley.duration, shots: volley.shots, impact: volley.impact, hold, sample };
};
