# Builds the Chrome Web Store images from real captures in store/raw/.
#   python3 scripts/store-images.py
# Screenshots: 1280x800 PNG, headline + capture. Promo tile: 440x280 PNG.
import math, os, cairocffi as cairo
from PIL import Image

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
raw = os.path.join(root, 'store', 'raw')
FONT = 'Segoe UI, Roboto, Arial, sans-serif'

def rrect(c, x, y, w, h, r):
    c.new_sub_path()
    c.arc(x + w - r, y + r, r, -math.pi / 2, 0); c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi); c.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    c.close_path()

def text(c, s, x, y, size, rgb, weight=cairo.FONT_WEIGHT_BOLD, align='left'):
    c.select_font_face('Arial', cairo.FONT_SLANT_NORMAL, weight)
    c.set_font_size(size)
    ext = c.text_extents(s)
    if align == "center": x = x - ext[4] / 2
    c.set_source_rgb(*rgb); c.move_to(x, y); c.show_text(s)
    return ext[4]

def pil_to_surface(img):
    img = img.convert('RGBA')
    r, g, b, a = img.split()
    data = bytearray(Image.merge('RGBA', (b, g, r, a)).tobytes())
    return cairo.ImageSurface.create_for_data(data, cairo.FORMAT_ARGB32, img.width, img.height), data

# The Chrome Web Store wants JPEG or 24-bit PNG without alpha.
def save_flat(surface, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    import io
    buf = io.BytesIO(); surface.write_to_png(buf); buf.seek(0)
    img = Image.open(buf).convert('RGB')
    if path.endswith('.jpg'): img.save(path, quality=92, subsampling=0)
    else: img.save(path, compress_level=9)

def background(c, w, h):
    g = cairo.LinearGradient(0, 0, w, h)
    g.add_color_stop_rgb(0, 0.06, 0.32, 0.80); g.add_color_stop_rgb(1, 0.02, 0.17, 0.48)
    c.set_source(g); c.rectangle(0, 0, w, h); c.fill()

def screenshot(src, out, title, subtitle, crop=None, masks=()):
    W, H = 1280, 800
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s)
    background(c, W, H)
    text(c, title, W / 2, 70, 40, (1, 1, 1), align='center')
    text(c, subtitle, W / 2, 112, 22, (0.82, 0.88, 1), cairo.FONT_WEIGHT_NORMAL, align='center')
    img = Image.open(os.path.join(raw, src)).convert('RGB')
    for (x0, y0, x1, y1) in masks:          # hide personal details (account avatar)
        fill = img.getpixel((max(0, x0 - 6), y0 + 2))
        img.paste(fill, (x0, y0, x1, y1))
    if crop: img = img.crop(crop)
    top = 140
    maxw, maxh = W - 100, H - top - 30
    scale = min(maxw / img.width, maxh / img.height)
    img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    x, y = (W - img.width) // 2, top + (maxh - img.height) // 2
    c.set_source_rgba(0, 0, 0, 0.35); rrect(c, x + 6, y + 10, img.width, img.height, 14); c.fill()
    surf, _keep = pil_to_surface(img)
    c.save(); rrect(c, x, y, img.width, img.height, 14); c.clip()
    c.set_source_surface(surf, x, y); c.paint(); c.restore()
    save_flat(s, os.path.join(root, 'store', 'screenshots', out))
    print('screenshot', out)

def promo_tile():
    W, H = 440, 280
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s)
    background(c, W, H)
    icon = cairo.ImageSurface.create_from_png(os.path.join(root, 'icons', '128.png'))
    c.save(); c.translate(28, 34); c.scale(0.75, 0.75); c.set_source_surface(icon, 0, 0); c.paint(); c.restore()
    text(c, 'Originally', 136, 86, 40, (1, 1, 1))
    text(c, 'View Image for Google Images', 138, 116, 17, (0.82, 0.88, 1), cairo.FONT_WEIGHT_NORMAL)
    # the button row, as it looks on Google: widths measured from the text
    def width(t, size, weight):
        c.select_font_face('Arial', cairo.FONT_SLANT_NORMAL, weight); c.set_font_size(size)
        return c.text_extents(t)[4]
    lw = width('View image', 17, cairo.FONT_WEIGHT_BOLD)
    sw = width('1,920 × 1,080', 15, cairo.FONT_WEIGHT_NORMAL)
    pw1 = 20 + lw + 10 + sw + 20
    sw2 = width('Search by image', 15, cairo.FONT_WEIGHT_BOLD)
    pw2 = 20 + sw2 + 20
    x0 = (W - (pw1 + 10 + pw2)) / 2
    c.set_source_rgb(0.66, 0.78, 0.98); rrect(c, x0, 172, pw1, 42, 21); c.fill()
    text(c, 'View image', x0 + 20, 199, 17, (0.03, 0.18, 0.43))
    text(c, '1,920 × 1,080', x0 + 20 + lw + 10, 199, 15, (0.03, 0.18, 0.43), cairo.FONT_WEIGHT_NORMAL)
    c.set_source_rgba(1, 1, 1, 0.18); rrect(c, x0 + pw1 + 10, 172, pw2, 42, 21); c.fill()
    text(c, 'Search by image', x0 + pw1 + 30, 198, 15, (1, 1, 1))
    text(c, 'One click to the full-size original', W / 2, 254, 15, (0.82, 0.88, 1), cairo.FONT_WEIGHT_NORMAL, align='center')
    save_flat(s, os.path.join(root, 'store', 'promo', 'small-tile.png'))
    print('promo tile')

if __name__ == '__main__':
    promo_tile()
    shots = [
        ('dark.jpg', '1-dark.jpg', 'One click to the full-size image', 'View image opens the original, not a thumbnail', None, [(1286, 22, 1340, 80)]),
        ('next.jpg', '2-size.jpg', 'See the real size before you click', 'Width × height from Google\'s own data, for every result', None, [(1286, 6, 1340, 66)]),
        ('light.jpg', '3-light.jpg', 'Looks like it belongs there', 'Matches Google\'s light and dark themes, in 27 languages', None, []),
        ('rtl.jpg', '4-rtl.jpg', 'Speaks your language', 'Labels follow your Google page: 27 languages, right-to-left included', None, []),
    ]
    for src, out, t, st, crop, masks in shots:
        if os.path.exists(os.path.join(raw, src)):
            screenshot(src, out, t, st, crop, masks)
        else:
            print('missing capture', src)
