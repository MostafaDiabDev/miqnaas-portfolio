"""Cuts one titanium feather out of the artwork -> public/feather.webp (transparent)."""
import numpy as np
from PIL import Image, ImageDraw
from build_wing import ROOT, art, edges
K = 4                                                  # supersampled edge
a, b = edges(0)                                        # first blade, root -> tip
keep = int(len(a)*.42)
poly = np.r_[a[keep:], b[keep:][::-1]]
mask = Image.new('L', (1024*K, 1024*K)); ImageDraw.Draw(mask).polygon([tuple(p*K) for p in poly], fill=255)
alpha = np.asarray(mask.resize((1024, 1024), Image.LANCZOS)).astype(float)/255
start, tip = (a[keep]+b[keep])/2, (a[-1]+b[-1])/2
axis = (tip-start)/np.linalg.norm(tip-start)
y, x = np.mgrid[:1024, :1024]
along = ((x-start[0])*axis[0]+(y-start[1])*axis[1])/np.linalg.norm(tip-start)
alpha *= np.clip(along/.35, 0, 1)**1.2                 # the quill dissolves into the dark
im = Image.fromarray((np.dstack([art, alpha])*255).round().astype('uint8'), 'RGBA')
im = im.rotate(np.degrees(np.arctan2(axis[1], axis[0])), Image.BICUBIC, expand=True)
im = im.crop(im.getchannel('A').getbbox())
im = im.resize((1200, round(1200*im.height/im.width)), Image.LANCZOS)
im.save(ROOT/'public/feather.webp', quality=88, method=6)
print(im.size)
