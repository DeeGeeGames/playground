# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy==2.5.5", "scipy==1.18.1"]
# ///
"""Run 'uv run music/render.py' with FFmpeg installed. Optional track names as arguments."""
import sys

import numpy as np

from synth import RATE, instrument, mixdown, rng

# Chords in close position above a walking bass in D minor. G major (G) is
# reserved for the tide and the homecoming. Melody slots are eighth notes.
chords = {
    "d": (38, 50, 57, 62, 65), "b": (34, 53, 58, 62, 69),
    "g": (31, 50, 55, 58, 62), "c": (36, 52, 55, 60, 67),
    "f": (29, 53, 57, 60, 65), "a": (33, 52, 57, 60, 64),
    "G": (31, 50, 55, 59, 62), "s": (33, 52, 57, 62, 64),
}
pitches = dict(zip("1234567abcde", (50, 52, 53, 55, 57, 58, 60, 62, 64, 65, 67, 69)))
call = "5-a-b- 7--5-. 3--4-5 1----- 3-5-a- d--c-b 7--4-5 5---.."
march = "5-a-b-7- 5--3-451 1-----35 4--2-... 3-5-a-ca 7--5-4-5 1---3-42 1-------"
scores = {
    # Frost on the trail
    "title": (75, "dcbbdgcadfbcgbcadcbbdgcs", [
        call, "a---.5 c--ba- 6--53- 4--.45 a---.c d--c-b 7--.54 2---..", call]),
    # The last litter
    "forest": (69, "ddbcgfcsdfbcgacaddbcgfcadfbcgacd", [
        "1----- .3-45- 3---.1 2----- ...14- 5--3-- 2--.4- 5---..",
        "5--.1- .3-.7- 6----5 4--2-- 1---4- 5--.3- 4--21- 2---..",
        "...... ....5- 3----- ..2-1- 4--... .3-5-- 4--21- 5-----",
        "5--a-b 7--5-- 3--.61 2--.45 6--a-- 5-.7-- 4--2-- 1-----"]),
    # Hooves on red stone. The opening call in a loping six.
    "gorge": (96, "dgdcbbcsdgdcgbcd", [
        "1--.15 4--5-3 1-.35- 7--5-- 6--31- 6-5-3- 2-.42- 5-----",
        "5-a-b- 7--.45 a---53 2--5-- 4--.1- 6--5-3 2--4-2 1-----"]),
    # The same interval hanging over the flooded islands.
    "fen": (62, "bbfgdgasdfcggbcd", [
        "5----- a----- b--.7- 4----- ...5-a d---c- b--7-- 5-----",
        "1--5-- 3-.57- b----- d--b-- 4---.1 6--5-3 4--2-- 1-----"]),
    # White teeth
    "mountain": (76, "dgdbgdcsbbfcdgcadgdbgdcs", [
        "1------- 4---.1-- 5------- 3---..13 4--.1--- 5--3-1-- 2---4--- 5-----..",
        "6---1--3 5---.6-- 7---c--- b--.7-4- 5---a-b- d---c-a- 7---4-2- 5-------",
        "1----.1- 4---6-a- 5------- 3---..13 4--.1--- 5--3-1-- 2---4--- 5-----.."]),
    # Kelp in the shallows
    "beach": (85, "fcGdfcGafcdGfcGdfcGdfcGafcdGfcGd", [
        "3--57- b--.7- 4--1-4 5----- 5--c-b 7--.4- 2--41- 5-----",
        "7--.5- 4--2-4 5---.3 2----- 3-.57- 4-.21- 2--.4- 1-----",
        "...... .2-4-- 1----- ..5-1- 3--.5- 4--.7- b--.a- 5-----",
        "3-.57- b--.4- 5--1-a d---.7 c--.a- 7--.b- a--.4- 1-----"]),
    # Shared meter and harmonic rhythm keep the challenge and the duel in phase.
    "battle": (128, "dcdbgbcsddbcgbcs" * 2, [
        march, "1---515- 1-5-1-53 6---5345 4---275- 4-6-a-64 3---1-35 7---4-2- 5-------",
        "1---5--- 4-----21 1---5--- 6---3--- 4---1--- 3--5-6-- 7---2-4- 5-------", march]),
    "alpha": (128, "dcdbgbcsddbcgbcs" * 2, [
        "a---5-1- 7---4-2- a---5-1- 6---3--- 4-6-a-d- c---a-6- 7--b-4-- 5-------", march,
        "a---5--- 7---4-2- c---a-5- a---6-3- d---a--- c---a-6- 7---4-2- 5-------",
        "a---5-1- a---5-3- 6---a-c- b---7-4- a---d-c- a---6-3- 7---4-2- 5-------"]),
    # Spring runoff
    "victory": (82, "dfGcfGcdffGcdGcd", [
        "5-a-b- c--5-- d--ab- 7----- 5--.7- b--d-- 7--4-2 1---..",
        "3-5-7- c--a-5 4--.1- 2--.45 a--.c- d--ab- 7--4-2 1-----"]),
    # Not yet
    "defeat": (62, "dbagbgad", ["5--.3- 1----- 2--.5- 4----- 3--1-- 4--.3- 2----- 1-----"]),
}


def render(name):
    tempo, harmony, verses = scores[name]
    tune = " ".join(verses).split()
    step = 30 / tempo
    bar = len(tune[0])
    assert len(harmony) == len(tune) and all(len(m) == bar for m in tune)
    stereo = np.zeros((2, round(len(harmony) * step * bar * RATE)), dtype="f")
    fight = name in ("battle", "alpha")
    summit = name == "mountain"
    alpha = name == "alpha"
    calm = name in ("forest", "beach", "mountain", "fen", "gorge")
    returning = name in ("title", "victory")

    def add(part, key, pos, beats, volume, pan=0):
        src = instrument(part, key, round(beats * step, 3))
        start = round(((i * bar + pos) * step + rng.uniform(-.014, .014)) * RATE) % stereo.shape[1]
        size = min(src.size, stereo.shape[1] - start)
        for channel, p in zip(stereo, (-pan, pan)):
            gain = np.sqrt(1+p) * volume
            channel[start:start+size] += gain * src[:size]
            channel[:src.size-size] += gain * src[size:]

    for i, (chord, melody) in enumerate(zip(harmony, tune)):
        phrase = i // 8
        bass, lo, mid, high, top = chords[chord]
        add("bow", bass, 0, bar, .48)
        add("bow", mid, .1, bar-.1, .21, -.47)
        if summit or alpha or returning or phrase % 2:
            add("voice", high, .16, bar, .3, .46)
        if alpha or name == "victory" or phrase == 2 and name == "title":
            add("voice", top, .06, bar, .33, -.26)
        if name == "gorge":
            add("drum", 35, 0, 3, .61)
            add("tom", 47, 3, 2, .33, .31)
            add("seed", 62, 4.5, 1, .18, -.42)
        if fight:
            for j in (0, 1.5, 3, 4, 5.5, 7):
                add("chop", bass+12, j, .79, .45 if j in (0, 4) else .26, -.24)
                if alpha:
                    add("chop", mid, j, .76, .27, .42)
            add("drum", 34, 0, 4, .91)
            for j in ([3, 4, 5.5, 7] if alpha else [3, 4, 7]):
                add("tom", 43 if j != 4 else 39, j, 2, .63 if j == 4 else .39, rng.uniform(-.55, .55))
            for j in range(8):
                add("seed", 60, j+.49, 1, .28 if j % 2 else .12, .58)
            if i % 4 == 3:
                for j in (5, 6, 6.5, 7.5):
                    add("tom", 51, j, 1, .36, -.55)
            if i % 8 == 0:
                add("rush", 60, 0, 4, .24, .12)
        elif returning and (phrase or name == "victory") or summit and phrase == 1:
            add("drum", 34, 0, 4, .55)
            add("tom", 41, 3 if bar == 6 else 5, 3, .23, -.33)
            if i % 2:
                add("tom", 46, bar-1, 1, .19, .45)

        if name != "defeat":
            pattern = [lo, mid, high, top, high, mid, lo, mid] if i % 2 else [lo, high, mid, top, mid, high, mid, top]
            for j in range(bar):
                if name == "fen" and j not in (0, 2, 5) or summit and j not in [0, 4, 7] or name == "forest" and phrase == 2 and i % 2:
                    continue
                if name == "beach" and j in (1, 4) or fight and j in (3, 7):
                    continue
                add("lute" if fight else "harp", pattern[j], j, 1.5 if fight else 3,
                    (.33 if j % 3 == 0 else .18) * (.68 if calm else 1), (-1)**j * .49)
            if i % 2 == 1 and (returning or name == "beach"):
                add("glass", high + 12, 4.5, 3, .105, .63)

        for j, note in enumerate(melody):
            if note not in pitches:
                continue
            beats = 1
            while j+beats < bar and melody[j+beats] == "-":
                beats += 1
            key = pitches[note]
            if fight or summit:
                add("horn", key - 12, j, beats * .96, .62, -.15)
                if alpha or phrase == 1:
                    add("voice", key, j, beats, .46, .31)
            if not fight and not summit or fight and phrase == 3:
                lead = "harp" if (name == "forest" and phrase in (0, 2)) or name == "defeat" else "reed"
                if name == "fen":
                    lead = "glass"
                    add("voice", key, j, beats, .27, .36)
                add(lead, key+12, j, beats * .92, .31 if calm else .44, -.09)
                if returning or name == "defeat":
                    add("voice", key, j, beats, .32, .31)

    mixdown(name, stereo, .133 if fight else .086 if calm else .105, .31 if fight else .5)


if __name__ == "__main__":
    for track in sys.argv[1:] or [*scores, "ambience", "effects"]:
        rng.bit_generator.state = np.random.default_rng(sum(map(ord, track))).bit_generator.state
        instrument.cache_clear()
        if track in scores:
            render(track)
        else:
            import foley
            if track == "ambience":
                foley.ambience()
            elif track == "effects":
                foley.effects()
            else:
                raise ValueError(track)
