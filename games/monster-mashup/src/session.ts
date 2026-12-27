import { challenges, chapters, dayNumber, order, storyRival, type load, type Mode, type Profile, type Run } from './career';
import { createFight, type Fight } from './fight';
import { rules } from './roster';
import { rival } from './rival';

export const session = function(profile: Profile, mode: Mode = 'story', storage?: ReturnType<typeof load>) {
	return {
		profile, mode, rule: 0, hero: profile.hero, enemy: (profile.hero + 1) % 10, skin: 0, otherSkin: 0,
		stage: 0, level: profile.level, partner: true, index: 0, picks: new Array<number>(),
		seed: 0, day: 0, time: 0, health: 1, storage, saved: storage?.readable ?? false, lesson: 0, dummy: 0, bonus: false,
		reward: '', complete: false, hints: profile.hints,
	};
};
export type Session = ReturnType<typeof session>;

export const persist = function(s: Session) {
	s.saved = s.storage?.slot.write(JSON.stringify(s.profile)) ?? false;
};
export const checkpoint = function(s: Session, choosing: boolean) {
	s.profile.run = {
		hero: s.hero, skin: s.skin, level: s.level, picks: [...s.picks], index: s.index, seed: s.seed, choosing,
	};
	persist(s);
};
export const resume = function(s: Session, run: Run) {
	s.mode = 'story';
	s.health = 1;
	s.hero = run.hero;
	s.skin = run.skin;
	s.index = run.index;
	s.picks = [...run.picks];
	s.seed = run.seed;
	s.level = run.level;
	opponent(s);
};

export const opponent = function(s: Session) {
	if (s.mode === 'story') {
		s.enemy = storyRival(s.hero, s.index);
		s.stage = chapters[s.index]?.[1] ?? 0;
	} else if (s.mode === 'endless' || s.mode === 'daily') {
		s.enemy = order(s.seed + Math.floor(s.index / 10) * 103, 10)[s.index % 10] ?? 0;
		s.stage = order(s.seed * 7, 5)[s.index % 5] ?? 0;
	} else if (s.mode === 'training') {
		s.enemy = s.hero === 5 ? 1 : 5;
		s.stage = 0;
	}
	if (s.mode !== 'local' && s.mode !== 'versus') s.otherSkin = 0;
};
export const startRun = function(s: Session) {
	s.picks = [];
	s.index = 0;
	s.time = 0;
	s.day = dayNumber();
	s.health = 1;
	s.seed = s.mode === 'daily' ? s.day * 1171 : Math.floor(Math.random() * 0xffffffff);
	if (s.mode === 'daily') s.level = 1;
	s.profile.hero = s.hero;
	if (s.mode !== 'daily' && s.mode !== 'local' && s.mode !== 'training') s.profile.level = s.level;
	if (s.mode === 'story') checkpoint(s, false);
	else persist(s);
	opponent(s);
};
export const rivalSkin = function(s: Session) {
	return s.hero === s.enemy && s.skin === s.otherSkin ? (s.skin + 1) % 3 : s.otherSkin;
};
export const regulation = function(s: Session) {
	if (s.mode === 'daily') {
		const list = order(s.seed * 17, rules.length - 1);
		return rules[1 + (list[s.index] ?? 0)] ?? rules[1];
	}
	if (s.mode === 'local' || s.mode === 'versus') return rules[s.rule] ?? rules[0];
	return rules[0];
};
export const bout = function(s: Session) {
	const skill = s.level + (s.mode === 'story' ? .12 * s.index - .35 : s.mode === 'endless' ? .14 * s.index : 0);
	const boss = s.mode === 'story' && s.index === 8;
	const boost = s.mode === 'local' || s.mode === 'training' ? 1
		: (s.level === 0 ? .8 : 1) * (boss ? 1.32 : 1) * (s.mode === 'endless' ? Math.min(1.5, 1 + s.index * .03) : 1);
	const otherSkin = rivalSkin(s);
	const fight = createFight({ id: s.hero, skin: s.skin, genes: s.picks, health: s.health },
		{ id: s.enemy, skin: otherSkin, boost }, s.mode === 'training', regulation(s).name);
	const brain = rival(1, skill, s.seed + s.index * 71);
	return { fight, brain, boss };
};

export const finish = function(s: Session, fight: Fight) {
	const p = s.profile;
	const a = fight.pair[0];
	const won = fight.winner === 0;
	s.bonus = false;
	s.reward = '';
	s.complete = false;
	if (s.mode === 'local' || s.mode === 'training') return;
	p.combo = Math.max(p.combo, a.stats.maxCombo);
	p.parries += a.stats.parries;
	p.ultimates += a.stats.supers;
	if (won) {
		const wins = (p.wins[s.hero] ?? 0) + 1;
		p.wins[s.hero] = wins;
		if (wins === 3 && !p.clears[s.hero]) s.reward = 'Aftershock color unlocked';
		if (s.mode === 'story') {
			s.bonus = challenges[s.index]?.[1](fight) ?? false;
			if (s.bonus && !p.stars[s.index]) {
				p.stars[s.index] = 1;
				const rule = rules.find(r => r.stars === p.stars.filter(Boolean).length);
				if (rule) s.reward += (s.reward ? ' · ' : '') + rule.name + ' rule unlocked';
			}
			s.complete = s.index === chapters.length - 1;
			if (s.complete) {
				if (!p.clears[s.hero]) s.reward += (s.reward ? ' · ' : '') + 'Gilded color unlocked';
				p.clears[s.hero] = Math.max(p.clears[s.hero] ?? 0, s.level + 1);
				p.run = null;
			} else checkpoint(s, true);
		}
		if (s.mode === 'endless') {
			s.health = Math.min(1, a.hp / a.max + .25);
			if (s.index + 1 > (p.best[s.level] ?? 0)) {
				p.best[s.level] = s.index + 1;
				s.reward ||= 'New survival record';
			}
		}
		if (s.mode === 'daily') {
			s.time += fight.frame;
			s.complete = s.index === 2;
			if (s.complete && (p.day !== s.day || s.time < p.time)) {
				p.time = s.time;
				p.day = s.day;
				s.reward ||= 'Personal best today';
			}
		}
	}
	persist(s);
};
