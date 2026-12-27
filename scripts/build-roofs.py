"""Reads the colour of every roof from the PNOA aerial photo (CC BY 4.0 scne.es) and writes data/roofs.txt.

Run after build-world.mjs:  python3 scripts/build-roofs.py   (needs numpy, pillow and scipy)
data/roofs.txt has one entry per building, in the order of `buildings` in public/world.json: a letter and the colour as rrggbb.
c = clay tiles, s = anything else (slate, fibre cement, gravel), - = outside the photo or too small to measure.
The tiles are kept in data/raw/pnoa, which is not in the repository.
"""
import json, math, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'data/raw/pnoa'
LAT, LON = 43.0112, -7.5575
X0 = Z0 = -920  # metres from LAT, LON; x east, z south
SIZE, N, PX = 2048, 4, 2048  # metres covered, tiles per side, pixels per tile
SCALE = N * PX / SIZE  # pixels per metre


def fetch(tile):
    i, j = tile
    path = RAW / f'{i}_{j}.jpg'
    if path.exists():
        return
    kx, side = math.cos(math.radians(LAT)) * 111320, SIZE / N
    x, z = X0 + side * i, Z0 + side * j
    box = (LAT - (z + side) / 110950, LON + x / kx, LAT - z / 110950, LON + (x + side) / kx)
    query = dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS='OI.OrthoimageCoverage', STYLES='', CRS='EPSG:4326',
                 BBOX=','.join(f'{v:.8f}' for v in box), WIDTH=PX, HEIGHT=PX, FORMAT='image/jpeg')
    data = urllib.request.urlopen(urllib.request.Request('https://www.ign.es/wms-inspire/pnoa-ma?' + urllib.parse.urlencode(query), headers={'User-Agent': 'city-model-research/1.0'}), timeout=60).read()
    if data[:2] != b'\xff\xd8':
        raise RuntimeError(f'tile {i},{j}: {data[:200]}')
    path.write_bytes(data)


def measure(photo, rings):
    pts = [[((r[k] - X0) * SCALE, (r[k + 1] - Z0) * SCALE) for k in range(0, len(r), 2)] for r in rings]
    xs, ys = zip(*pts[0])
    x0, x1, y0, y1 = int(min(xs)) - 1, int(max(xs)) + 2, int(min(ys)) - 1, int(max(ys)) + 2
    if x0 < 0 or y0 < 0 or x1 >= photo.shape[1] or y1 >= photo.shape[0]:
        return '-000000'
    img = Image.new('L', (x1 - x0, y1 - y0), 0)
    draw = ImageDraw.Draw(img)
    for n, ring in enumerate(pts):
        draw.polygon([(x - x0, y - y0) for x, y in ring], fill=int(n == 0))
    mask = np.asarray(img).astype(bool)
    for steps in (5, 3, 1):  # stay clear of the edge, where walls and streets show
        inner = ndimage.binary_erosion(mask, iterations=steps)
        if inner.sum() > 60:
            break
    if inner.sum() < 20:
        return '-000000'
    c = photo[y0:y1, x0:x1][inner].astype(float)
    light = c.mean(1)
    lit = c[(light >= np.percentile(light, 45)) & (light <= np.percentile(light, 94))]  # without shadows, skylights and glare
    r, g, b = c.T
    clay = np.mean((r > 1.22 * b) & (r - g > 12) & (light > 60)) > .38
    return ('c' if clay else 's') + ''.join(f'{int(v):02x}' for v in np.median(lit, 0))


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    tiles = [(i, j) for i in range(N) for j in range(N)]
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(fetch, tiles))
    photo = np.zeros((N * PX, N * PX, 3), np.uint8)
    for i, j in tiles:
        photo[j * PX:(j + 1) * PX, i * PX:(i + 1) * PX] = np.asarray(Image.open(RAW / f'{i}_{j}.jpg').convert('RGB'))
    out = [measure(photo, b['r']) for b in json.loads((ROOT / 'public/world.json').read_text())['buildings']]
    (ROOT / 'data/roofs.txt').write_text('\n'.join(' '.join(out[k:k + 20]) for k in range(0, len(out), 20)) + '\n')
    print(len(out), 'roofs:', {k: sum(o[0] == k for o in out) for k in 'cs-'})


main()
