# Draws the extension icon: a picture frame with an "open full size" arrow.
# python3 scripts/make-icons.py  (needs: pip install cairocffi)
import math, cairocffi as cairo, os
root = os.path.join(os.path.dirname(__file__), '..', 'icons')
os.makedirs(root, exist_ok=True)

def rrect(c, x, y, w, h, r):
    c.new_sub_path()
    c.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    c.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    c.close_path()

def draw(size):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    c = cairo.Context(s)
    c.scale(size / 128, size / 128)
    # background tile
    rrect(c, 4, 4, 120, 120, 28)
    g = cairo.LinearGradient(0, 4, 0, 124)
    g.add_color_stop_rgb(0, 0.10, 0.45, 0.91)
    g.add_color_stop_rgb(1, 0.04, 0.34, 0.82)
    c.set_source(g); c.fill()
    # picture frame
    c.set_source_rgb(1, 1, 1)
    rrect(c, 22, 30, 72, 62, 9); c.set_line_width(9); c.stroke()
    # mountains
    c.move_to(30, 84); c.line_to(48, 62); c.line_to(60, 76); c.line_to(70, 66); c.line_to(86, 84); c.close_path(); c.fill()
    # sun
    c.arc(72, 48, 7, 0, 2 * math.pi); c.fill()
    # open-full-size arrow (top right corner)
    c.set_source_rgb(1, 1, 1)
    c.arc(98, 30, 21, 0, 2 * math.pi); c.fill()
    c.set_source(g)
    c.set_line_width(6); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.move_to(90, 38); c.line_to(106, 22); c.stroke()
    c.move_to(94, 21); c.line_to(107, 21); c.line_to(107, 34); c.stroke()
    s.write_to_png(os.path.join(root, f'{size}.png'))

for size in (16, 32, 48, 128):
    draw(size)
print('icons written')
