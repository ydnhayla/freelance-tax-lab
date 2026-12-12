#!/usr/bin/env python3
"""파비콘·앱 아이콘·OG 이미지 생성 — 한지 바탕 + 단청 톤. 외부 API 0원."""
import pathlib

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/img"
OUT.mkdir(parents=True, exist_ok=True)

FONT_DIR = pathlib.Path("/workspace/work/bookk-folklore/ref/noto")
SANS = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
SANS_B = str(FONT_DIR / "NotoSansCJKkr-Bold.otf")
SERIF_B = str(FONT_DIR / "NotoSerifCJKkr-Bold.otf")

RED = (168, 63, 44)
GOLD = (193, 145, 58)
INK = (30, 36, 52)
INK2 = (77, 86, 108)
GREEN = (47, 93, 98)
CREAM = (252, 246, 234)


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.truetype(SANS, size)


# ---------------------------------------------------------------- 파비콘 SVG
favicon = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="3.3">
  <rect width="64" height="64" rx="14" fill="#111a2b"/>
  <rect x="4" y="4" width="56" height="56" rx="11" fill="none" stroke="#c89b3c" stroke-width="1.5" opacity=".7"/>
  <path d="M8 12h48" stroke="#b3452f" stroke-width="2.5" opacity=".85"/>
  <text x="32" y="42" text-anchor="middle" font-family="'Apple SD Gothic Neo','Malgun Gothic',sans-serif" font-size="24" font-weight="700" fill="#f7f1e3">3.3</text>
  <circle cx="32" cy="50" r="2" fill="#c89b3c"/>
</svg>
"""
(OUT / "favicon.svg").write_text(favicon, encoding="utf-8")


def icon(size, path):
    scale = 4
    S = size * scale
    im = Image.new("RGB", (S, S), INK)
    d = ImageDraw.Draw(im)
    # 단청 띠
    d.rectangle((0, 0, S, int(S * 0.07)), fill=RED)
    d.rectangle((0, int(S * 0.07), S, int(S * 0.10)), fill=GOLD)
    # 테두리
    d.rounded_rectangle((S * 0.04, S * 0.04, S * 0.96, S * 0.96), radius=int(S * 0.16),
                        outline=GOLD, width=max(2, int(S * 0.008)))
    f = font(SERIF_B, int(S * 0.36))
    text = "3.3"
    box = d.textbbox((0, 0), text, font=f)
    d.text(((S - (box[2] - box[0])) / 2 - box[0], S * 0.50 - (box[3] - box[1]) / 2 - box[1]),
           text, font=f, fill=(247, 241, 227))
    d.ellipse((S * 0.47, S * 0.77, S * 0.53, S * 0.83), fill=GOLD)
    im = im.resize((size, size), Image.LANCZOS)
    im.save(path, quality=95)
    print("saved", path, im.size)


icon(192, OUT / "icon-192.png")
icon(512, OUT / "icon-512.png")
icon(180, OUT / "apple-touch-icon.png")

# ---------------------------------------------------------------- OG 1200×630
W, H = 1200, 630
im = Image.new("RGB", (W, H), (247, 241, 227))
d = ImageDraw.Draw(im)
for y in range(H):
    t = y / (H - 1)
    d.line((0, y, W, y), fill=(int(249 - 12 * t), int(244 - 12 * t), int(232 - 13 * t)))

glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse((-W * 0.2, -H * 0.55, W * 0.55, H * 0.6), fill=(193, 145, 58, 30))
gd.ellipse((W * 0.62, -H * 0.3, W * 1.2, H * 0.7), fill=(42, 88, 92, 26))
im = Image.alpha_composite(im.convert("RGBA"), glow).convert("RGB")
d = ImageDraw.Draw(im)

band = [INK, GREEN, GOLD, RED]
for i, c in enumerate(band):
    d.rectangle((i * W / 4, 0, (i + 1) * W / 4, 12), fill=c)

d.rectangle((64, 66, 74, 76), fill=GOLD)
d.text((88, 54), "FREELANCE TAX LAB · 2025년 귀속", font=font(SANS_B, 20), fill=GOLD)

d.text((64, 100), "3.3% 떼인 돈,", font=font(SERIF_B, 58), fill=INK)
d.text((64, 172), "5월에 얼마 돌아올까", font=font(SERIF_B, 50), fill=RED)

f_sub = font(SANS, 22)
d.text((66, 258), "수입과 업종만 넣으면 환급액과 추가납부액이 나옵니다.", font=f_sub, fill=INK2)
d.text((66, 292), "직장인 부업 합산 세금과 지역가입자 건보료 변동까지 한 화면에서.", font=f_sub, fill=INK2)

cards = [("3.3% 환급", "554,180원"), ("부업 합산", "524,700원"), ("건보료", "월 203,370원")]
f_lab = font(SANS, 18)
f_val = font(SANS_B, 30)
x = 64
for lab, val in cards:
    w = 344
    d.rounded_rectangle((x, 344, x + w, 456), radius=16, fill=CREAM, outline=(30, 36, 52, 30), width=1)
    d.text((x + 22, 362), lab, font=f_lab, fill=INK2)
    d.text((x + 22, 394), val, font=f_val, fill=RED)
    x += w + 16

d.line((64, 500, W - 64, 500), fill=(30, 36, 52, 40), width=2)
d.text((64, 524), "무료 계산기 · ydnhayla.github.io/freelance-tax-lab", font=font(SANS, 20), fill=INK2)
tail = "회원가입 없음 · 서버 전송 0건"
d.text((W - 64 - d.textlength(tail, font=font(SANS, 20)), 524), tail, font=font(SANS, 20), fill=INK2)
d.text((64, 578), "참고용 시뮬레이션입니다. 실제 신고 결과와 다를 수 있습니다.", font=font(SANS, 17), fill=(111, 119, 137))

im.save(OUT / "og.png", quality=95)
print("saved", OUT / "og.png", im.size)
