import { createGamepadReader } from '../../shared/input';
import { mountGame } from '../../shared/lifecycle';
import { html, render, nothing } from 'lit-html';
import { Bench, tools } from './bench';
import { Sound, type Cue } from './audio';
import { base, dividend, fee, nextJob, openBusiness, settle, target } from './business';
import { cols, cost, goods, inside, money, onFloor, orderAt, orders, rows, same, unpack, type Cell } from './orders';
import { duration, hz, journey, stage, stages, type Impact, type Journey } from './journey';
import { geometry, paint } from './paint';
import { icon } from './icons';

type Screen = 'title' | 'orders' | 'office' | 'work' | 'report' | 'ending';
type Panel = 'pause' | 'settings' | 'guide' | 'brief';
type Device = 'keys' | 'pad' | 'touch' | 'mouse';

const cause = function(hit: Impact) {
	return hit.against === 'tipped pot' ? 'Orchid tipped over' : hit.what + ' hit ' + hit.against.toLowerCase();
};

void mountGame('game', async function(root) {
	const sound = new Sound();
	const { data, save, available } = openBusiness();
	const count = orders.length;
	let sessionOnly = !available;
	let screen: Screen = 'title';
	let device: Device = 'mouse';
	let panel: Panel | undefined;
	let underneath: Panel | undefined;
	let focus = 0;
	let restoreFocus = 0;
	let notice = '';
	let id = data.current;
	let page = id >= count ? 1 : 0;
	let bench = new Bench(unpack(orders[0]), data.press);
	let trip: Journey | undefined;
	let replay = false;
	let speed = 1;
	let receipt: ReturnType<typeof settle> | undefined;
	let hover = false;
	let drag: { pointer: number; cell: Cell; place: boolean } | undefined;
	let clock = 0;
	let accumulator = 0;
	const persist = function() { sessionOnly = !save(); };
	const order = function() { return orderAt(base(id)); };
	const label = function(i: number) { return (i >= count ? 'EX ' : '') + String(base(i) + 1).padStart(2, '0'); };
	const record = function(i: number) {
		const best = data.best.get(i);
		return best ? cost(best) : undefined;
	};
	const medal = function(i: number) { return (record(i) ?? Infinity) <= target(i); };
	const stars = function() { return [...data.best.keys()].filter(medal).length; };
	const action = function(keys: string, pad: string, pointer = '') {
		return device === 'pad' ? pad : device === 'keys' ? keys : pointer;
	};
	const blocked = function(message: string) {
		notice = message;
		sound.play('deny');
		update();
	};
	const sync = function() { sound.mix(data.music / 100, data.effects / 100); };
	sync();

	const go = function(to: Screen) {
		screen = to;
		panel = undefined;
		underneath = undefined;
		focus = 0;
		notice = '';
		drag = undefined;
		if (to !== 'report') trip = undefined;
		sound.pause(false);
		sound.theme(to === 'title' || to === 'ending' ? to : to === 'report' ? receipt ? 'win' : 'loss' : 'bench');
		update();
	};

	const open = function(p: Panel) {
		notice = '';
		restoreFocus = focus;
		underneath = panel;
		panel = p;
		focus = 0;
		drag = undefined;
		sound.pause(p === 'pause' || !!trip);
		update();
		const sheet = document.querySelector('.overlay .sheet');
		if (sheet) sheet.scrollTop = 0;
	};

	const close = function() {
		notice = '';
		sound.pause(underneath === 'pause');
		panel = underneath;
		underneath = undefined;
		focus = restoreFocus;
		const sheet = document.querySelector('.overlay .sheet');
		if (sheet) sheet.scrollTop = 0;
		update();
	};

	const start = function(i: number) {
		id = i;
		page = id >= count ? 1 : 0;
		data.current = id;
		bench = new Bench(data.drafts.get(id) ?? data.best.get(id) ?? unpack(order()), data.press);
		hover = device === 'pad' || device === 'keys';
		persist();
		go('work');
	};

	const edit = function(cue: Cue) {
		notice = '';
		sound.play(cue);
		if (data.drafts.get(id) !== bench.plan) {
			data.drafts.set(id, bench.plan);
			persist();
		}
		update();
	};

	const send = function(again = false) {
		if (!again && (bench.anchor || bench.held)) {
			edit(bench.deny('Finish placing or cancel before shipping.'));
			return;
		}
		if (cost(bench.plan) >= fee(id)) {
			edit(bench.deny('Over budget. Strip some material to earn a profit.'));
			return;
		}
		drag = undefined;
		notice = '';
		replay = again;
		screen = 'work';
		trip = journey(order(), bench.plan, id >= count);
		speed = again ? .5 : 1;
		accumulator = 0;
		sound.theme('transit');
		sound.play('send');
		update();
	};

	const finish = function() {
		if (!trip) return;
		if (!replay) {
			const damage = new Map(trip.impacts
				.filter(hit => hit.broke)
				.map(hit => [hit.parcel, cause(hit) + ' at ' + hit.t.toFixed(2) + 's'] as const));
			bench.lastTrip = { plan: bench.plan, damage };
			receipt = trip.cargo.some(p => p.broken) ? undefined : settle(data, id, bench.plan);
			if (receipt?.first && id + 1 < count * 2) data.current = id + 1;
			persist();
		}
		go('report');
	};

	const next = function() {
		if (id === count - 1 || id === 2 * count - 1) go('ending');
		else start(id + 1);
	};

	const back = function() {
		if (panel) close();
		else if (screen === 'work') {
			if (!trip && (bench.held || bench.anchor || bench.tool !== 'Move')) {
				bench.choose('Move');
				edit('erase');
			} else open('pause');
		} else if (screen === 'report') go('work');
		else if (screen === 'office' || screen === 'ending') go('orders');
		else go('title');
	};

	const title = function() {
		return html`<section class="cover">
			<img class="hero" src="./cover.webp" alt="">
			<div class="front">
				<div class="brand"><div>EGGS <span>&amp;</span></div><div>ANVILS</div></div>
				<div class="ribbon">PACKING &amp; SHIPPING CO.</div>
				<nav>
					<button class="primary" @click=${() => start(data.current)}>${data.drafts.size || data.shipped ? 'Continue' : 'Start packing'} ${icon('Next')}</button>
					${data.drafts.size || data.shipped ? html`<button @click=${() => go('orders')}>Order book</button>` : nothing}
					<button @click=${() => open('guide')}>How to play</button>
					<button @click=${() => open('settings')}>Settings</button>
				</nav>
			</div>
		</section>`;
	};

	const menuHead = function(title: string) {
		return html`<header class="spread"><button @click=${back}>‹ Back</button><h2>${title}</h2><b class="money">${money(data.cash)}</b></header>`;
	};
	const book = function() {
		const unlocked = nextJob(data);
		return html`<section class="sheet large">${menuHead('Order book')}
			<div class="spread tabs"><b>${data.best.size} delivered · ${stars()} gold</b>
			${unlocked >= count ? html`<button @click=${() => { page = 1 - page; update(); }}>${page ? 'Regular' : 'Express'} routes</button>` : nothing}
			<button class="primary" @click=${() => go('office')}>Office</button></div>
			<p>${page ? 'Express · Harder jolts, higher fees. Your regular designs are available to adapt.' : 'Regular · Deliver intact to unlock the next job. Beat the supply target for gold.'}</p>
			<div class="jobs">${orders.map(function(o, i) {
				const job = i + page * count;
				const best = record(job);
				return html`<button class="job ${job === unlocked ? 'primary' : ''}" ?disabled=${job > unlocked} @click=${() => start(job)}>
					<i>${label(job)}</i><span>${o.name}<small>${job > unlocked ? 'Locked' : best === undefined ? money(fee(job)) + ' fee' : 'Best supplies ' + money(best)}</small></span>
					${medal(job) ? icon('Star') : best !== undefined ? '✓' : nothing}
				</button>`;
			})}</div>
		</section>`;
	};

	const buy = function(price: number, press: boolean) {
		if (data.cash < price) return blocked('Complete more deliveries to afford this upgrade.');
		data.cash -= price;
		if (press) data.press = true;
		else data.slots++;
		sound.play('cash');
		persist();
		notice = press ? 'Press installed. Use Pad on heavy freight at floor level.' : 'New line installed. Choose a saved design.';
		update();
	};
	const assign = function(i: number) {
		if (data.lines.has(i)) data.lines.delete(i);
		else {
			if (data.lines.size >= data.slots) return blocked(data.slots < 3 ? 'All lines busy. Switch one off or buy another.' : 'All lines busy. Switch one off first.');
			data.lines.add(i);
		}
		notice = '';
		sound.play('stamp');
		persist();
		update();
	};
	const office = function() {
		const price = data.slots === 1 ? 1000 : 2400;
		return html`<section class="sheet">${menuHead('Office')}
			<p>${data.shipped} hand packed · ${data.repeats} automated</p>
			<h3>Equipment</h3>
			<p>Move heavy freight to the box floor, then use Pad to anchor it for $1.45.</p>
			<button ?disabled=${data.press} @click=${() => buy(650, true)}>Strapping press · ${data.press ? 'Installed' : '$6.50'}</button>
			<h3>Auto lines · ${data.lines.size} / ${data.slots}</h3>
			<p>Each line earns half profit when you deliver a different order number. Regular and Express share the same number.</p>
			${data.slots < 3 ? html`<button @click=${() => buy(price, false)}>Install another line · ${money(price)}</button>` : nothing}
			<nav>${[...data.best.keys()].map(i => html`<button class="spread ${data.lines.has(i) ? 'primary' : ''}" @click=${() => assign(i)}>
				<span>${label(i)} ${orderAt(base(i)).name}</span><span>${data.lines.has(i) ? 'ON' : 'Off'} · +${money(dividend(data, i))}</span>
			</button>`)}</nav>
		</section>`;
	};

	const workHead = function() {
		return html`<header class="spread mast"><button @click=${() => open('pause')}>${icon(trip ? 'Pause' : 'Menu')}<span>${trip ? 'Pause' : 'Menu'}</span></button>
			<div><b>${label(id)}</b> ${order().name}</div>
			${trip ? html`<b>${replay ? 'Replay' : 'Live'}</b>` : html`<button @click=${() => open('brief')}>Job tips</button>`}</header>`;
	};
	const toolsView = function() {
		return html`<div class="tools">
			${tools.map((name, i) => html`<button class=${bench.tool === name ? 'selected' : ''} @click=${() => { bench.choose(name); edit('move'); }}>
				${icon(name)}<span>${name}</span><small>${action(String(i + 1), '')}</small></button>`)}
			<button @click=${() => edit(bench.rotate())}>${icon('Turn')}<span>Turn</span><small>${action('R', 'X')}</small></button>
			<button @click=${() => edit(bench.undo())}>${icon('Undo')}<span>${bench.held || bench.anchor ? 'Cancel' : 'Undo'}</span><small>${action('Z', 'Y')}</small></button>
		</div>`;
	};

	const priceTag = function() {
		const supplies = cost(bench.plan);
		return html`<aside class="ticket">
			<div class="letter"><h3>${order().client}</h3><p>“${order().quote}”</p></div>
			<div class="goal">Deliver all ${order().cargo.length} items intact</div>
			<div class="bill">
				<div>Fee <b>${money(fee(id))}</b></div>
				<div>Supplies <b>${money(supplies)}</b></div>
				<div class="net">Profit <b>${money(fee(id) - supplies)}</b></div>
			</div>
			<div class="target">${icon('Star')} Gold ≤ ${money(target(id))} <span>supplies</span></div>
			<button class="primary ship" @click=${() => send()}>${icon('Ship')} Ship ${action('↵', 'RT')}</button>
		</aside>`;
	};

	const tracking = function(j: Journey) {
		const broken = j.cargo.filter(p => p.broken).length;
		const phase = stage(j.time);
		return html`<div class="tracking">
			<div class="spread"><span>${stages[phase]}</span><b class=${broken ? 'bad' : ''}>${j.cargo.length - broken}/${j.cargo.length} safe</b>
			<button @click=${cycleSpeed}>${speed}× ${action('Space', 'A')}</button></div>
			<progress value=${j.time} max=${duration}></progress>
		</div>`;
	};
	const cycleSpeed = function() {
		speed = speed === 1 ? 3 : speed === 3 ? .5 : 1;
		sound.play('move');
		update();
	};
	const packingHint = function() {
		if (!data.shipped && id === 0 && bench.tool === 'Move' && !bench.held && !bench.message && !bench.damage?.size) {
			const hammer = bench.plan.cargo.find(p => p.kind === 'hammer');
			if (hammer && !onFloor(hammer)) return 'Protect the eggs. Move the hammer to the far right of the floor.';
			if (hammer && !hammer.wrap && !bench.plan.cards.length) return 'The hammer slides left. Leave a gap and use Cut to block it.';
		}
		return bench.hint(action('R', 'X', 'Turn'));
	};
	const work = function() {
		return html`<section class="desk ${trip ? 'moving' : ''}">${workHead()}
			<div class="board"><canvas @pointerdown=${down} @pointermove=${move} @pointerup=${up} @pointercancel=${cancelDrag}
				@pointerleave=${leave} @contextmenu=${(e: Event) => e.preventDefault()}></canvas></div>
			${trip ? tracking(trip) : html`
				<div class="hint ${bench.message ? 'alert' : ''}">${packingHint()}</div>
				${toolsView()}${priceTag()}
			`}
		</section>`;
	};

	const report = function() {
		const broken = trip?.impacts.filter(hit => hit.broke) ?? [];
		const first = broken[0];
		const hammer = bench.plan.cargo.find(p => p.kind === 'hammer');
		const advice = function() {
			if (id !== 0 || !hammer || !first) return order().tip;
			if (hammer.wrap || (first.against === 'the box' && !onFloor(first.parcel))) {
				return 'Give the marked eggs less room to fall. Pack them low or cushion them with Pad.';
			}
			if (onFloor(hammer) && !bench.plan.cards.length) {
				return 'The hammer can slide along the floor. Use Cut to put a divider between it and the eggs.';
			}
			return order().tip;
		};
		const gold = cost(bench.plan) <= target(id);
		return html`${receipt ? html`<div class="confetti">${Array.from({ length: 32 }, (_, i) => html`<i style="left:${(i * 17) % 100}%;animation-delay:${(i % 7) * .08}s"></i>`)}</div>` : nothing}
			<section class="sheet report">
			<div class="stamp ${receipt ? 'passed' : ''}">${receipt ? gold ? 'Gold seal' : 'Delivered' : 'Damaged'}</div>
			<h2>${order().name}</h2>
			${receipt ? html`
				<p>All ${order().cargo.length} items intact. ${sessionOnly ? 'This delivery is unsaved. Keep this tab open.'
					: receipt.record ? 'Best design saved!' : 'Your best design is on file.'}</p>
				<div class="bill">
					<div>Delivery profit <b>+${money(receipt.margin)}</b></div>
					${receipt.extra ? html`<div>Auto lines <b>+${money(receipt.extra)}</b></div>` : nothing}
					<div class="net">Cash <b>${money(data.cash)}</b></div>
				</div>
				<p>${gold ? 'Gold supply target met' : 'Earn gold with ' + money(target(id)) + ' or less'} · Used ${money(cost(bench.plan))}</p>
				${data.lines.size ? nothing : html`<p>Visit the office to run your best design on a free auto line.</p>`}
			` : first ? html`
				<p>${broken.length} of ${order().cargo.length} damaged. No payout. Supplies refunded.</p>
				<div class="cause"><b>${stages[stage(first.t)]} · ${first.t.toFixed(2)}s</b>
				<p>${cause(first)}.</p></div>
				<p>${advice()}</p>
			` : nothing}
			<nav>
				${receipt ? html`<button class="primary" @click=${next}>${base(id) === count - 1 ? 'Finish route' : 'Next order'} ${icon('Next')}</button>` : nothing}
				<button class=${receipt ? '' : 'primary'} @click=${() => go('work')}>${receipt ? 'Refine design' : 'Repack'}</button>
				<div class="pair"><button @click=${() => send(true)}>Replay ½×</button><button @click=${() => go('office')}>Office</button></div>
				<button @click=${() => go('orders')}>Order book</button>
			</nav>
		</section>`;
	};

	const ending = function() {
		return html`<section class="sheet ending">
			<div class="rosette">${icon('Star')}</div>
			<h2>${id < count ? 'Special delivery!' : 'Express champion!'}</h2>
			<p>“Every egg arrived in one piece. The anvils too. Breakfast is on us, partner.”</p>
			<b>— Sunny Side Diner</b>
			<div class="bill">
				<div>Deliveries <b>${data.shipped + data.repeats}</b></div>
				<div>Gold seals <b>${stars()} / ${2 * count}</b></div>
				<div class="net">Company cash <b>${money(data.cash)}</b></div>
			</div>
			<p>${id < count ? 'Express orders unlocked. Harder roads, bigger fees.' : stars() === 2 * count ? 'All gold. Your designs are the toast of the depot.' : 'Both routes complete. Revisit your designs to collect every gold seal.'}</p>
			<nav>${id < count ? html`<button class="primary" @click=${() => start(count)}>Start express</button>` : nothing}
				<button @click=${() => go('orders')}>Order book</button><button @click=${() => go('title')}>Title screen</button></nav>
			<small>Eggs &amp; Anvils · A DeeGee Games production<br>Music · Return Postage &nbsp; / &nbsp; Physics · Planck.js</small>
		</section>`;
	};

	const fullscreen = async function() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
		} catch {
			blocked('Fullscreen unavailable. Try a click, tap or key press.');
		}
	};
	const volume = function(name: 'music' | 'effects') {
		const change = function(n: number) {
			data[name] = Math.max(0, Math.min(100, data[name] + n));
			persist();
			sync();
			sound.play('pick');
			update();
		};
		return html`<div class="spread volume"><button @click=${() => change(-20)}>−</button>
			${name === 'music' ? 'Music' : 'Effects'} · ${data[name]}%
			<button @click=${() => change(20)}>+</button></div>`;
	};
	const settings = function() {
		return html`<h2>Settings</h2><nav>
			${volume('music')}${volume('effects')}
			${document.fullscreenEnabled ? html`<button @click=${fullscreen}>${document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'}</button>` : nothing}
			<button class="primary" @click=${close}>Done</button>
		</nav><p>${sessionOnly ? 'Saving unavailable. Progress lasts until you close or reload.' : 'Progress and settings save on this device.'}</p>`;
	};
	const guide = function() {
		return html`<h2>How to play</h2>
			<p>Deliver every item intact. Earn the fee minus supplies. Damaged orders cost nothing to retry.</p>
			<p><b>Move</b> heavy goods down low. Pick up and place, or drag. Turn rotates held cargo and folded braces.</p>
			<p><b>Cut</b> cardboard between two squares in a straight line, 15¢ each. Pick the same square twice for a block. <b>Fold</b> makes a rigid L for 40¢.</p>
			<p><b>Pad</b> fragile goods for 60¢–$1.35. With a press, Pad anchors heavy goods to the floor. Avoid heavy blows even with padding. <b>Strip</b> removes protection or a whole support.</p>
			<p><b>Save &amp; earn</b> · The cheapest success on each route goes on file. Load it from Job tips. Turn it into repeat business in the office.</p>
			<h3>Controls</h3>
			<p>Arrows / D-pad or stick to move · Space / A to pick and place · 1–5 / LB and RB for tools · R / X turn · Z / Y undo · Enter / RT ship · Esc / B back · P / Start pause</p>
			<button class="primary" @click=${close}>Got it</button>`;
	};

	const brief = function() {
		const kinds = [...new Set(order().cargo.map(p => p.kind))];
		const restore = function(i: number) {
			const plan = data.best.get(i);
			if (!plan) return;
			bench.choose('Move');
			edit(bench.replace(plan, 'stamp'));
			close();
		};
		const [belt, gas, brake, drop] = order().hits;
		const dir = function(x: number) { return x > 0 ? '→' : '←'; };
		return html`<h2>${label(id)} · ${order().name}</h2>
			<p>${order().client} · “${order().quote}”</p>
			<div class="manifest">${kinds.map(k => html`<div class="spread"><b>${order().cargo.filter(p => p.kind === k).length} × ${goods[k].name}</b><span>${k === 'plant' ? 'Keep upright' : !goods[k].limit ? 'Heavy' : goods[k].limit <= 5 ? 'Delicate' : 'Fragile'}</span></div>`)}</div>
			<h3>Expected jolts</h3>
			<p>Belt ${dir(belt)} · Truck ${dir(gas)} ${dir(brake)} · Porch ${dir(drop)}</p>
			<p>${order().tip}</p>
			<nav><button class="primary" @click=${close}>Back to work</button>
				${[id, ...(id >= count ? [base(id)] : [])].map(i => html`${data.best.has(i) ? html`<button @click=${() => restore(i)}>Load ${i !== id ? 'regular' : 'best'} · ${money(record(i) ?? 0)}</button>` : nothing}`)}
				<button @click=${() => { bench.choose('Move'); edit(bench.replace(unpack(order()), 'erase')); close(); }}>Reset box</button>
			</nav>`;
	};

	const pause = function() {
		return html`<h2>Paused</h2><nav>
			<button class="primary" @click=${close}>Resume</button>
			${trip ? html`<button @click=${() => go('work')}>Return to bench</button>` : html`<button @click=${() => open('brief')}>Job tips &amp; designs</button>`}
			<button @click=${() => open('guide')}>How to play</button>
			<button @click=${() => open('settings')}>Settings</button>
			<button @click=${() => go('orders')}>Order book</button>
			<button @click=${() => go('office')}>Office · ${money(data.cash)}</button>
			<button @click=${() => go('title')}>Title screen</button>
		</nav>`;
	};
	const screens = { title, orders: book, office, work, report, ending };
	const panels = { pause, settings, guide, brief };
	const hints = function() {
		if (notice) return notice;
		if (panel === 'guide') return action('↑ ↓ Scroll · Enter done', 'D-pad to scroll · A done');
		if (screen === 'work' && !panel && trip) return action('Space changes speed · P or Esc pauses', 'A changes speed · Start or B pauses', 'Tap the speed to change it');
		if (device === 'pad' && !sound.ready && (screen === 'title' || panel === 'settings')) return 'Tap, click or press a key to enable browser sound.';
		if (sessionOnly) return 'Progress not saved · This session only';
		if (screen === 'work' && !panel && !trip) return action('Arrows move · Space use · 1–5 tools · Enter ship · Esc back · P menu',
			'Stick move · A use · LB/RB tools · B cancel · RT ship · Start menu',
			device === 'touch' ? 'Tap to pick and place or drag cargo' : 'Drag cargo or click twice · Right-click cancels · P menu');
		return action('Arrows to select · Enter to confirm · Esc back', 'D-pad to select · A confirm · B back');
	};
	const buttons = function() {
		return [...document.querySelectorAll<HTMLButtonElement>(panel ? '.overlay button:enabled' : 'main button:enabled')];
	};

	const update = function() {
		render(html`${screens[screen]()}
			${panel ? html`<div class="overlay"><section class="sheet">${panels[panel]()}</section></div>` : nothing}
			<footer class=${notice ? 'feedback' : ''}>${hints()}</footer>`, root);
		const nav = buttons();
		const keyboard = device === 'pad' || device === 'keys';
		document.documentElement.classList.toggle('nav', keyboard);
		if (keyboard && panel !== 'guide' && (screen !== 'work' || panel)) {
			focus = Math.min(focus, nav.length - 1);
			const target = nav[focus];
			if (target && document.activeElement !== target) {
				target.focus({ preventScroll: true });
				target.scrollIntoView({ block: 'nearest' });
			}
		} else if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
	};

	const use = function(next: Device) {
		if (device !== next) {
			device = next;
			if (screen === 'work') hover = next === 'keys' || next === 'pad';
			update();
		}
	};

	const locate = function(e: PointerEvent) {
		if (!(e.currentTarget instanceof HTMLCanvasElement)) return;
		const rect = e.currentTarget.getBoundingClientRect();
		const { u, left, top } = geometry(rect.width, rect.height);
		const x = Math.floor((e.clientX - rect.left - left) / u);
		const y = Math.floor((e.clientY - rect.top - top) / u);
		return inside({ x, y }) ? { x, y } : undefined;
	};
	const cursor = function(cell: Cell) {
		hover = true;
		if (!same(cell, bench.cursor)) {
			bench.cursor = cell;
			bench.message = '';
			update();
		}
	};

	const down = function(e: PointerEvent) {
		if (panel || trip || drag || !e.isPrimary || !(e.currentTarget instanceof HTMLCanvasElement)) return;
		if (e.button === 2) { back(); return; }
		if (e.button !== 0) return;
		const cell = locate(e);
		if (!cell) return;
		cursor(cell);
		const pickup = bench.tool === 'Move' && !bench.held || bench.tool === 'Cut' && !bench.anchor;
		drag = { pointer: e.pointerId, cell, place: !pickup };
		e.currentTarget.setPointerCapture(e.pointerId);
		if (pickup) edit(bench.apply());
	};

	const move = function(e: PointerEvent) {
		if (panel || trip || !e.isPrimary || (drag && drag.pointer !== e.pointerId)) return;
		if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) use('mouse');
		const cell = locate(e);
		if (cell) cursor(cell);
		else hover = false;
	};

	const cancelDrag = function() {
		if (drag && !drag.place) bench.cancel();
		drag = undefined;
		hover = false;
		update();
	};

	const up = function(e: PointerEvent) {
		if (panel || trip || drag?.pointer !== e.pointerId) return;
		const cell = locate(e);
		if (!cell) return cancelDrag();
		const { place, cell: start } = drag;
		drag = undefined;
		cursor(cell);
		if (place || !same(start, cell) && (bench.held || bench.anchor)) edit(bench.apply());
	};
	const leave = function() { if (!drag) hover = false; };

	const directions: Record<string, Cell> = {
		up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
	};
	const keys: Record<string, string> = {
		ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
		KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
		Space: 'use', Enter: 'ship', Escape: 'back', KeyP: 'menu', KeyZ: 'undo', KeyR: 'rotate',
		KeyQ: 'prev', KeyE: 'next', Tab: 'next',
	};
	const input = function(key: string) {
		const dir = directions[key];
		if (key === 'back') return back();
		if (key === 'menu' && screen === 'work') return panel ? close() : open('pause');
		if (screen !== 'work' || panel) {
			const items = buttons();
			if (dir || key === 'next' || key === 'prev') {
				const sheet = document.querySelector(panel ? '.overlay .sheet' : '.sheet');
				if (panel === 'guide' && dir?.y && sheet) {
					sheet.scrollTop += dir.y * sheet.clientHeight * .55;
					return;
				}
				const step = dir ? dir.x + dir.y : key === 'prev' ? -1 : 1;
				const current = items[focus];
				const paired = current?.parentElement?.matches('.jobs');
				const across = items[focus + 2 * step];
				const twoColumns = paired && current && current.offsetWidth * 2 <= (current.parentElement?.clientWidth ?? 0);
				const skip = dir?.y && twoColumns && across?.parentElement === current.parentElement;
				focus = (focus + step * (skip ? 2 : 1) + items.length) % items.length;
				if (panel === 'settings' && dir?.y && current?.closest('.volume')) {
					const index = items.indexOf(current) + dir.y * 2;
					focus = index < 0 ? items.length - 1 : Math.min(index, 4);
				}
				notice = '';
				sound.play('move');
				update();
			} else if (key === 'use' || key === 'ship') items[focus]?.click();
			return;
		}
		if (trip) {
			if (key === 'use' || key === 'ship') cycleSpeed();
			return;
		}
		if (dir) {
			cursor({ x: Math.max(0, Math.min(cols - 1, bench.cursor.x + dir.x)), y: Math.max(0, Math.min(rows - 1, bench.cursor.y + dir.y)) });
			sound.play('move');
		} else if (key === 'use') edit(bench.apply());
		else if (key === 'ship') send();
		else if (key === 'rotate') edit(bench.rotate());
		else if (key === 'undo') edit(bench.undo());
		else {
			const index = tools.indexOf(bench.tool);
			const i = key === 'next' ? index + 1 : key === 'prev' ? index - 1 : Number(key) - 1;
			const tool = tools[(i + tools.length) % tools.length];
			if (tool) {
				bench.choose(tool);
				edit('move');
			}
		}
	};

	const padButtons = ['use', 'back', 'rotate', 'undo', 'prev', 'next', '', 'ship', '', 'menu', '', '', 'up', 'down', 'left', 'right'];
	let padIndex: number | undefined;
	let held = new Set<string>();
	let repeat = 0;
	let neutral = false;
	const interrupt = function() {
		cancelDrag();
		held.clear();
		neutral = true;
		if (screen === 'work' && !panel) open('pause');
	};
	const pollPad = function(now: number) {
		const pads = readGamepads();
		const pad = padIndex === undefined ? pads.find(p => p?.connected) : pads[padIndex];
		if (!pad?.connected) {
			if (padIndex !== undefined && device === 'pad') interrupt();
			padIndex = undefined;
			return;
		}
		padIndex = pad.index;
		const pressed = new Set(padButtons.filter((name, i) => name && pad.buttons[i]?.pressed));
		const x = pad.axes[0] ?? 0;
		const y = pad.axes[1] ?? 0;
		if (Math.abs(x) > .55 && Math.abs(x) > Math.abs(y)) pressed.add(x > 0 ? 'right' : 'left');
		else if (Math.abs(y) > .55) pressed.add(y > 0 ? 'down' : 'up');
		if (!pressed.size) neutral = false;
		if (!neutral && !drag) {
			for (const key of pressed) {
				if (held.has(key) && (!directions[key] || now < repeat)) continue;
				repeat = now + (held.has(key) ? 105 : 310);
				sound.unlock();
				use('pad');
				input(key);
				break;
			}
		}
		held = pressed;
	};

	let frame = 0;
	let previous = performance.now();
	const tick = function(now: number) {
		const dt = Math.min(.1, (now - previous) / 1000);
		previous = now;
		if (!document.hidden) pollPad(now);
		if (!panel && screen === 'work') {
			clock += dt;
			if (trip) {
				const start = trip.time;
				const impacts = trip.impacts.length;
				accumulator += dt * speed * hz;
				while (accumulator >= 1 && trip.time < duration) {
					trip.step();
					accumulator--;
				}
				const crossing = function(t: number) { return start < t && (trip?.time ?? 0) >= t; };
				if (crossing(2.4)) sound.play('truck');
				if (crossing(5.2)) sound.play('drop');
				if (trip.hits.some(hit => crossing(hit.t))) sound.play('bump');
				for (const hit of trip.impacts.slice(impacts)) sound.play(hit.broke ? 'crack' : 'bump');
				if (trip.time >= duration) finish();
				else if (stage(start) !== stage(trip.time) || trip.impacts.length !== impacts) update();
				const progress = document.querySelector('progress');
				if (progress && trip) progress.value = trip.time;
			}
			const canvas = document.querySelector('canvas');
			if (canvas) paint(canvas, bench, trip, clock, hover);
		}
		frame = requestAnimationFrame(tick);
	};
	const controller = new AbortController();
	const { signal } = controller;
	const readGamepads = createGamepadReader(signal);
	const dispose = function() {
		controller.abort();
		cancelAnimationFrame(frame);
		sound.dispose();
		render(nothing, root);
		document.documentElement.classList.remove('nav');
	};

	try {
		window.addEventListener('keydown', function(e) {
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			const key = keys[e.code] ?? (/^[1-5]$/.test(e.key) ? e.key : '');
			if (!key) return;
			e.preventDefault();
			if (drag || e.repeat && !directions[key]) return;
			sound.unlock();
			use('keys');
			input(key);
		}, { signal });
		window.addEventListener('pointerdown', function(e) {
			if (!e.isPrimary) return;
			sound.unlock();
			use(e.pointerType === 'touch' ? 'touch' : 'mouse');
		}, { capture: true, signal });
		window.addEventListener('pointerup', () => sound.unlock(), { capture: true, signal });
		window.addEventListener('click', function(e) {
			if (e.target instanceof Element && e.target.closest('button')) sound.play('pick');
		}, { signal });
		document.addEventListener('fullscreenchange', update, { signal });

		window.addEventListener('blur', interrupt, { signal });
		document.addEventListener('visibilitychange', function() {
			if (document.hidden) interrupt();
			sound.pause(document.hidden || panel === 'pause');
		}, { signal });
		update();
		frame = requestAnimationFrame(tick);
		return dispose;
	} catch (error) {
		dispose();
		throw error;
	}
});
