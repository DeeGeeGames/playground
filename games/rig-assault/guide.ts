import type { Mode } from './types';
import { bindingLabel, mapPanLabel, movementKeys, type Action } from './bindings';
import type { Device } from './menu';

const strong = function(label: string) { return '<strong>' + label + '</strong>'; };
const squads = function(pad: boolean) {
	return pad ? bindingLabel('command', 'left', true) + ' / ' + bindingLabel('command', 'right', true)
		: (['one', 'two', 'three'] as const).map(action => bindingLabel('command', action, false)).join(' / ');
};

export const objectives = {
	Conquest: 'Hold the refinery, relay and depot. Each sector earns one point per second. First to <strong>500</strong> wins.',
	Breakthrough: 'Take <strong>A, B, then C</strong> in order. Start with 3 minutes. Each line secured is permanent, moves reinforcements forward and adds 90 seconds.',
	'Last Battalion': 'No replacements. Destroy all mobile enemies or lead after <strong>5 minutes</strong>. Score 1 per 100 mobile HP and 5 per station. Uncontested stations repair your vehicles.',
};

export const briefing = function(device: Device, mode: Mode): string {
	const pad = device === 'pad', touch = device === 'touch';
	const order = pad ? 'Move LS and press ' + bindingLabel('command', 'pick', true) : 'Press ' + bindingLabel('command', 'order', false);
	return objectives[mode] + '<br><br>Start paused. ' +
		strong(touch ? 'Squad' : squads(pad)) + ' selects a squad. ' +
		strong(touch ? 'Tap' : order) + ' on a sector to secure it. ' +
		strong(touch ? 'Pilot' : bindingLabel('command', 'toggle', pad)) + ' puts you in the lead unit.';
};

export const chapters = function(device: Device): readonly (readonly [string, string])[] {
	const pad = device === 'pad', touch = device === 'touch';
	const command = function(action: Action) { return bindingLabel('command', action, pad); };
	const pilot = function(action: Action) { return bindingLabel('pilot', action, pad); };
	const pan = pad ? `LS cursor · RS pan · ${command('in')} / ${command('out')} zoom` : `${mapPanLabel()} to pan · Wheel zoom`;
	const select = `${command('pick')} selects · Hold ${command('pick')} and move ${pad ? 'LS' : 'the mouse'} for a group · ${command('prev')} / ${command('next')} cycle` +
		(pad ? '' : ` · ${command('add')} adds · ${squads(false)} squads`);
	const handoff = `Map · ${command('toggle')} to pilot · ${command('pause')} pause · ${command('slow')} slow<br>` +
		`Pilot · ${pilot('toggle')} to map · ${pilot('pause')} pause · ${pilot('slow')} slow`;
	const fire = `${pad ? 'RS' : 'Mouse'} aim · ${pilot('primary')} / ${pilot('secondary')} fire · ${pilot('optics')}${pad ? '' : ' / wheel'} zoom · ${pilot('view')} camera`;
	const drive = `${pad ? 'LS' : movementKeys('pilot')} drive · ${pilot('brake')} brake · ${pilot('align')} align · ${pilot('center')} recenter`;
	return [
		['Orders', strong(touch ? 'Drag to pan · Pinch or + / − to zoom' : pan) + '<br><br>' +
			strong(touch ? 'Tap to select · Next cycles · Squad selects group' : select) +
			'. Pick a unit, then ' + strong(touch ? 'tap' : 'press ' + command(pad ? 'pick' : 'order')) +
			' on ground to advance, red to attack or A/B/C to capture. In a crowd, ' + strong(touch ? 'the top sector buttons' : command('secure')) +
			' orders capture. ' + strong(touch ? 'Hold stops · Auto delegates' : `${command('hold')} holds · ${command('auto')} delegates`) + '.'],
		['Handoff', strong(touch ? 'Pilot / Map · Pause · ¼ speed' : handoff) + '<br><br>' +
			'Your orders stay on the visor. Returning to command hands the controls back to the crew. Keep mobile units inside the ring to take a sector. Mobile losses return in waves except in Last Battalion. Turrets are lost for good.'],
		['Conquest', objectives.Conquest],
		['Breakthrough', objectives.Breakthrough + '<br><br>Gold marks the active sector. You can send troops ahead to stage an attack.'],
		['Last Battalion', objectives['Last Battalion'] + '<br><br>Keep damaged vehicles inside a friendly ring to restore 2% of their maximum health each second. Losing all mobile units forces surrender.'],
		['Fire control', strong(touch ? 'Drag right to aim · 1 / 2 fire · Zoom · View' : fire) + '<br><br>' +
			'Tap zoom to cycle low, high and normal. Fire through the gun reticle. Lead moving targets and wait for guided lock. Missiles can’t lock onto infantry. Fast crossing turns can shake them. Lancers can loft missiles over cover using allied spotters. At maximum heat both weapons shut down until heat falls to 40%.'],
		['Rifleman', strong(touch ? 'Fire · Tap Sights to aim · Swap weapons' :
			`${pilot('primary')} fire · Hold ${pilot('secondary')} for sights · ${pilot('center')} swap weapons`) + '<br><br>' +
			'Fire the rifle from the hip or look through its sight. Switch to the launcher and keep a vehicle, rig or turret in the sights until the red diamond closes. Fire to launch. Lowering the sights or swapping weapons breaks the lock.'],
		['Wreckage', 'Shelter behind fallen rigs, tanks and downed gunships. Watch for flying scraps as the hull fails. Wrecks last up to 90 seconds. Heavy fire breaks them apart sooner. Vanguards and Bastions can walk through them at a cost in speed. Scattered debris offers no protection.'],
		['Movement', strong(touch ? 'Left stick drives · Align turns chassis' : drive) + '<br><br>' +
			'Rigs and tanks turn under an independent sight. Align to walk where you aim. Hit their thinner rear armor. Soldiers and gunships strafe. Gunships climb or dive with ' +
			strong(touch ? '↑ / ↓' : pilot('align') + ' / ' + pilot('center')) + '. Turrets only rotate.'],
	];
};
