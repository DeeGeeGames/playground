import { html } from 'lit-html';
import { crew, type Contract, type Planet } from './campaign';
import { chassis, names, type Profile } from './career';
import { createOrbit } from './orbit';
import { line, person, type Display, type Page, type Row } from './console';
import {
	companyName,
	execute,
	flags,
	forecast,
	found,
	framePrice,
	offers,
	ports,
	premium,
	pricing,
	quote,
	rank,
	specialists,
	staff,
	staffed,
	stationPrice,
	stations,
	trades,
	worlds,
	type Company,
	type Order,
	type Posting,
	type Specialist,
	type Work,
} from './company';
import { posting } from './contracts';
import { frames } from './arsenal';
import type { Livery } from './types';

export type CompanyPage =
	'register' | 'bridge' | 'routes' | 'crew' | 'board' | 'shipyard' | 'stations' | 'purchase' | 'jump' | 'registry' | 'retire' | 'lantern';
const kind = { charter: 'Local charter', rescue: 'Rescue', strike: 'Heavy strike', mayday: 'Mayday', finale: 'Final crossing' };
const risk = { charter: 'Standard', rescue: 'Low', strike: 'High', mayday: 'Extreme', finale: 'Extreme' };
export const cr = function (amount: number) {
	return amount.toLocaleString('en-US') + ' CR';
};
const siteName = function (c: Company, planet: Planet) {
	const value = c.branches[planet];
	if (c.rescues[planet]) return value + '   /   Colors earned';
	return value === 'locked' ? 'Charter open' : value === 'permit' ? 'Ready to build' : value + ' station';
};
const nextTask = function (c: Company) {
	if (c.complete)
		return rank(c) === 'Fleet master'
			? 'All five fleets fly your colors. Return to any station for escalating Mayday contracts.'
			: 'Answer a Mayday at every station to collect fleet colors and earn Fleet master rank.';
	if (stations(c) === 5)
		return c.planet === 'brine' ? 'Take the final crossing on the contract board.' : 'Return to Brine for the final crossing.';
	if (c.branches[c.planet] === 'locked') return 'Complete the local charter to earn a station permit here.';
	if (!staffed(c, c.planet)) return 'Permit granted. Build a station for ' + cr(stationPrice) + ' to open this link.';
	return 'Plot a jump to another world. Link all five stations to open the Lantern Line.';
};
const benefits = function (id: Specialist, count: number | null) {
	const experienced = count !== null && count >= 3;
	const active = {
		moss: experienced ? 'All jumps are free' : 'Half-price jumps',
		pip: experienced ? '+2 scrap per win' : '+1 scrap per win',
		ren: experienced ? '370 HP wing · 35 damage' : '285 HP wing · 28 damage',
	};
	return active[id];
};
const lights = function (c: Company, current: Planet) {
	return html`<div class="lights">${worlds.map((p) => html`<b class=${(staffed(c, p) ? 'built ' : '') + (p === current ? 'here' : '')}>${ports[p].name}</b>`)}</div>`;
};
export const jobLine = function (offer: Posting) {
	return html`${line('Contract', cr(offer.credits) + '  /  ' + offer.scrap + ' scrap')}${line(offer.bonus, '+' + cr(premium))}`;
};
const balance = function (c: Company) {
	return html`<div class="funds"><span>${cr(c.credits)}</span><span>${c.scrap} scrap</span><span>${stations(c)} / 5 links</span></div>`;
};
interface Bridge {
	profile: Profile;
	persist(): void;
	go(page: Page): void;
	brief(site: Contract, offer: Posting): void;
	refresh(): void;
	feedback(cue: 'jump' | 'confirm' | 'objective' | 'back'): void;
}
interface Pending {
	order: Order;
	title: string;
	body: string;
	previous: CompanyPage;
}
export const createCompanyConsole = function (canvas: HTMLCanvasElement, ui: Bridge) {
	const orbit = createOrbit(canvas);
	let draft = found();
	let pending: Pending | undefined;
	let elapsed = 0;
	let flight: Planet = 'brine';
	const home = function () {
		ui.go('title');
	};
	const bridge = function () {
		ui.go('bridge');
	};
	const back = { name: 'Bridge', run: bridge };
	const link = function (name: string, page: Page, value = ''): Row {
		return {
			name,
			value,
			run() {
				ui.go(page);
			},
		};
	};
	const current = function () {
		return ui.profile.company ?? draft;
	};
	// Only remember menus with stable rows. A completed contract or jump can change the board.
	const selections = new Map<Page, number>();
	const focus = function (from: Page, to: Page, index: number): number {
		if (to === 'title' || to === 'register' || to === 'jump' || to === 'report') {
			selections.clear();
			return 0;
		}
		if (from === 'bridge' || to === 'purchase' || (from === 'board' && to === 'brief') || (from === 'shipyard' && to === 'bay')) {
			selections.set(from, index);
		}
		const saved = selections.get(to);
		selections.delete(to);
		return saved ?? (to === 'routes' ? worlds.indexOf(current().planet) : 0);
	};
	const start = function () {
		draft = found();
		ui.go(ui.profile.company ? 'bridge' : 'register');
	};
	const review = function (order: Order, title: string, body: string, previous: CompanyPage) {
		pending = { order, title, body, previous };
		ui.go('purchase');
	};
	const draw = function (page: Page, cursor: number, now: number, dt: number) {
		if (canvas.hidden) return;
		const here = current().planet;
		let place = page === 'routes' ? (worlds[cursor] ?? here) : here;
		if (page === 'purchase' && pending?.order.kind === 'jump') place = pending.order.to;
		if (page === 'register') place = 'brine';
		if (page === 'jump') {
			elapsed += dt;
			if (elapsed >= 1.85) {
				ui.feedback('objective');
				bridge();
				return;
			}
		}
		const progress = page === 'jump' ? elapsed / 1.85 : 0;
		if (page === 'jump' && progress < 0.25) place = flight;
		const station = page === 'register' ? 'locked' : current().branches[place];
		orbit.draw(place, now, progress, station === 'freight' || station === 'salvage' ? station : undefined);
	};
	const display = function (page: CompanyPage, selection: number): Display {
		const c = current();
		const here = c.planet;
		const port = ports[here];
		const income = forecast(c);
		const tag = port.name + '   /   ' + rank(c);
		const ribbon = balance(c);
		const footer = companyName(c);
		const dock = { tag, ribbon, footer, back: bridge };
		const office = function (job: Work) {
			const work = posting(c, job);
			ui.brief(work.site, work.offer);
		};
		switch (page) {
			case 'register': {
				const dial = function (name: string, value: string, list: string[], change: (v: string) => void): Row {
					return {
						name,
						value,
						dial: true,
						run(dir) {
							change(list[(list.indexOf(value) + dir + list.length) % list.length] ?? value);
							ui.refresh();
						},
					};
				};
				const cancel = ui.profile.company ? bridge : home;
				return {
					tag: 'Independent charter',
					title: 'Found company',
					footer: 'The Lantern Line',
					back: cancel,
					rows: [
						dial('Name', draft.flag, flags, (v) => {
							draft.flag = v;
						}),
						dial('Trade', draft.trade, trades, (v) => {
							draft.trade = v;
						}),
						{
							name: 'First rig',
							value: names[draft.fit.frame],
							dial: true,
							run() {
								draft = found(draft.flag, draft.trade, draft.fit.frame === 'medium' ? 'light' : 'medium');
								ui.refresh();
							},
						},
						{
							name: 'Register',
							value: cr(draft.credits),
							run() {
								ui.profile.company = draft;
								ui.persist();
								ui.feedback('objective');
								bridge();
							},
						},
						{ name: 'Cancel', run: cancel },
					],
					detail: html`<h3>${companyName(draft)}</h3>
						<p>Five worlds share one rescue channel. Build a station on each to bring lost ships home. This career has its own save.</p>
						${line(names[draft.fit.frame], frames[draft.fit.frame].hp + ' HP   /   ' + Math.round(frames[draft.fit.frame].speed * 3.6) + ' km/h')}`,
				};
			}
			case 'bridge': {
				const head = [
					['Contract board', nextTask(c)],
					['Star chart', 'Preview local conditions and travel costs. Jump back to your stations for free.'],
					['Crew office', 'Hire a wing pilot, rigger or navigator. Each earns a promotion after three wins on your crew.'],
					['Fleet yard', 'Commission rigs, set fleet colors or buy an emergency repair kit. Your upgrades carry over.'],
					['Rig bay', 'Spend scrap to improve armor, power and cooling. Arm both hardpoints before you drop.'],
					['Stations', nextTask(c)],
					['Company log', 'Review your record, crew and station income.'],
					['Main menu', 'Your company is saved after each change.'],
				][selection];
				return {
					...dock,
					title: companyName(c),
					back: home,
					footer: 'The Lantern Line',
					rows: [
						link('Contracts', 'board', String(offers(c).length)),
						link('Star chart', 'routes', port.name),
						link('Crew', 'crew', specialists.filter((id) => c.crew[id] !== null).length + ' / 3'),
						link('Fleet yard', 'shipyard', c.fleet.length + ' / 3'),
						link('Rig bay', 'bay', names[c.fit.frame]),
						link('Stations', 'stations', staffed(c, here) ? 'Online' : c.branches[here] === 'permit' ? 'Build' : 'Locked'),
						link('Company log', 'registry'),
						link('Main menu', 'title'),
					],
					detail: html`<h3>${head?.[0]}</h3><p>${head?.[1]}</p>${lights(c, here)}`,
				};
			}
			case 'routes': {
				const dest = worlds[selection] ?? here;
				const preview = ports[dest];
				return {
					...dock,
					title: 'Star chart',
					rows: [
						...worlds.map((p) => ({
							name: ports[p].name,
							value: p === here ? 'In orbit' : pricing(c, p) ? cr(pricing(c, p)) : 'Free',
							run() {
								if (p === here) ui.go('board');
								else
									review(
										{ kind: 'jump', to: p },
										'Jump to ' + ports[p].name,
										'Leave ' + port.name + ' for ' + ports[p].port + '. ' + ports[p].effect + ' on the surface.',
										'routes'
									);
							},
						})),
						back,
					],
					detail: html`<h3>${preview.name}   /   ${siteName(c, dest)}</h3><p>${preview.history}</p>
						${line(preview.season, preview.effect)}`,
				};
			}
			case 'board': {
				const board = offers(c);
				const selected = board[selection];
				const { site, offer } = posting(c, selected ?? 'rescue');
				return {
					...dock,
					title: 'Contracts',
					rows: [
						...board.map((job) => ({
							name: job === 'mayday' ? 'Mayday ' + Math.min(3, c.rescues[here] + 1) : kind[job],
							value: cr(posting(c, job).offer.credits),
							run() {
								office(job);
							},
						})),
						back,
					],
					detail: selected
						? html`<h3>${site.title}   /   ${risk[selected]}</h3>
						${line(port.employer, offer.scrap + ' scrap')}${line(offer.bonus, '+' + cr(premium))}
						<p>${selected === 'charter' ? 'Earn a station permit here.' : selected === 'finale' ? 'Open the Lantern Line.' : selected === 'mayday' ? (c.rescues[here] ? 'Fleet colors earned. Reinforcements inbound.' : 'Earn ' + port.name + ' fleet colors.') : site.stages.map((s) => s.kind).join('  ·  ')}</p>`
						: html`<h3>${port.port}</h3><p>Contracts cost nothing to launch. Your crew repairs and reloads after every drop.</p>`,
				};
			}
			case 'crew': {
				const id = specialists[selection] ?? 'ren';
				const mate = staff[id];
				const jobs = c.crew[id];
				return {
					...dock,
					title: 'Crew office',
					rows: [
						...specialists.map((member) => {
							const spec = staff[member];
							return {
								name: crew[spec.id] ?? spec.role,
								value: c.crew[member] === null ? cr(spec.price) : 'On board',
								run() {
									if (c.crew[member] !== null) {
										ui.refresh();
										return;
									}
									review(
										{ kind: 'recruit', id: member },
										'Hire ' + crew[spec.id],
										spec.role + '   /   ' + benefits(member, 0) + '. One signing fee covers every voyage.',
										'crew'
									);
								},
							};
						}),
						back,
					],
					detail: html`${person(mate.id, mate.line)}${line(mate.role, benefits(id, jobs))}
						${(jobs ?? 0) < 3 ? line('Veteran   ' + (jobs ?? 0) + '/3', benefits(id, 3)) : line('Veteran', jobs + ' wins')}`,
				};
			}
			case 'shipyard': {
				const selected = chassis[selection] ?? c.fit.frame;
				const frame = frames[selected];
				const paints: Livery[] = ['standard', ...worlds.filter((p) => c.rescues[p] > 0)];
				const paint = c.fit.livery ?? 'standard';
				const paintName = paint === 'standard' ? 'Standard' : ports[paint].name;
				const kitInfo =
					'At 35% core or below, a single charge restores 25% of maximum core. Unused kits carry over. A fatal hit bypasses the kit.';
				return {
					...dock,
					title: 'Fleet yard',
					rows: [
						...chassis.map((f) => ({
							name: names[f],
							value: f === c.fit.frame ? 'Active' : c.fleet.includes(f) ? 'Owned' : cr(framePrice[f]),
							run() {
								if (c.fleet.includes(f)) {
									c.fit.frame = f;
									ui.persist();
									ui.refresh();
								} else
									review(
										{ kind: 'commission', frame: f },
										'Buy ' + names[f],
										Math.round(frames[f].hp * (1 + c.fit.armor * 0.12)) +
											' HP   /   ' +
											Math.round(frames[f].speed * 3.6) +
											' km/h. Make this ' +
											f +
											' rig active. Your weapons and upgrades carry over.',
										'shipyard'
									);
							},
						})),
						{
							name: 'Fleet colors',
							value: paints.length > 1 ? paintName : 'Locked',
							dial: paints.length > 1,
							run(dir) {
								if (paints.length > 1) {
									c.fit.livery = paints[(paints.indexOf(paint) + dir + paints.length) % paints.length] ?? 'standard';
									ui.persist();
								}
								ui.refresh();
							},
						},
						{
							name: 'Emergency kit',
							value: c.kit ? 'Ready' : cr(quote(c, { kind: 'kit' }) ?? 0),
							run() {
								if (c.kit) ui.refresh();
								else review({ kind: 'kit' }, 'Emergency kit', kitInfo, 'shipyard');
							},
						},
						link('Rig bay', 'bay'),
						back,
					],
					detail:
						selection === chassis.length
							? html`<h3>${paintName}   /   ${paints.length - 1} of 5</h3>
						<p>Win a Mayday contract at each station to earn its colors for your rigs and wing pilot.</p>`
							: selection === chassis.length + 1
								? html`<h3>Emergency kit</h3><p>${kitInfo}</p>`
								: html`<h3>${names[selected]}   /   ${selected}</h3>
						${line('Core', Math.round(frame.hp * (1 + c.fit.armor * 0.12)) + ' HP')}${line('Speed', Math.round(frame.speed * 3.6) + ' km/h')}
						${line('Turn rate', Math.round((frame.turn * 180) / Math.PI) + '°/s')}
						${line('Cooling', (frame.cool * (1 + c.fit.cooling * 0.14)).toFixed(1) + ' / s')}`,
				};
			}
			case 'stations': {
				const current = c.branches[here];
				const cost = current === 'permit' ? stationPrice : 600;
				const stationRows: Row[] =
					current === 'locked'
						? [link('View contracts', 'board')]
						: (['freight', 'salvage'] as const).map((station) => ({
								name: station + ' station',
								value: current === station ? 'Online' : cr(cost),
								run() {
									if (current === station) {
										ui.refresh();
										return;
									}
									review(
										{ kind: 'branch', station },
										current === 'permit' ? 'Build station' : 'Convert station',
										port.name +
											'   /   ' +
											station +
											'. Earn ' +
											(station === 'freight' ? '250 CR' : '1 scrap') +
											' on every future win. Return jumps are free.',
										'stations'
									);
								},
							}));
				return {
					...dock,
					title: 'Stations',
					rows: [...stationRows, link('Star chart', 'routes'), back],
					detail: html`<h3>${port.name}   /   ${siteName(c, here)}</h3><p>${current === 'locked' ? nextTask(c) : 'Every victory pays each station, wherever you fly. Choose freight for 250 CR or salvage for 1 scrap.'}</p>${lights(c, here)}`,
				};
			}
			case 'purchase': {
				if (!pending) throw new Error('Missing company order');
				const { order, title, body, previous } = pending;
				const amount = quote(c, order);
				const cancel = function () {
					ui.go(previous);
				};
				const rows: Row[] = [];
				if (amount !== null && amount <= c.credits)
					rows.push({
						name: order.kind === 'jump' ? 'Engage drive' : 'Confirm',
						value: cr(amount),
						run() {
							flight = c.planet;
							if (!execute(c, order)) {
								ui.feedback('back');
								return;
							}
							ui.persist();
							if (order.kind === 'jump') {
								elapsed = 0;
								ui.feedback('jump');
								ui.go('jump');
							} else {
								ui.feedback('objective');
								ui.go(previous);
							}
						},
					});
				rows.push({ name: 'Cancel', run: cancel });
				return {
					...dock,
					title,
					rows,
					back: cancel,
					detail: html`<h3>Dispatch   /   ${port.port}</h3><p>${body}</p>
						${amount !== null && amount > c.credits ? line('Shortfall', cr(amount - c.credits)) : line('Balance after', cr(c.credits - (amount ?? 0)))}`,
				};
			}
			case 'jump':
				return { title: port.name, tag: 'Departing ' + ports[flight].name, rows: [], footer: 'Jump in progress' };
			case 'registry': {
				const rows = [link('Stations', 'stations'), link('Crew', 'crew'), link('Settings', 'settings')];
				if (c.complete) rows.push(link('Lantern Line', 'lantern'));
				rows.push(link('New company', 'retire'), back);
				return {
					...dock,
					title: 'Company log',
					rows,
					detail: html`<h3>${companyName(c)}</h3>${line('Contracts won', c.wins)}${line('Hostiles down', c.kills)}
						${line('Jumps', c.jumps)}${line(
							'Maydays answered',
							worlds.reduce((n, p) => n + c.rescues[p], 0)
						)}${line('Bonus per win', cr(income.credits) + ' / ' + income.scrap + ' scrap')}
						<p>First win unlocks the railgun. Third win unlocks plasma. Hire crew for permanent benefits. Three wins earn each hire a promotion.</p>
						${lights(c, here)}`,
				};
			}
			case 'retire':
				return {
					...dock,
					title: 'Start over?',
					rows: [
						back,
						{
							name: 'Create replacement',
							run() {
								draft = found();
								ui.go('register');
							},
						},
					],
					detail: html`<h3>Replace ${companyName(c)}</h3><p>Registering a replacement permanently erases this company, its stations, fleet and crew. Your Lock Nine campaign stays intact.</p>`,
				};
			case 'lantern':
				return {
					...dock,
					title: 'Five lights',
					rows: [back],
					detail: html`<h3>The Lantern Line   /   Open</h3><p>At midnight the five watchkeepers read the names of ships still out. For the first time, every ship answers. On Brine a child falls asleep counting your lights.</p>
						${line('Contracts won', c.wins)}${line('Station network', '5 / 5')}`,
				};
		}
	};
	return { display, draw, start, focus, dispose: orbit.dispose };
};
