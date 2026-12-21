"""Build web images: colour + menu photos, book photo. The hero cut-out lives in portrait.py."""
import numpy as np, cv2
from pathlib import Path
from PIL import Image
S, O = Path("source/canva"), Path("public/img")
src = lambda n: next(S.glob(n + ".*"))
# top half of the book collage
b = cv2.imread(str(src("p25-7a7271")))[0:672]
# the burned-in caption is thin white text; the bold book title survives the opening
hsv = cv2.cvtColor(b, cv2.COLOR_BGR2HSV)
white = ((hsv[..., 2] > 170) & (hsv[..., 1] < 90)).astype(np.uint8) * 255
bold = cv2.dilate(cv2.morphologyEx(white, cv2.MORPH_OPEN, np.ones((6, 6), np.uint8)), np.ones((7, 7), np.uint8))
t = np.zeros_like(white); t[328:372, 285:795] = (white & ~bold)[328:372, 285:795]
b = cv2.inpaint(b, cv2.dilate(t, np.ones((3, 3), np.uint8)), 3, cv2.INPAINT_TELEA)
cv2.imwrite(str(O / "book.jpg"), b, [cv2.IMWRITE_JPEG_QUALITY, 86])
names = dict(street="p02-960526", dog="p09-4d1db6", cap="p18-c784ba", brushes="p18-2aab72", anua="p14-f000e9", notebooks="p18-4b2269", agenda="p18-554ccb", redbook="p18-6627bb", quedate="p18-c2187d", gloss="p18-d20f1a", cafe="p18-f44674", feria="p25-7b1133", propatas="p09-c47b50", library="p07-0f512b", convocatoria="p07-2493e5", kaia="p08-b50aea", ks="p08-c92eb6", kaiaboard="p09-499e83", letras="p10-1a3149", e="p10-412e9f", colores="p10-b89fa4", podcast="p11-387e9f", podcast2="p11-77a2f2", escritorio="p11-ea634f", verzi="p03-f0b591", verzi2="p03-fdf36b", feed="p04-0b3e5c", feed2="p04-237e69", nails="p05-461145", nails2="p05-b28942", servicios="p06-92135a", turnos="p06-d46d6c", club="p15-423500", feria2="p15-664ee6", moment="p15-bd65f7")
for k, v in names.items():
    i = Image.open(src(v)).convert("RGB"); i.thumbnail((1000, 1500)); i.save(O / f"{k}.jpg", quality=84)
