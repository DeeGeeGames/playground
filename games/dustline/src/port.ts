import { html, svg } from 'lit-html';
import { capacity, damage, faces, frame, gear, hands, hireCost, hulls, jobName, jobs, level,
	jumpDays, location, marks, milestone, opponent, person, ready, sector, sectorReport, siteKind, stepPort, tollDue, weapons, world, type Job, type Run } from './frontier';
import { crewCard, key, portrait, type Choice, type Content } from './ui';
import { sectorName, sectorSize } from './universe';
import type { Device } from './input';

export const tabs = ['Chart', 'Contracts', 'Arsenal', 'Systems', 'Shipyard', 'Crew'] as const;
export type Tab = typeof tabs[number];
export type Dock = {
	run: Run; target: number; index: number; device: Device;
	select: (target: number) => void; jump: () => void; battle: () => void; survey: () => void;
	buy: (price: number, msg: string, change: () => void) => void;
	tell: (text: string) => void; tab: (name: Tab) => void; sign: (job: Job | null) => void;
};
export type Page = { label: string; title: string; info: Content; items: Choice[]; art?: Content };
export const credits = function (n: number) { return '$' + n.toLocaleString('en-US'); };
export const contract = function (r: Run, j: Job) {
	return jobName[j.kind] + ' · ' + location(r,j.target).name + (j.tons ? ' · ' + j.tons + ' t' : '');
};
const summary = function (title: string, sub: string, detail: Content): Content {
	return html`<span class="grow">${title}<small>${sub}</small></span><b>${detail}</b>`;
};
const chart = function (d: Dock): Page {
	const { run: r, target: i } = d;
	const here = i === r.port;
	const site = location(r,i);
	const page = sector(i), count = r.universe?.size ?? 1;
	const start = page * sectorSize;
	const sites = world(r).slice(start,start+sectorSize);
	const report = sectorReport(r,i);
	const home = location(r);
	const local = page === sector(r.port);
	const days = jumpDays(r,i);
	const step = function (n: number) { d.select(stepPort(r,i,n)); };
	const kind = siteKind(r,i);
	const raid = r.job?.kind === 'freight' && r.job.tons > 3 && r.job.target === i && tollDue(r);
	const items: Choice[] = [];
	if (!here) items.push({ title: 'Jump to ' + site.name, hint: raid ? 'Toll patrol' : days === 1 ? '1 day' : days + ' days', run: d.jump, icon: 'map' });
	else {
		if (i !== 7 || ready(r)) items.push({ title: 'Hunt ' + opponent(r), run: d.battle, hint: r.hunted.includes(i) ? 'Patrol' : 'Duel' });
		items.push({ title: kind === 'planet' ? 'Land at the dig' : 'Explore derelict', run: d.survey, hint: r.surveyed.includes(i) ? 'Return' : 'Away' });
		if (r.job && r.job.target === i && r.job.kind === kind) items.reverse();
		if (i === 7 && !ready(r)) items.push({ title: 'Blockade sealed', run: () => d.tell(milestone(r)) });
		items.push({ title: 'Contracts', icon: 'book', run: () => d.tab('Contracts') });
	}
	if (r.job && i !== r.job.target) items.push({ title: 'Plot contract', hint: location(r,r.job.target).name, run: () => d.select(r.job?.target ?? i) });
	return {
		label: (here ? 'In orbit' : 'Destination') + ' / Threat ' + site.threat + ' of 4' +
			(r.hunted.includes(i) ? ' · Hunted' : '') + (r.surveyed.includes(i) ? ' · Surveyed' : ''),
		title: site.name,
		info: html`${i === 7 && r.liberated ? 'The relay is silent. Former toll ships now raid the unguarded convoy lanes.' : site.story}
			<div class="selector course"><button @click=${() => step(-1)}>‹</button>
			${key(d.device,'← →','← →')} Choose port <button @click=${() => step(1)}>›</button></div>`,
		items,
		art: html`<div class="atlas">
			${r.universe ? html`<div class="sector">
				${count > 1 ? html`<button @click=${() => step(-sectorSize)}>${key(d.device,'LT','[')}‹</button>` : ''}
				<strong>${sectorName(page)} ${page+1}/${count}</strong>
				<small class=${report.allied ? 'mint' : ''}>${report.allied ? 'Allied · ½ repairs' :
					(report.hunt ? '✓ Hunt' : 'Hunt') + ' + ' + (report.site ? '✓ Site' : 'Site')}</small>
				${count > 1 ? html`<button @click=${() => step(sectorSize)}>›${key(d.device,'RT',']')}</button>` : ''}
			</div>` : ''}
			<div class="map">
				<svg viewBox="0 0 100 100" preserveAspectRatio="none">
					${sites.map((a, n) => svg`<line x1=${local ? home.x : 0} y1=${local ? home.y : 50} x2=${a.x} y2=${a.y} class=${n+start === i ? 'plotted' : ''}/>`)}
				</svg><div class="globes"></div>
				${sites.map((p, n) => html`<button style="left:${p.x}%;top:${p.y}%"
					class="planet ${i === start+n ? 'target' : ''} ${r.port === start+n ? 'here' : ''}" @click=${() => d.select(start+n)}>
					<i></i><span>${r.job?.target === start+n ? '★ ' : ''}${p.name}</span>
				</button>`)}
			</div>
		</div>`,
	};
};

const board = function (d: Dock): Page {
	const { run: r } = d;
	const active = r.job;
	const postings = jobs(r);
	const route = function (job: Job) {
		const days = jumpDays(r, job.target);
		const duration = job.target === r.port ? 'Local' : days === 1 ? '1 day' : days + ' days';
		const risk = job.kind !== 'freight' ? 'Threat ' + location(r, job.target).threat :
			job.tons === 3 ? 'Safe mail' : tollDue(r) ? 'Toll patrol' : 'Clear route';
		return risk + ' · ' + duration;
	};
	const j = active ?? postings[d.index];
	const desc = !j ? '' : j.kind === 'freight' ?
		'Deliver ' + j.tons + ' tons of ' + (j.tons === 3 ? 'mail' : 'machine parts') + ' to ' + location(r,j.target).name + '. ' +
			(j.tons === 3 ? 'Mail runs are exempt from tolls.' : tollDue(r) ? 'Toll patrol waiting at destination. Be ready to fight.' : 'Route clear. No toll patrol.') :
		j.kind === 'bounty' ? 'Destroy or capture ' + opponent(r, j.target) + ' over ' + location(r,j.target).name + '. Collect salvage on top of the fee.' :
		j.kind === 'planet' ? 'Lead a ground team into the diggings and bring out both survey cases.' : 'Board the lost transport and bring its black box back to the airlock.';
	return {
		label: j ? (active ? 'Under contract' : 'Work wanted') + ' / ' + sectorName(sector(j.target)) +
			(j.target === r.port ? ' · Local' : ' · ' + jumpDays(r,j.target) + 'd') : 'Marshal’s office',
		title: active ? contract(r,active) : 'Work wanted',
		info: html`${desc}<p class="gold">${j ? credits(j.pay) + ' on completion' : ''}</p>`,
		items: active ? [
			{ title: 'Plot contract', run: () => { d.select(active.target); d.tab('Chart'); } },
			{ title: 'Drop contract', run: () => d.sign(null) },
		] : postings.map(a => ({ title: summary(contract(r,a), route(a), credits(a.pay)), run: () => d.sign(a) })),
	};
};

const arsenal = function (d: Dock): Page {
	const { run: r } = d;
	const selected = Math.min(weapons.length - 1, Math.floor(d.index / 2));
	const gun = weapons[selected] ?? weapons[0];
	const tier = Math.max(1, r.levels[selected] ?? 0);
	const items: Choice[] = [];
	for (const [i, w] of weapons.entries()) {
		const lv = r.levels[i] ?? 0;
		const on = r.fitted.includes(i);
		const price = [260, 345, 680, 1260][lv] ?? 0;
		items.push({
			title: summary(w.name + (lv ? ' ' + marks[lv-1] : ''), w.arc + ' · ' + w.range + ' m', on ? 'Unfit' : lv ? 'Fit' : 'Buy ' + credits(price)),
			run() {
				if (on && r.fitted.length === 1) return d.tell('Keep one gun fitted');
				if (!on && lv && r.fitted.length >= frame(r).slots) return d.tell('Unfit another gun first');
				const fit = !on && r.fitted.length < frame(r).slots;
				d.buy(lv ? 0 : price, w.name + (fit ? ' fitted' : ' in storage'), function () {
					if (!lv) r.levels[i] = 1;
					if (on) r.fitted = r.fitted.filter(n => n !== i);
					if (fit) r.fitted.push(i);
				});
			},
		}, {
			title: lv === 4 ? 'Fully upgraded' : lv ? 'Upgrade to Mk ' + marks[lv] : 'View Mk I',
			hint: !lv ? damage(w, 1) + ' dmg' : lv === 4 ? 'Max' : credits(price),
			run() {
				if (!lv || lv >= 4) return d.tell(lv ? 'Highest grade fitted' : w.use);
				d.buy(price, w.name + ' upgraded', function () { r.levels[i] = lv + 1; });
			},
		});
	}
	return {
		label: 'Batteries  /  ' + r.fitted.length + ' of ' + frame(r).slots + ' fitted',
		title: gun.name + ' ' + marks[tier - 1],
		info: html`${gun.use}<p>${damage(gun,tier)} hull · ${Math.round(damage(gun,tier) * gun.shield)} shield<br>
			${gun.wind}s windup · ${gun.reload}s reload</p><small>Stored guns keep upgrades. Unfit to swap.</small>`, items,
	};
};

const systems = function (d: Dock): Page {
	const r = d.run;
	return {
		label: 'Equipment  /  ' + r.gear.length + ' of ' + frame(r).bays + ' bays',
		title: 'Dry dock', info: 'Installed on purchase. Sell a kit back for $150 to free up its bay.',
		items: gear.map((g, i) => {
			const on = r.gear.includes(i);
			return { title: summary(g.name, g.use, on ? 'Sell' : '$240'), run() {
				if (on && i === 4 && (r.job?.tons ?? 0) > frame(r).hold) return d.tell('Unload freight before selling the sling');
				if (!on && r.gear.length >= frame(r).bays) return d.tell('Sell a kit or buy a bigger ship');
				d.buy(on ? -150 : 240, g.name + (on ? ' sold' : ' fitted'), function () {
					r.gear = on ? r.gear.filter(n => n !== i) : [...r.gear, i];
				});
			} };
		}),
	};
};
const yard = function (d: Dock): Page {
	const r = d.run;
	const missing = frame(r).hp - r.hp;
	const rate = sectorReport(r).allied ? 2 : 1;
	const cost = Math.min(Math.ceil(missing / rate), r.money);
	const n = d.index === 0 ? r.hull : d.index - 1;
	const h = hulls[n] ?? frame(r);
	const clears = r.surveyed.length + r.hunted.length;
	const required = Math.max(0, n * 2 - 1);
	return {
		label: h.type + '   /   ' + h.hp + ' hull · ' + h.shield + ' shield',
		title: h.name, info: html`${h.slots} guns · ${h.bays} kit${h.bays === 1 ? '' : 's'} · ${h.hold} t · ${Math.round(h.speed * 100)}% thrust
			<p>${required > clears ? 'Clear more sites or hunt in new ports for a license (' + clears + '/' + required + ').' : 'Trade up with all your gear and crew.'}</p>`,
		art: html`<div class="shipArt" data-hull=${n}><small>${d.device === 'pad' ? 'R Stick' : 'Drag'} to orbit</small></div>`,
		items: [{ title: rate === 2 ? 'Repair hull · ½ price' : 'Repair hull', hint: missing ? credits(cost) : 'Sound', run() {
			if (!missing) return d.tell('Hull at full strength');
			const amount = Math.min(missing, cost * rate);
			if (!amount) return d.tell('Run freight for repair money');
			d.buy(cost, '+' + amount + ' hull', function () { r.hp += amount; });
		} }, ...hulls.map((v, i) => {
			const price = v.price - frame(r).price;
			return {
				title: summary(v.name, v.type + ' · ' + v.hold + ' tons', i === r.hull ? 'Yours' : price < 0 ? 'Retired' : credits(price)),
				run() {
					if (clears < i * 2 - 1) return d.tell('License requires ' + (i * 2 - 1) + ' distinct hunts or sites');
					if (price <= 0) return d.tell(i === r.hull ? 'Already flying' : 'Trade up only');
					d.buy(price, 'Welcome aboard ' + v.name, function () { r.hull = i; r.hp = v.hp; });
				},
			};
		})],
	};
};

const roster = function (d: Dock): Page {
	const { run: r } = d;
	const id = d.index - 1;
	const h = person(id);
	const selected = r.crew.find(c => c.id === id);
	const medical = r.crew.reduce((all, c) => all + Math.ceil((100 - c.hp) / 2), 0);
	return {
		label: selected ? h.role + '  /  ' + (level(selected) === 5 ? 'Veteran' : selected.xp % 100 + ' / 100 XP') : 'Hands  /  ' + r.crew.length + ' aboard',
		title: id < 0 ? 'Sick bay' : h.name,
		info: id < 0 ? 'Wounded hands heal each travel day. A downed specialist can’t work until treated.' :
			html`${h.line}<p class="mint">${h.skill} · Scales with level</p>${selected ? 'Select to change station. Hull hits wound everyone in that section.' : 'Hire to unlock this specialty and join away teams.'}`,
		art: id >= 0 ? portrait(id) : '',
		items: [{ title: 'Treat all hands', hint: medical ? credits(medical) : 'Healthy', run() {
			if (!medical) return d.tell('Crew at full strength');
			d.buy(medical, 'All hands cleared', function () { for (const c of r.crew) c.hp = 100; });
		} }, ...hands.map((hand, i) => {
			const c = r.crew.find(v => v.id === i);
			return {
				title: c ? crewCard(c) : html`${portrait(i)}${summary(hand.name, hand.role, 'Hire ' + credits(hireCost))}`,
				run() {
					if (c) return d.buy(0, hand.name + ' · ' + faces[(c.station+1)%4], function () { c.station = (c.station + 1) % 4; });
					d.buy(hireCost, hand.name + ' signed on', function () { r.crew.push({id: i, station: hand.station, xp: 0, hp: 100}); });
				},
			};
		})],
	};
};

export const page = function (tab: Tab, d: Dock): Page {
	switch (tab) {
		case 'Chart': return chart(d);
		case 'Contracts': return board(d);
		case 'Arsenal': return arsenal(d);
		case 'Systems': return systems(d);
		case 'Shipyard': return yard(d);
		case 'Crew': return roster(d);
	}
};
export const status = function (r: Run) {
	return html`<strong>${frame(r).name}</strong> <span>${r.hp}/${frame(r).hp} hull</span>
		<span>${r.job?.tons ?? 0}/${capacity(r)} t</span><span class="gold">${credits(r.money)}</span>`;
};
