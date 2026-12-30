#!/usr/bin/env python3
"""Build screensaver water layers from the approved preview renderer.

The base is the night-water background with the fin, titles, and wake left out.
Crest lines are split onto two transparent layers so they can drift a few pixels.
"""
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "images" / "screensaver"
W, H = 1920, 1080
BW, BH = 960, 540
HOR = 145.0
TAU = 2 * math.pi
LAYER_PAD = 48
LAYER_W = W + LAYER_PAD * 2


def background_base():
    yy, xx = np.mgrid[0:BH, 0:BW].astype(np.float32)
    x = xx * (W / BW)
    y = yy * (H / BH)
    sky = np.clip(y / HOR, 0, 1)
    depth = np.clip((y - HOR) / (H - HOR), 0, 1)
    sky_col = np.stack([2 + 3 * sky, 6 + 13 * sky, 18 + 31 * sky], axis=-1)
    glow_sea = np.exp(-depth * 3.4)
    sea_col = np.stack([2 + 3 * glow_sea, 13 + 32 * glow_sea, 37 + 57 * glow_sea], axis=-1)
    sea = y >= HOR
    img = np.where(sea[..., None], sea_col, sky_col).astype(np.float32)

    lx = 1050.0
    glow = np.exp(-(((x - lx) / 650) ** 2 + ((y - HOR) / 150) ** 2))
    img += glow[..., None] * np.array([5, 28, 57], np.float32)
    glow2 = np.exp(-(((x - lx) / 230) ** 2 + ((y - HOR) / 65) ** 2))
    img += glow2[..., None] * np.array([5, 26, 43], np.float32)

    for offset, width, strength in [(-370, 75, 0.7), (-130, 110, 1), (150, 65, 0.75), (360, 120, 0.55)]:
        center = lx + offset * 0.65 + (y - HOR) * (offset / 1500)
        ray = np.exp(-((x - center) / (width + np.maximum(y - HOR, 0) * 0.16)) ** 2)
        fade = np.exp(-np.maximum(y - HOR, 0) / 520) * np.clip((y - HOR) / 35, 0, 1)
        img += (ray * fade * strength)[..., None] * np.array([2, 9, 17], np.float32)

    z = 1.0 / (depth + 0.105)
    wx = (x - 960) * z / 1900
    wz = z
    wave = np.sin(wx * 5.2 + wz * 3.7 + 0.7 * np.sin(wz * 1.3)) * np.sin(wx * 2.1 - wz * 5.1 + 1.2)
    ripple = np.sin(wx * 11.0 + wz * 8.0 + 1.6 * np.sin(wx * 3.2 - wz * 2.1))
    tex = 0.65 * wave + 0.35 * ripple
    mask = np.clip((y - HOR) / 25, 0, 1)
    amp = (5.0 + 8.0 * np.exp(-depth * 2.0)) * mask
    img[..., 0] += tex * amp * 0.15
    img[..., 1] += tex * amp * 0.55
    img[..., 2] += tex * amp

    shimmer = np.exp(-((x - lx) / (180 + depth * 500)) ** 2) * np.exp(-depth * 2.6)
    fleck = np.maximum(0, np.sin(wz * 13 + 1.7 * np.sin(wx * 8))) ** 6
    img += (shimmer * fleck * mask)[..., None] * np.array([5, 22, 35], np.float32)

    horizon = np.exp(-((y - HOR) / 2.0) ** 2)
    halo = np.exp(-((y - HOR) / 12) ** 2)
    lateral = 0.35 + 0.65 * np.exp(-((x - lx) / 1000) ** 2)
    img += ((horizon * 0.72 + halo * 0.22) * lateral)[..., None] * np.array([10, 105, 190], np.float32)

    vig = 1 - 0.30 * np.clip(((x - 960) / 1100) ** 2 + ((y - 540) / 850) ** 2, 0, 1)
    img *= vig[..., None]
    frame = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((W, H), Image.Resampling.BICUBIC).convert("RGBA")

    rng = np.random.default_rng(4)
    overlay = Image.new("RGBA", (W // 2, H // 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for _ in range(95):
        sx = float(rng.uniform(0, W))
        sy = float(rng.uniform(8, 135))
        radius = float(rng.uniform(0.6, 1.5))
        alpha = int(70 + 45 * math.sin(float(rng.random() * TAU)))
        draw.ellipse((sx / 2 - radius / 2, sy / 2 - radius / 2, sx / 2 + radius / 2, sy / 2 + radius / 2), fill=(150, 195, 240, alpha))
    frame.alpha_composite(overlay.resize((W, H), Image.Resampling.BILINEAR))
    return frame.convert("RGB")


def crest_layer(which):
    overlay = Image.new("RGBA", (LAYER_W // 2, H // 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for j in range(25):
        if j % 2 != which:
            continue
        f = (j + 1) / 25
        base = HOR + 8 + (f ** 1.65) * 920
        amplitude = 2 + 12 * f
        phase = j * 2.399
        segments = 5
        for k in range(segments):
            length = 280 + 180 * ((j + k) % 3)
            start = ((k * 470 + j * 173) % (W + 500)) - 400
            points = []
            for n in range(35):
                px = start + length * n / 34
                py = base + amplitude * math.sin(px / (260 + 180 * f) + phase) + amplitude * 0.4 * math.sin(px / 143 - phase)
                points.append(((px + LAYER_PAD) / 2, py / 2))
            alpha = int((15 + 24 * f) * (0.7 + 0.3 * math.sin(phase + k) ** 2))
            for n in range(0, 34, 2):
                edge = math.sin(math.pi * (n + 1) / 34)
                draw.line(points[n:n + 3], fill=(45, 145, 230, int(alpha * edge * 1.5)), width=1 if f < 0.6 else 2)
    return overlay.resize((LAYER_W, H), Image.Resampling.BILINEAR)


def soft_ellipse(width, height, color, peak):
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    px = img.load()
    cx, cy = (width - 1) / 2, (height - 1) / 2
    for y in range(height):
        for x in range(width):
            nx = (x - cx) / (width * 0.42)
            ny = (y - cy) / (height * 0.42)
            falloff = math.exp(-(nx * nx + ny * ny) * 2.4)
            edge = min(x, y, width - 1 - x, height - 1 - y) / 8
            alpha = int(peak * falloff * max(0, min(1, edge)))
            if alpha:
                px[x, y] = color + (alpha,)
    return img


def wake_sprite():
    width, height = 96, 28
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    px = img.load()
    for y in range(height):
        for x in range(width):
            nx = (x - width / 2) / (width * 0.46)
            ny = (y - height / 2) / (height * 0.42)
            falloff = math.exp(-(nx * nx * 1.4 + ny * ny * 2.2))
            alpha = int(150 * falloff)
            if alpha:
                px[x, y] = (70, 170, 235, alpha)
    return img.filter(ImageFilter.GaussianBlur(2.2))


def fin_ripple():
    width, height = 280, 36
    layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    points = []
    for k in range(40):
        u = k / 39
        points.append((18 + u * (width - 36), 16 + 3 * math.sin(u * math.pi) + 1.2 * math.sin(u * TAU * 2)))
    for k in range(len(points) - 1):
        edge = math.sin(math.pi * (k + 0.5) / (len(points) - 1))
        draw.line([points[k], points[k + 1]], fill=(65, 180, 250, int(150 * edge)), width=2)
    return layer.filter(ImageFilter.GaussianBlur(0.4))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    background_base().resize((BW, BH), Image.Resampling.LANCZOS).save(OUT / "night-water.png", optimize=True)
    crest_layer(0).resize((LAYER_W // 2, H // 2), Image.Resampling.LANCZOS).save(OUT / "water-highlight-a.png", optimize=True)
    crest_layer(1).resize((LAYER_W // 2, H // 2), Image.Resampling.LANCZOS).save(OUT / "water-highlight-b.png", optimize=True)
    soft_ellipse(420, 160, (40, 150, 255), 46).save(OUT / "title-glow.png", optimize=True)
    wake_sprite().save(OUT / "wake.png", optimize=True)
    fin_ripple().save(OUT / "fin-ripple.png", optimize=True)
    stale = OUT / "water-highlight.png"
    if stale.exists():
        stale.unlink()
    print("wrote water layers")


if __name__ == "__main__":
    main()
