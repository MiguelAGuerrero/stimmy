"""Films for stimmy, from Unity Labs' VFX image sequences (CC0): python3 unity.py <folder of the flipbooks' .tga> <out>.

A film is 512 by 512, its frames in rows, as many as the page's list says
(src/library/images.ts). Red, green and blue say how much light falls at a
point, alpha how much it covers: a fire's own brightness is its light, so its
heart takes the light side's colour and its smoke the dark side's.
"""
import sys
import numpy as np
from PIL import Image

# File, its frames across and down, how many of them there are, ours across and down.
FILMS = {
    "fire": ("Flame02_16x4", 16, 4, 64, 8, 4),
    "torch": ("Flame03_16x4", 16, 4, 64, 8, 4),
    "column": ("DiscSmoke01_16x4", 16, 4, 64, 8, 4),
    "incense": ("CandleSmoke01_20x4", 20, 4, 80, 8, 4),
    "fireball": ("FireBall02_8x8", 8, 8, 64, 4, 4),
    "explosion": ("Explosion02_5x5", 5, 5, 25, 4, 4),
    "cloud": ("Cloud01_8x8", 8, 8, 64, 4, 4),
    "fog": ("WispySmoke01_8x8", 8, 8, 64, 4, 4),
}
ONCE = {"explosion"}
# Cut off at their foot: faded there instead.
FOOTED = {"fire", "torch", "column"}

def main(folder, out):
    for name, (file, across, down, count, cols, rows) in FILMS.items():
        read = np.asarray(Image.open(f"{folder}/{file}.tga")).astype(np.float32) / 255
        light = read[..., :3].max(-1) * 0.6 + read[..., :3].mean(-1) * 0.4
        # One with no alpha is light on black.
        cover = read[..., 3] if read.shape[-1] == 4 else np.clip(read[..., 0] * 1.25, 0, 1)
        cover = np.clip(cover / max(np.percentile(cover[cover > 0.02], 99.5), 0.2), 0, 1)
        solid = light[cover > 0.15]
        low, high = np.percentile(solid, [2, 98])
        light = np.clip((light - low) / (high - low), 0, 1)
        h, w = light.shape
        n = cols * rows
        cw, ch = 512 // cols, 512 // rows
        sheet = np.zeros((512, 512, 2), np.float32)
        for k in range(n):
            at = round(k * (count - 1) / (n - 1)) if name in ONCE else k * count // n
            x, y = at % across, at // across
            box = (x * w / across, y * h / down, (x + 1) * w / across, (y + 1) * h / down)
            for c, v in enumerate((light * cover, cover)):
                cell = np.asarray(Image.fromarray(v.astype(np.float32)).resize((cw, ch), Image.LANCZOS, box=box)).copy()
                if name in FOOTED:
                    foot = np.clip(np.arange(ch)[::-1] / (ch * 0.14), 0, 1)[:, None]
                    cell *= foot * foot * (3 - 2 * foot)
                # Kept clear of the frame beside it.
                cell[[0, -1]] = 0
                cell[:, [0, -1]] = 0
                sheet[k // cols * ch:(k // cols + 1) * ch, k % cols * cw:(k % cols + 1) * cw, c] = np.clip(cell, 0, 1)
        lit = np.where(sheet[..., 1] > 0.004, sheet[..., 0] / np.maximum(sheet[..., 1], 0.004), 0)
        grey = (np.clip(lit, 0, 1) * 255).round().astype(np.uint8)
        a = (sheet[..., 1] * 255).round().astype(np.uint8)
        Image.fromarray(np.dstack([grey, grey, grey, a]), "RGBA").save(f"{out}/{name}.webp", quality=78, alpha_quality=75, method=6)

main(*sys.argv[1:3])
