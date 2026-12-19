import { html } from 'lit-html';
import { frames, rocketSpec, weapons } from './arsenal';
import { names, upgrades } from './career';
import type { Company } from './company';
import { condition, grounded } from './operations';
import { drives } from './systems';
import type { Input, Loadout } from './types';

const modes = {
	split: 'One trigger per arm',
	linked: 'Either trigger fires both ready arms',
	chain: 'Either trigger staggers the arms',
};
const plate = function (title: string, body: string, note = '') {
	return html`<div class="plate"><strong>${title}</strong>${body}${note ? html`<small>${note}</small>` : ''}</div>`;
};
export const bayPlate = function (fit: Loadout, row: number, rackRow: number, scrap: number,
	device: Input['device'], company?: Company) {
	const stats = frames[fit.frame];
	if (row === 0) {
		const state = company ? (grounded(company) ? 'Grounded · Visit Maintenance' : Math.ceil(condition(company).core * 100) + '% core ready') : '';
		return plate(names[fit.frame] + '   ·   ' + fit.frame,
			Math.round(stats.hp * (1 + .12 * fit.armor)) + ' HP   /   ' + Math.round(stats.speed * 3.6) + ' km/h   /   ±' +
			Math.round(drives[fit.frame].twist * 180 / Math.PI) + '° twist', state);
	}
	if (row === rackRow + 1) {
		return plate(modes[fit.fireMode ?? 'split'], 'Change in combat with ' +
			(device === 'touch' ? 'Mode' : device === 'pad' ? 'D-pad right' : 'G'));
	}
	const gun = fit.guns[row - 1];
	if (gun || row === rackRow) {
		const rockets = fit.rack === 'rockets';
		const data = gun ? weapons[gun] : rockets ? rocketSpec : weapons.missiles;
		const hint = gun ? (company ? 'Single copies swap arms. Buy or salvage at the Exchange.' : '') :
			rockets ? 'Six unguided rockets · Aim with torso brackets' : 'Three guided missiles · Hold for lock from 40 m';
		const ammo = Number.isFinite(data.ammo) ? data.ammo : '∞';
		return plate((gun ?? (rockets ? 'Rockets' : 'Seekers')) + '   ·   ' + data.cooldown + ' s cycle',
			Math.round(data.damage * (10 + fit.power)) / 10 + ' DMG   /   ' + data.range + ' m   /   ' + data.heat + ' heat   /   ' + ammo + ' ammo', hint);
	}
	const key = upgrades[row - 3];
	if (key && row < rackRow) {
		const cost = 4 + 2 * fit[key];
		const title = fit[key] === 3 ? 'Fully upgraded' : scrap < cost ? 'Need ' + (cost - scrap) + ' more scrap' : 'Upgrade ' + key;
		return plate(title, { armor: '+12% core per level', power: '+10% damage per level', cooling: '+14% cooling per level' }[key]);
	}
	return plate(names[fit.frame], company ? 'Repair at Maintenance · Ammo included' : 'Repairs and ammunition included');
};
