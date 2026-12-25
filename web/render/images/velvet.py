"""Velvet, hung in folds: a surface with no seam, for the images' sheet (docs/images-plan.md). python3 velvet.py <out>"""
import sys
import numpy as np
from PIL import Image

N, FOLDS = 512, 7
x, y = np.meshgrid(np.arange(N) / N, np.arange(N) / N)
turn = lambda k, at: np.sin(2 * np.pi * (k * x + at))
down = lambda k, at: np.sin(2 * np.pi * (k * y + at))
# No two folds as wide, and none quite straight.
at = FOLDS * x + 0.20 * turn(1, 0.1) + 0.16 * turn(2, 0.37) + 0.10 * turn(3, 0.8) + 0.035 * down(1, 0.2) * turn(3, 0.5) + 0.02 * down(2, 0.6) * turn(5, 0.1)
within = at - np.floor(at)
# Round, its crease narrow and dark; velvet is brightest where it turns away, so a second light runs down its side.
light = np.sin(np.pi * within) ** 0.8 * (0.42 + 0.34 * np.exp(-((within - 0.34) / 0.13) ** 2) + 0.22 * np.exp(-((within - 0.8) / 0.06) ** 2))
light *= 0.86 + 0.14 * turn(2, 0.63) + 0.05 * down(1, 0.4)
nap = np.random.default_rng(7).normal(0, 1, (N, N))
nap = np.fft.ifft2(np.fft.fft2(nap) * np.exp(-(np.fft.fftfreq(N)[None, :] ** 2 * 90 + np.fft.fftfreq(N)[:, None] ** 2 * 4000))).real
light = np.clip(light + 0.02 * nap / nap.std(), 0, 1)
Image.fromarray((light * 255).astype("uint8")).convert("RGB").save(f"{sys.argv[1]}/velvet.webp", quality=72)
