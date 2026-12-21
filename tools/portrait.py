"""Hero cut-out: black and white portrait with a full-resolution alpha matte.

The Vision person mask gives the body outline. Hair is refined with closed-form matting
(Levin et al., solved matrix-free with box filters, He et al.). Coarse masks come from
tools/matte.swift.
"""
import cv2, numpy as np
from pathlib import Path
from PIL import Image

OUT = Path("public/img")
X0, X1, Y0, Y1 = 250, 2268, 1780, 3420
AXIS = 1565  # body axis in the photo; the canvas is padded so it sits in the centre
ell = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
crop = lambda a: a[Y0:Y1, X0:X1].copy()
img = crop(cv2.imread("source/hero/profile.jpg"))
person = crop(cv2.imread("source/matte/profile-person.png", 0))
loose = crop(cv2.imread("source/matte/profile-fg.png", 0))
H, W = person.shape
yy, xx = np.mgrid[:H, :W]

# Outer edge of the arm in front of the bag (photo coordinates). The strap on the shoulder stays;
# the slice of bag behind the arm goes, because the photo frame cuts it in a straight line.
ARM = np.array([(2200, 2900), (2209, 2940), (2215, 2990), (2216, 3020), (2214, 3060), (2212.5, 3110), (2212, 3150),
                (2212, 3200), (2211, 3240), (2208.5, 3270), (2205, 3300), (2202, 3340), (2199, 3370), (2194, 3410), (2190, 3450)])


def signed(m):
    d = lambda x: cv2.distanceTransform(x.astype(np.uint8), cv2.DIST_L2, 5)
    return d(m) - d(1 - m)


def feather(x0, y0, x1, y1, s):
    z = np.zeros((H, W), np.float32)
    z[max(y0 - Y0, 0):y1 - Y0, max(x0 - X0, 0):x1 - X0] = 1
    return blur(z, s)


# hair areas: crown, back of the head, and the lock behind the chin
HAIR = np.maximum.reduce([feather(1310, 1780, 2268, 1930, 8), feather(1700, 1880, 2268, 2625, 8), feather(1225, 2445, 1420, 2530, 5)])


def body():
    m = person > 127
    # the curl on the shoulder is hair the person mask misses
    curl = feather(1930, 2470, 2100, 2640, 1) > .5
    m |= curl & (loose > 127)
    row = np.interp(np.arange(H) + Y0, ARM[:, 1], ARM[:, 0]) - X0
    m &= ~((yy + Y0 > 2900) & (xx > row[:, None]))
    m = m.astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    m = (lab == 1 + st[1:, 4].argmax()).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(1 - m)
    for i in range(1, n):
        if st[i, 4] < 6000:
            m[lab == i] = 1
    # hair: shave the bumps the mask makes out of backlit frizz, then smooth harder than skin
    back = feather(1700, 1880, 1985, 2500, 1) > .5
    m = np.where(back, cv2.morphologyEx(m, cv2.MORPH_OPEN, ell(90)), m)
    f = m.astype(np.float32)
    f = blur(f, 3.5) * (1 - HAIR) + blur(f, 7) * HAIR
    return (f > .5).astype(np.uint8)


def solve(I, fg, bg, x, r, eps, iters, lam=100.0):
    k = (2 * r + 1, 2 * r + 1)
    box = lambda a: cv2.boxFilter(a, -1, k, borderType=cv2.BORDER_REFLECT)
    mu = box(I)
    cov = np.empty(I.shape[:2] + (3, 3))
    for i in range(3):
        for j in range(3):
            cov[..., i, j] = box(I[..., i] * I[..., j]) - mu[..., i] * mu[..., j]
    inv = np.linalg.inv(cov + np.eye(3) * eps)
    known = (fg | bg).astype(np.float64) * lam

    def A(p):
        mp = box(p)
        c = box(I * p[..., None]) - mu * mp[..., None]
        a = np.einsum("...ij,...j->...i", inv, c)
        b = mp - (a * mu).sum(-1)
        return p - (box(a) * I).sum(-1) - box(b) + known * p

    rhs = known * fg
    res = rhs - A(x)
    M = 1 / (1 + known)
    z = M * res
    p, rz = z.copy(), (res * z).sum()
    for _ in range(iters):
        Ap = A(p)
        step = rz / (p * Ap).sum()
        x = x + step * p
        res -= step * Ap
        z = M * res
        rz, old = (res * z).sum(), rz
        p = z + rz / old * p
    return np.clip(x, 0, 1)


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def strands(dist, count=620, seed=7):
    """Fine hairs painted along the fall of the hair, the way a retoucher finishes a hair mask.

    The real flyaways are backlit against foliage and cannot be lifted cleanly. Each painted hair starts
    inside the solid hair, follows the outline and drifts slightly outwards while it thins out.
    """
    rng = np.random.default_rng(seed)
    d = blur(dist.astype(np.float32), 9)
    gx, gy = cv2.Sobel(d, cv2.CV_32F, 1, 0) / 8, cv2.Sobel(d, cv2.CV_32F, 0, 1) / 8
    px, py = xx + X0, yy + Y0
    lock = (px < 1328) & (py > 2468)
    ok = (HAIR > .6) & (dist > 1) & (dist < 13) & ((px > 1365) | lock) & (py < 2585)
    sy, sx = np.nonzero(ok)
    pick = rng.choice(len(sx), count, replace=False)
    layers, S = [np.zeros((H * 2, W * 2), np.uint8) for _ in range(10)], 8
    out = np.zeros((H, W), np.float32)
    for k, j in enumerate(pick):
        x, y = float(sx[j]), float(sy[j])
        turn = -1 if lock[sy[j], sx[j]] else 1
        crown = sy[j] + Y0 < 1880  # combed back: no hairs standing up
        stray = rng.random() < .12 and not crown
        n = int(rng.uniform(45, 150) * (.45 if turn < 0 else 1) / 4)
        ang, bend = np.radians(rng.uniform(9, 22) if stray else rng.uniform(1, 6 if crown else 11)), np.radians(rng.normal(-.3 if crown else -.15, .15 if crown else .35))
        op = rng.uniform(.3, .6) if stray else rng.uniform(.25, .75)
        pts = [(x, y)]
        for _ in range(n):
            iy, ix = int(np.clip(y, 0, H - 1)), int(np.clip(x, 0, W - 1))
            nx, ny = -gx[iy, ix], -gy[iy, ix]
            l = np.hypot(nx, ny) + 1e-6
            nx, ny = nx / l, ny / l
            tx, ty = -ny * turn, nx * turn
            x, y = x + 4 * (tx * np.cos(ang) + nx * np.sin(ang)), y + 4 * (ty * np.cos(ang) + ny * np.sin(ang))
            ang += bend
            pts.append((x, y))
        q = np.round(np.array(pts) * 2 * S).astype(int)
        L = layers[k % len(layers)]
        for i in range(n):
            t = i / n
            cv2.line(L, tuple(map(int, q[i])), tuple(map(int, q[i + 1])), int(255 * op * (1 - t) ** .8), 2 if t < .55 else 1, cv2.LINE_AA, 3)
    for L in layers:
        out = 1 - (1 - out) * (1 - cv2.resize(L, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255)
    return out


def matte(m):
    dist = signed(m)
    I = cv2.cvtColor(img, cv2.COLOR_BGR2RGB) / 255.0
    half = lambda a: cv2.resize(a.astype(np.float64), (W // 2, H // 2), interpolation=cv2.INTER_AREA)
    fg, bg = dist > 5 + 11 * HAIR, dist < -(5 + 27 * HAIR)
    a = solve(half(I), half(fg) > .99, half(bg) > .99, half(m), 2, 1e-5, 90)
    a = np.clip(cv2.resize(a, (W, H), interpolation=cv2.INTER_CUBIC), 0, 1)

    # skin and clothes: the contour, nudged by the matte, with the soft falloff of the lens
    skin = smooth(-2.6, 4.2, blur(dist + (a * 2 - 1) * 2.5, 1.4))
    # hair: density thins out over a wide band, then fine hairs carry the edge
    lock = smooth(-9, 14, dist + (a - .5) * 6)
    hair = 1 - (1 - lock) * (1 - strands(dist))
    return skin * (1 - HAIR) + hair * HAIR, dist


def clean_foreground(dist):
    """Replace the blended rim with colour pulled from the solid interior."""
    c = img.astype(np.float64)
    core = (dist > 5 + 9 * HAIR).astype(np.float64)
    acc, wsum = np.zeros_like(c), np.zeros((H, W))
    for s, w in ((3, 1), (8, 1e-3), (20, 1e-6), (50, 1e-9)):
        acc += blur(c * core[..., None], s) * w
        wsum += blur(core, s) * w
    near = acc / np.maximum(wsum, 1e-30)[..., None]
    # in the hair keep the photo's texture up to the edge, but not the light that bleeds in from behind
    held = np.minimum(c, near * 1.3)
    c = c + (held - c) * (HAIR * (1 - smooth(14, 26, dist)))[..., None]
    t = smooth(0, 5 + 3 * HAIR, dist)[..., None]
    return near * (1 - t) + c * t


def grade(f, dist):
    """Black and white with enough density to stand off the light page."""
    b, g, r = (np.clip(f, 0, 255) / 255).transpose(2, 0, 1)
    v = .3 * r + .5 * g + .2 * b
    v = np.clip((v - .03) / .97, 0, 1)
    v = v ** 1.08
    v = np.where(v > .66, .66 + (v - .66) * .5, v)
    # below the neck, where the name crosses, hold the sunlit skin back so light letters stay readable
    neck = np.clip((yy + Y0 - 2440) / 140, 0, 1)
    v = v * (1 - neck) + np.where(v > .46, .46 + (v - .46) * .45, v) * neck
    # turn the edge away from the light, wide enough not to read as a drawn outline; then the lower body
    v *= 1 - (.12 + .2 * HAIR) * np.exp(-np.maximum(dist, 0) / 34)
    v *= 1 - .14 * np.clip((yy + Y0 - 2440) / 330, 0, 1)
    return np.clip(v, 0, 1)


if __name__ == "__main__":
    m = body()
    alpha, dist = matte(m)
    v = grade(clean_foreground(dist), dist)
    A = (alpha * 255).round().astype(np.uint8)
    A[A < 6] = 0
    pad = 2 * (AXIS - X0) - W
    A = np.pad(A, ((0, 0), (0, pad)))
    G = np.pad((v * 255).astype(np.uint8), ((0, 0), (0, pad)), mode="edge")
    Image.fromarray(np.dstack([G] * 3 + [A])).save(OUT / "portrait.webp", quality=90, alpha_quality=100, exact=True)
    d = cv2.distanceTransform((A > 128).astype(np.uint8), cv2.DIST_L2, 5)
    d = blur(np.sqrt(d / d.max()).astype(np.float32), 34)
    Image.fromarray((np.clip(d, 0, 1) * 255).astype(np.uint8)).resize((800, round(800 * H / A.shape[1]))).save(OUT / "portrait-depth.jpg", quality=85)
