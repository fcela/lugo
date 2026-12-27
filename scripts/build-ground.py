"""Makes public/aerial.webp: the PNOA aerial photo (CC BY 4.0 scne.es) of the whole terrain, for the ground where the map records no surface.

python3 scripts/build-ground.py   (needs numpy, pillow and scipy). Shadows are lightened, because the game casts its own.
"""
import io, json, math, urllib.parse, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
LAT, LON, PX = 43.0112, -7.5575, 2048
t = json.loads((ROOT / 'public/world.json').read_text())['terrain']
x0, z0, x1, z1 = t['x0'], t['z0'], t['x0'] + (t['nx'] - 1) * t['step'], t['z0'] + (t['nz'] - 1) * t['step']
kx = math.cos(math.radians(LAT)) * 111320
box = (LAT - z1 / 110950, LON + x0 / kx, LAT - z0 / 110950, LON + x1 / kx)
query = dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS='OI.OrthoimageCoverage', STYLES='', CRS='EPSG:4326',
             BBOX=','.join(f'{v:.8f}' for v in box), WIDTH=PX, HEIGHT=PX, FORMAT='image/jpeg')
raw = urllib.request.urlopen(urllib.request.Request('https://www.ign.es/wms-inspire/pnoa-ma?' + urllib.parse.urlencode(query), headers={'User-Agent': 'city-model-research/1.0'}), timeout=60).read()
a = np.asarray(Image.open(io.BytesIO(raw)).convert('RGB')).astype(float)
light = a.mean(2)
green = a[..., 1] > a[..., 0] * 1.03
dark = np.clip((np.where(green, 48, 95) - light) / 40, 0, 1)  # 1 in deep shadow; woods are dark without being in shadow
shade = np.clip(ndimage.gaussian_filter(ndimage.grey_dilation(dark, 3), 1.2), 0, 1)[..., None]
keep = 1 - np.clip(shade[..., 0] * 2, 0, 1)
near = sum(np.stack([ndimage.gaussian_filter(a[..., c] * keep, r) for c in range(3)], -1) * k for r, k in ((9, 1), (40, .05)))
near /= sum(ndimage.gaussian_filter(keep, r) * k for r, k in ((9, 1), (40, .05)))[..., None] + 1e-4  # colour of the sunlit ground around
a = np.clip(a * (1 - shade) + near * shade, 0, 255)
Image.fromarray(a.astype(np.uint8)).save(ROOT / 'public/aerial.webp', quality=72, method=6)
print((x0, z0, x1, z1), (ROOT / 'public/aerial.webp').stat().st_size // 1024, 'KB')
