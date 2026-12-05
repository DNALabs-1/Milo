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
# Light on purpose: with a background picture, Finder always writes the icon names in black (even in dark mode),
# so a dark picture made "Milo" and "Applications" unreadable.
PAPER = (244, 249, 248); DEEP = (8, 38, 36); SOFT = (76, 110, 106); TEAL_D = (14, 150, 132)
def dmg(scale):
    W, H = 660 * scale, 400 * scale
    im = Image.new('RGBA', (W, H), PAPER + (255,))
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(ov); step = 24 * scale
    for x in range(0, W, step): gd.line([(x, 0), (x, H)], fill=TEAL_D + (14,), width=scale)
    for y in range(0, H, step): gd.line([(0, y), (W, y)], fill=TEAL_D + (14,), width=scale)
    im.alpha_composite(ov)
    g = Image.new('RGBA', (W, H), (0, 0, 0, 0)); rr = 230 * scale; cx, cy = W // 2, int(H * 0.55)
    ImageDraw.Draw(g).ellipse([cx - rr, cy - rr * 0.7, cx + rr, cy + rr * 0.7], fill=(92, 255, 224, 60))
    im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(70 * scale)))
    d = ImageDraw.Draw(im)
    d.text((W // 2, 50 * scale), 'Install Milo', font=font(26 * scale, True), fill=DEEP, anchor='mm')
    d.text((W // 2, 82 * scale), 'Drag Milo into your Applications folder', font=font(14 * scale), fill=SOFT, anchor='mm')
    y = 210 * scale; x0, x1 = 262 * scale, 398 * scale
    for i in range(x0, x1, 14 * scale): d.line([(i, y), (min(i + 7 * scale, x1), y)], fill=TEAL_D, width=3 * scale)
    d.polygon([(x1 + 12 * scale, y), (x1 - 4 * scale, y - 10 * scale), (x1 - 4 * scale, y + 10 * scale)], fill=TEAL_D)
    d.text((W // 2, 316 * scale), 'Then open Milo from Applications.', font=font(13 * scale, True), fill=DEEP, anchor='mm')
    d.text((W // 2, 344 * scale), 'If your Mac says it can’t check Milo: press Done, then open System Settings ›', font=font(12 * scale), fill=SOFT, anchor='mm')
    d.text((W // 2, 362 * scale), 'Privacy & Security, scroll down and press Open Anyway. Only the first time.', font=font(12 * scale), fill=SOFT, anchor='mm')
    return im.convert('RGB')

# Mac app icon: Apple's layout (a rounded square 824 wide inside a 1024 canvas, with its soft shadow), so the Mac
# shows it like any other app instead of putting it inside a grey frame.
def mac_icon():
    S = 2048; k = S / 1024
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    x0, y0, x1, y1 = int(100 * k), int(100 * k), int(924 * k), int(924 * k); rad = int(185 * k)
    sh = Image.new('RGBA', (S, S), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([x0, y0 + int(12 * k), x1, y1 + int(12 * k)], rad, fill=(0, 0, 0, 120))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(28 * k)))
    body = Image.new('RGBA', (S, S), (0, 0, 0, 0)); bd = ImageDraw.Draw(body)
    for i in range(y0, y1):  # top-to-bottom: a little lighter at the top, like light falling on it
        t = (i - y0) / (y1 - y0); c = tuple(int(a + (b - a) * t) for a, b in zip((16, 34, 40), (4, 9, 12)))
        bd.line([(x0, i), (x1, i)], fill=c + (255,))
    mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).rounded_rectangle([x0, y0, x1, y1], rad, fill=255)
    clean = Image.new('RGBA', (S, S), (0, 0, 0, 0)); clean.paste(body, (0, 0), mask)
    glow = Image.new('RGBA', (S, S), (0, 0, 0, 0)); gr = int(250 * k)
    ImageDraw.Draw(glow).ellipse([S / 2 - gr, S / 2 - gr, S / 2 + gr, S / 2 + gr], fill=TEAL + (60,))
    glow = glow.filter(ImageFilter.GaussianBlur(120 * k)); g2 = Image.new('RGBA', (S, S), (0, 0, 0, 0)); g2.paste(glow, (0, 0), mask)
    clean.alpha_composite(g2)
    o = orb(int(690 * k), False); clean.alpha_composite(o, ((S - o.width) // 2, (S - o.height) // 2))
    edge = Image.new('RGBA', (S, S), (0, 0, 0, 0)); ImageDraw.Draw(edge).rounded_rectangle([x0, y0, x1, y1], rad, outline=(255, 255, 255, 26), width=int(3 * k))
    clean.alpha_composite(edge)
    im.alpha_composite(clean)
    return im.resize((1024, 1024), Image.LANCZOS)
mac_icon().save(os.path.join(out, 'icon-mac.png'))
dmg(1).save(os.path.join(out, 'dmg-bg.png')); dmg(2).save(os.path.join(out, 'dmg-bg@2x.png'))

# App window: icon, tray icons.
icon.save(os.path.join(out, 'icon.png'))
orb(32, False).save(os.path.join(out, 'tray.png'))
def template(size):
    s = size * 8; im = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im); w = s // 11
    d.arc([w, w, s - w, s - w], 205, 330, fill=(0, 0, 0, 255), width=w); d.arc([w, w, s - w, s - w], 355, 160, fill=(0, 0, 0, 255), width=w)
    r = s * 0.22; d.ellipse([s/2 - r, s/2 - r, s/2 + r, s/2 + r], fill=(0, 0, 0, 255))
    return im.resize((size, size), Image.LANCZOS)
template(18).save(os.path.join(out, 'trayTemplate.png')); template(36).save(os.path.join(out, 'trayTemplate-2x.png'))
print('art ok')
