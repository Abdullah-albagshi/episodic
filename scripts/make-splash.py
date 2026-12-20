"""Makes the iPhone launch splash images in public/splash.

Run from the repo root: python3 scripts/make-splash.py (needs Pillow).
Keep SIZES in step with SPLASH_SCREENS in src/app/layout.tsx.
"""
from PIL import Image

src = Image.open("public/icons/icon-512.png").convert("RGB")
BG = src.getpixel((4, 4))  # the icon's own dark background, same as --background
SIZES = [(440,956,3),(430,932,3),(428,926,3),(420,912,3),(414,896,3),(414,896,2),(414,736,3),(402,874,3),(393,852,3),(390,844,3),(375,812,3),(375,667,2)]
for w, h, d in SIZES:
    W, H = w * d, h * d
    side = int(W * 0.42)
    icon = src.resize((side, side), Image.LANCZOS)
    im = Image.new("RGB", (W, H), BG)
    im.paste(icon, ((W - side) // 2, (H - side) // 2))
    im.save(f"public/splash/{W}x{H}.png")
