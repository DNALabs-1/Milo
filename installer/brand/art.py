# Milo brand art for the installers and the app window. python3 art.py <out_dir> <icon512.png>
import sys, os, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont
out, icon_path = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
BG = (4, 8, 11); TEAL = (92, 255, 224); BLUE = (76, 201, 240); INK = (214, 245, 241); MUT = (127, 181, 174)
def font(size, bold=False):
    for p in (['/usr/share/fonts/opentype/inter/Inter-SemiBold.otf', '/usr/share/fonts/opentype/inter/InterDisplay-SemiBold.otf'] if bold else []) + ['/usr/share/fonts/opentype/inter/Inter-Regular.otf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        if os.path.exists(p): return ImageFont.truetype(p, size)
    return ImageFont.load_default()
icon = Image.open(icon_path).convert('RGBA')

def orb(size, glow=True):
    """The orb from Milo's icon with its dark square taken away: rings + sphere, on transparent."""
    src = icon.convert('RGB'); px = src.load(); W = src.width
    im = Image.new('RGBA', src.size, (0, 0, 0, 0)); po = im.load()
    for y in range(W):
        for x in range(W):
            r, g, b = px[x, y]; m = max(r - 4, g - 8, b - 11)
            if m > 6: a = min(255, int(m * 3.2)); po[x, y] = (r, g, b, a)
    im = im.crop((60, 60, W - 60, W - 60))
    if glow:
        s = im.width; gl = Image.new('RGBA', (s, s), (0, 0, 0, 0)); rr = s * 0.30
        ImageDraw.Draw(gl).ellipse([s/2 - rr, s/2 - rr, s/2 + rr, s/2 + rr], fill=TEAL + (70,))
        im = Image.alpha_composite(gl.filter(ImageFilter.GaussianBlur(s * 0.08)), im)
    return im.resize((size, size), Image.LANCZOS)

def grid(im, step=24, alpha=10):
    ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    for x in range(0, im.width, step): d.line([(x, 0), (x, im.height)], fill=TEAL + (alpha,))
    for y in range(0, im.height, step): d.line([(0, y), (im.width, y)], fill=TEAL + (alpha,))
    im.alpha_composite(ov)

def panel(w, h, cx, cy, rad):
    im = Image.new('RGBA', (w, h), BG + (255,)); grid(im)
    g = Image.new('RGBA', (w, h), (0, 0, 0, 0)); ImageDraw.Draw(g).ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=TEAL + (46,))
    return Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(rad * 0.5)))

# Windows installer: welcome/finish side picture (164x314) and the page header (150x57).
side = panel(164, 314, 82, 120, 90)
o = orb(118); side.alpha_composite(o, (23, 61))
d = ImageDraw.Draw(side); f = font(30, True)
d.text((82, 206), 'Milo', font=f, fill=(233, 255, 251), anchor='mm')
d.text((82, 236), 'YOUR AI, ON', font=font(10), fill=MUT, anchor='mm'); d.text((82, 251), 'YOUR COMPUTER', font=font(10), fill=MUT, anchor='mm')
side.convert('RGB').save(os.path.join(out, 'side.bmp'))
head = Image.new('RGBA', (150, 57), BG + (255,)); grid(head, 14, 9)
head.alpha_composite(orb(40), (100, 8)); ImageDraw.Draw(head).text((92, 28), 'Milo', font=font(19, True), fill=(233, 255, 251), anchor='rm')
head.convert('RGB').save(os.path.join(out, 'header.bmp'))

# Mac disk window background: "drag Milo into Applications". Icons sit at (170,210) and (490,210) in a 660x400 window.
def dmg(scale):
    W, H = 660 * scale, 400 * scale
    im = panel(W, H, W // 2, int(H * 0.52), int(220 * scale))
    d = ImageDraw.Draw(im)
    d.text((W // 2, 50 * scale), 'Install Milo', font=font(26 * scale, True), fill=(233, 255, 251), anchor='mm')
    d.text((W // 2, 82 * scale), 'Drag Milo into your Applications folder', font=font(14 * scale), fill=MUT, anchor='mm')
    y = 210 * scale; x0, x1 = 262 * scale, 398 * scale
    for i in range(x0, x1, 14 * scale): d.line([(i, y), (min(i + 7 * scale, x1), y)], fill=TEAL + (210,), width=3 * scale)
    d.polygon([(x1 + 12 * scale, y), (x1 - 4 * scale, y - 10 * scale), (x1 - 4 * scale, y + 10 * scale)], fill=TEAL + (230,))
    d.text((W // 2, 352 * scale), 'Then open Milo from Applications or Launchpad.', font=font(12 * scale), fill=MUT + (200,), anchor='mm')
    return im.convert('RGB')
dmg(1).save(os.path.join(out, 'dmg-bg.png')); dmg(2).save(os.path.join(out, 'dmg-bg@2x.png'))

# App window: icon, tray icons.
icon.save(os.path.join(out, 'icon.png'))
orb(32, False).save(os.path.join(out, 'tray.png'))
def template(size):
    s = size * 8; im = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im); w = s // 11
    d.arc([w, w, s - w, s - w], 205, 330, fill=(0, 0, 0, 255), width=w); d.arc([w, w, s - w, s - w], 355, 160, fill=(0, 0, 0, 255), width=w)
    r = s * 0.22; d.ellipse([s/2 - r, s/2 - r, s/2 + r, s/2 + r], fill=(0, 0, 0, 255))
    return im.resize((size, size), Image.LANCZOS)
template(18).save(os.path.join(out, 'trayTemplate.png')); template(36).save(os.path.join(out, 'trayTemplate@2x.png'))
print('art ok')
