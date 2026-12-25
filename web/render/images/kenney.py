"""Sheets of four for Stimmy, from Kenney's Particle Pack (CC0): python3 kenney.py <pack folder> <out>.

A sheet is 512 by 512, two by two. Red, green and blue say how much light falls
at a point, alpha how much it covers. Smoke and dirt keep their own shading,
stretched; what is all white in the pack is lit by how solid it is, so its core
takes the light side's colour and its edges the dark side's.
"""
import sys
import numpy as np
from PIL import Image

SHADED = "shaded"
SHEETS = {
    "plume": (["smoke_07", "smoke_08", "smoke_04", "smoke_05"], SHADED),
    "puff": (["smoke_01", "smoke_02", "smoke_03", "smoke_06"], SHADED),
    "smoke ring": (["smoke_09", "smoke_10"], SHADED),
    "veil": (["flame_01", "flame_02", "flame_03", "flame_04"], "lit"),
    "candle": (["flame_05", "flame_06"], "lit"),
    "blaze": (["muzzle_02", "muzzle_03", "muzzle_04", "muzzle_05"], "lit"),
    "burst": (["fire_01", "fire_02", "scorch_01", "scorch_03"], "lit"),
    "lightning": (["spark_01", "spark_02", "spark_03", "spark_04"], "lit"),
    "bolt": (["spark_05", "spark_06", "trace_03", "trace_04"], "lit"),
    "streak": (["trace_01", "trace_02", "trace_05", "trace_06"], "lit"),
    "star": (["star_06", "star_07", "star_08", "star_09"], "lit"),
    "glimmer": (["star_01", "star_02", "star_04", "magic_05"], "lit"),
    "halo": (["light_01", "light_02", "light_03", "circle_01"], "lit"),
    "ripple": (["circle_02", "circle_03", "circle_04", "star_03"], "lit"),
    "twirl": (["twirl_01", "twirl_02", "twirl_03", "slash_01"], "lit"),
    "sigil": (["magic_01", "magic_02", "magic_03", "magic_04"], "lit"),
    "dirt": (["dirt_01", "dirt_02", "dirt_03", "scorch_02"], SHADED),
    "heart": (["symbol_01", "symbol_02"], SHADED),
    "window": (["window_01", "window_02", "window_03", "window_04"], "lit"),
}

def main(pack, out):
    for name, (files, how) in SHEETS.items():
        read = [np.asarray(Image.open(f"{pack}/{f}.png").convert("RGBA")).astype(np.float32) / 255 for f in files]
        while len(read) < 4:
            # Two are four, each again in a mirror.
            read.append(read[len(read) - len(files)][:, ::-1])
        # One crop for all four, about their middle, so they keep their sizes beside each other.
        far = 0
        for it in read:
            y, x = np.nonzero(it[..., 3] > 0.02)
            far = max(far, *(np.abs(v - 255.5).max() for v in (x, y)))
        half = int(min(256, np.ceil(far) + 4))
        sheet = np.zeros((512, 512, 2), np.float32)
        for k, it in enumerate(read):
            it = it[256 - half:256 + half, 256 - half:256 + half]
            # Faint ones as strong as the rest: how much shows is the component's to say.
            cover = np.clip(it[..., 3] / max(np.percentile(it[..., 3], 99.8), 0.2), 0, 1)
            light = it[..., :3].mean(-1)
            if name == "heart":
                # Faded toward its foot in the pack: whole here, and that fade its light.
                light, cover = cover, np.clip(cover / 0.05, 0, 1)
            if name == "bolt":
                # Drawn past its picture's edge in the pack: it ends in a fade, not a cut.
                ends = np.clip(np.minimum(np.arange(2 * half), np.arange(2 * half)[::-1]) / 90, 0, 1)[:, None]
                cover = cover * ends * ends * (3 - 2 * ends)
            if name == "heart":
                light = light ** 0.8
            elif how == SHADED:
                solid = light[cover > 0.05]
                low, high = np.percentile(solid, [3, 97]) if solid.size else (0, 1)
                light = np.clip((light - low) / max(high - low, 0.05), 0, 1) if high - low > 0.03 else cover ** 0.7
            else:
                light = light * np.clip(cover, 0, 1) ** 0.8
            small = [np.asarray(Image.fromarray(v.astype(np.float32), "F").resize((256, 256), Image.LANCZOS)) for v in (light * cover, cover)]
            y, x = (k // 2) * 256, (k % 2) * 256
            sheet[y:y + 256, x:x + 256, 0] = np.clip(small[0], 0, 1)
            sheet[y:y + 256, x:x + 256, 1] = np.clip(small[1], 0, 1)
        cover = sheet[..., 1]
        light = np.where(cover > 0.004, sheet[..., 0] / np.maximum(cover, 0.004), 0)
        grey = (np.clip(light, 0, 1) * 255).round().astype(np.uint8)
        # Kept clear of the version beside it.
        a = (cover * 255).round().astype(np.uint8)
        a[[0, 255, 256, 511]] = 0
        a[:, [0, 255, 256, 511]] = 0
        path = f"{out}/{name.replace(' ', '-')}.webp"
        Image.fromarray(np.dstack([grey, grey, grey, a]), "RGBA").save(path, quality=78, alpha_quality=70, method=6)
        print(name, half)

main(*sys.argv[1:3])
