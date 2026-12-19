from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

ART_DIR = Path(r"C:\Users\ehsan\.gemini\antigravity\brain\a333ec09-acd0-4f40-8dd6-4a77cb3e79e1")
OUT_DIR = Path(r"c:\new Po!\study tracker\starfall-surge\marketing")

RAW_LANDSCAPE = ART_DIR / "sci_fi_arcade_key_art_v2_1797663491071.jpg"
RAW_PORTRAIT = ART_DIR / "raw_portrait_1797663671055.jpg"
RAW_SQUARE = ART_DIR / "raw_square_1797663682759.jpg"

FONT_PATH = r"C:\Windows\Fonts\ERASBD.TTF"


def fit_cover(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    src_w, src_h = img.size
    scale = max(target_w / src_w, target_h / src_h)
    new_w = round(src_w * scale)
    new_h = round(src_h * scale)
    resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    left = (new_w - target_w) // 2
    top = (new_h - target_h) // 2
    return resized.crop((left, top, left + target_w, top + target_h)).convert("RGBA")


def make_gradient_text(
    size: tuple[int, int],
    text: str,
    font: ImageFont.FreeTypeFont,
    pos: tuple[int, int],
    anchor: str,
    top_rgb: tuple[int, int, int],
    mid_rgb: tuple[int, int, int],
    bot_rgb: tuple[int, int, int],
    glow_rgba: tuple[int, int, int, int],
    stroke_px: int,
) -> Image.Image:
    w, h = size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))

    # Measure text bounding box for accurate vertical gradient
    dummy_draw = ImageDraw.Draw(layer)
    bbox = dummy_draw.textbbox(pos, text, font=font, anchor=anchor)
    x0, y0, x1, y1 = bbox
    th = max(1, y1 - y0)

    # 1. Soft neon glow behind text
    glow_mask = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow_mask)
    gd.text(pos, text, font=font, anchor=anchor, fill=glow_rgba)
    glow_mask = glow_mask.filter(ImageFilter.GaussianBlur(radius=max(10, stroke_px * 2)))
    layer = Image.alpha_composite(layer, glow_mask)

    # 2. Deep drop shadow + dark crisp outline for thumbnail legibility
    shadow_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow_layer)
    shadow_offset = max(4, stroke_px)
    sd.text(
        (pos[0] + shadow_offset, pos[1] + shadow_offset + 2),
        text,
        font=font,
        anchor=anchor,
        fill=(3, 5, 16, 235),
        stroke_width=stroke_px + 2,
        stroke_fill=(3, 5, 16, 240),
    )
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=3))
    layer = Image.alpha_composite(layer, shadow_layer)

    outline_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(outline_layer)
    od.text(
        pos,
        text,
        font=font,
        anchor=anchor,
        fill=(8, 12, 32, 255),
        stroke_width=stroke_px,
        stroke_fill=(5, 8, 22, 255),
    )
    layer = Image.alpha_composite(layer, outline_layer)

    # 3. Gradient-filled letterforms
    text_alpha = Image.new("L", (w, h), 0)
    td = ImageDraw.Draw(text_alpha)
    td.text(pos, text, font=font, anchor=anchor, fill=255)

    grad = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    g_draw = ImageDraw.Draw(grad)
    for y in range(max(0, y0 - 2), min(h, y1 + 3)):
        t = max(0.0, min(1.0, (y - y0) / th))
        if t < 0.5:
            u = t * 2.0
            r = round(top_rgb[0] * (1 - u) + mid_rgb[0] * u)
            g = round(top_rgb[1] * (1 - u) + mid_rgb[1] * u)
            b = round(top_rgb[2] * (1 - u) + mid_rgb[2] * u)
        else:
            u = (t - 0.5) * 2.0
            r = round(mid_rgb[0] * (1 - u) + bot_rgb[0] * u)
            g = round(mid_rgb[1] * (1 - u) + bot_rgb[1] * u)
            b = round(mid_rgb[2] * (1 - u) + bot_rgb[2] * u)
        g_draw.line([(max(0, x0 - 10), y), (min(w, x1 + 10), y)], fill=(r, g, b, 255))

    grad.putalpha(text_alpha)
    layer = Image.alpha_composite(layer, grad)
    return layer


def add_top_vignette(img: Image.Image, height_frac: float = 0.34, strength: int = 155) -> Image.Image:
    w, h = img.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    max_y = int(h * height_frac)
    for y in range(max_y):
        alpha = int(strength * (1.0 - y / max_y) ** 1.6)
        draw.line([(0, y), (w, y)], fill=(4, 6, 18, alpha))
    return Image.alpha_composite(img, overlay)


def compose_cover(raw_path: Path, out_path: Path, target_w: int, target_h: int, mode: str) -> None:
    base = fit_cover(Image.open(raw_path), target_w, target_h)
    base = add_top_vignette(base, height_frac=0.38 if mode != "landscape" else 0.42, strength=145)

    if mode == "landscape":
        # Upper-left / left-center clean breathing space above Void Boss
        f1 = ImageFont.truetype(FONT_PATH, 128)
        f2 = ImageFont.truetype(FONT_PATH, 146)
        cx = int(target_w * 0.30)
        y1 = int(target_h * 0.145)
        y2 = int(target_h * 0.275)
        stroke = 10
    elif mode == "portrait":
        f1 = ImageFont.truetype(FONT_PATH, 108)
        f2 = ImageFont.truetype(FONT_PATH, 126)
        cx = target_w // 2
        y1 = int(target_h * 0.088)
        y2 = int(target_h * 0.195)
        stroke = 9
    else:  # square
        f1 = ImageFont.truetype(FONT_PATH, 100)
        f2 = ImageFont.truetype(FONT_PATH, 118)
        cx = target_w // 2
        y1 = int(target_h * 0.118)
        y2 = int(target_h * 0.244)
        stroke = 8

    t1 = make_gradient_text(
        (target_w, target_h),
        "STARFALL",
        f1,
        (cx, y1),
        "mm",
        top_rgb=(255, 255, 255),
        mid_rgb=(150, 248, 255),
        bot_rgb=(0, 200, 255),
        glow_rgba=(0, 240, 255, 190),
        stroke_px=stroke,
    )
    t2 = make_gradient_text(
        (target_w, target_h),
        "SURGE",
        f2,
        (cx, y2),
        "mm",
        top_rgb=(255, 250, 210),
        mid_rgb=(255, 200, 42),
        bot_rgb=(255, 118, 0),
        glow_rgba=(255, 175, 0, 200),
        stroke_px=stroke,
    )

    out = Image.alpha_composite(base, t1)
    out = Image.alpha_composite(out, t2)
    out.convert("RGB").save(out_path, format="PNG", optimize=True)
    print(f"Saved {out_path} ({target_w}x{target_h})")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    compose_cover(RAW_LANDSCAPE, OUT_DIR / "cover-landscape-1920x1080.png", 1920, 1080, "landscape")
    compose_cover(RAW_PORTRAIT, OUT_DIR / "cover-portrait-800x1200.png", 800, 1200, "portrait")
    compose_cover(RAW_SQUARE, OUT_DIR / "cover-square-800x800.png", 800, 800, "square")


if __name__ == "__main__":
    main()
