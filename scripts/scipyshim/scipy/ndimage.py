import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
def _pad(x, size):
    lo = size // 2; hi = size - 1 - lo
    return np.pad(x, (lo, hi), mode="edge")
def uniform_filter1d(x, size, mode="nearest"):
    x = np.asarray(x, float); p = _pad(x, size)
    c = np.concatenate([[0.0], np.cumsum(p)])
    return (c[size:] - c[:-size])[: len(x)] / size
def minimum_filter1d(x, size, mode="nearest"):
    x = np.asarray(x, float); p = _pad(x, size)
    out = np.empty(len(x)); step = 1 << 18
    for i in range(0, len(x), step):
        out[i:i + step] = sliding_window_view(p[i: i + step + size - 1], size).min(axis=-1)
    return out
