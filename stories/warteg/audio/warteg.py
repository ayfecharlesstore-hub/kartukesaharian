# Campuran "Ibu Warteg Itu Menyisihkan Satu Porsi" dengan sistem suara skill /cartoon-3d-short
# (dsp.py, instruments.py, sfx_gen.py dari repo video-kartun): musik orisinal sintesis + efek sintesis.
# Takaran /cartoon-3d-short: musik ~10 LU di bawah suara (turun 3 dB saat bicara), efek titik awal 6-8 dB di bawah suara (EV_TRIM 4), akhir -15 LUFS, puncak -1.2 dBTP. Jalankan dari stories/warteg: python3 audio/warteg.py
import os, json
import numpy as np
from scipy import ndimage, signal
from dsp import (SR, ns, tt, st, dbg, rng, lp, hp, bp, colored, smooth_noise, fades, pan, place, make_ir, convolve_st,
                 integrated, momentary_max, true_peak, read_wav, write_wav, modal, phase)
import instruments as I
import sfx_gen as G

HERE = os.path.dirname(os.path.abspath(__file__))
F = 30
DUR = 3506 / F
N = ns(DUR)
R = rng(22)
m = I.m2f
S = lambda f: f / F                      # story frame -> seconds

x, sr = read_wav(os.path.join(HERE, "tmp", "voice48.wav"))
assert sr == SR, sr
voice = np.zeros((2, N)); n0 = min(N, x.shape[1]); voice[:, :n0] = x[:, :n0]
VREF = integrated(voice)
words = json.load(open(os.path.join(HERE, "words.json"), encoding="utf-8"))

# ================================================================ musik (orisinal)
D, Bm, G_, A, Em, Fsm = [50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61], [40, 47, 52, 55], [42, 49, 54, 57]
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
THEME = [(0, 78), (1, 81), (1.5, 83), (2, 81), (3, 76)]
parts = []
def P(name, a, b, lu):
    buf = section(); parts.append((name, a, b, buf, lu)); return buf

b = P("malam pertama", 0.0, S(445), -10.5)                 # hangat, menunggu
padc(b, 0.2, 5.0, D, 0.4, att=1.2); padc(b, 5.0, 5.0, Bm, 0.38); padc(b, 10.0, 4.8, G_, 0.38)
mel(b, 1.2, [(0, 74), (1.4, 78), (2.8, 76)], 0.9, 0.34, "vib"); mel(b, 9.0, [(0, 76), (1.4, 74), (2.8, 71)], 0.9, 0.32, "vib")
b = P("pagi", S(435), S(1115), -10.5)                      # pagi, penasaran
for i, ch in enumerate([G_, A, D, Bm, G_, A, D, Bm, G_]):
    t = S(445) + i * 2.4; padc(b, t, 2.5, ch, 0.32); arp(b, t, ch, 3, 0.8, 0.3, step=0.5, order=(0, 2, 1, 3, 2, 1, 3, 2))
mel(b, S(683), [(0, 81), (0.5, 79), (1, 78), (2, 76)], 0.6, 0.34, "glock")
mel(b, S(960), THEME, 0.7, 0.32)
b = P("intai", S(1110), S(2195), -11.0)                    # malam, mengintai, sunyi
for i, ch in enumerate([Em, Bm, Em, Fsm, Em, Bm, G_, Fsm, Em]):
    padc(b, S(1115) + i * 4.0, 4.2, ch, 0.3, att=1.0, rel=1.0)
for k in range(16):
    place(b, pan(I.pluck(m([52, 55, 59, 55][k % 4] + 12), 0.24, R, 0.6, 0.35), -0.3 + 0.6 * (k % 2)), S(1290) + k * 1.5)
mel(b, S(1946), [(0, 71), (1.2, 74), (2.4, 76)], 0.9, 0.3, "vib")
b = P("kenangan", S(2185), S(2717), -10.5)                 # kilas balik: kotak musik
for i, ch in enumerate([D, Bm, G_, A, D, Bm, G_]):
    padc(b, S(2195) + i * 2.6, 2.7, ch, 0.3, warm=700.0)
mel(b, S(2215), THEME, 0.8, 0.36); mel(b, S(2340), [(0, 74), (1, 78), (1.5, 76), (2, 74), (3, 71)], 0.8, 0.34)
mel(b, S(2520), [(0, 78), (0.7, 76), (1.4, 74), (2.8, 71)], 0.8, 0.32)
b = P("haru", S(2710), S(3110), -11.5)                     # terdiam, membagi nasi
padc(b, S(2715), 4.5, Bm, 0.3, att=1.0); padc(b, S(2850), 4.5, G_, 0.3, att=0.9); padc(b, S(2985), 4.5, D, 0.32, att=0.8)
mel(b, S(2900), [(0, 71), (1.4, 74), (2.8, 78)], 0.9, 0.3, "vib")
b = P("penutup", S(3105), DUR, -10.5)                      # tema penuh, lalu hening
for t, d, ch in [(S(3110), 2.6, D), (S(3188), 2.4, G_), (S(3260), 2.6, D), (S(3340), 2.6, A), (S(3420), 3.0, D)]:
    padc(b, t, d, ch, 0.42, warm=1000.0, att=0.4, rel=0.9)
mel(b, S(3130), THEME, 0.72, 0.42); mel(b, S(3330), [(0, 74), (0.5, 78), (1.0, 81), (1.8, 86)], 0.9, 0.38)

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
def crinkle(dur, seed):
    """kertas bungkus nasi: kresek pendek, bukan desis panjang"""
    r = rng(seed); y = np.zeros(ns(dur)); t = 0.0
    while t < dur - 0.05:
        k = ns(r.uniform(0.008, 0.03)); f = r.uniform(1800, 5000)
        s = bp(r.standard_normal(k), f * 0.6, f * 1.6, 2) * np.exp(-np.linspace(0, 6, k)); i = ns(t)
        y[i:i + k] += s[: len(y) - i] * r.uniform(0.3, 1.0); t += r.uniform(0.012, 0.05)
    return fades(y, 0.005, 0.05)
def crow(dur, seed):
    r = rng(seed); n = ns(dur); t = np.arange(n) / SR; u = t / dur
    f = 480 + 520 * np.clip(u / 0.12, 0, 1) ** 0.7 - 120 * np.clip((u - 0.35) / 0.65, 0, 1) ** 1.3
    f = f * (1 + 0.018 * np.sin(2 * np.pi * 7 * t))
    y = sum(np.sin(phase(f * k)) / k ** 0.8 for k in range(1, 9)); y = bp(y + 0.2 * r.standard_normal(n), 500, 4200, 2)
    env = np.clip(u / 0.04, 0, 1) * np.clip((1 - u) / 0.25, 0, 1) ** 1.4
    return fades(y * env, 0.005, 0.1)
def clock_ticks(dur, seed):
    r = rng(seed); y = np.zeros(ns(dur))
    for k in range(int(dur)):
        c = modal(0.09, [(2700.0 if k % 2 else 2150.0, 1.0, 0.012), (5200.0, 0.3, 0.006)], r); i = ns(k + 0.05)
        y[i:i + len(c)] += fades(c, 0.0003, 0.02)[: len(y) - i]
    return y
# suasana (pelan): jangkrik jarang di malam hari, burung pagi, celoteh pasar sangat pelan
bed(0.0, S(445), G.crickets(S(445), rng(2), voices=2), -29.0, 1.0, 1.0)
bed(S(440), S(1112), G.bird_chirps(S(672), rng(3), 0.35), -30.0, 1.0, 1.0)
bed(S(440), S(1112), G.babble(S(672), rng(4), 180.0, 1.0, rate=3.0, active=0.5), -31.0, 1.5, 1.5)
bed(S(1110), S(2195), G.crickets(S(1085), rng(5), voices=2), -29.0, 1.0, 1.0)
bed(S(2185), S(2717), G.babble(S(532), rng(6), 190.0, 1.0, rate=3.0, active=0.45), -32.0, 1.5, 1.5)
bed(S(2185), S(2717), G.bird_chirps(S(532), rng(7), 0.25), -31.0, 1.0, 1.0)
bed(S(2705), DUR, G.crickets(DUR - S(2705), rng(8), voices=2), -29.0, 1.0, 2.0)
# kejadian
ev("kokok pagi", S(452), crow(1.4, 9), -17.0, 0.2)
for k, t in enumerate([80, 355, 600, 1300, 1532, 1730, 2880, 3140, 3392]):
    ev("pindah kamera", S(t) - 0.1, G.whoosh(0.45, rng(50 + k), peak=0.14, f_lo=300, f_hi=1400, tail=0.1), -25.0)
ev("bungkus ditaruh", S(124), crinkle(0.5, 11), -20.0, 0.1)
ev("piring pagi", S(700), G.clink(rng(12)), -24.0, 0.2)
ev("detak jam", S(1545), clock_ticks(3.0, 13), -22.0)
t = S(1432); k = 0
while t < S(1788):
    ev("langkah Pak Darma", t, G.stroll_step(rng(100 + k), 0.3), -25.0, 0.1 * (k % 3 - 1)); t += 0.62; k += 1
ev("bungkus diambil", S(1795), crinkle(0.6, 14), -19.0)
ev("piring kenangan", S(2240), G.clink(rng(15)), -23.0, -0.2)
ev("bungkus dibuka", S(2924), crinkle(0.8, 16), -19.0)
ev("dibagi dua", S(2990), crinkle(0.4, 17), -21.0)
for k, t in enumerate([113, 1548, 1813, 2458, 2986, 3134]):        # kartu bantu: kilau kecil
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
