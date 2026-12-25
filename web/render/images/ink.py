# Ink on paper, made from nothing: `python3 ink.py <out>` writes ink, bloom, splat, enso and range.
# A bloom is where ink has got to by a time, let loose at one point in paper that lets it through
# faster here than there: so it feathers as ink does, and is darkest at the edge it dried at.
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

def noise(n, across, rng, wrap=False, down=None):
    down = down or across
    g = rng.random((down, across)).astype(np.float32)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    return map_coordinates(g, [y * down / n, x * across / n], order=3, mode="grid-wrap")

def fbm(n, across, octaves, rng, gain=0.5):
    out, amp, total = 0, 1, 0
    for k in range(octaves):
        out, total, amp = out + amp * noise(n, across * 2 ** k, rng), total + amp, amp * gain
    return out / total

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def reached(n, slow, rng, wander):
    """When ink let loose in the middle gets to each point."""
    at = np.arange(n * n).reshape(n, n)
    rows, cols, costs = [], [], []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1), (1, 2), (2, 1), (1, -2), (2, -1)):
        a = at[max(0, -dy):n - dy, max(0, -dx):n - max(0, dx)]
        b = at[dy:, max(0, dx):n + min(0, dx)]
        rows.append(a.ravel()); cols.append(b.ravel())
        costs.append((np.hypot(dx, dy) * (slow.ravel()[a.ravel()] + slow.ravel()[b.ravel()]) / 2))
    graph = coo_matrix((np.concatenate(costs), (np.concatenate(rows), np.concatenate(cols))), shape=(n * n, n * n)).tocsr()
    middle = [at[n // 2, n // 2]] + [at[int(n / 2 + n * wander * np.sin(t)), int(n / 2 + n * wander * np.cos(t))] for t in rng.random(3) * 6.28]
    return dijkstra(graph, directed=False, indices=middle, min_only=True).reshape(n, n)

def bloom(n, seed, rough):
    rng = np.random.default_rng(seed)
    grain = fbm(n, 5, 2, rng) * 0.5 + fbm(n, 34, 3, rng) * 1.5
    fibres = np.abs(fbm(n, 22, 3, rng) - 0.5) * 7
    slow = np.exp(rough * (grain - grain.mean()) * 5 + 1.1 * np.minimum(fibres, 1))
    t = reached(n, slow, rng, 0.05)
    edge = np.concatenate([t[0], t[-1], t[:, 0], t[:, -1]])
    t = np.minimum(t / (edge.min() * 0.97), 2)
    # Tide marks: where it stopped, and where it had stopped before.
    lap = 0.55 + 0.12 * rng.random()
    rim = np.exp(-((t - 0.955) / 0.028) ** 2) + 0.45 * np.exp(-((t - lap) / 0.03) ** 2) * smooth(0.35, 0.65, fbm(n, 4, 2, rng))
    pigment = fbm(n, 64, 3, rng)
    inside = smooth(1.0, 0.975, t)
    deep = np.clip(0.18 + 0.8 * np.clip(1 - t, 0, 1) ** 0.8 + 0.4 * rim + 0.5 * (fbm(n, 6, 3, rng) - 0.45) + 0.5 * (pigment - 0.5), 0, 1)
    cover = inside * np.clip(0.36 + 0.75 * (1 - t) + 0.4 * rim + 0.3 * (pigment - 0.5), 0, 1)
    return 1 - deep, cover

def splat(n, seed):
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    ink = np.zeros((n, n), np.float32)
    for k in range(46):
        turn, out = rng.random() * 6.283, n * (0.09 + 0.36 * rng.random() ** 0.8)
        r = n * (0.004 + 0.024 * rng.random() ** 3) * (1.3 - out / n)
        dx, dy = x - n / 2 - out * np.cos(turn), y - n / 2 - out * np.sin(turn)
        along, side = dx * np.cos(turn) + dy * np.sin(turn), -dx * np.sin(turn) + dy * np.cos(turn)
        long = 1 + 2.2 * rng.random() ** 2
        d = np.hypot(along / long, side * (1 + 0.5 * np.clip(-along / (r * long), 0, 1))) - r
        ink = np.maximum(ink, smooth(1.2, -1.2, d) * (0.6 + 0.4 * rng.random()))
    return 1 - np.clip(ink * 0.8 + 0.1, 0, 1), ink

def enso(n):
    """One turn of a wide brush: wet where it is set down, dry and streaked where it is lifted."""
    rng = np.random.default_rng(11)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    x, y = x - n / 2, y - n / 2
    r, a = np.hypot(x, y) / (n / 2), ((np.arctan2(y, x) - 2.0) / 6.2832) % 1
    wob = 0.012 * np.sin(a * 6.283 + 1) + 0.01 * np.sin(a * 12.566)
    middle = 0.79 + wob - 0.035 * a
    half = 0.115 + 0.03 * np.sin(a * 9 + 0.4) - 0.045 * a
    across = (r - middle) / half
    hairs = 90
    hair = rng.random((160, 40)).astype(np.float32)
    streak = map_coordinates(hair, [(across * 0.5 + 0.5) * hairs + 6 * a, a * 26], order=1, mode="grid-wrap")
    streak = 0.75 * streak + 0.25 * map_coordinates(hair, [(across * 0.5 + 0.5) * 27, a * 9], order=1, mode="grid-wrap")
    dry = smooth(0.18, 1.0, a) * 0.72 + 0.25 * smooth(0.6, 1, np.abs(across))
    held = smooth(dry - 0.13, dry + 0.1, streak)
    ends = smooth(0.0, 0.012, a + 0.012 * (streak - 0.5)) * smooth(0.955, 0.90, a + 0.09 * (streak - 0.5))
    edge = 0.1 * (fbm(n, 24, 3, rng) - 0.5)
    body = smooth(1.0, 0.9, np.abs(across) + edge)
    cover = body * held * ends
    # The drop it was set down with.
    sx, sy = 0.79 * np.cos(2.05), 0.79 * np.sin(2.05)
    d = np.hypot(x / (n / 2) - sx, y / (n / 2) - sy) + 0.12 * (fbm(n, 9, 3, rng) - 0.5)
    drop = smooth(0.145, 0.125, d)
    cover = np.maximum(cover, drop)
    deep = np.clip(0.95 - 0.35 * a + 0.35 * (streak - 0.5) + 0.3 * np.exp(-((np.abs(across) - 0.93) / 0.07) ** 2), 0, 1)
    deep = np.maximum(deep, 0.92 * (drop > 0))
    return 1 - deep, cover * np.maximum(0.95 - 0.25 * a, drop * 0.95)

def mountains(n):
    """A range that meets itself, dark along its ridge and gone in mist at its foot."""
    rng = np.random.default_rng(5)
    x = np.arange(n) / n
    ridge = sum(a * np.abs(np.sin(np.pi * k * (x + p))) ** 1.3 for a, k, p in ((0.27, 2, 0.13), (0.15, 3, 0.44), (0.07, 7, 0.2)))
    g = rng.random((1, 64)); fine = map_coordinates(g[0], [x * 64], order=1, mode="grid-wrap") * 0.035 + map_coordinates(rng.random(24), [x * 24], order=3, mode="grid-wrap") * 0.05
    top = 0.62 - ridge - fine
    top = top - top.min() + 0.06
    y = (np.arange(n) / n)[:, None]
    below = y - top[None, :]
    fold = fbm(n, 8, 5, rng)
    body = smooth(-0.003, 0.004, below)
    fall = np.exp(-np.clip(below, 0, None) * 4.2)
    cover = body * np.clip(0.95 * fall + 0.5 * (fold - 0.5) * smooth(0.0, 0.1, below) * fall ** 0.5, 0, 1) * smooth(0.98, 0.72, y)
    deep = np.clip(0.25 + 0.75 * np.exp(-np.clip(below, 0, None) * 26) + 1.3 * (fold - 0.5), 0, 1)
    return 1 - deep, cover

def sheet(cells):
    """Four, two by two, each clear of the one beside it."""
    out = [np.zeros((512, 512), np.float32), np.zeros((512, 512), np.float32)]
    for k, cell in enumerate(cells):
        for c, v in enumerate(cell):
            small = np.asarray(Image.fromarray(v.astype(np.float32)).resize((248, 248), Image.LANCZOS))
            out[c][k // 2 * 256 + 4:k // 2 * 256 + 252, k % 2 * 256 + 4:k % 2 * 256 + 252] = small
    return out

def save(out, name, light, cover):
    grey, a = ((np.clip(v, 0, 1) * 255).round().astype(np.uint8) for v in (light, cover))
    Image.fromarray(np.dstack([grey, grey, grey, a]), "RGBA").save(f"{out}/{name}.webp", quality=82, alpha_quality=84, method=6)

if __name__ == "__main__":
    out = sys.argv[1]
    save(out, "ink", *sheet([bloom(360, s, r) for s, r in ((3, 0.6), (14, 0.75), (25, 0.65), (36, 0.85))]))
    save(out, "bloom", *bloom(512, 8, 0.65))
    save(out, "splat", *sheet([splat(384, s) for s in (1, 2, 3, 4)]))
    save(out, "enso", *enso(512))
    save(out, "range", *mountains(512))
