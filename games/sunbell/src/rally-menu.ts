import { backButton, btn, scene, type Menu } from './menu';
import { icon, plate, pretty } from './print';
import { collect, player, rallyBoard, round, startRally, type Rally } from './rally';

type Action = () => void;
type Options = {
	menu: Menu,
	exit: Action,
	play: (match: Rally) => void,
	celebrate: Action,
};

export const rallyMenus = function({ menu, exit, play, celebrate }: Options) {
	const setup = function() {
		menu.open('panel', plate('Postal rally', 'Pass & play',
			'<p>Share a controller or screen. Each player gets one shot on the same board. Highest total after three rounds wins.</p>' +
			'<p>Build a long chain. A catch adds 550 points instead of another shot.</p>' +
			btn('2 players', 'arcade', 'gold') + btn('3 players', 'arcade') + btn('4 players', 'arcade') + backButton),
		[...[2, 3, 4].map(count => () => handoff(startRally(count))), exit], { back: exit });
	};

	const quit = function(resume: Action) {
		menu.open('panel', plate('End the match?', 'Postal rally',
			'<p>This match and its scores will be lost.</p>' + btn('Keep playing', 'play', 'gold') + btn('End match', 'quit')),
		[resume, exit], { back: resume });
	};

	const handoff = function(match: Rally, previous?: { courier: number, points: number }) {
		const over = round(match) === match.stops.length;
		const best = Math.max(...match.totals);
		const winner = match.totals.indexOf(best);
		const tie = winner !== match.totals.lastIndexOf(best);
		const title = over ? tie ? 'It’s a tie!' : `Player ${winner + 1} wins!` : `Player ${player(match) + 1} up next`;
		const caption = over ? 'Final scores' : `Round ${round(match) + 1} of ${match.stops.length}`;
		const scores = match.totals.map((score, i) =>
			`<li class="${over && score === best ? 'winner' : ''}">${icon(over && score === best ? 'star' : 'mail')}Player ${i + 1}
			<span>${previous?.courier === i ? '+' + pretty(previous.points) : ''}</span><b>${pretty(score)}</b></li>`).join('');
		if (over) celebrate();
		else scene(rallyBoard(match).region + 1);
		const next = function() {
			if (over) handoff(startRally(match.totals.length));
			else play(match);
		};
		const leave = over ? exit : () => quit(() => handoff(match, previous));
		menu.open('panel', plate(title, 'Postal rally · ' + caption,
			`<ol class="standings">${scores}</ol>` +
			(over ? '' : '<p>Pass the controls, then start your shot.</p>') +
			btn(over ? 'Rematch' : 'Ready', over ? 'retry' : 'play', 'gold') +
			btn(over ? 'Arcade' : 'End match', 'back', 'corner')),
		[next, leave], { back: leave });
	};
	const result = function(match: Rally, points: number) {
		handoff(collect(match, points), { courier: player(match), points });
	};
	return { setup, result, quit };
};
