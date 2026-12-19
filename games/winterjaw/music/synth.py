"""Winterjaw instruments. Event times are seconds, pitches MIDI note numbers."""
import functools
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, oaconvolve, sosfilt

RATE = 32000
TAU = 2 * np.pi
rng = np.random.default_rng(812)
out = Path(__file__).resolve().parents[1] / "public" / "audio"


def timeline(seconds):
    return np.arange(round(RATE * seconds), dtype="f") / RATE


def band(wave, low, high):
    return sosfilt(butter(2, [low, high], "band", fs=RATE, output="sos"), wave).astype("f")


def noise(t, low, high):
    src = band(rng.standard_normal(t.shape, dtype="f"), low, high)
    return src / max(.0001, src.std())


def contour(t, points):
    return np.interp(t, np.linspace(0, t[-1], len(points)), points).astype("f")


def phase(frequency):
    return (np.cumsum(frequency, dtype="d") * (TAU / RATE)).astype("f")


def room(length, tail, wet, close):
    # Diffuse reflections plus three distinct rock faces in the distance.
    t = timeline(tail)
    impulse = noise(t, 180, 5200) * np.exp(-5.9 * t / tail)
    impulse[:round(.032 * RATE)] = 0
    impulse *= wet / np.linalg.norm(impulse)
    for dt, g in [(.125, .33), (.197, .5), (.409, .24)]:
        impulse[round((dt + rng.uniform(-.014, .014)) * RATE)] += g * wet
    impulse[0] = close
    return impulse[:length]


def mixdown(name, stereo, level, wet):
    # Wrap reflections and filter history into the next downbeat.
    guard = RATE // 4
    for channel in stereo:
        impulse = room(channel.size, 3.7, wet, 1)
        convolved = oaconvolve(channel, impulse)
        channel[:] = convolved[:channel.size]
        channel[:impulse.size-1] += convolved[channel.size:]
        channel[:] = band(np.pad(channel, (guard, 0), "wrap"), 32, 14800)[guard:]
    stereo *= level / stereo.std()
    stereo = .79 * np.tanh(stereo / .79)
    # Guard the loop boundaries against codec delay and padding.
    audio = np.pad(stereo, ((0, 0), (guard, guard)), "wrap")
    write(name, audio.T, 112)


def write(name, frames, kbps):
    print(name, round(len(frames) / RATE, 3), "sec / rms", round(20 * np.log10(frames.std()), 2),
          "dB / peak", round(np.max(np.abs(frames)), 3), flush=True)
    out.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac",
                    str(1 if frames.ndim == 1 else 2), "-i", "-", "-codec:a", "libmp3lame",
                    "-b:a", f"{kbps}k", "-map_metadata", "-1", str(out / (name + ".mp3"))],
                   input=frames.astype("<f").tobytes(), check=True)


@functools.lru_cache(320)
def instrument(part, key, duration):
    t = timeline(duration + .63)
    hz = 440 * 2 ** ((key - 69) / 12)
    sin, exp = np.sin, np.exp

    def envelope(attack, decay, release):
        return (1 - exp(-t / attack)) * exp(-t / decay - np.maximum(0, t-duration) / release)

    if part in ("harp", "lute", "glass"):
        # A string pair tied at the bridge. Damp the higher partials first.
        glass = part == "glass"
        wave = np.zeros_like(t)
        for i, weight in enumerate([1, .52, .26, .17, .12, .16, .1, .05, .025], 1):
            f = hz * i * (1 + (.003 if glass else .000061) * i * i)
            if f > 13600:
                continue
            a = TAU * f * t
            wave += weight * exp(-i * t * (.5 if glass else .99)) * (
                .74 * sin(a) + .26 * sin(a * 1.0019 + .4))
        wave += .21 * noise(t, 1600, 7000) * exp(-120 * t)
        wave += .14 * sin(TAU * 181 * t) * exp(-39 * t)
        return wave * envelope(.002, 1.5 if glass else .91, .043 if part == "lute" else .16)

    if part in ("drum", "tom", "stick", "seed", "rush"):
        if part in ("seed", "rush"):
            return (.38 * noise(t, 5200, 12800) + .11 * noise(t, 1900, 5300)) * (
                envelope(.001, .036, .02) if part == "seed" else envelope(.05, .8, .1))
        a = TAU * hz * (t - .013 * exp(-49 * t))
        wave = sin(a) + .47 * sin(a * 1.58) + .27 * sin(a * 2.12) + .21 * sin(a * 3.35)
        body = (.64 * noise(t, 130, 980) + .91 * noise(t, 990, 5900)) * exp(-44 * t)
        return np.tanh(1.42 * (wave + body)) * envelope(.0008, {"drum":.31, "tom":.16, "stick":.04}[part], .07)

    # Bow, horn, human vowel and breath. The pitch drifts slowly even on a drone.
    rate = rng.uniform(4.8, 5.45)
    depth = .007 if part in ("reed", "voice") else .0024
    scoop = .044 if part in ("reed", "horn") else .009
    a = phase(hz * (1 + depth * sin(rate * TAU * t) * (1 - exp(-3.7*t))
                    - scoop * exp(-32*t) + .0014 * noise(t, 1, 7)))
    if part == "reed":
        air = (.053 * noise(t, hz*1.65, hz*2.25) + .025 * noise(t, 3000, 6700))
        wave = sin(a) + .33 * sin(2*a) + .14 * sin(3*a) + .07 * sin(5*a) + air * (1 + 4 * exp(-21*t))
        return wave * (1 + .074 * sin(4.1*TAU*t)) * envelope(.032, 3.5, .083)

    # Two slightly detuned ranks, formants stay fixed between notes.
    attack, brightness, centers = {
        "voice": (.24, .78, (560, 1110, 2620)), "bow": (.23, .97, (390, 850, 1850)),
        "horn": (.088, .83, (335, 560, 1040)), "chop": (.011, .95, (490, 1050, 2050)),
    }[part]
    wave = np.zeros_like(t)
    for i in range(1, 19):
        gain = .33 if i == 1 else .08
        for j, center in enumerate(centers):
            gain += (1 - .34*j) * exp(-((i*hz-center) / (center*.26))**2)
        wave += gain * brightness**i / np.sqrt(i) * (
            sin(a*i + .36*i) + .6 * sin(a*i*1.002 + .76*i))
    if part in ("bow", "chop"):
        wave += .046 * noise(t, 530, 3800)
    return wave * envelope(attack, .23 if part == "chop" else 12,
                           .066 if part == "chop" else .19)
