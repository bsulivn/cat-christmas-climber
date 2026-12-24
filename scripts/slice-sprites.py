# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy==2.5.5", "pillow==13.0.0", "scipy==1.18.1"]
# ///
"""Run with uv run scripts/slice-sprites.py. No Python needed at build time."""
from pathlib import Path
from shutil import copyfile

import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'assets-raw'
ASSETS = ROOT / 'public/assets'
SPRITES = ASSETS / 'sprites'
PAD = 4
KEY = np.array([255, 0, 255], dtype=np.float32)


def export(name, image):
    bounds = image.getbbox()
    assert bounds, f'{name} has no visible pixels'
    result = ImageOps.expand(image.crop(bounds), PAD, fill=(0, 0, 0, 0))
    path = SPRITES / f'{name}.png'
    result.save(path, optimize=True)
    pixels = np.array(Image.open(path), dtype=int)
    r, g, b, a = pixels.transpose(2, 0, 1)
    assert (a > 220).sum() > 80 and ((a > 0) & (a < 255)).any(), name
    assert not ((a > 0) & (np.minimum(r, b) - g > 145)).any(), name
    assert result.getbbox() == (PAD, PAD, result.width - PAD, result.height - PAD)
    print(f'{name:20} {result.width:4} × {result.height:4}   crop {bounds}')


def key(cell):
    rgb = np.array(cell, dtype=np.float32)
    r, g, b = rgb.transpose(2, 0, 1)
    chroma = np.minimum(r, b) - g
    # JPEG chroma bleed extends beyond the actual outline. Find reliable
    # foreground samples and project edge colours onto the key-to-ink line.
    core = ndi.binary_erosion(chroma < 96, iterations=2)
    nearest = ndi.distance_transform_edt(~core, return_distances=False, return_indices=True)
    ink = rgb[tuple(nearest)]
    delta = ink - KEY
    coverage = ((rgb - KEY) * delta).sum(axis=2) / (delta * delta).sum(axis=2)
    alpha = np.clip((coverage - 0.09) / 0.84, 0, 1)
    alpha[core] = 1
    alpha[chroma > 225] = 0

    # Keep detached stars, whiskers and exhaust sparks, discard JPEG specks.
    labels, _ = ndi.label(alpha > 0.12, np.ones((3, 3)))
    sizes = np.bincount(labels.ravel())
    assert sizes[1:].max() > 30000, 'Missing sprite or incorrect cell'
    alpha[(labels == 0) | (sizes[labels] < 9)] = 0
    alpha = ndi.gaussian_filter(alpha, 0.48)
    alpha[alpha < 0.025] = 0

    # Replace only key-contaminated edge colour. Preserve interior violet,
    # red cheeks and the crayon grain, even in the dark outlines.
    spill = np.maximum(1 - alpha, np.clip((chroma - 10) / 45, 0, 1))
    rgb += (ink - rgb) * spill[..., None]
    # The painted cream keyline itself has a pink cast, even where fully
    # opaque. Neutralise it on the silhouette, away from eyes and paw pads.
    edge = ndi.distance_transform_edt(alpha > 0.5) <= 8
    warm = edge & (r > g) & (b >= g - 16)
    g[warm] += (r[warm] - g[warm]) * 0.55
    b[warm] = np.minimum(b[warm], g[warm] * 0.83)
    assert not (edge & (alpha > 0) & (np.minimum(r, b) > g + 1)).any()
    rgb[alpha == 0] = 0
    return Image.fromarray(np.dstack((rgb, alpha * 255)).round().astype('uint8'))


def sheet(filename, xs, ys, names):
    source = Image.open(RAW / f'{filename}.jpg').convert('RGB')
    assert source.size == (xs[-1], ys[-1])
    cells = [(x, y, right, bottom) for y, bottom in zip(ys, ys[1:])
             for x, right in zip(xs, xs[1:])]
    for name, box in zip(names, cells, strict=True):
        export(name, key(source.crop(box)))


def details():
    # The original game also has a non-hostile ornament trampoline. Its
    # painting and the small interface decorations are in the approved comp.
    comp = Image.open(ROOT / 'mockups/direction-b-midnight-pine.jpg').convert('RGB')
    ornament = comp.crop((136, 534, 248, 670))
    mask = Image.new('L', (ornament.width * 4, ornament.height * 4))
    pen = ImageDraw.Draw(mask)
    pen.ellipse((16, 134, 428, 531), fill=255)
    pen.rounded_rectangle((164, 78, 278, 154), 14, fill=255)
    pen.ellipse((186, 9, 255, 96), outline=255, width=16)
    ornament.putalpha(mask.resize(ornament.size, Image.Resampling.LANCZOS))
    export('power-ornament', ornament)

    # Luminance matte against the midnight sky. Retain the wax flecks.
    for name, box in [
        ('hud-star', (30, 35, 76, 81)), ('pause', (683, 37, 725, 131)),
        ('snow', (79, 323, 125, 370)), ('glint', (614, 90, 678, 162))
    ]:
        pixels = np.array(comp.crop(box), dtype=np.float32)
        light = pixels[:, :, 1]
        alpha = np.clip((light - 77) / 110, 0, 1)
        labels, _ = ndi.label(alpha > 0, np.ones((3, 3)))
        alpha[np.bincount(labels.ravel())[labels] < 8] = 0
        colour = [217, 239, 255] if name == 'snow' else [255, 216, 135]
        pixels += (colour - pixels) * (1 - alpha[..., None])
        export(name, Image.fromarray(np.dstack((pixels, alpha * 255)).astype('uint8')))


if __name__ == '__main__':
    SPRITES.mkdir(parents=True, exist_ok=True)
    copyfile(RAW / 'midnight_pine_bg.jpg', ASSETS / 'bg-midnight-pine.jpg')
    # Sheet gutters are not evenly spaced, notably the exhaust beside Ollie.
    sheet('ollie_cat_sprite_sheet', [0, 468, 855, 1344], [0, 756],
          ['ollie-jump', 'ollie-fall', 'ollie-boost'])
    sheet('ornament_platforms_sheet', [0, 832], [0, 330, 610, 908, 1248],
          ['plat-red', 'plat-green', 'plat-gold', 'plat-ice'])
    sheet('powerups_hazards_sheet', [0, 512, 1024], [0, 512, 1024],
          ['power-spring', 'power-star', 'hazard-gingerbread', 'hazard-ornament'])
    details()
