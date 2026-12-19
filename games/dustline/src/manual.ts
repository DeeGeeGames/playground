import { html } from 'lit-html';
import type { Device } from './input';
import { key } from './ui';

export const manual = function (device: Device) {
	const k = function (pad: string, keys: string, touch: string) { return device === 'touch' ? touch : key(device, pad, keys); };
	return [
		['Flying the line', html`Choose a port with ${k('← →','← →','the map')}. Jump anywhere. Switch tabs with ${k('LB RB','Q E','the top bar')}.
			<p>Take one contract at a time. Deliver cargo for easy money, or hunt and salvage for extra pay. Every second bulk load draws the toll patrol. Mail is always safe.</p>
			Complete four contracts, defeat outlaws in three different ports and explore two different sites to challenge the flagship at Last Gate.`],
		['At the helm', html`Use ${k('L Stick','WASD','the helm arrows')} to turn, thrust and reverse. Keep the enemy inside a lit arc until your shot leaves the barrel.
			<p>${k('RT','F','Fire')} starts the windup. Cycle batteries with ${k('LB RB','Q E','the arrows by the gun')}. Guns reload independently. Strip shields with Bluejay, then swing a side toward the target and fire Long Tom.</p>
			${k('Menu','Space','Pause')} freezes time. You can order a shot, raise a brace and shift power while paused.
			<p>Orbit with ${k('R Stick','IJKL or drag','a drag')}. ${device === 'touch' ? '' : html`Reset with ${k('R3','Home','')}.`}</p>`],
		['Power & shields', html`${k('D-pad ← ↑ →','1 2 3','Tap Guns, Shield or Drive')} transfers one pip from the strongest other system. ${k('D-pad ↓','4','Balance')} resets power.
			Guns charge and reload faster and hit harder. Shields regenerate. Drive boosts speed and turning.
			<p>${k('LT','R','Brace')} blocks all damage and boarding pods for a few seconds. Time it for impact. Rotate to expose a fresh shield before a hull hit wounds the crew on that side.</p>
			${k('Y','B','Board')} sends a party when the target has 40% hull or less within 440 m. Capture pays extra.`],
		['Away teams', html`Choose up to three hands. Use ${k('D-pad + A','Arrows + Enter','a tap')} to move up to three squares, collect gold objectives or shoot red enemies within four. Green kits heal. Close shots beat cover.
			<p>${k('X','G','Guard')} halves damage and returns fire. ${k('RB','E','Next hand')} switches hands. Enemies move after your last order.</p>
			Survivors earn XP and improve their specialties. Treat injuries in Crew or jump to let hands heal. A defeated ship gets a tow and loses part of its cash.`],
	] as const;
};
