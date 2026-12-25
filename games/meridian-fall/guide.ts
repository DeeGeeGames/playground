import { html } from 'lit-html';

export const roles = {
	corvette: 'Fast turns and strong beams. Keep moving to protect the light hull.',
	frigate: 'Agile escort with a balanced mix of weapons.',
	destroyer: 'Heavy torpedoes have a four-second base reload. Keep the bow on target.',
	cruiser: 'Balanced firepower and armor for sustained combat.',
	dreadnought: 'Heavy guns and deep shields. Start turns early.',
};

export const skills = {
	union: 'Breakwater restores 60% to every shield facing and halves shield damage for 4 seconds.',
	crown: 'Redline doubles weapons cycling for 6 seconds. Strike as soon as a shield drops.',
	choir: 'Veil breaks incoming locks for 4 seconds. Keep firing while the enemy loses you.',
};
export const lessons = [
	{
		title: 'First engagement',
		text: html`<p>Your helm starts in pursuit. It follows the marked target and holds firing range. <strong>You control the guns.</strong></p>
			<p>Burn through the facing blue arc with beams. When it reads <strong>Open</strong>, torpedoes can tear into the hull. At long range, fire early so your beams strip the shield before impact.</p>
			<p>Beams reach 95 km across the bow and sides. Torpedoes reach 145 km within 48° of the bow. Turn to bring a target back into your firing arc.</p>`,
	},
	{
		title: 'Helm & weapons',
		rows: [
			['Turn / pitch', 'Left stick', 'Arrows', 'Stick'],
			['Throttle', 'D-pad ↑ ↓', 'W / S', '+ / −'],
			['Boost', 'Hold B', 'Shift', 'Boost'],
			['Auto helm', 'LS click', 'T', 'Auto'],
			['Fire beams', 'RT', 'Space / LMB', 'Beam'],
			['Torpedoes', 'LT', 'E / RMB', 'Torp'],
			['Special', 'X', 'X', 'Ability'],
			['Next target', 'A', 'Tab', 'Target'],
			['Aim at system', 'LB', 'Q', 'Aim'],
		],
	},
	{
		title: 'Bridge commands',
		rows: [
			['Transfer ship', 'Y', 'F', 'Orders'],
			['Wing order', 'RB', 'R', 'Wing button'],
			['Power', 'D-pad ←', 'Z', 'Orders'],
			['Repairs', 'D-pad →', 'C', 'Orders'],
			['Orbit view', 'Right stick', 'Drag', 'Drag'],
			['Cycle view', 'RS click', 'V', 'Orders'],
			['Orders panel', 'View', 'M', 'Orders'],
			['Pause', 'Menu', 'Esc', 'Ⅱ'],
		],
	},
	{
		title: 'Capital ships',
		text: html`<p>A cruiser needs about nine seconds to turn around. A dreadnought takes fourteen. Start turning early and cut thrust before you reach the line. Boost spends the reserve shown beside your throttle.</p>
			<p>Chase view follows the bow. Track keeps the enemy in view while you turn. Tactical pulls back and draws your firing arcs in the plane of the ship.</p>
			<p>The blue arc marks beam reach. The gold wedge marks torpedo reach. Check the weapon lights for targets above or below your plane.</p>`,
	},
	{
		title: 'Fleet tactics',
		text: html`<p>Steer or change throttle to take the helm. Throttle holds its setting. Turn a fresh shield toward enemy fire. Each facing starts to recharge after six seconds without a hit.</p>
		<p><strong>Focus fire</strong> synchronizes your squadron on the marked ship and subsystem. <strong>Form up</strong> keeps your wing close. <strong>Hold</strong> stops their advance. <strong>Hunt</strong> gives them free rein.</p>
		<p>Transfer command to any surviving squadron ship. Orders freezes combat. If a fast ship escapes your torpedo arc, route power to engines to turn faster. Track view keeps it in sight.</p>`,
	},
	{
		title: 'Incoming fire',
		text: html`<p>A double chirp means torpedoes are inbound. The red warning shows the <strong>nearest impact time</strong> and the side under threat. Watch the red arrow on your shield dial as you turn.</p>
			<p>Turn a fresh blue arc into the salvo, route power to shields, or use Breakwater or Veil. A fresh arc takes less hull damage, but turning can take your tubes off target.</p>
			<p>Open Orders to freeze time. On the plot, red lines show who the enemy is tracking. The gold diamond is your objective.</p>`,
	},
	{
		title: 'Guard duty',
		text: html`<p>On defense missions, change <strong>Focus fire</strong> to <strong>Guard</strong> to send your wing ahead of the transport or between a station and its attackers.</p>
			<p>Enemies tracking the objective switch to closer ships. Choir guards stay visible to draw fire. Protect your wing by disabling enemy weapons.</p>
			<p>On convoy duty, try sending guards as the ambush arrives. Too early and they face both waves. Too late and torpedoes already in flight keep their locks.</p>`,
	},
	{
		title: 'Damage control',
		text: html`<p>Target engines to halt thrust, shields to drop every arc, or weapons to silence the guns. A system goes offline below 20%. Switch back to hull to finish the job faster.</p>
		<p>Reroute power for extra speed, faster firing, or stronger shields at the expense of the other two. Concentrate repairs before a system fails, then return to balanced.</p>
		<p>Each ship has a special ability on a 30-second cycle. Check the fleet archive for details.</p>`,
	},
];

export const guide = function (page: number) {
	const lesson = lessons[page];
	if (!lesson) return;
	if (!lesson.rows) return lesson.text;
	return html`<table><thead><tr><th>Action</th><th>Pad</th><th>Keys</th><th>Touch</th></tr></thead>
	<tbody>${lesson.rows.map(row => html`<tr>${row.map(s => html`<td>${s}</td>`)}</tr>`)}</tbody></table>`;
};
