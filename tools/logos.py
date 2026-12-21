"""Turn solid-background brand logos into single-colour transparent PNGs."""
import sys, numpy as np
from pathlib import Path
from PIL import Image
S, O = Path("source/canva"), Path("public/logos")
L = dict(rexona="p19-22293b", clight="p19-34db67", cif="p19-3cad33", fiwind="p19-47f67b", lux="p19-5d34cf", vichy="p19-743139", gum="p19-ab25eb", vt="p19-be1f0c", arencia="p19-dc9ff1", hbo="p19-e14da0", vainilla="p19-f37ad8", skip="p19-1b110d", perla="p19-275991", elvive="p19-6129fa", carefree="p19-84ffd0", siemprelibre="p19-8a5324", wallbit="p19-96922c", laroche="p19-a3ba57", listerine="p19-a634a8", coony="p19-af6915", pantene="p19-cb0896", skinfree="p19-e734f8", maybelline="p19-f1de47", os="p19-129081", mr="p19-2f93fc", anua="p19-4efd30", dove="p19-7f2157", full="p19-b5cfdf")
for n, f in L.items():
    p = next(S.glob(f + ".*")); im = np.asarray(Image.open(p).convert("RGB")).astype(float)
    h, w, _ = im.shape
    if n in ("gum", "lux"):
        yy, xx = np.mgrid[:h, :w]; r = np.hypot(xx - w/2, yy - h/2) < min(h, w) * (.44 if n == "gum" else .43)
        bg = np.median(im[r], axis=0)
    else:
        r = np.ones((h, w), bool)
        left, right = np.median(im[:, 1:4], axis=1), np.median(im[:, -4:-1], axis=1)
        t = np.linspace(0, 1, w)[None, :, None]; bg = left[:, None] * (1 - t) + right[:, None] * t
    d = np.sqrt(((im - bg) ** 2).sum(2)) * r
    a = np.clip((d - 28) / max(np.percentile(d[d > 28], 70) * .8 - 28, 1), 0, 1)
    if n in ('laroche', 'garnier'): a = np.clip((1 - im.mean(2) / 255) * 1.25 - .06, 0, 1)
    if n == 'hbo': a = np.clip((im.min(2) - 170) / 70, 0, 1)
    ys, xs = np.where(a > .3)
    a = a[max(ys.min()-2, 0):ys.max()+3, max(xs.min()-2, 0):xs.max()+3]
    out = np.zeros((*a.shape, 4), np.uint8); out[..., 3] = (a * 255).astype(np.uint8)
    Image.fromarray(out).save(O / f"{n}.png")
    print(n, a.shape[::-1], end="; ")
