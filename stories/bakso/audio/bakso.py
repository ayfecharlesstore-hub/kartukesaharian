# Campuran "Pak RT Itu Membuat SIM untuk Gerobak Bakso" dengan sistem suara skill /cartoon-3d-short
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
DUR = 3042 / F
N = ns(DUR)
R = rng(23)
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

b = P("datang", 0.0, S(815), -10.5)                         # sore, gerobak masuk, ringan
for i, ch in enumerate([C, Am, F_, G7, C, Am, F_, G7, C, Am, F_]):
    t = 0.2 + i * 2.4; padc(b, t, 2.5, ch, 0.3); arp(b, t, ch, 3, 0.8, 0.28, step=0.5)
mel(b, 1.0, THEME, 0.6, 0.32, "glock"); mel(b, S(520), [(0, 79), (0.5, 77), (1, 76), (2, 74)], 0.6, 0.3, "glock")
b = P("diperiksa", S(810), S(1405), -11.0)                  # difoto, diperiksa: tegang lucu
for i, ch in enumerate([Am, Em, F_, Em, Dm, Em, Am, G7]):
    padc(b, S(820) + i * 2.5, 2.6, ch, 0.28, att=0.5, rel=0.8)
for k in range(24):
    place(b, pan(I.pluck(m([57, 60, 57, 64][k % 4]), 0.22, R, 0.35, 0.3), -0.3 + 0.6 * (k % 2)), S(830) + k * 0.8)
b = P("ujian", S(1400), S(1945), -10.5)                     # ujian praktik: jalan jenaka
oom(b, S(1409), S(1940), [C, G7, C, F_, C, G7], 0.42, 0.34)
mel(b, S(1500), [(0, 76), (1, 79), (2, 77), (3, 74), (4, 72)], 0.42, 0.3, "glock")
b = P("kartu", S(1940), S(2265), -10.5)                     # kartu SIM: kejutan hangat
padc(b, S(1950), 3.6, F_, 0.32); padc(b, S(2060), 3.6, G7, 0.32); padc(b, S(2168), 3.6, C, 0.34)
mel(b, S(2072), [(0, 79), (0.5, 84), (1.2, 83), (2, 79)], 0.5, 0.36)
b = P("senja", S(2258), DUR, -10.5)                         # senja, antre bakso, tema penuh
for i, ch in enumerate([F_, C, Dm, G7, F_, C, Am, F_, G7, C]):
    padc(b, S(2270) + i * 2.6, 2.7, ch, 0.32, warm=900.0)
mel(b, S(2300), THEME, 0.75, 0.34, "vib"); mel(b, S(2700), THEME, 0.7, 0.36)
mel(b, S(2930), [(0, 72), (0.5, 76), (1.0, 79), (1.8, 84)], 0.8, 0.38)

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
# suasana (pelan): burung sore, celoteh warga, jangkrik jarang saat senja
bed(0.0, S(820), G.bird_chirps(S(820), rng(2), 0.3), -30.0, 1.0, 1.0)
bed(S(500), S(2265), G.babble(S(1765), rng(4), 185.0, 1.0, rate=3.0, active=0.45), -31.5, 1.5, 1.5)
bed(S(2265), DUR, G.babble(DUR - S(2265), rng(6), 190.0, 1.0, rate=3.0, active=0.5), -31.0, 1.5, 2.0)
bed(S(2265), DUR, G.crickets(DUR - S(2265), rng(8), voices=2), -31.0, 1.5, 2.0)
# kejadian
ev("roda gerobak masuk", S(30), wheels(S(372) - S(30), 9), -24.0)
ev("roda ke pohon mangga", S(1195), wheels(S(1420) - S(1195), 10), -25.0)
ev("roda ujian", S(1420), wheels(S(1642) - S(1420), 11), -24.0)
for k, t in enumerate([60, 110]):
    ev("kelereng", S(t), G.clink(rng(30 + k), f0=3100.0, dur=0.1), -24.0, -0.2)
ev("Berhenti", S(372), G.push_thump(rng(12)), -23.0)
for k, t in enumerate([923, 963, 1054]):
    ev("jepret", S(t) - 0.02, shutter(40 + k), -18.0, 0.15)
ev("gerobak berhenti di garis", S(1640), G.push_thump(rng(13)), -21.0)
for k, t in enumerate([1817, 1841]):
    ev("ting", S(t) - 0.03, ting(50 + k, 2350.0 + 180 * k), -16.0, 0.1)
ev("kartu laminasi", S(1990), lamin(14), -20.0)
ev("warga tertawa", S(2226), G.babble(1.6, rng(15), 210.0, 1.1, rate=5.0, active=0.9), -21.0)
for k, t in enumerate([300, 1380, 1590, 2265, 2903]):
    ev("pindah kamera", S(t) - 0.1, G.whoosh(0.45, rng(60 + k), peak=0.14, f_lo=300, f_hi=1400, tail=0.1), -25.0)
for k, t in enumerate([2062, 2168, 2748, 2811]):                   # kartu bantu: kilau kecil
    ev("kartu", S(t), shimmer(0.9, 1180, 20 + k), -19.0)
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
