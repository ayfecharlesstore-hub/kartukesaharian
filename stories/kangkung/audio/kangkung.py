# Campuran "Kangkung yang Tertinggal di Pagar" (#27) dengan sistem suara kartukesaharian (dsp.py, instruments.py, sfx_gen.py):
# musik orisinal sintesis + efek sintesis, suara narasi rekaman Asd.
# Takaran: musik ~10 LU di bawah suara (turun 3 dB saat bicara), efek titik 6-8 dB di bawah suara, suasana pagi kampung tipis,
# akhir -15 LUFS, puncak -1.2 dBTP. Jalankan dari stories/kangkung: python3 audio/kangkung.py
import os, json
# Tanpa scipy: PYTHONPATH=../../scripts/scipyshim:audio python3 audio/kangkung.py (pengganti numpy untuk fungsi scipy yang dipakai)
import numpy as np
from scipy import ndimage, signal
from dsp import (SR, ns, tt, st, dbg, rng, lp, hp, bp, colored, smooth_noise, fades, pan, place, make_ir, convolve_st,
                 integrated, momentary_max, true_peak, read_wav, write_wav, modal)
import instruments as I
import sfx_gen as G

HERE = os.path.dirname(os.path.abspath(__file__))
F = 30
DUR = 2530 / F
N = ns(DUR)
R = rng(27)
m = I.m2f
S = lambda f: f / F                      # frame cerita -> detik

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
THEME = [(0, 72), (0.5, 76), (1, 79), (2, 77), (2.5, 76), (3, 74), (4, 72)]   # "kangkung di pagar": naik, lalu pulang pelan
parts = []
def P(name, a, b, lu):
    buf = section(); parts.append((name, a, b, buf, lu)); return buf

b = P("pagi", 0.0, S(540), -9.5)                           # pagi biasa, gerobak, kangkung di paku
for i, ch in enumerate([C, F_, G7, C, Am, F_, G7, C]):
    t = 0.2 + i * 2.2; padc(b, t, 2.3, ch, 0.26); arp(b, t, ch, 3, 0.73, 0.24, step=0.5)
mel(b, 1.0, THEME, 0.55, 0.3, "glock"); mel(b, S(300), THEME, 0.55, 0.28, "box")
b = P("gosip", S(530), S(1150), -10.0)                     # bisik-bisik di lapak dan pos ronda: jenaka, berjingkat
for i, ch in enumerate([Am, Dm, Am, Em, Am, Dm, F_, Em, Am, Dm]):
    t = S(540) + i * 2.0; padc(b, t, 2.1, ch, 0.22, warm=700.0, att=0.3, rel=0.6)
    arp(b, t, ch, 4, 0.5, 0.26, order=(0, 2, 1, 3), step=1.0)
mel(b, S(645), [(0, 76), (0.5, 79), (1, 84)], 0.35, 0.26, "glock"); mel(b, S(1029), [(0, 69), (1, 68), (2, 69)], 0.4, 0.24, "vib")
b = P("intip", S(1140), S(1380), -11.0)                     # Senin: mengintip dari balik tiang
for i, ch in enumerate([Am, Em, Dm, Em]):
    padc(b, S(1150) + i * 2.0, 2.2, ch, 0.26, warm=600.0, att=0.9)
mel(b, S(1300), [(0, 69), (1, 71), (2, 72), (3, 74)], 0.45, 0.22, "box")
b = P("harun", S(1370), S(1805), -10.5)                     # gerbang terbuka, Pak Harun: hangat, pelan
for i, ch in enumerate([F_, C, Dm, G7, F_, C, Am, G7, F_, C]):
    padc(b, S(1380) + i * 1.45, 1.6, ch, 0.28, warm=850.0)
mel(b, S(1450), THEME, 0.62, 0.3, "box"); mel(b, S(1640), [(0, 72), (1, 74), (2, 76), (3, 74), (4, 72)], 0.6, 0.28, "vib")
b = P("kejar", S(1795), S(1985), -9.5)                      # Bu Darsih berlari ke ujung gang
for i, ch in enumerate([Dm, G7, Em, Am, Dm, G7]):
    t = S(1803) + i * 1.0; padc(b, t, 1.1, ch, 0.26, att=0.2, rel=0.4); arp(b, t, ch, 2, 0.5, 0.26, step=0.5)
b = P("jujur", S(1975), S(2290), -10.5)                     # Mang Ujang: bekal, nasi separuh, gantian
for i, ch in enumerate([C, Am, F_, G7, C, Am, F_, G7]):
    padc(b, S(1985) + i * 1.25, 1.4, ch, 0.28, warm=950.0)
mel(b, S(2150), [(0, 72), (0.5, 74), (1, 76), (2, 79)], 0.5, 0.3, "vib")
b = P("esok", S(2278), DUR, -8.5)                          # pagi berikutnya: dua ikat di pagar, tema penuh
for i, ch in enumerate([F_, G7, C, Am, F_, G7, C]):
    padc(b, S(2285) + i * 1.25, 1.4, ch, 0.32, warm=1000.0)
    arp(b, S(2285) + i * 1.25, ch, 2, 0.6, 0.22, step=0.5)
mel(b, S(2300), THEME, 0.5, 0.34, "glock"); mel(b, S(2440), THEME, 0.5, 0.32, "box")

ctrl = np.zeros(int(DUR * 1000) + 2)
for w in words: ctrl[max(0, int((w["s"] - 0.12) * 1000)): int((w["e"] + 0.22) * 1000)] = 1.0
ctrl = ndimage.uniform_filter1d(ctrl, 260, mode="nearest")
duck = dbg(np.interp(np.arange(N) / SR, np.arange(len(ctrl)) / 1000, -3.0 * ctrl))
hall = make_ir(1.5, 5, pre=0.016, hf=1.3)
music = section()
for name, a, e, buf, lu in parts:
    wet = hp(buf + 0.2 * convolve_st(buf, hall), 55) * duck[None, :]
    cut = ns(min(DUR, e + 1.2)); wet[:, cut:] = 0; k = ns(min(DUR, e))
    if cut > k: wet[:, k:cut] *= np.linspace(1, 0, cut - k) ** 2
    L = integrated(wet[:, ns(a): ns(e)])
    music += wet * dbg(VREF + lu - L)

# ================================================================ efek suara (sintesis)
sfx = section(); log = []
EV_TRIM = 4.0
def ev(name, t, y, lu, p=0.0):
    y = st(y) if p == 0.0 else pan(y, p)
    lu += EV_TRIM
    pad_ = np.pad(y, ((0, 0), (0, ns(0.4))))
    place(sfx, y * dbg(VREF + lu - momentary_max(pad_)), t); log.append((t, name, lu))
def bed(a, e, y, lu, fin=0.8, fout=0.8):
    y = fades(st(y)[:, : ns(e - a)], fin, fout); place(sfx, y * dbg(VREF + lu - integrated(y)), a)
def cart(dur, seed, k0=1.0, k1=1.0):
    """gerobak sayur didorong: gemuruh roda di paving, krincing pikulan, decit as roda berkala"""
    r = rng(seed); n = ns(dur); env = np.linspace(k0, k1, n)
    y = lp(colored(n, r, 1.5), 260, 2) * 0.9 * env
    y += 0.35 * bp(r.standard_normal(n), 300, 1600, 1) * (0.6 + 0.4 * smooth_noise(n, r, 9.0)) * env
    y += 0.25 * G.rattle(dur, r, 9, env=env, heavy=True)
    t = 0.4
    while t < dur - 0.4:
        c = G.creak(0.22, r, 300, 360, rough=0.08, noise=0.01) * 0.18
        i = ns(t); kk = env[min(i, n - 1)]; y[i:i + len(c)] += c[: n - i] * kk; t += r.uniform(0.9, 1.3)
    return fades(y, 0.25, 0.4)
def whistle(seed, notes):
    """siulan Mang Ujang: nada murni bergetar + napas"""
    r = rng(seed); out = np.zeros(ns(sum(d for _, d in notes) + 0.3)); t0 = 0.0
    for n_, d in notes:
        k = ns(d); t = np.arange(k) / SR; f = m(n_ + 12) * (1 + 0.006 * np.sin(2 * np.pi * 5.5 * t))
        y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.03) * np.minimum(1, (d - t) / 0.05)
        y += 0.05 * bp(r.standard_normal(k), 1500, 6000, 1) * np.minimum(1, t / 0.03)
        out[ns(t0): ns(t0) + k] += y; t0 += d
    return fades(out, 0.01, 0.1)
def tap(seed):
    """ujung tongkat di paving: tok kayu kecil"""
    r = rng(seed); return fades(modal(0.18, [(r.uniform(820, 980), 1.0, 0.02), (r.uniform(1900, 2300), 0.4, 0.01)], r)
                                + 0.3 * bp(r.standard_normal(ns(0.18)), 1500, 6000, 1) * np.exp(-tt(0.18) / 0.004), 0.0005, 0.05)
def steps(t0, t1, every, seed, lu, p=0.0, scuff=0.4):
    r = rng(seed); t = t0; k = 0
    while t < t1:
        ev("langkah", t, G.stroll_step(r, scuff), lu + r.uniform(-1.5, 0.5), p); t += every * r.uniform(0.92, 1.08); k += 1
def rustle(seed, dur=0.45):
    """ikatan kangkung bergesek: kresek daun basah"""
    r = rng(seed); n = ns(dur); y = bp(r.standard_normal(n), 1200, 7000, 1) * smooth_noise(n, r, 25.0) ** 2 * np.sin(np.linspace(0, np.pi, n))
    return fades(y, 0.01, 0.08)
def clinknail(seed):
    r = rng(seed); return G.clink(r, 2600, 0.15) * 0.8
def pop_(seed):
    r = rng(seed); n = ns(0.12); f = np.linspace(500, 900, n)
    return fades(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt(0.12) / 0.03), 0.002, 0.03)
def shimmer(dur, base, seed):
    r = rng(seed); y = np.zeros(ns(dur))
    for k in range(10):
        f = base * 2 ** (r.choice([0, 4, 7, 12, 16]) / 12); t0 = (k / 10) * dur * 0.6
        c = modal(min(1.0, dur - t0), [(f, 1.0, 0.4), (f * 2.01, 0.25, 0.2)], r); i = ns(t0)
        y[i:i + len(c)] += fades(c, 0.01, 0.05)[: len(y) - i] * r.uniform(0.4, 1.0)
    return fades(y, 0.01, 0.2)

# suasana: pagi kampung, burung, bisik di lapak dan pos ronda, jangkrik tidak ada (semua pagi)
bed(0.0, DUR, G.bird_chirps(DUR, rng(2), 0.35), -31.0, 1.0, 1.5)
bed(0.0, DUR, G.breeze(DUR, rng(3), 0.6, bright=700), -36.0, 1.0, 1.5)
bed(S(540), S(905), G.babble(S(365), rng(4), 200.0, 1.0, rate=3.0, active=0.5), -30.0, 1.0, 1.0)     # lapak sayur
bed(S(925), S(1135), G.babble(S(210), rng(5), 150.0, 1.0, rate=2.6, active=0.45), -31.0, 1.0, 1.0)    # pos ronda
# hari 1
ev("kangkung digantung", S(72), rustle(11), -27.0, -0.1); ev("paku", S(90), clinknail(12), -27.0, -0.1)
steps(S(172), S(210), 0.42, 13, -31.0)
ev("gerobak didorong", S(232), cart(S(30), 14, 0.2, 1.0), -27.0, 0.2)
# hari 2: datang, berhenti, gantung, pergi bersiul
ev("gerobak datang", S(258), cart(S(385 - 258), 15, 1.0, 0.3), -27.0, 0.3)
ev("rem gerobak", S(383), G.creak(0.35, rng(16), 260, 200, rough=0.1), -27.0, 0.2)
steps(S(388), S(408), 0.4, 17, -31.0)
ev("kangkung digantung", S(415), rustle(18), -26.0); ev("paku", S(440), clinknail(19), -27.0)
steps(S(446), S(466), 0.4, 20, -31.0)
ev("gerobak pergi", S(470), cart(S(60), 21, 0.4, 1.0), -27.0, -0.3)
ev("siulan", S(486), whistle(22, [(72, 0.22), (76, 0.22), (79, 0.45), (77, 0.2), (76, 0.2), (74, 0.5)]), -23.0, -0.2)
# gosip
ev("kartu hati", S(645), shimmer(0.7, 1400, 23), -24.0)
ev("kartu layu", S(795), G.whoosh(0.5, rng(24), peak=0.12, f_lo=600, f_hi=200, tail=0.2), -27.0)
ev("gelembung utang", S(1029), pop_(25), -24.0); ev("gelembung cari muka", S(1089), pop_(26), -24.0)
# Senin
ev("kartu senin", S(1145), shimmer(0.6, 1100, 27), -25.0)
ev("kangkung digantung", S(1178), rustle(28), -27.0, -0.2); ev("paku", S(1202), clinknail(29), -28.0, -0.2)
ev("gerobak pergi", S(1258), cart(S(40), 30, 0.6, 0.2), -28.0, -0.4)
steps(S(1292), S(1358), 0.55, 31, -34.0, scuff=0.8)
# gerbang, Pak Harun
ev("gerbang berderit", S(1386), G.creak(1.0, rng(32), 140, 220, G.SMALLMETAL if hasattr(G, "SMALLMETAL") else G.WOOD, rough=0.1), -22.0, -0.2)
for k, t in enumerate(range(1442, 1560, 22)):
    ev("tongkat", S(t), tap(40 + k), -28.0, -0.1)
    if k % 2 == 0: ev("langkah Harun", S(t) + 0.3, G.stroll_step(rng(60 + k), 0.9), -32.0, -0.1)
ev("kangkung diambil", S(1580), rustle(33), -27.0)
for k, t in enumerate([1610, 1684, 1742]): ev("kartu kenangan", S(t), shimmer(0.8, 1050 + 120 * k, 34 + k), -24.0)
# kejar
steps(S(1803), S(1880), 0.26, 37, -28.0, scuff=0.3)
# jujur
for k, t in enumerate([2091, 2149, 2182, 2217]): ev("kartu", S(t), shimmer(0.6, 1200 + 90 * k, 70 + k), -25.0)
# esok
ev("kartu dua", S(2350), shimmer(0.7, 1300, 80), -24.0)
for k, t in enumerate(range(2382, 2440, 22)): ev("tongkat", S(t), tap(81 + k), -29.0)
for k, t in enumerate([258, 530, 915, 1141, 1370, 1800, 1975, 2278, 2440]):
    ev("pindah kamera", S(t) - 0.1, G.whoosh(0.45, rng(90 + k), peak=0.14, f_lo=300, f_hi=1400, tail=0.1), -27.0)
room = make_ir(0.7, 9, pre=0.01, hf=1.6)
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
    if mask.any(): print(f"  selisih suara - latar saat bicara, {name:<10} {integrated(voice[:, mask]) - integrated(bg[:, mask]):5.1f} LU")
