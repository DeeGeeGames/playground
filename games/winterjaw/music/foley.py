"""Animal calls, weather loops, foley and small musical accents."""
import numpy as np
from scipy.signal import oaconvolve

from synth import RATE, TAU, band, contour, instrument, mixdown, noise, phase, rng, room, timeline, write


def call(voice, length):
    # Airflow drives an irregular vocal pulse through resonant cavities.
    freq, cavities, breath, jitter = {
        "howl": ([242, 372, 476, 495, 481, 452, 410, 415, 410, 388, 304], [550, 1030, 2630], .025, .007),
        "growl": ([83, 96, 91, 103, 87, 82], [392, 865, 1800], .31, .24),
        "snarl": ([140, 263, 179, 119], [456, 1340, 2400], .38, .15),
        "yelp": ([340, 719, 653, 379, 181], [774, 1640, 2930], .09, .059),
        "raven": ([493, 600, 594, 455, 391], [850, 1660, 2600], .18, .079),
        "gull": ([760, 1200, 1291, 1170, 890, 739], [1450, 2210, 3370], .07, .015),
    }[voice]
    t = timeline(length)
    pitch = contour(t, freq) * (1 + jitter * noise(t, 6, 42) + .012*np.sin(TAU * t * 4.7))
    a = phase(pitch)
    wind = noise(t, 220, 6400)
    if voice == "howl":
        src = np.sin(a) + .27 * np.sin(2*a) + .073 * np.sin(3*a)
    else:
        src = np.tanh(2.7 * np.sin(a) + .73 * np.sin(2*a + 1.2))
        src *= 1 + .36*np.sin(a * .5) + noise(t, 20, 113)*jitter
    src += breath * wind
    throat = sum(band(src, f*.86, f*1.16) * g for f, g in zip(cavities, (1.2, .83, .61)))
    env = contour(t, [0, .68, 1, .83, .85, .63, .46, 0] if voice == "howl" else [0, .94, 1, .7, .48, .54, .13, 0])
    return (.39 * src + throat) * env


def ambience():
    for name in ("pine", "ridge", "surf"):
        t = timeline(31)
        tracks = []
        for pan in [-1, 1]:
            wind = .68 + .23 * np.sin(TAU * t * 3 / 31 + pan*.3) + .16 * np.sin(TAU * t * 7 / 31)
            src = noise(t, 75, 430) * .29 + noise(t, 700, 6400) * .058
            if name == "surf":
                crest = (.5 + .5*np.sin(TAU*t*5/31 + pan*.27 + np.sin(TAU*t/31)))**2
                foam = .22 * noise(t, 500, 5600) + .39 * noise(t, 120, 650)
                src += crest * foam + .11 * noise(t, 2400, 11000) * np.roll(crest, RATE)
            if name == "ridge":
                src += .069 * noise(t, 540, 679) + .03 * noise(t, 1200, 1800)
            src *= wind
            # Join the noise tails to the head before the stereo reflections.
            n = RATE // 3
            src[:n] = np.linspace(0, 1, n) * src[:n] + np.linspace(1, 0, n) * src[-n:]
            tracks.append(src[:-n])
        stereo = np.stack(tracks)

        def place(y, second, level, pan):
            start = round(second * RATE)
            stereo[0, start:start+len(y)] += y * level * (1 - pan)
            stereo[1, start:start+len(y)] += y * level * (1 + pan)

        if name == "pine":
            for sec, center, pan in [(1, 2850, -.47), (6.4, 1870, .56), (13.9, 2540, -.19), (24, 2370, .64)]:
                for j in range(5):
                    u = timeline(rng.uniform(.049, .142))
                    chirp = np.sin(phase(contour(u, [1, 1.29, 1.14, .96]) * center * rng.uniform(.84,1.08)))
                    place(chirp * np.hanning(u.size), sec+.19*j, rng.uniform(.046, .094), pan)
        for sec, kind, pan in {
            "pine": [(10.3, "raven", .58), (11.5, "raven", .48)],
            "ridge": [(5.1, "raven", -.42), (21.8, "howl", .29)],
            "surf": [(6, "gull", -.54), (7.3, "gull", -.44), (19.4, "gull", .34)],
        }[name]:
            y = call(kind, 3 if kind == "howl" else rng.uniform(.34, .71))
            place(y, sec, .19 if kind != "gull" else .107, pan)
        mixdown(name, stereo, .029 if name == "pine" else .034, .34)


def effects():
    bank = [timeline(.15)*0]

    def cue(name, length, peak, count=1, wet=.16):
        first = sum(map(len, bank)) / RATE
        print(name, round(first, 3), length, count)
        for _ in range(count):
            src = np.zeros(round(length * RATE), dtype="f")

            def layer(y, offset=0, level=1):
                start = round(offset * RATE)
                span = min(len(y), len(src) - start)
                src[start:start+span] += level * y[:span]

            def swish(offset, duration, low, high, level, attack=.28):
                t = timeline(duration)
                u = t / duration
                env = np.interp(u, [0, attack*.5, attack, .5+attack*.5, 1], [0,.34,1,.19,0])
                layer(env * noise(t, low, high), offset, level)

            def knock(offset, weight, pitch=139, length=.2):
                t = timeline(length)
                wave = np.sin(phase(pitch * (.61 + 1.4 * np.exp(-36*t))))
                layer(wave * (1-np.exp(-560*t)) * np.exp(-19*t), offset, weight)

            if name in ("move", "select", "back", "open", "heal", "claim", "level"):
                notes = {"move":[74], "select":[69,74], "back":[62,57], "open":[50,57,65],
                         "heal":[62,69,72,74], "claim":[38,50,57,62,65,69,74],
                         "level":[62,69,74,77,81]}[name]
                for i, note in enumerate(notes):
                    offset = i * (.15 if name == "claim" else .083)
                    layer(instrument("lute" if name=="move" else "harp", note, length*.39), offset)
                    if length>1:
                        layer(instrument("glass", note+12, length*.32), offset+.04, .37)
                if name=="claim":
                    layer(instrument("drum", 34, 2), 0, 1.4)
                    layer(call("howl", 2.5), .54, .69)
            elif name in ("pine", "ridge", "surf"):
                knock(0, .91, rng.uniform(107, 174))
                swish(0, .09, 140, 670, .45, .13)
                low, high = {"pine":(760,6600), "ridge":(1650,7900), "surf":(470,2500)}[name]
                swish(.006, .14, low, high, .22 if name != "ridge" else .33)
                for j in range(8):
                    swish(rng.uniform(.017,.11), .019, low, high, .17)
            elif name in ("bite", "leap", "dodge"):
                swish(0, .24, 160, 1510, .41, .42)
                swish(.025, .22, 1140, 4100, .18, .46)
                if name!="dodge":
                    layer(call("snarl", .26 if name=="bite" else .49), .018)
                if name=="bite":
                    knock(.117, .9, 341)
                    swish(.118, .072, 1400, 7400, .66, .05)
                if name=="leap":
                    knock(0, 1, 95)
                    swish(.3, .27, 400, 3400, .37, .63)
            elif name in ("hit", "kill", "hurt"):
                knock(0, 2.3, 127 if name == "hit" else 93)
                swish(0, .14, 110, 800, .85, .06)
                swish(.006, .09, 1200, 7100, .34, .07)
                for j in range(6):
                    knock(rng.uniform(0,.09), .21, rng.uniform(257, 900), .052)
                if name == "kill":
                    layer(instrument("drum", 34, .68), .017, 1.5)
                    layer(instrument("bow", 38, .39), .034, 1.26)
                if name == "hurt":
                    layer(call("yelp", .41), .038, 1.4)
            elif name in ("howl", "growl", "warn"):
                layer(call({"warn":"snarl"}.get(name,name), length*.72))
                if name == "warn":
                    layer(instrument("chop", 38, .19), 0, .63)
            elif name == "eat":
                for sec in [0,.21,.41]:
                    swish(sec,.136,311,1777,.35,.08)
                    swish(sec,.067,1600,6600,.19,.27)
                    knock(sec, .71, rng.uniform(320,470))
            elif name == "drink":
                for sec in [0,.25,.53]:
                    swish(sec,.19,680,7030,.13,.26)
                    for _ in range(6):
                        t = timeline(.055)
                        y = np.sin(phase(rng.uniform(390, 1650)*(1+12*t))) * np.hanning(len(t))
                        layer(y, sec + rng.uniform(0,.1), .11)

            wave = oaconvolve(src, room(len(src), 2.3, wet, 1))[:len(src)]
            fade = min(round(.093*RATE), len(src)//4)
            wave[-fade:] *= np.linspace(1,0,fade)
            wave[:32] *= np.linspace(0,1,32)
            bank.append(np.tanh(wave / np.max(np.abs(wave))) * (peak/.762))
    cue("move", .3, .12)
    cue("select", .7, .23)
    cue("back", .6, .21)
    cue("open", .9, .23)
    cue("level", 1.7, .44, wet=.44)
    cue("heal", 1.4, .32, wet=.32)
    cue("claim", 3.7, .55, wet=.41)
    cue("howl", 3.2, .48, wet=.57)
    cue("growl", 1.1, .49, 2)
    cue("warn", .7, .57)
    cue("bite", .43, .54, 3)
    cue("hit", .31, .71, 3)
    cue("hurt", .65, .66, 2)
    cue("kill", 1.2, .67)
    cue("leap", .8, .56)
    cue("dodge", .47, .45, 2)
    cue("eat", .77, .43)
    cue("drink", .92, .39)
    for floor in ["pine","ridge","surf"]:
        cue(floor, .23, .24, 4, wet=.06)
    write("effects", np.concatenate(bank+[timeline(.15)*0]), 96)
