import type { Line } from './campaign';

type Brush = CanvasRenderingContext2D;
const ink = function (c: Brush, color: string, path: string) {
	c.fillStyle = color;
	c.fill(new Path2D(path));
};

// Hand-drawn cels use the 320 × 320 coordinates of each portrait in crew.webp.
// Leave the visor, headset, hair and other painted details in place.
const blink = function (c: Brush, id: number) {
	switch (id) {
		case 0:
			ink(c, '#845856', 'M103 125 Q117 99 145 116 L147 129 Q122 138 108 135 Z M175 111 Q201 91 216 115 L211 124 Q194 130 174 121 Z');
			ink(c, '#201a2c', 'M102 124 Q118 133 144 121 Q121 137 102 124 M173 117 Q195 123 217 112 Q202 128 173 117');
			break;
		case 1:
			ink(c, '#a75116', 'M117 107 Q138 84 155 98 L155 101 L120 110 Z M191 94 Q206 76 226 94 L224 97 L191 97 Z');
			ink(c, '#301318', 'M116 106 Q132 95 154 99 Q134 99 116 106 M191 94 Q211 87 226 96 Q208 92 191 94');
			break;
		case 2:
			ink(c, '#df8858', 'M113 136 Q127 115 146 119 Q155 125 153 143 L124 149 L113 141 Z M197 124 Q213 106 235 128 L228 141 L201 139 Z');
			ink(c, '#341720', 'M109 136 Q127 147 152 132 Q134 148 117 141 L111 143 L115 140 Z M199 129 Q219 138 237 126 L232 131 L236 133 L230 133 Q215 141 199 129');
	}
};

const speak = function (c: Brush, id: number, wide: boolean) {
	switch (id) {
		case 0:
			ink(c, '#461a25', wide ? 'M146 163 Q164 151 184 159 Q170 187 146 163' : 'M146 163 Q170 154 184 159 Q177 172 146 163');
			ink(c, '#ffe8ce', 'M151 162 Q168 156 181 159 Q175 161 151 162');
			if (wide) ink(c, '#df7363', 'M154 167 Q169 163 176 168 Q166 177 154 167');
			break;
		case 1:
			ink(c, '#30151b', wide ? 'M141 160 L216 150 Q192 195 141 160' : 'M141 160 L216 150 Q199 176 141 160');
			ink(c, '#f2c7a7', 'M148 160 Q180 148 211 151 L207 156 Q174 156 151 163 Z');
			if (wide) ink(c, '#b05449', 'M161 169 Q189 161 199 167 Q183 180 161 169');
			break;
		case 2:
			ink(c, '#411822', wide ? 'M167 194 Q176 170 194 193 Q181 214 167 194' : 'M166 195 Q180 177 194 193 Q180 199 166 195');
			ink(c, '#f7d3bb', wide ? 'M172 189 Q178 181 188 188 Z' : 'M172 191 Q181 185 188 190 Z');
			if (wide) ink(c, '#e2746c', 'M170 195 Q180 191 190 195 Q182 205 170 195');
	}
};

// A short run of mouth poses at 12 fps per word, with room for punctuation.
const cadence = function (words: string) {
	if (!words) return [];
	return words.split(/\s+/).flatMap(function (word) {
		const poses = [1, 2, 1, 0, 1, 2, 1].slice(0, Math.ceil(word.length * 0.7) + 1);
		return poses.concat(/[.,?!…]$/.test(word) ? [0, 0, 0] : [0]);
	});
};

export const createPortrait = function () {
	const face = document.createElement('canvas');
	face.width = face.height = 320;
	const c = face.getContext('2d');
	if (!c) throw new Error('Missing portrait canvas');
	let id = 0;
	let words = '';
	let poses: number[] = [];
	let age = 0;
	let last = -1;
	face.className = 'face';
	return {
		face,
		cue([speaker, line]: Line = [0, ''], restart = false) {
			if (restart || speaker !== id || line !== words) {
				id = speaker;
				words = line;
				poses = cadence(line);
				face.className = 'face face-' + id;
				age = 0;
				last = -1;
				c.clearRect(0, 0, 320, 320);
			}
			return face;
		},
		advance(dt: number) {
			age += dt;
			const frame = Math.floor(age * 12);
			const mouth = poses[frame] ?? 0;
			const shut = (age + 1.65 + id * 0.51) % 3.83 < 0.13;
			const pose = id === 3 ? frame : mouth + (shut ? 3 : 0);
			if (last === pose) return;
			last = pose;
			c.clearRect(0, 0, 320, 320);
			if (id === 3) {
				const glow = c.createRadialGradient(171, 150, 3, 171, 150, 42 + mouth * 10 + Math.sin(age * 4) * 6);
				glow.addColorStop(0, '#fff');
				glow.addColorStop(0.35, '#ff6fcbba');
				glow.addColorStop(1, '#ff148200');
				c.fillStyle = glow;
				c.fillRect(100, 80, 142, 140);
				c.strokeStyle = '#ffb4e0';
				c.lineWidth = 3;
				for (const start of [age * 2, age * 2 + Math.PI]) {
					c.beginPath();
					c.arc(171, 150, 44 - mouth * 2, start, start + 1.35);
					c.stroke();
				}
				return;
			}
			if (shut) blink(c, id);
			if (mouth) speak(c, id, mouth === 2);
		},
	};
};

export type Portrait = ReturnType<typeof createPortrait>;
