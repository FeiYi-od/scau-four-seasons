"""Rebuild mono positional game clips from the archived 44.1 kHz WAV takes.

Usage: python3 scripts/audio/cut-seed.py path/to/raw-recordings fresh-folder
Requires numpy and scipy. No credentials, generation call, sample-rate
conversion or model download. For a release, review and commit the clips
and the generated index together. The game build needs only Node.
"""
from pathlib import Path
import hashlib
import json
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt

source, out = map(Path, sys.argv[1:3])
out.mkdir(exist_ok=False, parents=True)
fs = 44100
takes, cache, clips = {}, {}, []
model = 'doubao-seed-audio-1-5-261128'


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def take(name, low):
    if (name, low) not in cache:
        path = source / (name + '.wav')
        rate, data = wavfile.read(path)
        assert rate == fs and data.dtype == np.int16 and data.ndim == 2
        takes[name] = dict(sha256=digest(path), frames=len(data))
        signal = data.astype(float).mean(axis=1) / 32768
        cache[name, low] = sosfiltfilt(butter(2, low, 'highpass', fs=fs, output='sos'), signal)
    return cache[name, low]


def cut(bank, family, name, windows, *, low=55, attack=.002, tail=.032, loop=0, target=.20):
    data = take(name, low)
    for a, b in windows:
        start, stop = [round(x * fs) for x in (a, b)]
        assert 0 <= start < stop <= len(data)
        x = data[start:stop].copy()
        if bank == 'motion' and family not in ('draw', 'cloth', 'pocket', 'chair', 'splash'):
            # Drop silence *before* the transient. An audio context can
            # only play the onset after the simulation reports contact.
            blocks = np.abs(x[:len(x)//110*110]).reshape(-1, 110).max(axis=1)
            onset = max(0, int(np.argmax(blocks > .085 * blocks.max())) - 4) * 110
            start += onset
            x = x[onset:]
        if loop:
            # Keep the splice inside the file. The last and first samples
            # remain consecutive samples of the original signal.
            count = round(fs * loop)
            ramp = np.linspace(0, np.pi * .5, count)
            joined = x[-count:] * np.cos(ramp) + x[:count] * np.sin(ramp)
            x = np.concatenate((x[count:-count], joined))
        else:
            for seconds, part in [(attack, x), (tail, x[::-1])]:
                count = min(len(part) // 3, round(fs * seconds))
                part[:count] *= np.sin(np.linspace(0, np.pi / 2, count)) ** 2
        # Match short-window energy without limiting or flattening the
        # attack. The live mixer applies distance and the actual impulse.
        width = round(.052 * fs)
        total = np.cumsum(np.concatenate(([0], x * x)))
        power = np.sqrt(max(total[width:] - total[:-width]) / width)
        assert power > .0001
        scale = min(.84 / np.abs(x).max(), target / power)
        pcm = np.round(x * scale * 32767).astype(np.int16)
        ordinal = sum(item['group'] == family for item in clips)
        key = family + '-' + str(ordinal)
        path = out / (key + '.wav')
        wavfile.write(path, fs, pcm)
        clips.append(dict(id=key, group=family, bank=bank, source=name, frames=len(x),
                          start=start, stop=stop, crossfade=round(loop * fs), sha256=digest(path)))


# Tight onset windows. Each file supplies one observable contact.
cut('motion', 'pavement', 'paving01', [(.058,.258),(.769,.979),(2.971,3.186),(3.944,4.162)])
cut('motion', 'pavement', 'paving02', [(.083,.304),(.774,.982),(1.354,1.57),(3.201,3.43),(3.773,3.988),(4.382,4.629)], low=91)
cut('motion', 'run', 'paving02', [(2.552,2.788),(5.425,5.612),(6.021,6.235),(7.759,7.995)], low=86)
cut('motion', 'land', 'paving01', [(6.088,6.367),(7.26,7.544),(10.064,10.342)], low=42)
cut('motion', 'grass', 'turf01', [(.4,.65),(1.305,1.56),(2.09,2.31),(3.31,3.61),(4.06,4.318),(6.105,6.317)])
cut('motion', 'earth', 'turf01', [(4.395,4.658),(6.807,7.024),(7.068,7.29),(7.363,7.59),(7.684,7.88),(11.117,11.343)])
cut('motion', 'boards', 'floor01', [(.00,.251),(.504,.753),(1.257,1.51),(2.059,2.281),(2.758,3.075)], low=44)
cut('motion', 'pivot', 'floor01', [(8.437,8.75),(9.793,10.055),(10.502,10.758),(11.542,11.855)], low=365, target=.13)
cut('motion', 'bounce', 'ball02', [(.459,.715),(1.767,1.985),(2.453,2.79),(3.193,3.415),(3.857,4.137),(4.54,4.772),(6.18,6.425),(7.03,7.25)], low=45)
cut('motion', 'gymball', 'ball01', [(.087,.382),(1.95,2.23),(4.183,4.52),(4.76,5.022),(7.463,7.714)], low=48)
cut('motion', 'palm', 'palm01', [(.104,.38),(1.674,1.933),(3.184,3.557),(4.679,5.0),(6.376,6.72)], low=70)
cut('motion', 'cloth', 'fabric01', [(3.881,4.263),(7.112,7.416),(8.643,9.017)], low=125, attack=.016, tail=.055)
cut('motion', 'draw', 'fabric01', [(.542,1.119)], low=116, attack=.016, tail=.062)
cut('motion', 'pocket', 'fabric01', [(2.56,3.176)], low=135, attack=.024, tail=.055)
cut('motion', 'chair', 'fabric01', [(5.133,5.58),(6.088,6.375)], low=78, attack=.017)
cut('motion', 'bat', 'shuttle01', [(0,.365),(1.196,1.75)], low=89, target=.15)
cut('motion', 'shuttle', 'shuttle01', [(2.696,3.04),(4.354,4.701),(5.893,6.332),(7.37,7.804)], low=118)
cut('motion', 'cork', 'shuttle01', [(8.14,8.568)], low=150)
cut('motion', 'splash', 'splash01', [(.158,.764),(2.421,2.976),(3.746,4.314),(4.808,5.301),(5.774,6.385),(8.34,8.961)], low=90)

cut('water', 'pull', 'swim01', [(.121,1.21),(2.364,3.426),(3.87,4.967),(5.848,6.948),(7.508,8.685),(9.897,11.068)], low=76, attack=.022, tail=.14)
cut('water', 'plunge', 'plunge01', [(.31,1.833),(4.925,6.326)], low=52, attack=.015, tail=.157)
cut('water', 'emerge', 'plunge01', [(8.65,9.702),(10.227,11.512)], low=63, attack=.028, tail=.161)
cut('water', 'bubbles', 'under01', [(2.262,3.773),(6.405,7.305),(7.414,8.351)], low=70, attack=.018, tail=.074)
cut('water', 'shore', 'lake01', [(5.886,8.621)], low=96, loop=.407, target=.092)
cut('field', 'foliage', 'leaves01', [(.793,3.766)], low=120, loop=.536, target=.125)
cut('water', 'depth', 'under01', [(3.982,6.388)], low=49, loop=.442, target=.12)
cut('field', 'rolling', 'road02', [(5.532,9.427)], low=108, loop=.603, target=.149)
cut('field', 'grit', 'tyre01', [(.37,3.574)], low=79, loop=.46, target=.158)
cut('field', 'breeze', 'flight01', [(1.423,5.68)], low=95, loop=.875, target=.14)
cut('field', 'canopy', 'grove01', [(.656,2.36),(3.585,4.958),(7.076,8.531),(9.677,11.27)], low=910, attack=.066, tail=.113, target=.15)
cut('field', 'unlatch', 'coach01', [(0,.76),(5.04,5.723)], low=62, attack=.001)
cut('field', 'close', 'coach01', [(3.153,3.744),(8.125,8.84)], low=41)
cut('field', 'bell', 'bike01', [(0,1.07),(2.198,3.31)], low=185, tail=.152, target=.13)
cut('field', 'stand', 'bike01', [(4.944,5.346),(6.085,6.634),(8.169,8.815)], low=82)
index = dict(schema=1, rate=fs, model=model, takes=takes, clips=clips)
(out / 'index.json').write_text(json.dumps(index, indent=2) + '\n')
print(len(takes), 'takes,', len(clips), 'clips,', round(sum(c['frames'] for c in clips)/fs, 2), 's')
