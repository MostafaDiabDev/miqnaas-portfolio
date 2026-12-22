"""Builds public/wing.glb: 24 closed feather shells cut along the feather edges
painted in art/wing-source.png.   pip install numpy scipy scikit-image pillow

uv0 = position in the artwork (the metal); uv1 = 0..1 along/across the blade,
which the page uses to unfold each feather into a strip of a project image."""
import json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator, splprep, splev
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from skimage import measure
ROOT = Path(__file__).resolve().parent.parent
NU, NV = 30, 5                       # segments along / across a feather
art = np.asarray(Image.open(ROOT/'art/wing-source.png').convert('RGB')).astype(float)/255
N = art.shape[0]
lum = nd.gaussian_filter(art.max(2), 1)

# --- hand-traced borders between neighbouring feathers, tip side -> spine ---
def spine(i):                        # shared flow of the twelve long blades
    s = (i-1)/11
    pts = [(292+8*(i-1), 500)] if i < 8 else []
    return pts+[(268+46*s, 552), (257+32*s, 600), (257+23*s, 650), (263+17*s, 690)]
END = [(0, 655+11*i) for i in range(12)]
U = [
 [(1023,40),(900,60),(850,110),(800,165),(750,205),(690,237),(633,267),(573,293),(507,327),(460,353),(407,380),(373,407),(330,455)],
 [(1023,180),(900,190),(850,215),(800,252),(760,278),(707,303),(657,322),(600,335),(540,347),(490,367),(457,380),(407,400),(373,427),(334,465)],
 [(1023,285),(880,290),(830,308),(780,333),(735,355),(713,365),(657,377),(600,380),(540,383),(493,390),(447,398),(407,412),(376,433),(338,472)],
 [(1023,375),(850,380),(800,385),(750,408),(700,422),(657,427),(600,425),(540,420),(490,418),(447,420),(413,425),(383,440),(345,477)],
 [(1023,445),(800,450),(750,452),(700,464),(650,470),(600,466),(557,460),(513,447),(473,440),(427,440),(397,447),(373,460),(343,485)],
 [(1023,500),(760,505),(710,500),(660,505),(620,505),(600,501),(540,483),(500,467),(467,458),(427,454),(400,459),(377,473),(350,489)],
 [(1023,540),(710,545),(670,535),(620,537),(590,533),(560,523),(527,507),(490,487),(457,477),(420,472),(393,477),(373,487),(352,494)],
 [(1023,575),(670,575),(620,565),(580,562),(550,557),(527,547),(493,527),(457,507),(427,497),(397,493),(372,498),(345,515)],
 [(1023,605),(620,600),(575,587),(530,583),(500,562),(467,541),(433,522),(400,513),(370,512),(350,518),(325,533)],
 [(1023,625),(590,622),(545,606),(510,600),(480,591),(455,579),(430,563),(400,543),(375,532),(350,531),(328,540)],
 [(1023,630),(540,628),(490,618),(465,612),(445,603),(425,588),(400,568),(375,554),(345,551),(325,556)],
 [(1023,634),(520,630),(460,628),(445,624),(420,620),(400,607),(375,592),(345,582),(315,588),(299,605),(288,630),(281,660),(281,700)],
]
B = [c+(spine(i+1) if i < 11 else [])+[END[i]] for i, c in enumerate(U)]
hid = lambda k: B[11][:k]            # two feathers whose tips sit under blade 12
L = [
 hid(7)+[(365,600),(335,610),(307,627),(291,647),(286,675),(289,705),(302,732),(322,760),(350,785),(0,822)],
 hid(5)+[(411,614),(380,620),(350,630),(325,650),(309,677),(305,705),(312,732),(327,757),(352,785),(380,807),(0,834)],
 [(1023,642),(520,638),(452,629),(425,630),(395,639),(372,652),(347,675),(330,700),(325,722),(330,747),(345,775),(370,802),(400,825),(0,847)],
 [(1023,652),(520,649),(449,650),(420,656),(400,665),(375,687),(357,710),(349,732),(349,752),(357,777),(380,805),(405,827),(430,845),(0,860)],
 [(1023,664),(530,661),(453,669),(425,677),(402,692),(382,717),(371,740),(370,757),(377,782),(395,807),(420,832),(445,850),(0,873)],
 [(1023,676),(530,674),(458,687),(432,697),(412,717),(397,742),(393,762),(400,787),(417,812),(440,837),(462,857),(0,887)],
 [(1023,688),(530,687),(468,703),(450,712),(432,735),(420,757),(418,777),(426,802),(445,830),(465,855),(480,875),(0,905)],
 [(1023,702),(530,702),(478,719),(462,732),(450,755),(442,780),(445,802),(457,830),(475,860),(490,890),(490,925),(0,930)],
 [(1023,716),(535,717),(489,735),(477,752),(470,777),(469,802),(477,832),(490,862),(499,892),(497,925),(492,955),(0,975)],
 [(1023,730),(545,732),(506,756),(499,772),(496,800),(500,830),(507,860),(511,890),(507,925),(497,955),(482,985),(0,990)],
 [(1023,755),(560,760),(527,785),(523,807),(524,837),(525,867),(522,900),(515,930),(500,962),(482,990),(0,999)],
]
def smooth(pts):
    p = np.array(pts, float); t = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    q = np.arange(0, t[-1], 1.0)
    return np.c_[PchipInterpolator(t, p[:, 0])(q), PchipInterpolator(t, p[:, 1])(q)]
def snap(c, lower):
    """Settle a traced line into the nearest dark groove (dynamic programme)."""
    d = np.gradient(nd.gaussian_filter1d(c, 4, axis=0), axis=0); d /= np.hypot(*d.T)[:, None]+1e-9
    n = np.c_[d[:, 1], -d[:, 0]]     # towards the following feather
    off = np.arange(-5, 5.01, .5)
    at = lambda q: nd.map_coordinates(lum, [q[..., 1], q[..., 0]], order=1, mode='nearest')
    P = c[:, None]+off[None, :, None]*n[:, None]
    cost = at(P)+.012*np.abs(off)
    if lower: cost = cost-.6*at(P+2.5*n[:, None])
    acc, back = cost.copy(), np.zeros(cost.shape, int); step = np.abs(off[:, None]-off[None])*1.2
    for i in range(1, len(c)):
        tot = acc[i-1][None]+step; back[i] = tot.argmin(1); acc[i] += tot.min(1)
    k = np.zeros(len(c), int); k[-1] = acc[-1].argmin()
    for i in range(len(c)-1, 0, -1): k[i-1] = back[i, k[i]]
    return c+nd.gaussian_filter1d(off[k], 5)[:, None]*n
curves = [snap(smooth(c), False) for c in B]+[snap(smooth(c), True) for c in L]

# --- wing silhouette: everything not reached by darkness from outside ---
dark = lum < .075
seed = nd.binary_opening(dark, iterations=2)
lab, _ = nd.label(seed); outside = lab == lab[2, 2]
outside = nd.binary_dilation(outside, iterations=4, mask=dark)
body = nd.binary_opening(~outside, iterations=1)
lab, n = nd.label(body); body = lab == 1+np.argmax(nd.sum(body, lab, range(1, n+1)))
# --- label pixels by feather ---
label = np.zeros((N, N), int); inside = np.ones((N, N), bool)
for c in curves:
    im = Image.new('1', (N, N)); ImageDraw.Draw(im).polygon([tuple(p) for p in c]+[(0, N), (N, N)], fill=1)
    inside &= np.asarray(im); label += inside
order = np.array([-i for i in range(12)]+[-24+i for i in range(12)])   # stacking at rest
def biggest(m):
    l, n = nd.label(m); return l == 1+np.argmax(nd.sum(m, l, range(1, n+1)))
def ends(m, i):
    """Tip and root of a feather: the two points furthest apart inside it."""
    ys, xs = np.nonzero(m); idx = -np.ones(m.shape, int); idx[ys, xs] = range(len(ys))
    r, cc, w = [], [], []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        yy, xx = ys+dy, xs+dx; ok = (yy < N) & (xx < N) & (xx >= 0); b = np.full(len(ys), -1); b[ok] = idx[yy[ok], xx[ok]]
        k = b >= 0; r += [np.nonzero(k)[0]]; cc += [b[k]]; w += [np.full(k.sum(), np.hypot(dx, dy))]
    G = coo_matrix((np.concatenate(w), (np.concatenate(r), np.concatenate(cc))), (len(ys),)*2).tocsr()
    a = dijkstra(G, False, 0).argmax(); b = dijkstra(G, False, a).argmax()
    first = xs[a] > xs[b] if i < 12 else ys[a] < ys[b]
    tip, root = (a, b) if first else (b, a)
    return (xs[tip], ys[tip]), (xs[root], ys[root])
YY, XX = np.mgrid[:N, :N]
def edges(i):
    core = biggest(body & (label == i)); near = nd.distance_transform_edt(~core)
    _, (rx, ry) = ends(core, i)
    # Overlap the neighbours: they show the same pixels at rest, so seams vanish.
    # Generous underneath a neighbour and around the root, slim where it is on top.
    reach = np.where(order[label] > order[i], 7, 2.5); reach = np.where(np.hypot(XX-rx, YY-ry) < 110, 10, reach)
    ext = biggest(nd.binary_fill_holes(core | ((near <= reach) & body) | ((near <= 1.5) & ~body)))
    c = max(measure.find_contours(nd.gaussian_filter(np.pad(ext.astype(float), 2), 1.0), .5), key=len)[:-1, ::-1]-2
    tip, root = ends(ext, i)
    f = lambda k: np.hypot(c[:, 0]-k[0], c[:, 1]-k[1]).argmin()
    t, q = f(tip), f(root); s1 = np.roll(c, -t, 0)[:(q-t) % len(c)+1]; s2 = np.roll(c[::-1], -(len(c)-1-t), 0)[:(t-q) % len(c)+1]
    side = lambda e: e[len(e)//2, 1]+e[len(e)//2, 0]*(i >= 12)
    if side(s1) > side(s2): s1, s2 = s2, s1
    return resample(s1[::-1], 240), resample(s2[::-1], 240)            # root -> tip
def resample(p, n):
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; q = np.linspace(0, t[-1], n)
    return np.c_[np.interp(q, t, p[:, 0]), np.interp(q, t, p[:, 1])]
def ribs(a, b):
    """Pair the two edges by dynamic time warping so ribs cross the blade cleanly."""
    n = len(a); D = np.hypot(*(a[:, None]-b[None]).transpose(2, 0, 1)); A = np.full((n+1, n+1), 1e9); A[0, 0] = 0
    slant = np.abs(np.subtract.outer(np.arange(n), np.arange(n)))*.05
    C = D+slant
    for i in range(n):
        for j in range(n): A[i+1, j+1] = C[i, j]+min(A[i, j], A[i, j+1]+.2, A[i+1, j]+.2)
    i = j = n-1; path = []
    while i >= 0 and j >= 0:
        path.append((i, j)); k = np.argmin([A[i, j], A[i, j+1], A[i+1, j]]); i, j = (i-1, j-1) if k == 0 else (i-1, j) if k == 1 else (i, j-1)
    p = np.array(path[::-1], float); s = np.r_[0, np.cumsum(np.diff(p.sum(1)))]
    s /= s[-1]; q = np.linspace(0, 1, NU+1); q = .5*q+.5*(1-np.cos(np.pi*q))/2
    ia, ib = (nd.gaussian_filter1d(np.interp(np.linspace(0, 1, 400), s, p[:, k]), 14, mode='nearest') for k in (0, 1))
    g = np.linspace(0, 1, 400); ia, ib = np.interp(q, g, ia), np.interp(q, g, ib); ia[0] = ib[0] = 0; ia[-1] = ib[-1] = n-1
    r = np.arange(n); at = lambda e, k: np.c_[np.interp(k, r, e[:, 0]), np.interp(k, r, e[:, 1])]
    return at(a, ia), at(b, ib)
def build(i):
    a, b = edges(i); A, Bb = ribs(a, b)
    v = np.linspace(0, 1, NV+1); P = A[:, None]*(1-v)[None, :, None]+Bb[:, None]*v[None, :, None]
    u = np.linspace(0, 1, NU+1)[:, None]; w = np.hypot(*(A-Bb).T)[:, None]/N
    dome = np.sqrt(np.clip(1-(2*v-1)**2, 0, 1))[None]
    camber = np.minimum(w, .09)*.24*dome*np.sin(np.pi*np.clip(u, .02, .98))**.35
    lift = .030*np.sin(np.pi*.5*u)**2                       # tips curve towards the viewer
    base = .0012*order[i]
    xy = np.stack([P[..., 0]/N-.5, .5-P[..., 1]/N], -1)
    sides = []
    for sgn, th in ((1, 1), (-1, .35)):
        z = base+lift+sgn*(camber*th)
        X = np.concatenate([xy, z[..., None]], -1)
        n = np.cross(np.gradient(X, axis=0), np.gradient(X, axis=1)); ln = np.linalg.norm(n, axis=-1, keepdims=True)
        n = np.where(ln > 1e-12, n/np.maximum(ln, 1e-12), [0, 0, 1.]); n *= np.sign(n[..., 2:]+1e-9)*sgn
        sides.append((X, n))
    pos = np.concatenate([s[0].reshape(-1, 3) for s in sides]); nor = np.concatenate([s[1].reshape(-1, 3) for s in sides])
    uv = np.tile(P.reshape(-1, 2)/N+.5/N, (2, 1)); uu, vv = np.broadcast_arrays(u, v[None]); uv1 = np.tile(np.c_[uu.ravel(), vv.ravel()], (2, 1))
    q = np.arange((NU+1)*(NV+1)).reshape(NU+1, NV+1); a_, b_, c_, d_ = q[:-1, :-1].ravel(), q[1:, :-1].ravel(), q[:-1, 1:].ravel(), q[1:, 1:].ravel()
    F = np.r_[np.c_[a_, c_, b_], np.c_[b_, c_, d_]]; m = len(pos)//2; tri = np.r_[F, F[:, ::-1]+m]
    e1, e2 = P[1:, :-1]-P[:-1, :-1], P[:-1, 1:]-P[:-1, :-1]; ar = e1[..., 0]*e2[..., 1]-e1[..., 1]*e2[..., 0]
    flip = min((ar > .5).mean(), (ar < -.5).mean())
    return pos, nor, uv, uv1, tri, flip, P
def main():
    bin_, views, acc, meshes, nodes, polys = b'', [], [], [], [], []
    def add(arr, ctype, typ, norm, target, stride=None, mm=None):
        nonlocal bin_
        raw = arr.tobytes(); views.append(dict(buffer=0, byteOffset=len(bin_), byteLength=len(raw), target=target, **({'byteStride': stride} if stride else {})))
        bin_ += raw+b'\0'*(-len(raw) % 4)
        a = dict(bufferView=len(views)-1, componentType=ctype, count=arr.shape[0] if typ != 'SCALAR' else arr.size, type=typ)
        if norm: a['normalized'] = True
        if mm: a['min'], a['max'] = mm
        acc.append(a); return len(acc)-1
    for i in range(24):
        pos, nor, uv, uv1, tri, flip, P = build(i); polys.append(P)
        if flip > .03: print('feather', i+1, 'folded ribs', round(flip, 3))
        p = np.zeros((len(pos), 4), '<i2'); p[:, :3] = (pos*32767).round()
        n = np.zeros((len(pos), 4), 'i1'); n[:, :3] = (nor*127).round()
        at = dict(POSITION=add(p, 5122, 'VEC3', True, 34962, 8, (p[:, :3].min(0).tolist(), p[:, :3].max(0).tolist())),
                  NORMAL=add(n, 5120, 'VEC3', True, 34962, 4),
                  TEXCOORD_0=add((uv.clip(0, 1)*65535).round().astype('<u2'), 5123, 'VEC2', True, 34962, 4),
                  TEXCOORD_1=add((uv1*65535).round().astype('<u2'), 5123, 'VEC2', True, 34962, 4))
        meshes.append(dict(name=f'Forged plume {i:02d}', primitives=[dict(attributes=at, indices=add(tri.astype('<u2'), 5123, 'SCALAR', False, 34963), material=0)]))
        nodes.append(dict(name=f'Feather_{i:02d}', mesh=i))
    g = dict(asset=dict(version='2.0', generator='miqnaas build_wing.py'), extensionsUsed=['KHR_mesh_quantization', 'EXT_texture_webp'], extensionsRequired=['KHR_mesh_quantization', 'EXT_texture_webp'],
      scene=0, scenes=[dict(nodes=list(range(24)))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(bin_))],
      materials=[dict(name='Titanium / satin / ember', doubleSided=True, emissiveFactor=[.95]*3, emissiveTexture=dict(index=0), pbrMetallicRoughness=dict(baseColorFactor=[.46, .47, .5, 1], metallicFactor=.93, roughnessFactor=.24))],
      textures=[dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=0)))], samplers=[dict(magFilter=9729, minFilter=9987)], images=[dict(uri='wing.webp', mimeType='image/webp', name='wing')])
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 28+len(j)+len(bin_))+struct.pack('<II', len(j), 0x4E4F534A)+j+struct.pack('<II', len(bin_), 0x004E4942)+bin_
    (ROOT/'public/wing.glb').write_bytes(out)
    print('wing.glb', len(out), 'bytes', sum(a['count'] for a in acc if a['type'] == 'SCALAR')//3, 'triangles')
    if len(sys.argv) > 1:           # debug overlay
        k = 2; im = Image.fromarray((art**.8*255).astype('uint8')).resize((N*k, N*k)); d = ImageDraw.Draw(im); cols = [(0, 255, 255), (255, 0, 255), (120, 255, 0)]
        for i, P in enumerate(polys):
            for e in (P[:, 0], P[:, -1]): d.line([tuple(q*k) for q in e], fill=cols[i % 3], width=1)
            for r in P[::3]: d.line([tuple(r[0]*k), tuple(r[-1]*k)], fill=(255, 255, 0))
        im.crop((480, 0, 1760, 2048)).save(sys.argv[1])
if __name__ == "__main__":
    main()
