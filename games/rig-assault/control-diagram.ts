// Only the fixed controls below supply markup. An active binding is compared by value.
const target = function(active: string, key: string, body: string, title = key) {
	return `<g class="${key === active ? 'on' : ''}" data-bind="${key}"><title>${title}</title>${body}</g>`;
};

const gradient = function(id: string, top: string, bottom: string) {
	return `<linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1">
		<stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>
	</linearGradient>`;
};

const shape = 'M170 26C144 26 124 25 111 25C91 25 62 31 47 45C32 59 24 86 17 111C8 143 3 178 3 201C3 224 12 237 27 237C42 237 50 228 62 213L79 192C89 180 97 178 114 178C132 178 147 176 170 176C193 176 208 178 226 178C243 178 251 180 261 192L278 213C290 228 298 237 313 237C328 237 337 224 337 201C337 178 332 143 323 111C316 86 308 59 293 45C278 31 249 25 229 25C216 25 196 26 170 26Z';
const finishes = `<defs>
	<linearGradient id="pad-rim" x1=".1" x2=".6" y1="0" y2="1">
		<stop stop-color="#c5d4da"/><stop offset=".3" stop-color="#758895"/><stop offset=".6" stop-color="#495c6a"/><stop offset="1" stop-color="#8da2af"/>
	</linearGradient>
	<linearGradient id="pad-shoulder" x1="0" x2=".18" y1="0" y2="1">
		<stop stop-color="#85939d"/><stop offset=".07" stop-color="#3e464d"/><stop offset=".39" stop-color="#21252b"/><stop offset=".7" stop-color="#0f1115"/><stop offset="1" stop-color="#030507"/>
	</linearGradient>
	<radialGradient id="pad-shell" cx=".48" cy="-.08" r="1.08">
		<stop stop-color="#626c76"/><stop offset=".25" stop-color="#454d57"/><stop offset=".6" stop-color="#333a42"/><stop offset=".9" stop-color="#20242b"/><stop offset="1" stop-color="#111419"/>
	</radialGradient>
	<linearGradient id="pad-edge" x1="0" y1="0" x2=".95" y2=".32">
		<stop stop-color="#dee7ef" stop-opacity=".55"/><stop offset=".12" stop-color="#bbcddd" stop-opacity=".18"/><stop offset=".32" stop-color="#bac6d1" stop-opacity=".035"/><stop offset=".65" stop-color="#05080c" stop-opacity=".035"/><stop offset="1" stop-color="#03060a" stop-opacity=".7"/>
	</linearGradient>
	<linearGradient id="pad-grip" x1=".08" y1=".44" x2=".6" y2=".93">
		<stop stop-color="#6b7881"/><stop offset=".08" stop-color="#394048"/><stop offset=".29" stop-color="#252b32"/><stop offset=".81" stop-color="#1c2026"/><stop offset="1" stop-color="#080c10"/>
	</linearGradient>
	<linearGradient id="pad-bevel" x1="0" x2=".2" y1="0" y2="1">
		<stop stop-color="#06090c"/><stop offset=".43" stop-color="#14171c"/><stop offset=".76" stop-color="#41474d"/><stop offset="1" stop-color="#707b84"/>
	</linearGradient>
	<linearGradient id="pad-rubber" x1=".3" y1="0" x2=".56" y2="1">
		<stop stop-color="#596068"/><stop offset=".17" stop-color="#40474d"/><stop offset=".68" stop-color="#1d2024"/><stop offset="1" stop-color="#090c10"/>
	</linearGradient>
	<radialGradient id="pad-well" cx=".55" cy=".4" r=".56">
		<stop stop-color="#020305"/><stop offset=".65" stop-color="#080a0e"/><stop offset=".86" stop-color="#161a1e"/><stop offset=".97" stop-color="#121519"/><stop offset="1" stop-color="#040507"/>
	</radialGradient>
	<radialGradient id="pad-dome" cx=".35" cy=".21" r=".85">
		<stop stop-color="#363b41"/><stop offset=".4" stop-color="#101217"/><stop offset=".78" stop-color="#020306"/><stop offset=".94" stop-color="#101318"/><stop offset="1" stop-color="#282f37"/>
	</radialGradient>
	<radialGradient id="pad-concave" cx=".53" cy=".82" r=".83">
		<stop stop-color="#343a41"/><stop offset=".7" stop-color="#25292e"/><stop offset="1" stop-color="#101318"/>
	</radialGradient>
	<radialGradient id="pad-shadow">
		<stop stop-color="#000" stop-opacity=".88"/><stop offset=".6" stop-color="#000" stop-opacity=".57"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
	</radialGradient>
	<pattern id="pad-dot" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(32)">
		<circle cx=".8" cy=".8" r=".58" fill="#b4c2cd" opacity=".24"/><circle cx=".86" cy="1.5" r=".6" fill="#070a0e" opacity=".48"/>
	</pattern>
	<clipPath id="pad-outline"><path d="${shape}"/></clipPath>
</defs>`;

const mirror = function(half: (side: 'L' | 'R') => string) {
	return half('L') + `<g transform="translate(340 0) scale(-1 1)">${half('R')}</g>`;
};

const shell = `<path d="${shape}" fill="url(#pad-shell)" stroke="url(#pad-rim)" stroke-width="2.65"/>
<g clip-path="url(#pad-outline)">
	${mirror(function() {
		const grip = 'M21 96C29 135 59 161 91 178L81 202L46 250H-9V94Z';
		return `<path d="M2 244V136L23 65L62 21L94 25Q49 50 48 97Q59 149 129 184L44 246Z" fill="url(#pad-edge)"/>
			<path d="${grip}" fill="url(#pad-grip)" stroke="#0a0e12" stroke-width="1.8"/>
			<path d="${grip}" fill="url(#pad-dot)" opacity=".62"/>
			<path d="M22 96C32 135 61 161 91 176" fill="none" stroke="#92a1af" stroke-width=".86" opacity=".6"/>
			<path d="M5 211C4 170 14 114 31 76C46 42 63 34 104 27" fill="none" stroke="#c4d8e7" stroke-width="3.2" opacity=".14"/>`;
	})}
	<path d="M82 185Q92 171 113 173Q170 170 227 173Q248 171 258 185V195H82Z" fill="#090d12" opacity=".67"/>
	<path d="M107 22L115 27C131 29 209 29 225 27L233 22" fill="none" stroke="#9aa5af" stroke-opacity=".35" stroke-width="1.5"/>
	<path d="${shape}" fill="url(#pad-dot)" opacity=".16"/>
</g>`;

const shoulders = function(active: string) {
	return mirror(function(side) {
		const label = function(x: number, y: number, key: string) {
			return `<text transform="translate(${x} ${y})${side === 'R' ? ' scale(-1 1)' : ''}" font-size="17">${side}${key}</text>`;
		};
		return target(active, side + 'T', `<path class="part" d="M46 21L53 1Q55-7 64-8L88-12Q98-13 98-4L97 13Z" fill="url(#pad-shoulder)" stroke="#83929d" stroke-width="1.3"/>${label(76, 5, 'T')}`)
			+ target(active, side + 'B', `<path class="part" d="M33 61L38 34Q40 21 50 16C64 9 93 6 105 6Q114 6 116 15L117 28Q89 30 70 39L53 48Z" fill="url(#pad-shoulder)" stroke="#a2afba" stroke-width="1.3"/>${label(69, 27, 'B')}`);
	});
};

const center = function(active: string) {
	const button = function(x: number, symbol: string) {
		return `<g transform="translate(${x} 87)">
			<circle r="12" fill="url(#pad-bevel)"/>
			<circle class="part" r="10.1" cy="-.75" fill="url(#pad-rubber)" stroke="#090b0f" stroke-width="1.3"/>
			<path class="lines" transform="translate(0 -.7)" fill="none" stroke="#f6f9fc" stroke-width="1.6" d="${symbol}"/>
		</g>`;
	};
	return `<g transform="translate(170 52)">
		<circle cy="2" r="18.2" fill="url(#pad-bevel)"/><circle r="17.6" fill="#101318"/>
		<circle r="14.4" fill="url(#pad-dome)" stroke="#a2afba" stroke-width="1.5"/>
	</g>
	${target(active, 'View', button(138, 'M-5.3-4.7h7.5v6.6h-7.5ZM5.1-1.9v6.6h-7.5v-1'))}
	${button(202, 'M-5-3.8H5M-5 0H5M-5 3.8H5')}
	<g transform="translate(170 112)">
		<rect x="-13.6" y="-8.5" width="27.2" height="17" rx="8.5" fill="url(#pad-bevel)"/>
		<rect x="-12.3" y="-8" width="24.6" height="14.7" rx="7.4" fill="url(#pad-rubber)" stroke="#0a0b0f" stroke-width="1.3"/>
		<path d="M-5-1V3H5V-1M0 0V-5M-2.5-2.5L0-5L2.5-2.5" fill="none" stroke="#e4edf4" stroke-width="1.35"/>
	</g>`;
};

const stick = function(active: string, side: 'L' | 'R', x: number, y: number) {
	const selected = active === side + '3';
	const direction = ['↑', '→', '↓', '←'].findIndex(d => active === side + 'S' + d);
	const arrow = direction < 0 ? '' : `<path pointer-events="none" transform="translate(0 -2) rotate(${direction * 90})" d="M0 12v-26m-8 8 8-9 8 9" fill="none" stroke="#ffbf5b" stroke-width="4"/>`;
	return target(active, side + '3', `<g transform="translate(${x} ${y})">
		<circle r="33" fill="url(#pad-bevel)"/>
		<circle cy="-.6" r="31.2" fill="url(#pad-well)"/>
		<ellipse cy="5" rx="30" ry="27" fill="url(#pad-shadow)"/>
		<circle cy="1" r="22.2" stroke="#050609" stroke-width="1.6" fill="#101318"/>
		<circle class="part" cy="-2" r="21" fill="url(#pad-rubber)" stroke="#69727c" stroke-width="1.2"/>
		<circle cy="-2" r="18.6" stroke="${selected ? '#93600c' : '#6b7680'}" stroke-width="1.65" stroke-dasharray=".22 2.85" fill="none" opacity=".92"/>
		<circle cy="-2" r="15.5" fill="${selected ? 'url(#lit)' : 'url(#pad-concave)'}" stroke="${selected ? '#b06b17' : '#13171b'}" stroke-width="1.1"/>
		<path d="M-12 8Q0 20 12 8" fill="none" stroke="#d2e1ee" stroke-width=".74" opacity=".24"/>
		${arrow}
	</g>`, side + 'S click');
};

const directions = [
	['↑', 'up', '#444b51', '#969fa7', '#78848e', '#363e46'],
	['→', 'right', '#2b3036', '#6a727c', '#363b42', '#343b42'],
	['↓', 'down', '#16191f', '#434a51', '#32373b', '#4c555e'],
	['←', 'left', '#24292f', '#272d32', '#737e89', '#394047'],
] as const;

const dpad = function(active: string) {
	const arms = directions.map(function([key, name, rim, left, right, face], index) {
		return target(active, 'D' + key, `<g transform="rotate(${index * 90})">
			<path d="M0 0L-18.9-18.9A26.7 26.7 0 0 1 18.9-18.9Z" fill="${rim}"/>
			<path d="M-18.9-18.9L-8.5-24.7V-8.5Z" fill="${left}"/>
			<path d="M18.9-18.9L8.5-24.7V-8.5Z" fill="${right}"/>
			<path class="part" d="M-8.5-24.5Q0-27.3 8.5-24.5V-8.5L0 0L-8.5-8.5Z" stroke="#13171a" stroke-width=".65" fill="${face}"/>
			<path d="M-8.5-24.5Q0-27.3 8.5-24.5" stroke="#a4aeb7" fill="none" stroke-width="1.2" opacity=".67"/>
		</g>`, 'D-pad ' + name);
	});
	return `<g transform="translate(127 137)">
		<circle r="32" fill="url(#pad-bevel)"/><circle r="30.2" fill="#06080b"/>
		<circle cy="-.5" r="26.5" fill="url(#pad-rubber)" stroke="#42494f"/>
		${arms.join('')}
		<rect x="-8.4" y="-8.4" width="16.8" height="16.8" fill="url(#pad-concave)" pointer-events="none"/>
	</g>`;
};

const faces = [
	['Y', 262, 60, '#ffdc28'], ['X', 233, 89, '#40b3ff'],
	['B', 291, 89, '#ff554c'], ['A', 262, 118, '#86e841'],
] as const;

const controller = function(active: string) {
	const buttons = faces.map(function([name, x, y, color]) {
		return target(active, name, `<g transform="translate(${x} ${y})">
			<circle r="17" fill="url(#pad-bevel)"/>
			<circle r="15.6" fill="#060709"/>
			<circle class="part" r="14.2" cy="-1.1" fill="url(#pad-dome)" stroke="#5d666e" stroke-width=".95"/>
			<path d="M-11-8Q-1-20 11-8Q0-12-11-8" fill="#f7ffff" opacity=".31"/>
			<text y="5.5" style="font:bold 20px Arial,sans-serif;fill:${active === name ? '#171b20' : color}">${name}</text>
		</g>`);
	});
	return finishes + shoulders(active) + shell + center(active)
		+ stick(active, 'L', 78, 89) + stick(active, 'R', 213, 137) + dpad(active) + buttons.join('');
};

type Keycap = string | readonly [string, number];
const rows: readonly (readonly Keycap[])[] = [
	[...'1234567890-=', ['Backspace', 2]],
	[['Tab', 1.5], ...'QWERTYUIOP[]\\'],
	[['Caps', 1.8], ..."ASDFGHJKL;'", ['Enter', 1.7]],
	[['Shift', 2.3], ...'ZXCVBNM,./', ['Shift', 2.2]],
	[['', 1.4], ['', 1.3], ['Space', 6.1], ['', 1.7], ...'←↑↓→'],
];

const keyboard = function(active: string) {
	let board = `<defs>${gradient('key', '#425a6e', '#253b50')}${gradient('grip', '#2a3f50', '#102131')}${gradient('shell', '#526574', '#172b3e')}</defs>
		<rect x="0" y="91" width="320" height="111" rx="6" fill="url(#grip)" stroke="#859fae"/>`;
	for (const [index, row] of rows.entries()) {
		const y = 97 + index * 20;
		let x = 6;
		for (const cap of row) {
			const [key, size] = typeof cap === 'string' ? [cap, 1] as const : cap;
			const width = 21.2 * size - 2;
			const shape = `<rect class="part" x="${x}" y="${y}" width="${width}" height="17.7" rx="2.5" fill="url(#key)" stroke="#89a7ba" stroke-width=".85"/>
				<text x="${x + width / 2}" y="${y + 12.8}" font-size="11.3">${key === 'Backspace' ? 'BACK' : key.toUpperCase()}</text>`;
			board += key ? target(active, key, shape) : shape;
			x += width + 2;
		}
	}
	return board + `<g transform="translate(160 3)">
		<path d="M-28 32Q-28 0 0 0Q28 0 28 32V48Q28 81 0 81Q-28 81-28 48Z" stroke="#a3b7c6" stroke-width="1.5" fill="url(#shell)"/>
		${target(active, 'Mouse0', '<path class="part" d="M-25 35Q-27 4-2 3v32z" fill="url(#key)" stroke="#91b3c7"/>', 'Left mouse')}
		${target(active, 'Mouse2', '<path class="part" d="M25 35Q27 4 2 3v32z" fill="url(#key)" stroke="#91b3c7"/>', 'Right mouse')}
		${target(active, 'Mouse1', '<rect class="part" x="-4" y="12" width="8" height="16" rx="4" fill="#0a1722" stroke="#819eaf"/>', 'Middle mouse')}
		<path d="M-10 65Q0 72 10 65" stroke="#a3bcca" fill="none"/>
	</g>`;
};

export const controlDiagram = function(device: 'keys' | 'pad', active: string): string {
	const pad = device === 'pad';
	const frame = pad ? 'class="xpad" viewBox="0 -14 340 254"' : 'viewBox="0 0 320 202"';
	return `<svg xmlns="http://www.w3.org/2000/svg" ${frame} stroke-linejoin="round" stroke-linecap="round">
		<defs>${gradient('lit', '#ffe69b', '#ffa136')}</defs>
		${pad ? controller(active) : keyboard(active)}
	</svg>`;
};
