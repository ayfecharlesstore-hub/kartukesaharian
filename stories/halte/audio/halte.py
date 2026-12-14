# Campuran "Anak Itu Menunggu di Halte yang Sudah Dibongkar" (#26) dengan sistem suara /cartoon-3d-short
# (dsp.py, instruments.py, sfx_gen.py): musik orisinal sintesis + efek sintesis, suara narasi rekaman Asd.
# Takaran: musik ~10 LU di bawah suara (turun 3 dB saat bicara), efek titik awal 6-8 dB di bawah suara (EV_TRIM 4),
# hujan hanya di bidikan hujan (7, 9) dan gerimis tipis saat magrib (10-12), akhir -15 LUFS, puncak -1.2 dBTP.
# Jalankan dari stories/halte: python3 audio/halte.py
import os, json
import numpy as np
from scipy import ndimage, signal
from dsp import (SR, ns, tt, st, dbg, rng, lp, hp, bp, colored, smooth_noise, fades, pan, place, make_ir, convolve_st,
                 integrated, momentary_max, true_peak, read_wav, write_wav, modal, widen)
import instruments as I
import sfx_gen as G

HERE = os.path.dirname(os.path.abspath(__file__))
F = 30
DUR = 2545 / F
N = ns(DUR)
R = rng(26)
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
THEME = [(0, 76), (0.5, 74), (1, 72), (2, 74), (2.5, 76), (3, 79), (4, 76)]   # "menunggu": turun lalu naik pelan
parts = []
def P(name, a, b, lu):
    buf = section(); parts.append((name, a, b, buf, lu)); return buf

b = P("sore", 0.0, S(1150), -9.5)                          # sore biasa, penasaran, gosip ringan
for i, ch in enumerate([C, Am, F_, G7, C, Am, Dm, G7, C, Am, F_, G7, Am, F_, G7]):
    t = 0.2 + i * 2.5; padc(b, t, 2.6, ch, 0.28); arp(b, t, ch, 3, 0.83, 0.24, step=0.5)
mel(b, 1.2, THEME, 0.62, 0.3, "box"); mel(b, S(520), [(0, 79), (0.5, 77), (1, 76), (2, 74)], 0.6, 0.26, "glock")
mel(b, S(960), [(0, 72), (1, 71), (2, 69)], 0.7, 0.28, "box")
b = P("hujan", S(1140), S(1415), -10.0)                     # hujan, Raka tetap duduk: sendu, jarang
for i, ch in enumerate([Am, Em, F_, Em]):
    padc(b, S(1150) + i * 2.3, 2.5, ch, 0.3, warm=650.0, att=1.0)
mel(b, S(1200), [(0, 69), (1.5, 67), (3, 64)], 0.8, 0.26, "vib")
b = P("kenangan", S(1400), S(1780), -11.0)                  # kilas balik: kotak musik, hangat dan pudar
for i, ch in enumerate([F_, C, Dm, G7, F_, C]):
    padc(b, S(1410) + i * 2.1, 2.3, ch, 0.26, warm=700.0)
mel(b, S(1440), THEME, 0.6, 0.32, "box"); mel(b, S(1672), [(0, 72), (0.5, 74), (1, 76), (2, 74), (3, 72)], 0.6, 0.3, "box")
b = P("hujan2", S(1770), S(1980), -10.3)                    # takut, lalu payung Pak Haji: sedikit hangat
for i, ch in enumerate([Am, F_, Dm, C]):
    padc(b, S(1780) + i * 1.75, 1.9, ch, 0.3, warm=650.0 if i < 2 else 850.0)
mel(b, S(1915), [(0, 72), (0.5, 76), (1, 79)], 0.55, 0.26, "vib")
b = P("magrib", S(1975), S(2220), -8.3)                    # bus datang, Ayah turun, berlari: naik terang
for i, ch in enumerate([Dm, G7, Em, Am]):
    padc(b, S(1985) + i * 1.0, 1.15, ch, 0.28, att=0.4, rel=0.6)
for i, ch in enumerate([F_, G7, C, C]):
    t = S(2121) + i * 0.8; padc(b, t, 0.95, ch, 0.34, warm=1100.0, att=0.2, rel=0.5); arp(b, t, ch, 2, 0.4, 0.3, step=0.5)
mel(b, S(2160), [(0, 72), (0.5, 76), (1, 79), (1.5, 84)], 0.4, 0.36, "glock")
b = P("pulang", S(2210), DUR, -8.5)                        # pelukan, janji, penutup: tema penuh
for i, ch in enumerate([F_, C, Am, G7, F_, G7, C]):
    padc(b, S(2220) + i * 1.9, 2.1, ch, 0.32, warm=950.0)
mel(b, S(2236), THEME, 0.55, 0.34, "vib"); mel(b, S(2400), THEME, 0.5, 0.32, "box")
mel(b, S(2505), [(0, 72), (0.5, 76), (1.0, 79), (1.6, 84)], 0.45, 0.34, "vib")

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

# ================================================================ efek suara (sintesis, tanpa desis rapat di luar hujan)
sfx = section(); log = []
EV_TRIM = 4.0
def ev(name, t, y, lu, p=0.0):
    y = st(y) if p == 0.0 else pan(y, p)
    lu += EV_TRIM
    pad_ = np.pad(y, ((0, 0), (0, ns(0.4))))
    place(sfx, y * dbg(VREF + lu - momentary_max(pad_)), t); log.append((t, name, lu))
def bed(a, e, y, lu, fin=0.8, fout=0.8):
    y = fades(st(y)[:, : ns(e - a)], fin, fout); place(sfx, y * dbg(VREF + lu - integrated(y)), a)
def rain(dur, seed, dens=1.0):
    """hujan: tirai halus + tetes di atap seng/aspal (hanya di bidikan hujan)"""
    r = rng(seed); n = ns(dur); out = np.zeros((2, n))
    for ch in range(2):
        sw = 0.75 + 0.25 * smooth_noise(n, r, 0.3)
        out[ch] = bp(colored(n, r, 0.6), 900, 6500, 1) * sw * 0.35 * dens
    k = int(dur * 55 * dens)
    for _ in range(k):
        f0 = r.uniform(1800, 5200); c = modal(0.03, [(f0, 1.0, 0.004), (f0 * 1.7, 0.4, 0.003)], r)
        i = r.integers(0, max(1, n - len(c))); p = r.uniform(-0.8, 0.8)
        out[0, i:i + len(c)] += c * (1 - p) * 0.5 * r.uniform(0.2, 1.0); out[1, i:i + len(c)] += c * (1 + p) * 0.5 * r.uniform(0.2, 1.0)
    out += 0.25 * lp(np.stack([colored(n, r, 2.0), colored(n, r, 2.0)]), 220, 2)
    return out
def engine(dur, seed, f0=38.0, f1=38.0, bright=600.0):
    """mesin diesel bus / angkot: dengung rendah berdenyut, bukan desis"""
    r = rng(seed); n = ns(dur); t = np.arange(n) / SR
    f = np.linspace(f0, f1, n); ph = 2 * np.pi * np.cumsum(f) / SR
    y = sum(np.sin(k * ph) / k for k in range(1, 9)) * (0.8 + 0.2 * np.sin(ph * 0.5))
    y += 0.15 * bp(colored(n, r, 1.0), 120, bright, 2)
    return fades(lp(y, bright, 2) * (0.85 + 0.15 * smooth_noise(n, r, 3.0)), 0.5, 0.6)
def brake(seed, dur=0.9):
    """rem angin bus: psst singkat"""
    r = rng(seed); n = ns(dur); y = bp(r.standard_normal(n), 2500, 8000, 2) * np.exp(-tt(dur) / 0.35) * (1 - np.exp(-tt(dur) / 0.02))
    return fades(y, 0.005, 0.15)
def door(seed):
    """pintu lipat bus: dengus angin + klak"""
    r = rng(seed); a = brake(seed, 0.5) * 0.6
    c = modal(0.12, [(620.0, 1.0, 0.03), (1450.0, 0.5, 0.02)], r); a[ns(0.35): ns(0.35) + len(c)] += fades(c, 0.0005, 0.03) * 0.9
    return a
def thud(seed):
    """kardus jatuh di trotoar basah"""
    r = rng(seed); return fades(lp(r.standard_normal(ns(0.25)), 380, 2) * np.exp(-tt(0.25) / 0.05), 0.001, 0.05)
def shimmer(dur, base, seed):
    r = rng(seed); y = np.zeros(ns(dur))
    for k in range(10):
        f = base * 2 ** (r.choice([0, 4, 7, 12, 16]) / 12); t0 = (k / 10) * dur * 0.6
        c = modal(min(1.0, dur - t0), [(f, 1.0, 0.4), (f * 2.01, 0.25, 0.2)], r); i = ns(t0)
        y[i:i + len(c)] += fades(c, 0.01, 0.05)[: len(y) - i] * r.uniform(0.4, 1.0)
    return fades(y, 0.01, 0.2)
def umbrella(seed):
    """payung dibuka: fwump kain"""
    r = rng(seed); n = ns(0.35); y = bp(r.standard_normal(n), 250, 1800, 2) * np.sin(np.linspace(0, np.pi, n)) ** 2
    return fades(y, 0.01, 0.08)

# suasana
bed(0.0, S(1150), G.bird_chirps(S(1150), rng(2), 0.3), -31.0, 1.0, 1.0)
bed(S(495), S(720), G.babble(S(225), rng(4), 195.0, 1.0, rate=3.0, active=0.5), -30.5, 1.0, 1.0)   # bisik warga di warung
bed(S(1150) - 0.3, S(1410) + 0.4, rain(S(260) + 0.7, 7, 1.0), -25.0, 0.6, 0.8)                       # hujan turun
bed(S(1765), S(1975) + 0.4, rain(S(210) + 0.4, 8, 1.0), -25.5, 0.8, 0.8)
bed(S(1975), DUR, rain(DUR - S(1975), 9, 0.4), -32.0, 1.0, 2.0)                                       # gerimis tipis saat magrib
bed(S(1975), DUR, G.crickets(DUR - S(1975), rng(10), voices=2), -32.0, 1.5, 2.0)
# lalu lintas
ev("motor lewat", S(225), engine(2.6, 11, 85.0, 95.0, 1400.0), -26.0, 0.3)
ev("angkot lewat", S(510), engine(3.2, 12, 52.0, 58.0, 1000.0), -26.0, -0.2)
# kilas balik: bus datang, pintu, berangkat
ev("bus datang (dulu)", S(1530), engine(S(1775) - S(1530), 13, 40.0, 33.0), -26.0)
ev("rem bus (dulu)", S(1598), brake(14), -21.0)
ev("pintu bus (dulu)", S(1608), door(15), -22.0)
# magrib: bus datang, berhenti, pintu, Ayah turun, bus pergi
ev("bus datang", S(1985), engine(S(2250) - S(1985), 16, 44.0, 32.0), -25.0)
ev("rem bus", S(2049), brake(17, 1.1), -20.0)
ev("pintu bus buka", S(2078), door(18), -21.0)
ev("kardus jatuh", S(2150), thud(19), -22.0)
ev("pintu bus tutup", S(2205), door(20), -23.0, 0.2)
ev("bus pergi", S(2250), engine(5.5, 21, 34.0, 62.0, 900.0), -25.0, 0.3)
ev("payung Pak Haji", S(1880), umbrella(22), -24.0, 0.25)
ev("kartu satu pohon", S(434), shimmer(0.9, 1180, 23), -19.0)
for k, t in enumerate([250, 490, 705, 860, 940, 2215, 2400]):
    ev("pindah kamera", S(t) - 0.1, G.whoosh(0.45, rng(60 + k), peak=0.14, f_lo=300, f_hi=1400, tail=0.1), -26.0)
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
    if mask.any(): print(f"  selisih suara - latar saat bicara, {name:<10} {integrated(voice[:, mask]) - integrated(bg[:, mask]):5.1f} LU")
