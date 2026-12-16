# Campuran "Ibu Kantin yang Selalu Salah Hitung Kembalian" (#28) dengan sistem suara kartukesaharian (dsp.py, instruments.py, sfx_gen.py):
# musik orisinal sintesis + efek sintesis, suara narasi rekaman Asd.
# Takaran: musik ~10 LU di bawah suara (turun 3 dB saat bicara), efek titik 6-8 dB di bawah suara, suasana sekolah tipis,
# akhir -15 LUFS, puncak -1.2 dBTP. Jalankan dari stories/kantin: python3 audio/kantin.py
import os, json
# Tanpa scipy: PYTHONPATH=../../scripts/scipyshim:audio python3 audio/kantin.py (pengganti numpy untuk fungsi scipy yang dipakai)
import numpy as np
from scipy import ndimage, signal
from dsp import (SR, ns, tt, st, dbg, rng, lp, hp, bp, colored, smooth_noise, fades, pan, place, make_ir, convolve_st,
                 integrated, momentary_max, true_peak, read_wav, write_wav, modal)
import instruments as I
import sfx_gen as G

HERE = os.path.dirname(os.path.abspath(__file__))
F = 30
DUR = 2320 / F
N = ns(DUR)
R = rng(28)
m = I.m2f
S = lambda f: f / F                      # frame cerita -> detik

x, sr = read_wav(os.path.join(HERE, "tmp", "voice48.wav"))
assert sr == SR, sr
voice = np.zeros((2, N)); n0 = min(N, x.shape[1]); voice[:, :n0] = x[:, :n0]
VREF = integrated(voice)
words = json.load(open(os.path.join(HERE, "words.json"), encoding="utf-8"))

# ================================================================ musik (orisinal)
C, Am, F_, G7, Dm, Em = [48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [38, 45, 50, 53], [40, 47, 52, 55]
E7 = [40, 47, 50, 56]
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
THEME = [(0, 72), (0.5, 74), (1, 76), (2, 79), (3, 77), (3.5, 76), (4, 72)]   # "kembalian": naik ringan, turun pulang
parts = []
def P(name, a, b, lu):
    buf = section(); parts.append((name, a, b, buf, lu)); return buf

b = P("kantin", 0.0, S(405), -9.5)                          # kantin Bu Sri, 20 tahun: hangat, sehari-hari
for i, ch in enumerate([C, F_, G7, C, Am, F_, G7]):
    t = 0.2 + i * 2.0; padc(b, t, 2.1, ch, 0.26); arp(b, t, ch, 3, 0.66, 0.24, step=0.5)
mel(b, 0.9, THEME, 0.5, 0.3, "glock"); mel(b, S(205), THEME, 0.5, 0.26, "box")
b = P("bisik", S(395), S(612), -10.5)                       # di kelas: bisik, rencana nakal, berjingkat
for i, ch in enumerate([Am, Dm, E7, Am]):
    t = S(405) + i * 1.8; padc(b, t, 1.9, ch, 0.22, warm=650.0, att=0.25, rel=0.5)
    arp(b, t, ch, 4, 0.45, 0.25, order=(0, 2, 1, 3), step=1.0)
mel(b, S(520), [(0, 76), (0.5, 75), (1, 76), (1.5, 79)], 0.3, 0.24, "glock")
b = P("antre", S(600), S(1050), -10.0)                      # jam istirahat: antre, pas, pas, semua pas... lebih
for i, ch in enumerate([C, Am, F_, G7, C, Am, F_, G7, Dm, G7]):
    t = S(612) + i * 1.45; padc(b, t, 1.6, ch, 0.24, att=0.3, rel=0.6); arp(b, t, ch, 2, 0.72, 0.24, step=0.5)
mel(b, S(832), [(0, 79), (0.5, 84)], 0.3, 0.26, "glock"); mel(b, S(872), [(0, 79), (0.5, 84)], 0.3, 0.26, "glock")
mel(b, S(986), [(0, 72), (1, 73), (2, 74)], 0.35, 0.24, "vib")
b = P("bayu", S(1040), S(1135), -11.0)                      # Bayu, pendiam, paling belakang
for i, ch in enumerate([Am, F_]):
    padc(b, S(1045) + i * 1.5, 1.7, ch, 0.24, warm=600.0, att=0.8)
mel(b, S(1060), [(0, 69), (1, 67), (2, 64)], 0.45, 0.22, "box")
b = P("intip", S(1125), S(1445), -11.0)                     # besoknya: Dimas mengintip dari balik tiang
for i, ch in enumerate([Am, Em, Dm, E7, Am, Em]):
    t = S(1135) + i * 1.7; padc(b, t, 1.8, ch, 0.24, warm=600.0, att=0.5)
    arp(b, t, ch, 2, 0.85, 0.2, order=(0, 2, 1, 3), step=1.0)
mel(b, S(1394), [(0, 72), (0.5, 76), (1, 79)], 0.3, 0.24, "glock")
b = P("curang", S(1440), S(1600), -10.0)                    # "Bu! Bayu curang!"
for i, ch in enumerate([Dm, E7, Dm, E7]):
    t = S(1450) + i * 1.25; padc(b, t, 1.3, ch, 0.28, att=0.1, rel=0.4); arp(b, t, ch, 2, 0.62, 0.26, step=0.5)
b = P("ssst", S(1595), S(1885), -11.0)                      # Ssst. Ibunya Bayu sakit... dia malu
for i, ch in enumerate([F_, C, Dm, Am, F_, G7]):
    padc(b, S(1605) + i * 1.6, 1.8, ch, 0.26, warm=750.0, att=0.9)
mel(b, S(1700), [(0, 69), (1, 72), (2, 74), (3, 72)], 0.6, 0.24, "vib")
b = P("adik", S(1875), S(2060), -10.5)                      # separuh gorengan untuk adik di rumah
for i, ch in enumerate([F_, C, Am, G7, F_]):
    padc(b, S(1885) + i * 1.25, 1.4, ch, 0.28, warm=900.0)
mel(b, S(1950), [(0, 72), (0.5, 74), (1, 76), (2, 74), (3, 72)], 0.5, 0.28, "box")
b = P("esok", S(2050), DUR, -8.5)                           # besok paginya: kembaliannya simpan aja, Bu
for i, ch in enumerate([F_, G7, C, Am, F_, G7, C]):
    padc(b, S(2060) + i * 1.2, 1.35, ch, 0.32, warm=1000.0)
    arp(b, S(2060) + i * 1.2, ch, 2, 0.6, 0.22, step=0.5)
mel(b, S(2105), THEME, 0.45, 0.32, "glock"); mel(b, S(2238), THEME, 0.45, 0.32, "box")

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
def steps(t0, t1, every, seed, lu, p=0.0, scuff=0.4):
    r = rng(seed); t = t0
    while t < t1:
        ev("langkah", t, G.stroll_step(r, scuff), lu + r.uniform(-1.5, 0.5), p); t += every * r.uniform(0.92, 1.08)
def rustle(seed, dur=0.35, lo=1500, hi=8000):
    """kertas: uang kertas atau bungkus gorengan"""
    r = rng(seed); n = ns(dur); y = bp(r.standard_normal(n), lo, hi, 1) * smooth_noise(n, r, 30.0) ** 2 * np.sin(np.linspace(0, np.pi, n))
    return fades(y, 0.005, 0.06)
def coin(seed, f0=3300):
    r = rng(seed); return G.clink(r, f0, 0.18) * 0.9
def tin(seed):
    """uang masuk kaleng: dentang kaleng + ketuk"""
    r = rng(seed); y = modal(0.35, [(r.uniform(900, 1000), 1.0, 0.12), (r.uniform(2300, 2500), 0.5, 0.06), (3900, 0.25, 0.03)], r)
    return fades(y + 0.3 * bp(r.standard_normal(ns(0.35)), 800, 5000, 1) * np.exp(-tt(0.35) / 0.01), 0.001, 0.1)
def bell(dur, seed):
    """bel sekolah listrik: palu memukul mangkuk 18 kali per detik"""
    r = rng(seed); y = np.zeros(ns(dur + 0.8)); t = 0.0
    while t < dur:
        c = modal(0.6, [(1180, 1.0, 0.5), (2830, 0.5, 0.3), (4150, 0.25, 0.15)], r); i = ns(t)
        y[i:i + len(c)] += c[: len(y) - i] * r.uniform(0.85, 1.0); t += 1 / 18
    return fades(y, 0.005, 0.3)
def cupdown(seed):
    r = rng(seed); return fades(modal(0.12, [(r.uniform(500, 600), 1.0, 0.02), (1400, 0.3, 0.01)], r), 0.001, 0.04)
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
def sizzle(dur, seed):
    """wajan gorengan di belakang: desis minyak tipis"""
    r = rng(seed); n = ns(dur)
    y = bp(r.standard_normal(n), 3000, 11000, 1) * (0.5 + 0.5 * smooth_noise(n, r, 3.0))
    y += 0.4 * G.bubbles(dur, r, 14.0, 1500, 6000)
    return y

# suasana: sekolah pagi, burung, wajan gorengan, ramai jam istirahat, kelas
bed(0.0, DUR, G.bird_chirps(DUR, rng(2), 0.3), -32.0, 1.0, 1.5)
bed(0.0, DUR, G.breeze(DUR, rng(3), 0.5, bright=700), -37.0, 1.0, 1.5)
for a, e in [(0, 405), (600, 1045), (1130, 2055), (2055, 2320)]:
    bed(S(a), S(e), sizzle(S(e - a), 4 + a), -36.0, 0.6, 0.6)
bed(S(405), S(600), G.babble(S(195), rng(5), 230.0, 1.15, rate=2.6, active=0.35), -34.0, 0.8, 0.8)      # kelas, bisik-bisik
bed(S(612), S(1045), G.babble(S(433), rng(6), 260.0, 1.2, rate=3.6, active=0.7), -29.0, 1.0, 1.0)       # jam istirahat
bed(S(1130), S(1440), G.babble(S(310), rng(7), 250.0, 1.2, rate=3.0, active=0.4), -34.0, 1.0, 1.0)
bed(S(2055), S(2320), G.babble(S(265), rng(8), 250.0, 1.2, rate=3.0, active=0.45), -34.0, 1.0, 1.5)
# hari 1 pagi: Andi beli
ev("uang kertas", S(228), rustle(11), -27.0, -0.1); ev("uang ke kaleng", S(278), tin(12), -27.0, 0.1)
ev("uang dikembalikan", S(300), rustle(13), -28.0); ev("bungkus", S(336), rustle(14, 0.45, 900, 6000), -27.0)
steps(S(352), S(404), 0.38, 15, -32.0)
# kelas
ev("gelembung pikun", S(520), pop_(16), -24.0); ev("gelembung manfaatin", S(556), pop_(17), -24.0)
# jam istirahat
ev("bel istirahat", S(606), bell(1.6, 18), -21.0, 0.2)
steps(S(626), S(700), 0.3, 19, -30.0, scuff=0.3)
ev("uang kertas Dimas", S(722), rustle(20), -27.0); ev("uang ke kaleng", S(774), tin(21), -27.0, 0.1)
ev("koin seribu", S(792), coin(22), -25.0)
ev("PAS", S(832), pop_(23), -25.0); ev("PAS", S(872), pop_(24), -25.0); ev("koin Rani", S(880), coin(25, 3600), -26.0)
ev("SEMUA PAS", S(903), shimmer(0.6, 1300, 26), -25.0)
ev("LEBIH", S(986), G.whoosh(0.5, rng(27), peak=0.12, f_lo=600, f_hi=200, tail=0.2), -27.0)
# hari 2
ev("BESOKNYA", S(1136), shimmer(0.6, 1100, 28), -25.0)
steps(S(1192), S(1238), 0.42, 29, -32.0)
ev("koin lima ratus", S(1270), coin(30, 3900), -25.0); ev("koin ke kaleng", S(1318), tin(31), -27.0, 0.1)
ev("bungkus", S(1335), rustle(32, 0.45, 900, 6000), -27.0); ev("gelas", S(1372), cupdown(33), -26.0)
ev("koin seribu", S(1398), coin(34), -24.0)
steps(S(1451), S(1490), 0.24, 35, -27.0, scuff=0.3)
ev("CURANG", S(1523), pop_(36), -23.0); ev("DIKERJAIN", S(1559), pop_(37), -23.0)
ev("SSST", S(1662), G.whoosh(0.6, rng(38), peak=0.2, f_lo=2500, f_hi=6000, tail=0.2), -28.0)
steps(S(1614), S(1700), 0.45, 39, -33.0, -0.2, scuff=0.7)
for k, t in enumerate([1687, 1736, 1842]): ev("kartu", S(t), shimmer(0.7, 1000 + 110 * k, 40 + k), -26.0)
ev("bungkus dibelah", S(1935), rustle(43, 0.6, 900, 6000), -27.0, 0.2)
ev("UNTUK ADIK", S(2002), shimmer(0.8, 1250, 44), -24.0)
# hari 3
ev("BESOK PAGINYA", S(2067), shimmer(0.6, 1200, 45), -25.0)
ev("uang kertas Dimas", S(2108), rustle(46), -27.0); ev("uang ke kaleng", S(2140), tin(47), -27.0, 0.1)
ev("bungkus", S(2156), rustle(48, 0.45, 900, 6000), -27.0)
ev("SIMPAN AJA", S(2192), pop_(49), -24.0); ev("UNTUK BESOK", S(2240), shimmer(0.9, 1300, 50), -23.0)
for k, t in enumerate([405, 600, 1045, 1130, 2055, 2245]):
    ev("pindah", S(t) - 0.1, G.whoosh(0.45, rng(90 + k), peak=0.14, f_lo=300, f_hi=1400, tail=0.1), -28.0)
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
