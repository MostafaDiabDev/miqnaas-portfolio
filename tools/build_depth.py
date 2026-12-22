"""Depth and light maps for the three project photos -> public/{1,2,3}-map.webp

Each map is six 640x427 grey tiles (grey, so compression cannot mix the channels):
  depth (0 far, 1 near)   normal x (0.5 = facing us)   normal y
  gloss                   open wall / air              inside the object
The shapes below are traced on the 1536x1024 originals in art/."""
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw
from scipy import ndimage as nd
ROOT = Path(__file__).resolve().parent.parent
W, H = 1536, 1024
Y, X = np.mgrid[:H, :W].astype(float)


def mask(points):
    im = Image.new('L', (W, H)); ImageDraw.Draw(im).polygon(points, fill=1)
    return np.asarray(im).astype(bool)
def art(name):
    return np.asarray(Image.open(ROOT/f'art/{name}.png').convert('RGB')).astype(float)/255
def ramp(axis, a, b, va, vb):
    return va+(vb-va)*np.clip((axis-a)/(b-a), 0, 1)
def relief(rgb, inner, outer, k):
    """Small surface detail, read from the photo's own shading."""
    l = rgb.mean(2); h = nd.gaussian_filter(l, inner)-nd.gaussian_filter(l, outer)
    return -nd.sobel(h, 1)*k, -nd.sobel(h, 0)*k
def dome(m, r):
    """Inflates a silhouette: height and normals of a rounded body."""
    h = np.sqrt(np.clip(1-(1-np.clip(nd.distance_transform_edt(m)/r, 0, 1))**2, 0, 1)); h = nd.gaussian_filter(h, 5)
    return h, -nd.sobel(h, 1)*r/9, -nd.sobel(h, 0)*r/9
def save(n, depth, nx, ny, gloss, air, inside):
    near = nd.maximum_filter(depth, 5)                      # keep object edges rigid
    depth = nd.gaussian_filter(np.where(near-depth > .05, near, depth), 1.6)
    tiles = [depth, .5+.5*nd.gaussian_filter(np.clip(nx, -1, 1), 1), .5+.5*nd.gaussian_filter(np.clip(ny, -1, 1), 1),
             gloss, nd.gaussian_filter(air.astype(float), 2), nd.gaussian_filter(inside.astype(float), 1.5)]
    tiles = [np.asarray(Image.fromarray((t.clip(0, 1)*255).astype('float32')).resize((640, 427), Image.LANCZOS)) for t in tiles]
    im = Image.fromarray(np.vstack([np.hstack(tiles[:3]), np.hstack(tiles[3:])]).clip(0, 255).round().astype('uint8')).convert('RGB')
    p = ROOT/f'public/{n}-map.webp'; im.save(p, quality=90, method=6); print(p.name, p.stat().st_size)
def soft(m, r):
    """1 inside a shape, fading out towards its edge, so relief never outlines it."""
    return np.clip((nd.distance_transform_edt(m)-3)/r, 0, 1)


# 1 perfume: bottle on a stone in front of a wall
a = art('1-scent')
d = np.full((H, W), .12); nx = np.zeros((H, W)); ny = nx.copy(); gloss = nx.copy()
front, side = mask([(0, 684), (662, 682), (662, H), (0, H)]), mask([(662, 682), (783, 688), (783, H), (662, H)])
body = mask([(428, 352), (440, 346), (640, 346), (654, 354), (652, 676), (428, 676)])
cap = mask([(430, 186), (455, 177), (500, 180), (560, 197), (612, 221), (652, 252), (626, 280), (592, 314), (575, 346), (475, 346), (455, 292), (437, 236)])
rx, ry = relief(a, 1.2, 7, 4); q = soft(front, 12)+soft(side, 12); rx *= q; ry *= q
d[front] = .80; d[side] = ramp(X, 662, 783, .80, .55)[side]
nx[front] = rx[front]; ny[front] = ry[front]; nx[side] = .55+rx[side]; ny[side] = ry[side]
d[body] = (.70+.10*np.cos((X-540)/113*1.4))[body]
nx[body] = np.where(X < 525, ramp(X, 428, 525, -.85, -.25), ramp(X, 525, 653, .10, .85))[body]; ny[body] = ramp(Y, 350, 676, -.12, .12)[body]
h, cx, cy = dome(cap, 90)
d[cap] = (.66+.14*h)[cap]; nx[cap] = (cx+.12)[cap]; ny[cap] = (cy-.12)[cap]
gloss[body] = .75; gloss[cap] = 1; gloss[front | side] = .06
obj = front | side | body | cap
save(1, d, nx, ny, gloss, ~obj, body)

# 2 paper: a white stack, black cards, copper foil
a = art('2-paper')
rx, ry = relief(a, 1.2, 9, 10)
d = ramp(Y, 0, H, .18, .46); gloss = np.zeros((H, W))
void = mask([(778, 0), (W, 0), (W, 412)]) | mask([(W, 432), (1200, 748), (915, H), (W, H)])
top = mask([(58, 505), (668, 188), (880, 428), (265, 775)])
edge = mask([(265, 775), (880, 428), (880, 480), (270, 827)]); left = mask([(58, 505), (265, 775), (270, 827), (68, 572)])
stack = mask([(947, 368), (1090, 249), (1366, 458), (1228, 585)]); under = mask([(947, 368), (1228, 585), (1366, 458), (1360, 500), (1222, 640), (944, 410)])
card = mask([(640, 718), (966, 544), (1114, 717), (785, 920)])
q = soft(~(top | edge | left | stack | under | card | void), 14); nx = rx*.35*q; ny = ry*.35*q
d[void] = .10; d[edge | left] = .62; d[under] = .52; d[top] = .80; d[stack] = .70; d[card] = .56
ex, ey = relief(a, 2.2, 16, 34)                             # the blind emboss
ring = np.clip(1.9-np.hypot((X-600)/190, (Y-400)/135)*1.15, .10, 1)*soft(top, 16)
nx[top] = (ex*ring)[top]; ny[top] = (ey*ring)[top]; nx[edge] = .35; ny[edge] = .6; nx[left] = -.6; ny[left] = .3
foil = nd.gaussian_filter(((a[..., 0]-a[..., 2] > .16) & (stack | card)).astype(float), .8)
gloss[stack | card] = .12; gloss = np.maximum(gloss, foil); gloss[top] = .05
save(2, d, nx, ny, gloss, void, top)

# 3 phone: glass in front of a dark wall
a = art('3-commerce')
phone = mask([(471, 190), (478, 158), (505, 138), (770, 94), (806, 97), (830, 114), (843, 142), (1060, 800), (1063, 830), (1046, 860), (1010, 876), (780, 936), (745, 941), (715, 926), (698, 896), (480, 232)])
glass = mask([(490, 185), (497, 160), (518, 148), (772, 104), (803, 107), (824, 124), (1048, 805), (1048, 828), (1034, 846), (778, 918), (745, 921), (722, 905), (505, 232)])
hero = mask([(522, 258), (872, 200), (946, 510), (632, 574)]); tile = mask([(685, 665), (835, 633), (875, 752), (725, 790)])
d = ramp(Y, 860, H, .12, .42); plane = ramp(X*.35+Y, 250, 1250, .62, .86)
d[phone] = plane[phone]; d[hero] -= .13; d[tile] += .07
h, px, py = dome(phone, 26)
rx, ry = relief(a, .8, 6, 3)
nx = np.where(phone, px*.9, 0); ny = np.where(phone, py*.9, 0)
q = soft(hero, 14)+soft(tile, 10); nx += rx*q*.8; ny += ry*q*.8
gloss = np.where(phone & ~glass, .9, 0)+np.where(glass, .35, 0)
save(3, d, nx, ny, gloss, ~phone, glass)
