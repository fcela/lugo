# Bakes public/sky.webp: for every 2 m of ground, the share of the sky that is visible between the buildings, the mean height
# of what hides it (quarter metres) and the height of the ground (half metres above 360 m). Three grey pictures, one below the other.
# The materials use it to dim the light from the sky in narrow streets. Run after build-world.mjs: python scripts/build-sky.py (needs numpy and Pillow)
import json, math, os
import numpy as np
from PIL import Image, ImageDraw
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public'); W = json.load(open(os.path.join(P, 'world.json')))
X0, Z0, N, CELL = W['bounds']['x0'], W['bounds']['z0'], 1024, W['bounds']['size'] / 1024; T = W['terrain']; H = np.array(T['h'], float).reshape(T['nz'], T['nx']) / 100
at = lambda p0, t0: (p0 + (np.arange(N) + .5) * CELL - t0) / T['step']
u, v = at(X0, T['x0']), at(Z0, T['z0']); a, b = u.astype(int), v.astype(int); f, g = (u - a)[None], (v - b)[:, None]
ground = (H[np.ix_(b, a)] * (1 - f) + H[np.ix_(b, a + 1)] * f) * (1 - g) + (H[np.ix_(b + 1, a)] * (1 - f) + H[np.ix_(b + 1, a + 1)] * f) * g; top = ground.copy()
def fill(ring, y):
    p = [((ring[i] - X0) / CELL - .5, (ring[i + 1] - Z0) / CELL - .5) for i in range(0, len(ring), 2)]; x0, z0 = [max(0, math.floor(min(q[k] for q in p))) for k in (0, 1)]; x1, z1 = [min(N - 1, math.ceil(max(q[k] for q in p))) for k in (0, 1)]
    if x1 < x0 or z1 < z0: return
    m = Image.new('1', (x1 - x0 + 1, z1 - z0 + 1)); ImageDraw.Draw(m).polygon([(x - x0, z - z0) for x, z in p], fill=1); m = np.array(m); c = top[z0:z1 + 1, x0:x1 + 1]; base = ground[z0:z1 + 1, x0:x1 + 1]; c[m] = np.maximum(c[m], base[m] + y)
for q in W['buildings']: fill(q['r'][0], q['h'] + (1.5 if q.get('roof') else 0))
for q in W['wall']['polys']: fill(q[0] if isinstance(q[0], list) else q, 9)
DIRS, eye = 16, ground + 1; share = np.zeros((N, N)); hide = np.zeros((N, N)); count = np.zeros((N, N))
for d in range(DIRS):
    A = (d + .37) / DIRS * 2 * math.pi; best = np.zeros((N, N)); high = np.zeros((N, N)); s = 1.2
    while s * CELL < 70:
        dx, dz = round(math.cos(A) * s), round(math.sin(A) * s); t = np.full((N, N), -1e3); zs, xs = slice(max(0, -dz), N - max(0, dz)), slice(max(0, -dx), N - max(0, dx)); zt, xt = slice(max(0, dz), N - max(0, -dz)), slice(max(0, dx), N - max(0, -dx)); t[zs, xs] = top[zt, xt] - eye[zs, xs]
        e = t / (s * CELL); m = e > best; best[m] = e[m]; high[m] = t[m]; s += 1 if s < 8 else 2.2
    share += 1 / (1 + best * best); m = high > 2; hide[m] += high[m]; count[m] += 1
share /= DIRS; hide /= np.maximum(count, 1); known = top < ground + 2
for _ in range(4): # cells under buildings take the values of the open ground beside them, so that walls are not darkened by the inside
    n = np.zeros((N, N)); S = np.zeros((N, N)); D = np.zeros((N, N))
    for dz, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): k = np.roll(known, (dz, dx), (0, 1)); n += k; S += np.where(k, np.roll(share, (dz, dx), (0, 1)), 0); D += np.where(k, np.roll(hide, (dz, dx), (0, 1)), 0)
    m = ~known & (n > 0); share[m] = S[m] / n[m]; hide[m] = D[m] / n[m]; known = known | m
low = 360.; out = np.concatenate([share * 255, hide * 4, (ground - low) * 2]); Image.fromarray(np.clip(out, 0, 255).round().astype(np.uint8)).save(os.path.join(P, 'sky.webp'), quality=82, method=6)
print('sky.webp', os.path.getsize(os.path.join(P, 'sky.webp')), 'lowest ground', round(float(ground.min()), 2), 'highest', round(float(ground.max()), 2))
