"""Ambiance de mer et bruitages, entièrement calculés : aucun droit à demander. son.py sortie.wav durée '[["coupe",0],…]'"""
import json, sys, wave
import numpy as np
chemin, duree, sons = sys.argv[1], float(sys.argv[2]), json.loads(sys.argv[3])
F = 44100; n = int(duree * F); t = np.arange(n) / F; rng = np.random.default_rng(7)
def bruit(m, bas, haut):
    s = np.fft.rfft(rng.standard_normal(m)); f = np.fft.rfftfreq(m, 1 / F)
    s *= (f > bas) * (f < haut) / np.sqrt(np.maximum(f, 40)); x = np.fft.irfft(s, m); return x / np.abs(x).max()
vague = 0.55 + 0.45 * np.sin(2 * np.pi * t / 5.5 - 1.2)
son = 0.34 * bruit(n, 40, 900) * vague + 0.12 * bruit(n, 900, 6000) * vague ** 3
def pose(x, a, v):
    i = int(a * F); m = min(len(x), n - i)
    if m > 0: son[i:i + m] += v * x[:m]
u = np.arange(int(0.9 * F)) / F
notes = [146.8, 220.0, 196.0, 293.7, 246.9, 220.0]
c = 0
for nom, a in sons:
    if nom == 'coupe':
        f = notes[c % len(notes)]; c += 1
        pose((np.sin(2 * np.pi * f * u) + 0.4 * np.sin(4 * np.pi * f * u)) * np.exp(-5 * u), a, 0.2)
        pose(np.sin(2 * np.pi * 62 * u) * np.exp(-14 * u), a, 0.35)
    elif nom == 'bouchon': pose(np.sin(2 * np.pi * (420 * u + 900 * u ** 2)) * np.exp(-38 * u), a, 0.9)
    elif nom == 'plouf': pose(bruit(len(u), 150, 2500) * np.exp(-6 * u) * np.minimum(1, u * 60), a, 0.8)
fondu = int(0.15 * F); son[-fondu:] *= np.linspace(1, 0, fondu); son[:fondu // 5] *= np.linspace(0, 1, fondu // 5)
son = np.tanh(son * 1.3); son *= 0.85 / np.abs(son).max()
with wave.open(chemin, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(F); w.writeframes((son * 32767).astype('<i2').tobytes())
