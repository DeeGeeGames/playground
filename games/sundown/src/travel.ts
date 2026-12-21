import { point, tell, type World } from './model';
import { locked, sectorOf, type Sector } from './sectors';
import { belt, log, reveal } from './story';

// Only local ships participate in fixed updates. The other fleets retain damage,
// cargo routes and outstanding bounties, even across a save and reload.
export const selectSector = function (w: World, sector: Sector) {
	const fleet = [...w.ships, ...w.parked];
	w.ships = fleet.filter(s => sectorOf(s.id) === sector);
	w.parked = fleet.filter(s => sectorOf(s.id) !== sector);
	w.story.sector = sector;
	w.localSites = w.sites.filter(s => sectorOf(s.id) === sector);
	w.rocks = belt(w.story.seed, w.localSites, sector);
	for (const site of w.localSites) if (site.kind === 'port') reveal(w, site.id);
};

export const jump = function (w: World, sector: Sector) {
	if (sector === w.story.sector) return 'Already in ' + sector;
	const reason = locked(w, sector);
	if (reason) return reason;
	if (w.invasion || w.quiet < 5 || w.shots.length || w.player.charge || w.player.salvo)
		return 'Break contact and wait five quiet seconds to jump';
	selectSector(w, sector);
	const p = w.player;
	const origin = { x: 0, y: 0, z: 0 };
	Object.assign(p, origin, {
		yaw: 0, pitch: 0, roll: 0, speed: 0, turn: 0, lift: 0, drift: point(origin), target: -1,
	});
	w.captain.port = w.localSites.find(s => s.kind === 'port')?.id ?? 0;
	w.nav = w.captain.port;
	w.boost = w.pilot = w.pinned = false;
	w.order.time = w.throttle = w.spool = w.shake = w.pulse = 0;
	w.bursts = [];
	const text = sector + ' · ' + (sector === 'Rim' ? 'Back on the freight line' :
		sector === 'Frostline' ? 'Dive below −120 m for triple cooling' : 'Climb above +120 m for triple shield recharge');
	tell(w, sector + ' · Passage open', 3);
	log(w, text);
	return '';
};
