const cues = {
	select: [480],
	build: [360, 540, 720],
	move: [270, 410],
	held: [330, 494, 659],
	loss: [230, 178, 115],
	won: [330, 494, 659, 830, 988],
};

export const createAudio = function () {
	let audio: AudioContext | undefined;
	return {
		play(name: keyof typeof cues) {
			if (!window.AudioContext) return;
			audio ??= new AudioContext();
			if (audio.state === 'suspended' && navigator.userActivation.isActive) void audio.resume();
			if (audio.state !== 'running') return;
			const ctx = audio;
			cues[name].forEach(function (frequency, index) {
				const start = ctx.currentTime + index * 0.085;
				const tone = ctx.createOscillator();
				const volume = ctx.createGain();
				tone.type = name === 'loss' ? 'triangle' : 'sine';
				tone.frequency.value = frequency;
				const duration = name === 'select' ? 0.08 : 0.27;
				volume.gain.setValueAtTime(0, start);
				volume.gain.linearRampToValueAtTime(0.07, start + 0.008);
				volume.gain.exponentialRampToValueAtTime(0.0001, start + duration);
				tone.connect(volume).connect(ctx.destination);
				tone.start(start);
				tone.stop(start + duration);
			});
		},
		async dispose() { await audio?.close(); },
	};
};
