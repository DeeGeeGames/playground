import { html } from 'lit-html';
import { dossier, factions, flags, world, type Flag } from './career-data';
import { note, owner, type Career, type Channel } from './career-sim';
import type { Actions } from './career-ui';
import { frames } from './model';
import { pilotArt } from './portraits';

interface Decision {
	label: string;
	effect: string;
	apply(next: Career): void;
	cost?: number;
}

const funds = function (label: string, amount: number): Decision {
	return { label, effect: `+${amount} CR`, apply(next) { next.funds += amount; } };
};

const favor = function (c: Career, label: string, flag: Flag): Decision {
	const points = Math.min(2, 6 - c.rep[flag]);
	if (!points) return funds(`${label} · Ally bonus`, 32);
	return {
		label, effect: `${factions[flag].short} standing +${points}`,
		apply(next) { next.rep[flag] += points; },
	};
};

const lesson = function (label: string, cost = 0): Decision {
	return {
		label, cost, effect: `${cost ? `−${cost} CR · ` : ''}Every pilot +1 XP`,
		apply(next) {
			next.funds -= cost;
			for (const p of next.pilots) p.xp++;
		},
	};
};

const patch = function (c: Career, label: string): Decision {
	const unit = c.fleet.reduce((worst, m) => m.condition < worst.condition ? m : worst);
	const gain = Math.min(40, 100 - unit.condition);
	if (!gain) return lesson(`${label} · Practice a refit`);
	return {
		label, effect: `${frames[unit.frame].name} ${unit.condition}% → ${unit.condition + gain}%`,
		apply(next) {
			const m = next.fleet.find(entry => entry.id === unit.id);
			if (m) m.condition += gain;
		},
	};
};

const encounter = function (c: Career, channel: Channel) {
	const port = world(c.location).name;
	const flag = owner(c);
	const local = factions[flag].short;
	const opponent = flags.filter(f => f !== flag)[c.location % 2] ?? 'kiln';
	const other = factions[opponent].short;
	const index = c.stories[channel] % 3;
	if (channel === 'transit') {
		if (index === 0) return {
			title: 'Dead freight',
			body: `Three cargo pods are tumbling in the wake of a wreck outside ${port}. The ${local} tender wants the machine parts back. We have a clean salvage claim.`,
			choices: [favor(c, 'Return the pods', flag), funds('Sell the cargo', 34)],
		};
		if (index === 1) return {
			title: 'The blind lane',
			body: `A convoy of families is running dark past the ${local} checkpoint. Their tug has space on its repair deck if we cover the crossing. The patrol wants coordinates.`,
			choices: [patch(c, 'Shield the convoy'), favor(c, 'Report the crossing', flag)],
		};
		return {
			title: 'Open channel',
			body: `A mechanic just handed us the key to an old ${port} relay. Both ${local} and ${other} want exclusive use of it. We have time for one transmission.`,
			choices: [favor(c, `Call ${local}`, flag), favor(c, `Call ${other}`, opponent)],
		};
	}
	if (channel === 'action') {
		if (index === 0) return {
			title: 'Last signal',
			body: `We pulled a stranded scout out of the combat zone. The pilot can walk our crew through the enemy maneuvers or go straight to ${local} intelligence for a reward.`,
			choices: [lesson('Debrief the scout'), funds('Arrange a transfer', 25)],
		};
		if (index === 1) return {
			title: 'Under the ash',
			body: `A recovery team found a stack of intact armor plates before the cordon closed. The ${port} militia can use them on the city gate. Our crew has a few ideas, too.`,
			choices: [patch(c, 'Bring the plates aboard'), favor(c, 'Reinforce the gate', flag)],
		};
		return {
			title: 'Fire mission',
			body: `The guns below ${port} need ranging data. Our suit recorders could put ${local} artillery back online. A neutral survey team offers cash for a terrain scan stripped of military contacts.`,
			choices: [favor(c, 'Send the raw telemetry', flag), funds('Sell a civilian survey', 39)],
		};
	}
	if (index === 0) return {
		title: 'Night shift',
		body: 'The yard has a spare simulator pod for one night. We can book it for the entire crew or take a paid shift moving heavy frames into dry dock.',
		choices: [lesson('Rent the pod', 12), funds('Work the dock', 22)],
	};
	if (index === 1) return {
		title: 'Pressure drop',
		body: `A seal burst in our cargo lift. The crew already has a replacement fitted. The ${local} inspector offers a bounty for the defective part, but our engineers want to study the failure.`,
		choices: [funds('Hand over the seal', 28), lesson('Run a failure drill')],
	};
	return {
		title: 'Mutual aid',
		body: `The ${port} union crew is short of hands. They’ll put us first in line at the machine shop in exchange for a shift. The ${local} dockmaster wants our people on the gates instead.`,
		choices: [patch(c, 'Join the line'), favor(c, 'Guard the docks', flag)],
	};
};

export const dispatch = function (c: Career, channel: Channel, ui: Actions) {
	const scene = encounter(c, channel);
	const speaker = c.pilots[(c.sorties + c.day) % c.pilots.length]?.id ?? 0;
	return html`<section class="am-slab am-result am-event">
		<div class="am-showcase am-profile">
			<img src=${pilotArt(speaker)}>
			<div><span class="eyebrow">${dossier(speaker).name} · Crew channel</span><h2>${scene.title}</h2></div>
		</div>
		<p>${scene.body}</p>
		${scene.choices.map(choice => html`<button class="am-row" ?disabled=${!!choice.cost && choice.cost > c.funds}
			?data-default=${!choice.cost} @click=${ui.change(next => {
				choice.apply(next);
				next.dispatch = null;
				next.stories[channel]++;
				next.nextDispatch = next.day + 18;
				note(next, `${scene.title} · ${choice.label} · ${choice.effect}.`);
			}, `${choice.label} · ${choice.effect}`)}>
			<span>${choice.label}<small>${choice.effect}</small></span>
		</button>`)}
	</section>`;
};
