# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy==2.5.5", "scipy==1.18.1"]
# ///
"""Render the original Sunbell Express score.

Run `uv run music/score.py title` from sunbell/ with FFmpeg (libmp3lame) on PATH.
Pass title, 0 through 5, or endless. Each invocation renders one stereo MP3.
The game ships the rendered tracks. Python, uv and FFmpeg are only for editing.

The tempo clock counts eighth notes. Each measure begins with a diatonic
chord degree. A digit 1..7 is a scale tone, a..g is the next octave up,
a dash holds a note, and a dot rests. Coordinates in perform are measured
in these pulses. Keep the track root, tempo and number of pulses in sync
with src/audio.ts for tuned effects and seamless playback.
"""

import argparse
import functools
import math
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, oaconvolve, sosfilt

S = 44100
tau = 2 * np.pi
rng = np.random.default_rng(seed=478)


def band(x, low=65, high=16500):
    return sosfilt(butter(2, [low, high], "bandpass", fs=S, output="sos"), x).astype("f")


def env(t, attack, decay, duration, release):
    return (
        np.minimum(1, t / attack) ** 0.78
        * np.exp(-t / decay)
        * np.exp(-np.maximum(t - duration, 0) / release)
    )


def noise(size, lo, hi):
    out = band(rng.standard_normal(size, dtype=np.float32), lo, hi)
    return out / np.std(out)


@functools.lru_cache(512)
def voice(name, key, duration):
    f = 440 * 2 ** ((key - 69) / 12)
    w = tau * f
    t = np.arange(round((duration + 1.15) * S), dtype=np.float32) / S
    n = t.size
    phase = t * w
    y = np.zeros_like(t)

    def harmonics(strength, phase, decay=0.0):
        out = np.zeros_like(t)
        for j, v in enumerate(strength):
            if (j + 1) * f < 17000:
                out += v * np.sin(phase * (j + 1)) * np.exp(-t * j * decay)
        return out

    if name in ("mandolin", "pizz", "bass", "guitar", "koto"):
        # Modal synthesis with pick position, inharmonic tension, and age-dependent damping
        tone, release, drop, pluck, position = {
            "mandolin": (1.4, 0.08, 1.25, 0.20, 0.18),
            "pizz": (0.35, 0.085, 0.98, 0.14, 0.26),
            "bass": (1.05, 0.080, 0.51, 0.05, 0.22),
            "guitar": (1.15, 0.055, 0.85, 0.10, 0.31),
            "koto": (1.48, 0.165, 1.15, 0.25, 0.115),
        }[name]
        # Light initial tension overshoot
        strike = 0.005 if name != "koto" else 0.018
        phase = w * (t + strike * 0.064 * (1 - np.exp(-t / 0.064)))
        for k in range(1, min(17, int(15500 / f))):
            gain = (
                np.sin(k * np.pi * position)
                / np.sin(np.pi * position)
                * (0.72 + 0.28 * np.cos(0.55 * k))
                * k ** (-1.27)
            )
            if name in ["bass", "pizz"] and k == 2:
                gain *= 1.4
            mode = phase * (k + 0.00010 * k**3) + 0.20 * np.sin(k * 3)
            part = np.sin(mode)
            if name == "mandolin":
                part = 0.58 * part + 0.48 * np.sin(mode * 1.0028 + 0.28)
            y += part * gain * np.exp(-t * (k - 1) * drop)
        y += pluck * noise(n, 520, 5500) * np.exp(-t / 0.011)
        y *= env(t, 0.003, tone, duration, release)
        y *= 1.12 if name == "pizz" else 0.95
    elif name in ("glass", "steel", "piano", "kalimba"):
        modes = {
            "glass": [
                (1, 1, 1.0),
                (2.01, 0.24, 0.58),
                (3.02, 0.05, 0.55),
                (5.45, 0.14, 0.22),
                (8.76, 0.03, 0.12),
                (12.6, 0.018, 0.07),
            ],
            "steel": [
                (1, 1, 0.61),
                (1.992, 0.38, 0.4),
                (2.994, 0.42, 0.32),
                (4.16, 0.14, 0.058),
                (5.096, 0.11, 0.12),
                (7.482, 0.04, 0.09),
            ],
            "piano": [
                (1, 1, 0.92),
                (2.001, 0.4, 0.62),
                (3.002, 0.18, 0.36),
                (4.004, 0.08, 0.21),
                (5.009, 0.042, 0.14),
                (6.015, 0.035, 0.09),
            ],
            "kalimba": [
                (1, 0.95, 0.39),
                (1.997, 0.19, 0.28),
                (2.993, 0.14, 0.14),
                (5.89, 0.14, 0.15),
                (8.94, 0.033, 0.055),
            ],
        }[name]
        for ratio, gain, dec in modes:
            if ratio * f < 17000:
                y += np.cos(phase * ratio) * np.exp(-t / dec) * gain
        y += 0.068 * noise(n, 700, 4200) * np.exp(-t / 0.011)
        y *= env(t, 0.0038, 8, duration, 0.47 if name == "glass" else 0.14)
    elif name in ("flute", "reed", "horn", "whistle"):
        delay = 0.03 if name == "horn" else 0.014
        param = {
            "flute": ([1, 0.34, 0.22, 0.051, 0.025, 0.013], 0.078, 0.025),
            "reed": ([1, 0.21, 0.48, 0.06, 0.24, 0.03, 0.09, 0.01, 0.048], 0.019, 0.016),
            "whistle": ([1, 0.19, 0.055, 0.02], 0.057, 0.031),
            "horn": ([0.82, 0.57, 0.51, 0.28, 0.16, 0.065, 0.05, 0.025], 0.018, 0.012),
        }[name]
        harmon, breath, bend = param
        start = rng.uniform(-2, 2)
        vibrato = np.sin(5.32 * tau * t + start) * np.minimum(1, t / 0.32) * 0.0039
        phase = w * (t + bend * 0.045 * np.exp(-t / 0.045) + vibrato / (5.32 * tau))
        y += harmonics(harmon, phase, 0.15)
        y += noise(n, f * 1.12, min(8500, f * 7)) * (breath + 0.148 * np.exp(-t / 0.046))
        y *= env(t, delay, 2.7, duration, 0.043) * (0.9 + 0.048 * np.sin(5.32 * tau * t + 0.4))
    elif name == "pad":
        for j in range(4):
            p = w * (t * rng.uniform(0.994, 1.006) + 0.00015 * np.sin(t * 8 + j * 5)) + j * 1.3
            y += harmonics([1, 0.44, 0.33, 0.23, 0.19, 0.10, 0.089, 0.062, 0.049], p, 0.045) * 0.35
        y *= env(t, 0.32, 7, duration, 0.31)
    elif name == "kick":
        y += np.sin(tau * (t * 65 + 2 * (1 - np.exp(-t / 0.021)))) * np.exp(-t / 0.105)
        y += 0.11 * noise(n, 100, 1450) * np.exp(-t / 0.038)
    elif name == "hat":
        y += noise(n, 6200, 14500) * np.exp(-t / 0.039) * 0.60
    elif name == "brush":
        y += noise(n, 720, 8900) * env(t, 0.036, 0.065, 0.2, 0.08) * 0.66
    elif name == "clack":
        y += noise(n, 380, 4600) * np.exp(-t / 0.021) * 0.42
        y += np.sin(tau * 645 * t) * np.exp(-t / 0.023) + np.sin(tau * 975 * t) * np.exp(-t / 0.015) * 0.65
    elif name == "snare":
        y += noise(n, 500, 10400) * np.exp(-t / 0.069) * 0.61
        y += np.sin(tau * 244 * t + 1.8 * (1 - np.exp(-t / 0.018))) * np.exp(-t / 0.067)
    elif name == "conga":
        y += noise(n, 230, 2300) * np.exp(-t / 0.036) * 0.22
        y += np.sin(tau * f * t + 1.28 * (1 - np.exp(-t / 0.018))) * np.exp(-t / 0.106)
    elif name == "swell":
        y += noise(n, 4800, 13300) * env(t, duration, duration, duration, 0.3)
    else:
        raise ValueError(name)
    y *= np.minimum(1, t / 0.001) * np.minimum(1, np.maximum(0, t[-1] - t) / 0.08)
    return y


# Voice leading / score
scale = [0, 2, 4, 5, 7, 9, 11]


def note(i):
    return root + 12 * (i // 7) + scale[i % 7]


def tone(c):
    return note("1234567abcdefgABCDEFG".index(c))


def play(name, key, at, length, level, pan=0, delay=0.008):
    d = round(length * step, 2)
    part = voice(name, key, d)
    start = round((at * step + rng.normal(0, delay)) * S) % N
    level *= rng.uniform(0.94, 1.06)
    pan = rng.uniform(-0.045, 0.045) + pan
    for channel, v in enumerate([1 - pan, 1 + pan]):
        amplitude = level * math.sqrt(v)
        first = min(N - start, len(part))
        out[channel, start : start + first] += part[:first] * amplitude
        if first < len(part):
            out[channel, : len(part) - first] += part[first:] * amplitude


def phrase(pattern, name, at, level, pan=0, accent=1, octave=0):
    for i, c in enumerate(pattern):
        if c in "-.":
            continue
        length = 1
        while i + length < len(pattern) and pattern[i + length] == "-":
            length += 1
        play(
            name,
            tone(c) + octave,
            at + i + (swing if i % 2 else 0),
            length * 0.83,
            level * (accent if i == 0 else 0.94),
            pan,
        )


# Each measure contains a harmony and a line of scale degrees (1..7 and a..g)
def tune(s):
    return [(int(m[0]) - 1, m[1:]) for m in s.split()]


def order(a, b, c, turn=None):
    return tune(a) + tune(b) + tune(turn or a) + tune(c) + tune(b) + tune(a)


# 48-bar score. Meters and orchestration specific to each itinerary.
def score(track):
    if track == "title":
        return (
            62,
            186,
            0,
            "flute",
            "glass",
            "mandolin",
            order(
                "13-5a-b 5c-b7-- 6a-56-a 43---.2 13-5a-c 5b-75-- 26-42-6 55--.21",
                "4d-caa5 1c--.ab 3c-b7-5 66--.35 4a--d-c 2b-6a-4 5b-a75- 1a---.5",
                "6c--b-a 3g--.fe 4d-.a-6 1c--.32 2.4-6-a 4.6-a-d 5b--e-b 5e---.5",
                "13-5a-b 5c-b7-- 6a-56-c 4d-cab- 1c--a-5 57-56-- 24-62-4 55---21",
            ),
        )
    if track == "0":
        return (
            55,
            218,
            0.1,
            "whistle",
            "mandolin",
            "guitar",
            order(
                "15-a-bc5- 4a-6--4.- 13-5-a--c 5b7-5--.2 63-6-ab-c 4d.ca--6- 2b-a6-4-2 55---.3-4",
                "16.5-3-1- 3.57-b--c 4d--a-6-4 2.6-a--64 1c--b-a5- 57-5-b--5 4a-6-4-65 1a----.35",
                "2b-64-.6a 6c-a.6--c 4d-dc-a6- 5b---.7-a 3b-75-b-c 6a-63--5- 26-4.2-46 55--.21-2",
                "15-a-bc5- 4a-6--4.- 13-5-a--c 5b7-5--.2 63-6-ab-c 4d-.ed-c- 2b-a6-a-4 55---.3-4",
            ),
        )
    if track == "1":
        return (
            53,
            202,
            0.085,
            "steel",
            "flute",
            "kalimba",
            order(
                "1.5a-5-ca 5b--5-.7- 6.6a-6-ce 4d--ca--6 1.5a-5-35 5b--7-57- 2aa-6--4- 5.5--.3-4",
                "4.6a-d-c- 3.b5-3-57 2a--6-.64 1.53-.1-3 4.6a-d-c- 5.e7-5-7b 6c--a--5- 1.a--.-35",
                "66.6-3-56 3b--7-5-- 44.4-6-ad 1c--a-5-- 22-4-6--a 3.b-5-.7b 4d--a--6- 5b.7--.5-",
                "1.5a-5-ca 5b--5-.7- 6.6a-c-ef 4d--ca--6 1.5a-5-35 5b--7-.57 2a-6--4-2 5.5--.3-4",
            ),
        )
    if track == "2":
        return (
            57,
            206,
            0.045,
            "reed",
            "mandolin",
            "pizz",
            order(
                "63-66-5 2a-46-4 5.257-b 1a--5-- 43-46-a 37-53-2 2.424-6 55---.7",
                "1c--e-c 5b--75- 4a-cd-c 6a--.56 2b-64-6 4d-a6-4 5b-a7-5 13---.2",
                "4d-aa-6 6c-aa-5 5b-75-2 12-31-- 4.46a-6 2.24b-a 5.57b-d 5e--.7-",
                "63-66-a 2b-46-4 5.257-b 1c--a-- 4a-d6-a 37-53-2 2.424-6 55--.57",
            ),
        )
    if track == "3":
        return (
            63,
            153,
            0,
            "glass",
            "whistle",
            "piano",
            order(
                "6e--.ca-- 4d---a--6 15-a--b-c 57----.5- 6c--a-bc- 4d---.6-a 26-4-2--6 55-------",
                "2.2-4--6- 1a-5---.3 3.5-7--b- 6c-a--.56 4a-d--.ca 1e-c-.5-3 5b--7-5-2 6a------.",
                "4a---.4-6 3g---.e-b 2f--d-b-a 1e---.5-c 4d-a---64 63-a---53 2b-d--.6- 57------.",
                "6e--.ca-- 4d---a--6 15-a--b-c 57----.5- 6a--c-e-f 4d---.a-6 24-6-b-a4 55-------",
            ),
        )
    if track == "4":
        return (
            60,
            188,
            0.20,
            "piano",
            "reed",
            "koto",
            order(
                "6a-c-.65- 3.3-57--5 46-a--.6a 1c--5--32 26-4-.2-4 37-b--.75 4a-6-.4-6 55---.5-7",
                "1c-5-.a-b 6c-e-a--5 2.4-6-b-a 5b--7--57 4d-6-.a-c 1e-c-a--5 5.2-57-5- 6a----.5-",
                "2.24--6-a 3b-5-.7-b 4.46--a-c 3e-b--.5- 63-6-a--c 2d-a-.6-4 5b-7-.5-2 5.5--.3-5",
                "6a-ce.65- 3.3-57--5 46-a--.6a 1c--5--32 26-4-.2-4 37-b--.75 4a-6-.d-a 55---.5-7",
            ),
        )
    if track == "5":
        return (
            57,
            198,
            0,
            "horn",
            "flute",
            "mandolin",
            order(
                "15--a-bc- 4d--c-a-- 6e--c-.a- 5b---.5-7 1a-5-3--5 4d--c-a-6 2b-a-6--4 55----.3-",
                "6c---a--5 3b-7-5--- 4a--6-ad- 1e---.5-c 4d-c-a--6 2b-6-a-4- 57--5-b-- 1a----.35",
                "2d--.a-6- 6c--.e-ca 5b--.7-2- 13--51--- 2.24-6-a- 4.46-a-d- 5b--7-5-b 5e------.",
                "15--a-bc- 4d--c-a-- 6e--c-.a- 5b---.5-7 1a-5-3--5 4d--c-a-6 2b-d-6--4 55----.3-",
            ),
        )
    if track == "endless":
        return (
            58,
            252,
            0.055,
            "kalimba",
            "whistle",
            "guitar",
            order(
                "6a-aa.6-3 4d-ca.6-4 1c-aa5-3- 57--5-.57 6a-a6.3-5 4a-cd.6-a 2b-a6.4-2 55-57b--5",
                "1c5-cb-a- 57-5b7-5- 4a6-ad-c- 6e--ca-5- 26-46b-a- 3b-57b-c- 4d-ca6-4- 55---.5-7",
                "2b.b-64-2 4d.d-a6-4 6e.e-ca-6 5b--7-5-2 13-5-abc- 4d-6-acd- 5e-7-bag- 5e------5",
                "6a-aa.6-3 4d-ca.6-4 1c-aa5-3- 57--5-.57 6a-a6.3-5 4a-cd.6-a 2b-da.6-4 55-57b--5",
            ),
        )

    raise ValueError(f"Unknown track {track}")


def perform(track):
    global root, swing, N, step, out
    root, bpm, swing, lead, second, accompaniment, bars = score(track)
    step = 60 / bpm
    size = len(bars[0][1])
    N = round(step * size * len(bars) * S)
    out = np.zeros((2, N), dtype="f")
    for i, (deg, line) in enumerate(bars):
        section = i // 8
        j = i % 8
        at = i * size
        # A: theme; B: answer; A': ornamental duet; C: suspended interlude; B': tutti; A'': music-box reprise
        energy = [0.84, 0.92, 1, 0.84, 1, 0.68][section]
        main = [
            lead,
            second,
            lead,
            "flute" if lead != "flute" else "piano",
            second,
            "glass" if track != "3" else "piano",
        ][section]

        def inst(v, d, k, dur, lvl, p=0, *, at=at, energy=energy):
            play(v, k, at + d + (swing if d % 2 == 1 else 0), dur, lvl * energy, p)

        def percussion(v, d, lvl, key=57, p=0):
            inst(v, d, key, 0.7, lvl, p)

        melodyAmp = {
            "flute": 0.295,
            "whistle": 0.272,
            "koto": 0.355,
            "glass": 0.252,
            "piano": 0.306,
            "kalimba": 0.37,
            "reed": 0.23,
            "horn": 0.235,
            "mandolin": 0.35,
            "steel": 0.30,
        }[main]
        phrase(line, main, at, melodyAmp * energy, 0.05, 1.085)
        if section in (2, 4):
            phrase(line, "piano" if section == 4 else "pizz", at, 0.115, -0.17, 1.0, -12 if root >= 59 else 0)
            if j in (0, 2, 5, 7):
                phrase(line, "glass", at, 0.075, 0.28, 1.15, 12)
        # Close voicing in the octave around middle C
        notes = [deg + k for k in (0, 2, 4)]
        if section in (1, 3, 4) and deg in [1, 3, 5]:
            notes.append(deg + 6)
        chord = sorted([note(k) - 12 * ((note(k) - 49) // 12 - 1) for k in notes])
        if chord[0] > 61:
            chord = [chord[-1] - 12] + chord[:-1]
        if chord[0] > 58 and deg > 0:
            chord = [chord[-1] - 12] + chord[:-1]
        bass = note(deg)
        while bass > 46:
            bass -= 12
        if bass <= 33:
            bass += 12
        fifth = bass + 7 if bass < 40 else bass - 5
        if section in [1, 2, 3, 4] or track in ("3", "5"):
            for n, k in enumerate(chord):
                inst(
                    "pad",
                    n * 0.06,
                    k - 12 if n == 0 and k > 53 else k,
                    size - 0.67,
                    0.074 if section != 3 else 0.10,
                    [-0.53, 0.38, -0.15, 0.17][n],
                )
        # moving bass, arpeggios and the backbeat
        inst("bass", 0, bass, 3.35 if section != 5 else 2.4, 0.46)
        if section not in (3, 5):
            lowpos = 3 if size == 6 else 3 if track == "1" else 4
            inst("bass", lowpos, fifth if j % 2 == 0 else bass + 12, 1.45, 0.285, -0.06)
            if j % 2 == 1:
                inst("bass", size - 1, bass + 12 if j < 7 else fifth, 0.72, 0.255)
        if size == 6:
            # Lilt against the pulse
            for k in [1, 2, 4, 5]:
                inst(
                    accompaniment, k, chord[[0, 1, 2, 0, 2, 1][k]], 1.1, 0.171 if k % 3 == 1 else 0.128, -0.37
                )
            if section in (1, 2, 4):
                for k in [1, 4]:
                    for idx, key in enumerate(chord[:3]):
                        inst("guitar", k + 0.027 * idx, key, 0.63, 0.085, 0.48)
        elif track == "1":
            for k in [0, 3, 6]:
                inst("kalimba", k, chord[0], 1, 0.19, -0.35)
                inst("kalimba", k + 0.05, chord[1 if k == 3 else 2], 1, 0.15, -0.25)
            if section != 5:
                for k in [2, 5, 7]:
                    for idx, key in enumerate(chord[:3]):
                        inst("guitar", k + idx * 0.02, key, 0.65, 0.10, 0.35)
        else:
            arp = [0, 2, 1, 2, 0, 1, 2, 1] if j % 2 == 0 else [0, 1, 2, 1, 0, 2, 1, 2]
            for k, idx in enumerate(arp):
                if section == 5 and k % 2 == 1:
                    continue
                if section in (0, 3) and k in (0, 4):
                    continue
                if track == "4" and k in (3, 5):
                    continue
                inst(
                    accompaniment,
                    k,
                    chord[idx] + (12 if k == 5 and j % 4 == 1 else 0),
                    1.52 if track in ["3", "4"] else 0.85,
                    0.106 if k % 2 else 0.142,
                    -0.38,
                )
            if section in (1, 2, 4):
                for k in [2, 6]:
                    for idx, key in enumerate(chord[:3]):
                        inst("pizz" if track != "4" else "guitar", k + idx * 0.019, key, 0.68, 0.072, 0.42)
        # Answer figure, bell toll and occasional lifted harmony.
        if j in (3, 7) and section != 5:
            for m, k in enumerate([0, 1, 2, 1]):
                inst(
                    "glass" if main != "glass" else "kalimba",
                    size - 2 + m * 0.5,
                    chord[k] + 12,
                    0.45,
                    0.074,
                    0.46,
                )
        if j == 0 and section in [0, 3, 5]:
            inst("glass", 0, note(deg) + 12, 2.9, 0.11, 0.24)
        if section == 3:
            above = chord[-1] + (12 if chord[-1] < 65 else 0)
            inst("horn", 0.13, above, size - 1, 0.094, -0.45)
        if section in (1, 2, 4) or (section == 0 and track not in ["title", "3"]):
            inst("kick", 0, 60, 0.8, 0.31)
            if size == 6:
                percussion("brush", 3, 0.091, p=0.25)
                percussion("clack", 3, 0.089, p=0.13)
                for k in (2, 5):
                    percussion("hat", k, 0.049, p=-0.42)
            elif track == "1":
                for k in (1.5, 4, 5):
                    percussion("conga", k, 0.14, 52 if k == 4 else 58, 0.34)
                for k in (2, 6):
                    percussion("clack", k, 0.13, p=-0.26)
            elif track == "3":
                percussion("brush", 4, 0.11, p=0.22)
            elif track == "4":
                for k in (2, 6):
                    percussion("brush", k, 0.12, p=0.41)
                for k in (0, 3, 4, 7):
                    percussion("hat", k, 0.045, p=0.26)
            elif track == "5":
                for k in (3, 4, 7):
                    percussion("conga", k, 0.15, 45 if k == 4 else 50, -0.25)
                percussion("snare", 4, 0.09, p=0.17)
            else:
                percussion("kick", 4, 0.23)
                for k in (2, 6):
                    percussion("snare", k, 0.11, p=0.24)
                    percussion("clack", k, 0.075, p=-0.11)
            if section in (2, 4) and track != "3":
                for k in range(size):
                    percussion("hat", k, 0.032 if k % 2 == 0 else 0.053, p=-0.41)
            if j == 7:
                inst("swell", size - 3, 60, 3, 0.097, -0.27)
    print("Synthesized", track, N, N / S, flush=True)
    # stereo early reflections and decay
    wet = np.mean(out, axis=0)
    for chan in [0, 1]:
        t = np.arange(2 * S) / S
        impulses = band(rng.standard_normal(2 * S, dtype="f"), 205, 6900)
        impulses *= np.exp(-t / (0.345 if track in ("3", "5") else 0.257)) * np.minimum(
            1, np.maximum(0, t - 0.025) / 0.032
        )
        impulses /= np.linalg.norm(impulses)
        for delay, gain in [(0.034, 0.22), (0.059, 0.18), (0.082, 0.16), (0.127, 0.12)]:
            impulses[int(S * (delay + rng.uniform(-0.005, 0.005)))] += gain
        reverb = oaconvolve(wet, impulses, mode="full")
        reverb[: len(reverb) - N] += reverb[N:]
        out[chan] += reverb[:N] * (0.31 if track in ["3", "5"] else 0.237)
        out[chan] = band(out[chan], 38, 15000)
    out = np.tanh(out * (0.165 / np.sqrt(np.mean(out**2)))) * 0.875
    # Guard 250 ms either side for a sample-accurate seamless loop.
    out = np.hstack([out[:, -S // 4 :], out, out[:, : S // 4]])
    dst = Path(__file__).resolve().parents[1] / "public" / "audio" / f"{track}.mp3"
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "f32le",
            "-ar",
            str(S),
            "-ac",
            "2",
            "-i",
            "-",
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "112k",
            "-metadata",
            "artist=DeeGee Games",
            "-metadata",
            "album=Sunbell Express",
            "-metadata",
            "title="
            + {
                "title": "The Sunbell Express",
                "0": "Buttercup Vale",
                "1": "Coral Keys",
                "2": "Cider Ridge",
                "3": "Snowcap Station",
                "4": "Lantern Quay",
                "5": "Dawn Spire",
                "endless": "The Long Route",
            }[track],
            dst,
        ],
        input=out.T.tobytes(),
        check=True,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Render one Sunbell Express track.")
    parser.add_argument("track", choices=["title", *"012345", "endless"])
    perform(parser.parse_args().track)
