import numpy as np
from functools import lru_cache

# ---------------- Butterworth design (bilinear transform, like scipy.signal.butter) ----------------
def _zpk2sos(z, p, k):
    z = list(np.atleast_1d(z)); p = list(np.atleast_1d(p))
    # pair poles: complex conjugates together, reals together
    cp = sorted([x for x in p if x.imag > 1e-12], key=lambda x: -abs(x))
    rp = sorted([x.real for x in p if abs(x.imag) <= 1e-12], key=lambda x: -abs(x))
    pairs = [(x, np.conj(x)) for x in cp]
    while len(rp) >= 2: pairs.append((rp.pop(0), rp.pop(0)))
    if rp: pairs.append((rp.pop(0), None))
    cz = [x for x in z if x.imag > 1e-12]; rz = [x.real for x in z if abs(x.imag) <= 1e-12]
    zpairs = [(x, np.conj(x)) for x in cz]
    while len(rz) >= 2: zpairs.append((rz.pop(0), rz.pop(0)))
    if rz: zpairs.append((rz.pop(0), None))
    sos = []
    for i, pp in enumerate(pairs):
        zz = zpairs[i] if i < len(zpairs) else (None, None)
        a = np.real(np.poly([q for q in pp if q is not None])); b = np.real(np.poly([q for q in zz if q is not None])) if any(q is not None for q in zz) else np.array([1.0])
        a = np.concatenate([a, np.zeros(3 - len(a))]); b = np.concatenate([b, np.zeros(3 - len(b))])
        sos.append(np.concatenate([b, a]))
    sos = np.array(sos, float)
    sos[0, :3] *= k
    return sos

def butter(N, Wn, btype="low", fs=None, output="sos", analog=False):
    Wn = np.atleast_1d(np.asarray(Wn, float))
    if fs is not None: Wn = 2 * Wn / fs
    btype = {"lowpass": "low", "highpass": "high", "bandpass": "band", "low": "low", "high": "high", "band": "band"}[btype]
    p = np.exp(1j * np.pi * (2 * np.arange(N) + N + 1) / (2 * N)); z = np.array([], complex); k = 1.0
    fs2 = 2.0
    warped = 2 * fs2 * np.tan(np.pi * Wn / fs2)
    deg = len(p) - len(z)
    if btype == "low":
        wo = warped[0]; z = z * wo; p = p * wo; k = k * wo ** deg
    elif btype == "high":
        wo = warped[0]; k = k * np.real(1.0 / np.prod(-p)); p = wo / p; z = np.zeros(deg, complex)
    else:
        bw = warped[1] - warped[0]; wo = np.sqrt(warped[0] * warped[1])
        pl = p * bw / 2; p = np.concatenate([pl + np.sqrt(pl ** 2 - wo ** 2), pl - np.sqrt(pl ** 2 - wo ** 2)])
        z = np.zeros(deg, complex); k = k * bw ** deg
    f2 = 2 * fs2
    deg = len(p) - len(z)
    zz = (f2 + z) / (f2 - z); pz = (f2 + p) / (f2 - p)
    zz = np.concatenate([zz, -np.ones(deg)])
    kz = k * np.real(np.prod(f2 - z) / np.prod(f2 - p))
    if output == "sos": return _zpk2sos(zz, pz, kz)
    b = np.real(np.poly(zz)) * kz; a = np.real(np.poly(pz))
    return b, a

# ---------------- filtering by exact truncated impulse responses (FFT convolution) ----------------
def _fftconv(x, h, n_out):
    L = x.shape[-1] + len(h) - 1; n = 1 << (L - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, n, axis=-1) * np.fft.rfft(h, n), n, axis=-1)
    return y[..., :n_out]

def _section_ir(b, a, maxlen):
    b = np.asarray(b, float); a = np.asarray(a, float)
    b = b / a[0]; a = a / a[0]
    a = np.trim_zeros(a, "b")
    if len(a) == 1: return np.array(b)
    poles = np.roots(a)
    r = max(abs(poles).max(), 1e-12)
    L = maxlen if r >= 1 else int(min(maxlen, np.ceil(np.log(1e-10) / np.log(r)) + 8 + len(b)))
    n = np.arange(L)
    if len(poles) == 1:
        g = poles[0].real ** n
    else:
        p1, p2 = poles
        if abs(p1 - p2) < 1e-9: g = np.real((n + 1) * p1 ** n)
        else: g = np.real((p1 ** (n + 1) - p2 ** (n + 1)) / (p1 - p2))
    h = np.zeros(L)
    for i, bi in enumerate(b):
        if i < L: h[i:] += bi * g[: L - i]
    return h

@lru_cache(maxsize=4096)
def _ir_cached(key, maxlen):
    secs = np.frombuffer(key, float).reshape(-1, 6)
    h = np.array([1.0])
    for s in secs:
        hs = _section_ir(s[:3], s[3:], maxlen)
        h = np.convolve(h, hs) if len(h) * len(hs) < 4e6 else _fftconv(h, hs, len(h) + len(hs) - 1)
    return h

MAXLEN = 48000 * 8

def sosfilt(sos, x, axis=-1):
    sos = np.atleast_2d(np.asarray(sos, float)); x = np.asarray(x, float)
    h = _ir_cached(sos.tobytes(), MAXLEN)
    return _fftconv(x, h, x.shape[-1])

def lfilter(b, a, x, axis=-1):
    b = np.atleast_1d(np.asarray(b, float)); a = np.atleast_1d(np.asarray(a, float)); x = np.asarray(x, float)
    a = a / a[0]; b = b / a[0] if False else b / 1.0
    if len(a) > 3:   # factor a higher order denominator into second-order sections (b on the first)
        poles = np.roots(a); secs = []
        cp = [p for p in poles if p.imag > 1e-12]; rp = [p.real for p in poles if abs(p.imag) <= 1e-12]
        groups = [[q, np.conj(q)] for q in cp]
        while len(rp) >= 2: groups.append([rp.pop(), rp.pop()])
        if rp: groups.append([rp.pop()])
        for i, g in enumerate(groups):
            aa = np.real(np.poly(g)); aa = np.concatenate([aa, np.zeros(3 - len(aa))])
            secs.append(np.concatenate([[1, 0, 0], aa]))
        h = _ir_cached(np.array(secs).tobytes(), MAXLEN)
        h = np.convolve(h, b)
    else:
        aa = np.concatenate([a, np.zeros(3 - len(a))])
        if len(b) <= 3:
            h = _ir_cached(np.concatenate([np.concatenate([b, np.zeros(3 - len(b))]), aa])[None, :].tobytes(), MAXLEN)
        else:
            h = np.convolve(_ir_cached(np.concatenate([[1, 0, 0], aa])[None, :].tobytes(), MAXLEN), b)
    return _fftconv(x, h, x.shape[-1])

def _odd_ext(x, n):
    if n < 1: return x
    n = min(n, x.shape[-1] - 1)
    left = 2 * x[..., :1] - x[..., n:0:-1]; right = 2 * x[..., -1:] - x[..., -2:-(n + 2):-1]
    return np.concatenate([left, x, right], axis=-1)

def sosfiltfilt(sos, x, axis=-1, padlen=None):
    sos = np.atleast_2d(np.asarray(sos, float)); x = np.asarray(x, float)
    n = 3 * (2 * len(sos) + 1) if padlen is None else padlen
    e = _odd_ext(x, n)
    y = sosfilt(sos, e)
    y = sosfilt(sos, y[..., ::-1])[..., ::-1]
    m = min(n, x.shape[-1] - 1)
    return y[..., m: m + x.shape[-1]] if m > 0 else y

def fftconvolve(a, b, mode="full"):
    a = np.asarray(a, float); b = np.asarray(b, float)
    return _fftconv(a, b, a.shape[-1] + b.shape[-1] - 1)

def resample_poly(x, up, down, axis=-1):
    x = np.asarray(x, float); n = x.shape[-1]; m = n * up // down
    X = np.fft.rfft(x, axis=-1)
    Y = np.zeros(x.shape[:-1] + (m // 2 + 1,), complex); k = min(X.shape[-1], Y.shape[-1]); Y[..., :k] = X[..., :k]
    return np.fft.irfft(Y, m, axis=-1) * (m / n)

def _hann(n): return 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(n) / n)

def stft(x, fs=1.0, window="hann", nperseg=256, noverlap=None, boundary="zeros", padded=True):
    x = np.asarray(x, float); hop = nperseg - (noverlap if noverlap is not None else nperseg // 2); w = _hann(nperseg)
    if boundary: x = np.concatenate([np.zeros(nperseg // 2), x, np.zeros(nperseg // 2)])
    if padded:
        extra = (-(len(x) - nperseg) % hop) % hop
        x = np.concatenate([x, np.zeros(extra)])
    nf = 1 + (len(x) - nperseg) // hop
    idx = np.arange(nperseg)[None, :] + hop * np.arange(nf)[:, None]
    Z = np.fft.rfft(x[idx] * w[None, :], axis=-1).T / w.sum()
    return np.fft.rfftfreq(nperseg, 1 / fs), np.arange(nf) * hop / fs, Z

def istft(Z, fs=1.0, window="hann", nperseg=256, noverlap=None, boundary=True):
    hop = nperseg - (noverlap if noverlap is not None else nperseg // 2); w = _hann(nperseg)
    frames = np.fft.irfft(Z.T * w.sum(), nperseg, axis=-1) * w[None, :]
    nf = frames.shape[0]; L = nperseg + hop * (nf - 1)
    y = np.zeros(L); norm = np.zeros(L)
    for i in range(nf): y[i * hop: i * hop + nperseg] += frames[i]; norm[i * hop: i * hop + nperseg] += w ** 2
    y = y / np.where(norm > 1e-10, norm, 1.0)
    if boundary: y = y[nperseg // 2: L - nperseg // 2]
    return np.arange(len(y)) / fs, y
