# Mix for "Payung yang Selalu Tertinggal di Halte": voice front, CC0 Freesound beds/effects (sfx/sfx_sources.json),
# a soft synthesized score under the voice, -14 LUFS. Run from stories/payung: python3 audio/mix.py
import numpy as np, soundfile as sf, subprocess
import json
SR = 48000; F = 30
MAP = json.load(open("audio/timemap.json"))
def T(fo):
    """old-plan frame -> seconds in the final (re-timed) voice"""
    o, n = MAP["old"], MAP["new"]
    for i in range(1, len(o)):
        if fo <= o[i]: return (n[i - 1] + (fo - o[i - 1]) / (o[i] - o[i - 1]) * (n[i] - n[i - 1])) / F
    return n[-1] / F
DUR = MAP["newTotal"] / F; N = int(DUR * SR)
def ld(n):
    x, _ = sf.read(f"audio/tmp/{n}.wav"); x = x.astype(np.float32)
    return x / (np.abs(x).max() + 1e-9)
def put(buf, x, t, g=1.0, fade=0.03):
    i = int(t * SR)
    if i >= N: return
    x = x[:N - i].copy(); k = min(int(fade * SR), len(x) // 2)
    if k > 0: x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k)
    buf[i:i + len(x)] += x * g
def bed(name, f0, f1, g, off=0.0, fade=0.8):
    x = ld(name); seg = int((T(f1) - T(f0)) * SR)
    x = np.resize(np.roll(x, -int(off * SR)), seg); put(sfx, x, T(f0), g, fade)
def onset(name, thr=0.35, length=0.9, skip=0.0):
    x = ld(name); i0 = int(skip * SR); a = np.where(np.abs(x[i0:]) > thr)[0]
    i = i0 + (a[0] if len(a) else 0); i = max(0, i - int(0.03 * SR)); return x[i:i + int(length * SR)]
sfx = np.zeros(N, np.float32)
# beds: rain (halte days), dark wind + far thunder (Kamis), evening crickets + wind (gang)
bed("hujanjalan", 0, 950, 0.30); bed("gerimis", 0, 950, 0.14, 60)
bed("angin", 935, 1310, 0.16, 20); put(sfx, ld("guntur"), T(960), 0.30, 0.5); put(sfx, ld("guntur"), T(1190), 0.18, 0.5)
bed("jangkrik", 1298, 1920, 0.10); bed("angin", 1298, 1920, 0.07, 90)
bed("hujanjalan", 1906, 2152, 0.30, 120); bed("gerimis", 1906, 2152, 0.14, 200)
bed("anak", 425, 600, 0.20, 12)
# actions
put(sfx, onset("payung", 0.4, 0.9), T(510), 0.45)                    # Dimas opens the umbrella
put(sfx, onset("payung", 0.4, 0.5, 6.0), T(1240), 0.25)               # green umbrella set down
run = ld("langkah")
put(sfx, run[:int(4.3 * SR)], T(1325), 0.32, 0.1)                     # the chase
put(sfx, run[int(5 * SR):int(6.2 * SR)], T(1500), 0.18, 0.1)
sp = ld("cipratan")
for i, t in enumerate([1345, 1372, 1405, 1430]): put(sfx, sp[int(i * 1.6 * SR):int((i * 1.6 + 0.9) * SR)], T(t), 0.35)
wh = ld("whoosh")
for t in [52, 300, 806, 1005, 1395, 1580, 2075]: put(sfx, wh, T(t), 0.16, 0.05)
# soft pop for each help card (synth: a short rounded "pok")
tt = np.arange(int(0.16 * SR)) / SR
pok = (np.sin(2 * np.pi * (520 + 380 * np.exp(-tt * 40)) * tt) * np.exp(-tt * 28)).astype(np.float32)
for t in [981, 1129, 1396, 1607, 1818, 1991]: put(sfx, pok, T(t), 0.30, 0.005)
for k in range(1, 30):                                                  # counting ticks 1 -> 30
    t0 = 1607 + 34 * k / 29; put(sfx, pok[:int(0.05 * SR)] * 0.5, T(t0), 0.15, 0.003)
# score: soft plucks, minor-pentatonic mystery until the reveal, then warm major; a low pad underneath
mus = np.zeros(N, np.float32); t = np.arange(N) / SR
minor = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0]; major = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25]
rng = np.random.default_rng(5); beat = 60 / 76; k = 0; tt0 = 0.4
while tt0 < DUR - 1.0:
    sc = minor if tt0 < T(1560) else major
    f = sc[(k * 2 + int(rng.integers(0, 3))) % 6] * (0.5 if (k % 8) < 4 else 1)
    if T(1300) < tt0 < T(1450): f *= 1.0  # chase keeps the pulse
    d = int(1.2 * SR); i = int(tt0 * SR); n = min(d, N - i); tm = np.arange(n) / SR
    w = (np.sin(2 * np.pi * f * tm) + 0.25 * np.sin(4 * np.pi * f * tm)) * np.exp(-tm * 4.0)
    mus[i:i + n] += w.astype(np.float32) * 0.5
    step = beat * (0.5 if T(1310) < tt0 < T(1450) else (1 if k % 3 else 2)); tt0 += step; k += 1
pad_m = sum(np.sin(2 * np.pi * fr * t) for fr in [110.0, 130.81, 164.81]); pad_M = sum(np.sin(2 * np.pi * fr * t) for fr in [130.81, 164.81, 196.0])
xf = np.clip((t - T(1540)) / 2.0, 0, 1)
mus += (0.05 * ((1 - xf) * pad_m + xf * pad_M) * (0.6 + 0.4 * np.sin(2 * np.pi * t / 9))).astype(np.float32)
mus[:SR] *= np.linspace(0, 1, SR); mus[-2 * SR:] *= np.linspace(1, 0, 2 * SR)
v = ld("voice"); voice = np.zeros(N, np.float32); voice[:min(N, len(v))] = v[:N]
env = np.convolve(np.abs(voice), np.ones(4800) / 4800, "same"); duck = 1 - 0.5 * np.clip(env / 0.05, 0, 1)
mus = mus / (np.abs(mus).max() + 1e-6) * 0.16 * duck
sfx = sfx * (1 - 0.35 * np.clip(env / 0.05, 0, 1))
mix = voice * 0.9 + mus + sfx * 0.55
sf.write("audio/pre.wav", mix, SR)
import json, re
m = subprocess.run(["ffmpeg", "-hide_banner", "-i", "audio/pre.wav", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
j = json.loads(re.search(r"\{[^{}]*input_i[^{}]*\}", m).group(0))
ln = f"volume={-14.0 - float(j['input_i']) + 1.4:.2f}dB,alimiter=limit=0.84:attack=3:release=60:level=disabled"
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", "audio/pre.wav", "-af", f"{ln},apad=whole_dur={DUR:.3f},atrim=0:{DUR:.3f}", "-ar", "48000", "-ac", "2", "audio/mix.wav"], check=True)
print("ok", DUR)
