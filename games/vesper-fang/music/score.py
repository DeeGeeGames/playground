# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy==2.5.5", "scipy==1.18.1"]
# ///
"""Render Vesper Fang's original music with 'uv run music/score.py' and FFmpeg.

Each score gives tempo, tonic, scale, harmonic rhythm (one degree per bar)
and eight-bar melodies. 1..7 and a..g are ascending octaves of the scale.
Each slot is an eighth note. '-' sustains and '.' rests. Tails and room
reflections wrap around the loop, with guard audio for MP3 decoding.
"""
import functools
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, oaconvolve, sosfilt

S = 44100
tau = np.pi * 2
minor = (0, 2, 3, 5, 7, 8, 10)
dark = (0, 1, 3, 5, 7, 8, 10)
bright = (0, 2, 3, 5, 7, 9, 10)
harmonic = (0, 2, 3, 5, 7, 8, 11)

# Melody A, answer B. The last battle returns to the title's descending motif.
scores = {
    "title": (75, 38, minor, "116411751164", [
        "5--.431. ..5-7--. a---.c-b a--54--. ..1--.3- 5---..43 2--..27- 5-------",
        "5----..7 a--bc--- .b-a..75 4---3--.",
    ]),
    "0": (140, 38, minor, "11671145" "11674561" "46617545" "11674571", [
        "5---.431 ..5-7--. a---.c-b a--54--. 5-a---.7 .53-1--. ..4434-5 2----.34",
        "4-a-.a-b c---a-75 6--54--3 5--.1-.. 7-.54--3 .2-5-..3 4--5.4-a 5----...",
    ]),
    "1": (152, 40, dark, "12147121" "12147121" "66452171" "12142171", [
        "1-.1.2-3 42--...2 1-.1.5-4 3-1-4--- 7--4-2.4 3--.1-.1 2-3-2-7- 1---.5-4",
        "6-a-c-a- ..65-4-3 4-.4-a-. 5---..43 2---.3-2 1-.1-..3 4--72--. 1-------",
    ]),
    "2": (126, 43, bright, "17451471" "17534171" "34513745" "17451471", [
        ".53-45-. 7---.52- .4-a--7- 5----... .315-a-- b-a--7-5 4---.2-3 1---..12",
        "3---.5-- 4-a--7-. b--57--- a---...a c-..g-e- d---b-a- 7--45--4 2-------",
    ]),
    "3": (158, 45, minor, "16471157" "16471357" "33456671" "16474571", [
        "1--.5-.7 a--5-4-3 4-a--a-b g-ed-b-g a----.5- 3-1-35-4 2---.357 4--32---",
        "3-57-c-- b-a--5-. 4-a-a--- 5---.c-b a--.c--b a--.5--4 2-7-42-7 1-------",
    ]),
    "boss": (173, 37, harmonic, "11561645" "11561645" "66433551" "11564151", [
        "5-5-..43 1-7a-.1- 2--75-.2 .6-54-3- 1---..1- 65-6-..5 4-a-6-4- 5--72---",
        "6---a-5- 6--54--3 4-.a--6- 3---..1- 3-.5.3-1 2----.57 a---7-52 1----...",
    ]),
    "empress": (164, 38, harmonic, "11641145" "11645161" "65415145" "11644551", [
        "5---.431 ..5-7--. a---.c-b a--54--. 5-a-cba7 .53-1--. 4--a-6.4 5---..21",
        "6--5a--- 7.5-2--. 4-a-6--4 3-51-.31 2-7--5.2 3-15-..1 4-6-a-6- 7-5-2-7-",
    ]),
}


def filter_band(x, low, high):
    return sosfilt(butter(2, [low, high], "band", fs=S, output="sos"), x).astype("f")


def noise(length, low, high):
    y = filter_band(rng.normal(size=length), low, high)
    return y / y.std()


@functools.lru_cache(512)
def instrument(name, pitch, duration):
    t = np.arange(round((duration + 0.8) * S), dtype=np.float32) / S
    hz = 440 * 2 ** ((pitch - 69) / 12)
    a = tau * hz * t

    def envelope(attack, decay, release):
        return (1 - np.exp(-t / attack)) * np.exp(-t / decay - np.maximum(t - duration, 0) / release)

    def color(ph, modes, damping=0.0):
        out = np.zeros_like(t)
        for h, gain in enumerate(modes, 1):
            if hz * h < 16500:
                out += gain * np.sin(h * ph) * np.exp(-damping * t * h)
        return out

    if name in ("o-daiko", "chu", "shime", "rim"):
        # A struck membrane, its wooden shell, and a short, hard beater transient.
        drop, decay, edge = {
            "o-daiko": (62, 0.325, 0.55), "chu": (82, 0.22, 0.60),
            "shime": (52, 0.13, 0.82), "rim": (15, 0.05, 1.0),
        }[name]
        p = a - drop * 0.17 * np.exp(-45 * t)
        skin = np.sin(p) + 0.57 * np.sin(1.595 * p) + 0.27 * np.sin(2.138 * p)
        shell = 0.29 * np.sin(a * 2.71) + 0.17 * np.sin(a * 4.99) + 0.22 * np.sin(a * 3.87)
        strike = noise(t.size, 490, 5200) * np.exp(-t * 115) + 0.48 * noise(t.size, 120, 1170) * np.exp(-t * 30)
        y = np.tanh(1.35 * (skin + shell * np.exp(-t * 9) + edge * strike))
        y *= envelope(0.0006, decay, 0.13)
    elif name in ("crash", "chain"):
        y = noise(t.size, 6100, 17200) + 0.28 * noise(t.size, 3100, 7300)
        y *= envelope(0.002, 0.48 if name == "crash" else 0.032, 0.26)
    elif name in ("koto", "bass", "lute"):
        # A small tension release, sympathetically ringing courses, and a pick.
        f = {"koto": 0.16, "bass": 0.39, "lute": 0.118}[name]
        y = np.zeros_like(t)
        p = a - (0.001 if name == "koto" else 0.0004) * hz * tau * np.exp(-17 * t)
        for j in range(1, min(int(15400 / hz), 19)):
            gain = np.sin(np.pi * j * f) / (np.sin(np.pi * f) * j ** 1.26)
            phase = p * (j + 0.00014 * j ** 3)
            part = np.sin(phase) + 0.21 * np.sin(phase * 1.0029 + j)
            y += gain * part * np.exp(-t * j * (0.89 if name != "lute" else 2.35))
        y += 0.35 * noise(t.size, 910, 7300) * np.exp(-t * 172)
        y *= envelope(0.0015, 3, 0.18 if name == "koto" else 0.063)
        if name == "bass":
            y = np.tanh(y * 1.3)
    elif name == "flute":
        # Breath drives both the leading noise and irregular vibrato.
        vibrato = np.sin(tau * t * 5.23 + 0.32 * np.sin(t * 14))
        p = a + 0.00095 * tau * hz * np.exp(-34 * t) + 0.59 * vibrato * np.minimum(1, t * 3)
        y = color(p, [1, 0.37, 0.10, 0.065, 0.023, 0.021])
        y += noise(t.size, 1300, 4900) * (0.047 + 0.18 * np.exp(-t * 12))
        y *= (0.93 + 0.065 * vibrato) * envelope(0.022, 5, 0.095)
    elif name == "chorus":
        # Airy vowels for the Empress theme. Stagger entrances in a small choir.
        y = np.zeros_like(t)
        for k in range(6):
            p = a * (1 + (k - 2.5) * 0.003) + 0.43 * np.sin((31 + k) * t + k)
            part = np.zeros_like(t)
            formant = 590 + 38 * k
            for h in range(1, min(19, int(3600 / hz))):
                g = (0.66 if h == 1 else 0.0) + np.exp(-((h * hz - formant) / 180) ** 2)
                g += 0.37 * np.exp(-((h * hz - 1210) / 166) ** 2)
                g += 0.105 * np.exp(-((h * hz - 2710) / 340) ** 2)
                part += g * np.sin(h * p + k * 2.92)
            y += part * np.minimum(1, t * (9 + k)) / 2.6
        y *= envelope(0.035, 4.5, 0.18)
    elif name in ("bow", "stab", "brass"):
        modes = {
            "bow": [1, 0.54, 0.43, 0.16, 0.12, 0.20, 0.09, 0.04, 0.08, 0.04],
            "stab": [1, 0.85, 0.53, 0.44, 0.25, 0.19, 0.14, 0.15, 0.08, 0.075, 0.06],
            "brass": [0.85, 1, 0.62, 0.33, 0.18, 0.14, 0.08, 0.032],
        }[name]
        y = np.zeros_like(t)
        for i in range(5):
            p = a * (1 + 0.0028 * (i - 2)) + i * 1.34 + 0.28 * np.sin(t * (27 + i) + i)
            y += color(p, modes, 0.6 if name == "stab" else 0) * 0.42
        y += noise(t.size, 1450, 6000) * 0.04
        y *= envelope(*{"bow": (0.21, 7.1, 0.21), "stab": (0.015, 0.5, 0.059), "brass": (0.056, 2.1, 0.12)}[name])
    elif name == "bell":
        y = np.zeros_like(t)
        for h, gain in [(1, 1), (2, 0.52), (2.71, 0.35), (4.13, 0.21), (5.31, 0.08), (7.51, 0.12)]:
            y += gain * np.sin(a * h) * np.exp(-t * h * 0.86)
        y *= envelope(0.001, 6, 0.15)
    else:
        raise ValueError(name)
    return y * np.minimum(1, (t[-1] - t) * 60)


def render(track):
    global rng
    rng = np.random.default_rng(17260 + list(scores).index(track))
    instrument.cache_clear()
    bpm, root, scale, chords, phrases = scores[track]
    beat = 30 / bpm
    span = round(S * beat * len(chords) * 8)
    stereo = np.zeros((span, 2), dtype="f")
    send = np.zeros(span, dtype="f")
    title = track == "title"
    boss = track in ("boss", "empress")
    hard = track == "1" or boss
    light = track == "2" or title

    def note(degree):
        octave, index = divmod(degree - 1, 7)
        return root + octave * 12 + scale[index]

    def put(at, sound, pitch, length, gain, pan=0.0, wet=0.32):
        clip = instrument(sound, pitch, round(length * beat, 4))
        pos = round((at * beat + rng.uniform(-0.007, 0.007)) * S) % span
        x = clip * gain * rng.uniform(0.93, 1.06)
        for start, part in [(pos, x[:span-pos]), (0, x[span-pos:])]:
            stop = start + len(part)
            stereo[start:stop, 0] += part * np.sqrt(1 - pan)
            stereo[start:stop, 1] += part * np.sqrt(1 + pan)
            send[start:stop] += part * wet

    # Each movement has a separate drum score. Small strokes lead into bar lines.
    drums = {
        "0": ("D..mR.D.d..mR...", "D.m.R..m..D.R.t."),
        "1": ("D.d.R.m.D.m.R..t", "D..dR.d.m.D.Rt.t"),
        "2": ("D.....m.d..m..r.", "D..t..m.d...r..t"),
        "3": ("D..mR..m.D.dR..m", "D...R.m.D..tR.d."),
        "boss": ("D.mDR.t.D.m.R.dt", "D.D.R.ttD.d.RtDm"),
        "empress": ("D..dR.m.D.d.R.m.", "D.m.Rt.dm.DmR.d."),
    }
    for i, digit in enumerate(chords):
        at, bar, section = 8 * i, i % 8, i // 8
        d = int(digit)
        base = d if d < 5 else d - 7
        lively = section == 3 or (section == 1 and hard)
        if bar == 0:
            put(at, "crash", 48, 8, 0.06 if title else 0.10, -0.22)
            put(at, "bell", root + 12, 9, 0.24 if title else 0.13, 0.14, 0.52)
        for j, interval in enumerate([0, 4, 9]):
            put(at, "bow", note(base + 7 + interval), 8.2, [0.19, 0.14, 0.115][j], [-0.42, 0.41, 0.12][j], 0.49)
        if title:
            put(at, "bass", note(base), 7.2, 0.27)
            if i % 4 == 0:
                put(at, "o-daiko", 34, 5, 0.29)
        else:
            pattern = drums[track][bar % 2]
            if bar == 7:
                pattern = "D..mR.D.m.m.ttrt" if section != 2 else "D..mR...m..t..tt"
            for j, symbol in enumerate(pattern):
                if section == 2 and bar < 3 and j not in (0, 6, 12):
                    continue
                if symbol in "Dd":
                    put(at+j/2, "o-daiko", 35, 3, 0.65 if symbol == "D" else 0.44, 0, 0.13)
                if symbol in "Rm":
                    put(at+j/2, "chu", 43 if symbol == "R" else 41, 2, 0.44 if symbol == "R" else 0.33, -0.21)
                if symbol in "Rrt":
                    accent = 0.43 if boss or track == "1" else 0.28
                    put(at+j/2, "shime", 53, 1, accent if symbol == "R" else 0.21, 0.24)
                    put(at+j/2, "rim", 70, 1, 0.11 if symbol == "R" else 0.08, 0.38)
                    if track == "1" and symbol == "R":
                        put(at+j/2, "bell", 66, 0.51, 0.105, -0.36)
                if (hard or lively) and j % 2:
                    put(at+j/2, "chain", 50, 1, 0.068 if j % 4 == 1 else 0.037, -0.42)
            for j in ([0, 1.5, 3, 4.5, 6] if hard else [0, 3, 4, 6]):
                bass = note(base) + (12 if j == 3 else 0)
                put(at+j, "bass", bass, 1.26 if hard else 1.77, 0.45 if j in (0, 4) else 0.32, 0, 0.075)
            if lively or hard or track == "3":
                for j in ([0, 1.5, 3, 4, 5.5, 7] if hard else [0, 3, 4, 6.5]):
                    put(at+j, "stab", note(base + (11 if j in (1.5, 3, 6.5) else 7)), 0.77, 0.22, -0.35, 0.24)

        for j, interval in enumerate([0, 4, 7, 9, 4, 7, 9, 11] if bar % 2 == 0 else [7, 4, 9, 7, 11, 9, 4, 7]):
            if title and j in (1, 4, 6) or not light and not lively and j in (2, 5, 7):
                continue
            put(at+j, "lute" if hard else "koto", note(base + 7 + interval), 1.62, 0.149 if light else 0.117, 0.44, 0.42)

    for section in range(2 if title else 4):
        part = phrases[1 if section == 2 or title and section == 1 else 0].replace(" ", "")
        assert len(part) == (32 if title and section == 1 else 64)
        for i, symbol in enumerate(part):
            if symbol in ".-":
                continue
            degree = "1234567abcdefg".index(symbol) + 1
            pitch = note(degree) + 12
            n = 1
            while i + n < len(part) and part[i + n] == "-":
                n += 1
            at = section * 64 + i
            lead = "flute" if light or section == 2 else "brass" if hard or track == "3" else "koto"
            if section == 1 and not title:
                lead = "koto" if hard or track == "2" else "flute"
            if track == "empress" and section in (0, 3):
                lead = "chorus"
            up = lead in ("flute", "chorus") and root < 41 or track == "boss" and lead == "brass"
            put(at, lead, pitch + (12 if up else 0), n * 0.94, 0.32, -0.11, 0.51)
            if section == 3 or boss or section == 1 and not title:
                put(at, "koto", pitch + 12, n, 0.165, 0.2, 0.49)
            if title or section == 2:
                put(at+1.5, "bell", pitch + 12, n+1, 0.067, -0.48, 0.55)

    for ch in range(2):
        # Diffuse room response with discrete early reflections.
        t = np.arange(int(S * 2.4)) / S
        impulse = noise(t.size, 310, 6400) * np.exp(-t * 3.65) * np.minimum(1, t * 17)
        impulse[:round(0.03*S)] = 0
        impulse /= np.linalg.norm(impulse)
        for j, v in enumerate([0.48, 0.32, 0.21]):
            impulse[round(S * (0.039 + 0.019*j + ch * 0.011))] += v
        room = oaconvolve(send, impulse, mode="full")
        room[:room.size - span] += room[span:]
        stereo[:, ch] = filter_band(stereo[:, ch] + 0.65 * room[:span], 34, 16800)
    mix = 0.86 * np.tanh(0.172 * stereo / np.sqrt(np.mean(stereo ** 2)))
    padded = np.concatenate([mix[-S//4:], mix, mix[:S//4]])
    dest = Path(__file__).resolve().parents[1] / "public" / "music" / f"{track}.mp3"
    dest.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(S), "-ac", "2",
                    "-i", "-", "-codec:a", "libmp3lame", "-b:a", "112k", str(dest)],
                   input=padded.astype("<f").tobytes(), check=True)
    print(track, round(span / S, 3), dest.stat().st_size, flush=True)


if __name__ == "__main__":
    for key in sys.argv[1:] or scores:
        render(key)
