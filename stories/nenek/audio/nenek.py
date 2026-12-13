# Campuran "Nenek Itu Menyiram Bunga di Pot yang Sudah Mati" dengan sistem suara skill /cartoon-3d-short
# (dsp.py, instruments.py, sfx_gen.py dari repo video-kartun): musik orisinal sintesis + efek sintesis.
# Takaran /cartoon-3d-short: musik ~10 LU di bawah suara (turun 3 dB saat bicara), efek titik awal 6-8 dB di bawah suara (EV_TRIM 4), akhir -15 LUFS, puncak -1.2 dBTP. Jalankan dari stories/bakso: python3 audio/bakso.py
import os, json
import numpy as np
from scipy import ndimage, signal
from dsp import (SR, ns, tt, st, dbg, rng, lp, hp, bp, colored, smooth_noise, fades, pan, place, make_ir, convolve_st,
                 integrated, momentary_max, true_peak, read_wav, write_wav, modal, phase)
import instruments as I
import sfx_gen as G

HERE = os.path.dirname(os.path.abspath(__file__))
F = 30
DUR = 1935 / F
N = ns(DUR)
R = rng(24)
m = I.m2f
S = lambda f: f / F                      # story frame -> seconds

x, sr = read_wav(os.path.join(HERE, "tmp", "voice48.wav"))
assert sr == SR, sr
voice = np.zeros((2, N)); n0 = min(N, x.shape[1]); voice[:, :n0] = x[:, :n0]
VREF = integrated(voice)
words = json.load(open(os.path.join(HERE, "words.json"), encoding="utf-8"))

# ================================================================ musik (orisinal)
C, Am, F_, G7, Dm, Em = [48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [38, 45, 50, 53], [40, 47, 52, 55]
section = lambda: np.zeros((2, N))
def padc(buf, t, dur, chord, vel=0.5, warm=800.0, att=0.7, rel=1.2):
    place(buf, I.pad([m(n) for n in chord[1:]], dur, vel, R, att=att, rel=rel, warm=warm), t)
    place(buf, I.pad([m(chord[0])], dur, vel * 0.55, R, att=att, rel=rel, warm=420.0), t)
def arp(buf, t, chord, beats, beat, vel=0.45, order=(0, 1, 2, 3, 2, 1, 2, 1), step=0.5):
    k = 0
    while k * step < beats - 1e-6:
        n = chord[order[k % len(order)]] + 12
        place(buf, pan(I.pluck(m(n), vel * (1.0 if k % 2 == 0 else 0.75), R, 1.3, 0.4), -0.25 + 0.5 * ((k % 4) / 3)), t + k * step * beat + R.uniform(0, 0.008))
        k += 1
def mel(buf, t, notes, beat, vel=0.5, inst="box", p=0.15):
    for b, n in notes:
        y = I.musicbox(m(n), vel, R, 2.2) if inst == "box" else I.vibes(m(n), vel, R, 2.4) if inst == "vib" else I.glock(m(n), vel, R, 1.4)
        place(buf, pan(y, p), t + b * beat)
def oom(buf, t0, t1, chords, beat, vel=0.3):
    """langkah jenaka: bas pluck + brush ringan (ujian praktik)"""
    k = 0; t = t0
    while t < t1 - 0.05:
        ch = chords[(k // 8) % len(chords)]
        place(buf, pan(I.pluck(m(ch[0] if k % 2 == 0 else ch[1] - 12), vel, R, 0.5, 0.3), -0.1), t)
        if k % 2: place(buf, pan(I.brush(vel * 0.5, R, 0.2), 0.2), t)
        if k % 4 == 3: place(buf, pan(I.pluck(m(ch[2] + 12), vel * 0.6, R, 0.4, 0.5), 0.3), t)
        k += 1; t += beat
THEME = [(0, 72), (0.5, 76), (1, 79), (2, 77), (2.5, 76), (3, 74)]
parts = []
def P(name, a, b, lu):
    buf = section(); parts.append((name, a, b, buf, lu)); return buf

b = P("pagi", 0.0, S(300), -10.5)                             # pagi di teras: hangat, pelan
for i, ch in enumerate([C, Am, F_, G7]):
    t = 0.3 + i * 2.6; padc(b, t, 2.8, ch, 0.3, att=0.8); arp(b, t, ch, 3.4, 0.8, 0.26, step=0.5)
mel(b, 1.2, THEME, 0.7, 0.3, "box")
b = P("bisik", S(296), S(630), -11.0)                         # warung dan pasar: penasaran, ringan
for i, ch in enumerate([Am, Em, F_, Em, Dm, Em]):
    padc(b, S(300) + i * 2.6, 2.7, ch, 0.26, att=0.5, rel=0.8)
for k in range(18):
    place(b, pan(I.pluck(m([57, 60, 57, 64][k % 4]), 0.2, R, 0.35, 0.3), -0.3 + 0.6 * (k % 2)), S(310) + k * 0.8)
b = P("rahasia", S(626), S(992), -10.5)                       # jawaban Nenek dan bisikan: lembut, sedih
for i, ch in enumerate([Dm, Am, F_, Am, Dm]):
    padc(b, S(640) + i * 2.9, 3.1, ch, 0.3, att=0.9, rel=1.0, warm=700.0)
mel(b, S(870), [(0, 69), (1, 72), (2, 74), (3.5, 72)], 0.7, 0.26, "box", -0.1)
b = P("kenangan", S(986), S(1274), -10.0)                     # kilas balik: kotak musik hangat
for i, ch in enumerate([F_, C, Dm, G7]):
    padc(b, S(992) + i * 2.4, 2.6, ch, 0.3, att=0.8, rel=1.0)
mel(b, S(1010), [(0, 77), (1, 76), (2, 74), (3, 72), (5, 74), (6, 76)], 0.8, 0.36, "box")
mel(b, S(1140), [(0, 72), (1, 74), (2, 76), (4, 79)], 0.8, 0.4, "vib")
b = P("menunggu", S(1266), S(1432), -10.5)                    # menunggu: pelan, sabar
for i, ch in enumerate([Am, F_, C]):
    padc(b, S(1272) + i * 2.6, 2.8, ch, 0.28, att=1.0, rel=1.2, warm=650.0)
mel(b, S(1300), [(0, 72), (1.5, 69), (3, 67)], 0.7, 0.26, "box")
b = P("pulang", S(1424), DUR, -10.0)                          # kepulangan: cerah, tema penuh
for i, ch in enumerate([C, F_, G7, C, Am, F_, G7, C]):
    t = S(1430) + i * 2.3; padc(b, t, 2.5, ch, 0.34, warm=900.0); arp(b, t, ch, 3.0, 0.7, 0.3, step=0.5)
mel(b, S(1450), THEME, 0.7, 0.36, "glock"); mel(b, S(1540), THEME, 0.6, 0.38, "vib")
mel(b, S(1740), [(0, 72), (0.5, 76), (1.0, 79), (1.8, 84)], 0.8, 0.4, "vib")

ctrl = np.zeros(int(DUR * 1000) + 2)
for w in words: ctrl[max(0, int((w["s"] - 0.12) * 1000)): int((w["e"] + 0.22) * 1000)] = 1.0
ctrl = ndimage.uniform_filter1d(ctrl, 260, mode="nearest")
duck = dbg(np.interp(np.arange(N) / SR, np.arange(len(ctrl)) / 1000, -3.0 * ctrl))
hall = make_ir(1.7, 5, pre=0.018, hf=1.2)
music = section()
for name, a, e, buf, lu in parts:
    wet = hp(buf + 0.22 * convolve_st(buf, hall), 55) * duck[None, :]
    cut = ns(min(DUR, e + 1.4)); wet[:, cut:] = 0; k = ns(min(DUR, e))
    if cut > k: wet[:, k:cut] *= np.linspace(1, 0, cut - k) ** 2
    L = integrated(wet[:, ns(a): ns(e)])
    music += wet * dbg(VREF + lu - L)

# ================================================================ efek suara (sintesis, tanpa desis rapat)
sfx = section(); log = []
EV_TRIM = 4.0  # titik awal efek utama kira-kira 6-8 dB di bawah suara (sama dengan /cartoon-3d-short)
def ev(name, t, y, lu, p=0.0):
    y = st(y) if p == 0.0 else pan(y, p)
    lu += EV_TRIM
    pad_ = np.pad(y, ((0, 0), (0, ns(0.4))))
    place(sfx, y * dbg(VREF + lu - momentary_max(pad_)), t); log.append((t, name, lu))
def bed(a, e, y, lu, fin=0.8, fout=0.8):
    y = fades(st(y)[:, : ns(e - a)], fin, fout); place(sfx, y * dbg(VREF + lu - integrated(y)), a)
def shimmer(dur, base, seed):
    r = rng(seed); y = np.zeros(ns(dur))
    for k in range(10):
        f = base * 2 ** (r.choice([0, 4, 7, 12, 16]) / 12); t0 = (k / 10) * dur * 0.6
        c = modal(min(1.0, dur - t0), [(f, 1.0, 0.4), (f * 2.01, 0.25, 0.2)], r); i = ns(t0)
        y[i:i + len(c)] += fades(c, 0.01, 0.05)[: len(y) - i] * r.uniform(0.4, 1.0)
    return fades(y, 0.01, 0.2)
def shutter(seed):
    """kamera ponsel: klik dua lapis, pendek"""
    r = rng(seed); y = np.zeros(ns(0.16))
    for t0, f in [(0.0, 3200.0), (0.07, 2600.0)]:
        c = modal(0.06, [(f, 1.0, 0.01), (f * 1.9, 0.4, 0.006)], r); i = ns(t0); y[i:i + len(c)] += fades(c, 0.0003, 0.02)
        k = ns(0.012); y[i:i + k] += bp(r.standard_normal(k), 2000, 7000, 2) * np.exp(-np.linspace(0, 5, k)) * 0.5
    return y
def ting(seed, f=2350.0):
    """mangkuk diketuk sendok: ting"""
    r = rng(seed); return fades(modal(1.2, [(f, 1.0, 0.55), (f * 2.76, 0.35, 0.25), (f * 5.4, 0.12, 0.1)], r), 0.0005, 0.2)
def wheels(dur, seed):
    """roda gerobak di paving: ketuk berirama pelan, bukan desis"""
    r = rng(seed); y = np.zeros(ns(dur)); t = 0.05
    while t < dur - 0.1:
        c = G.clink(r, f0=r.uniform(380, 520), dur=0.08, bright=0.4); i = ns(t); y[i:i + len(c)] += c[: len(y) - i] * r.uniform(0.4, 0.8)
        t += r.uniform(0.22, 0.32)
    return fades(lp(y, 2500), 0.2, 0.3)
def lamin(seed):
    """kartu laminasi: tik plastik"""
    r = rng(seed); return fades(modal(0.08, [(1800.0, 1.0, 0.01), (4100.0, 0.5, 0.006)], r), 0.0003, 0.02)
def shimmer(dur, base, seed):
    r = rng(seed); y = np.zeros(ns(dur))
    for k in range(10):
        f = base * 2 ** (r.choice([0, 4, 7, 12, 16]) / 12); t0 = (k / 10) * dur * 0.6
        c = modal(min(1.0, dur - t0), [(f, 1.0, 0.4), (f * 2.01, 0.25, 0.2)], r); i = ns(t0)
        y[i:i + len(c)] += fades(c, 0.01, 0.05)[: len(y) - i] * r.uniform(0.4, 1.0)
    return fades(y, 0.01, 0.2)
# suasana (pelan): burung pagi, celoteh warung, burung sore
bed(0.0, S(1272), G.bird_chirps(S(1272), rng(2), 0.3), -30.0, 1.0, 1.5)
bed(S(300), S(455), G.babble(S(155), rng(4), 185.0, 1.0, rate=3.0, active=0.4), -31.0, 0.5, 0.8)
bed(S(1430), DUR, G.bird_chirps(DUR - S(1430), rng(3), 0.25), -30.5, 1.0, 2.0)
def tuang(seed):
    """gayung menuang: tetes air, bukan desis"""
    r = rng(seed); return fades(G.bubbles(0.7, r, rate=34, f_lo=500, f_hi=2300, env=None), 0.05, 0.3)
def wheels(dur, seed):
    r = rng(seed); y = np.zeros(ns(dur)); t = 0.05
    while t < dur - 0.1:
        c = G.clink(r, f0=r.uniform(380, 520), dur=0.08, bright=0.4); i = ns(t); y[i:i + len(c)] += c[: len(y) - i] * r.uniform(0.4, 0.8)
        t += r.uniform(0.22, 0.32)
    return fades(lp(y, 2500), 0.2, 0.3)
for k, f in enumerate([42 + 44 * n for n in range(6)] + [796, 840, 1280, 1324]):
    ev("tuang air", S(f), tuang(70 + k), -22.0, 0.0)
for k, t in enumerate([646, 690]):
    ev("timba", S(t), tuang(90 + k), -24.0, 0.0)
for k, t in enumerate([1436, 1448, 1456]):
    ev("kelereng", S(t), G.clink(rng(30 + k), f0=3100.0, dur=0.1), -24.0, -0.2)
ev("koper menggelinding", S(1440), wheels(S(1535) - S(1440), 9), -25.0)
ev("koper menggelinding", S(1596), wheels(S(1632) - S(1596), 10), -25.0)
for k, t in enumerate([300, 455, 538, 780, 990, 1270, 1430, 1595]):
    ev("pindah kamera", S(t) - 0.1, G.whoosh(0.45, rng(60 + k), peak=0.14, f_lo=300, f_hi=1400, tail=0.1), -25.0)
for k, t in enumerate([500, 1655, 1740]):                       # pikiran Sinta, bibit baru, genggaman tangan: kilau kecil
    ev("kilau", S(t), shimmer(0.9, 1180, 20 + k), -19.0)
for k, t in enumerate([1566]):
    ev("tawa", S(t), G.babble(1.4, rng(15), 210.0, 1.1, rate=5.0, active=0.9), -22.0)
room = make_ir(0.8, 9, pre=0.01, hf=1.6)
sfx = sfx + 0.12 * convolve_st(sfx, room)

# ================================================================ master
def limiter(y, ceil_db=-1.2, look=0.003, rel=0.08):
    c = dbg(ceil_db); n = y.shape[1]
    up = np.abs(signal.resample_poly(y, 4, 1, axis=-1)).max(0); pk = up[: 4 * n].reshape(n, 4).max(1)
    gr = np.minimum(1.0, c / np.maximum(pk, 1e-12)); La = ns(look)
    g1 = ndimage.minimum_filter1d(gr, 2 * La + 1, mode="nearest"); kr = 1 - np.exp(-1 / (rel * SR))
    g2 = np.empty(n); g = 1.0
    for k in range(n): g = min(g1[k], g + (1 - g) * kr); g2[k] = g
    g3 = np.minimum(ndimage.uniform_filter1d(g2, 2 * La + 1, mode="nearest"), 1.0)
    return y * g3[None, :], g3
mix0 = voice + music + sfx
TARGET = -15.0
gain = TARGET - integrated(mix0)
for _ in range(4):
    y, g3 = limiter(mix0 * dbg(gain)); gain += TARGET - integrated(y)
y, g3 = limiter(mix0 * dbg(gain)); y = fades(y, 0.01, 0.35)
write_wav(os.path.join(HERE, "mix.wav"), y, bits=16)
print(f"panjang {y.shape[1] / SR:.2f} s | {integrated(y):.2f} LUFS | puncak {true_peak(y):.2f} dBTP")
print(f"suara {VREF + gain:.1f} LUFS | musik {integrated(music) + gain:.1f} | efek {integrated(sfx) + gain:.1f} | {len(log)} kejadian")
bg = music + sfx
for name, a, e, _, _ in parts:
    mask = np.zeros(N, bool)
    for w in words:
        if a <= w["s"] < e: mask[ns(w["s"]): ns(w["e"])] = True
    if mask.any(): print(f"  selisih suara - latar saat bicara, {name:<14} {integrated(voice[:, mask]) - integrated(bg[:, mask]):5.1f} LU")
