# Trains the finder of cards: python train.py name steps [init]. Pictures of gen.mjs in scenes/ (training) and dev/ (never trained on).
import os, sys, json, glob, time, functools
os.environ.setdefault('XLA_FLAGS', '--xla_cpu_multi_thread_eigen=true intra_op_parallelism_threads=2')
import numpy as np, jax, jax.numpy as jnp
name, steps = sys.argv[1], int(sys.argv[2]); init = sys.argv[3] if len(sys.argv) > 3 else None
W, H, S, B, PER = 320, 240, 8, int(os.environ.get('B', 8)), 48
LR = float(os.environ.get('LR', 3e-3)); LIMIT = float(os.environ.get('SECS', 1e9)); t0 = time.time()
LUT = np.log(np.arange(256) + 14.).astype('f4')
def chunks(d): return sorted((f[:-5] for f in glob.glob(d + '/*.json')), key=lambda f: int(f.split('/')[-1]))
def load(d):
    X, Y = [], []
    for c in chunks(d):
        x = np.memmap(c + '.raw', 'u1', 'r').reshape(PER, H, W, 3); X.append(x); Y += [np.array(l, 'f4').reshape(-1, 10) for l in json.load(open(c + '.json'))]
    return X, Y
X, Y = load('scenes'); X2, Y2 = load('scenes2'); Xv, Yv = load('dev'); print(len(Y), '+', len(Y2), 'scenes,', len(Yv), 'for checking', flush=True)
def picture(x):                                   # uint8 -> lightness and two colour differences in logs, without the brightness of the whole
    l = LUT[x]; L = .3 * l[..., 0] + .59 * l[..., 1] + .11 * l[..., 2]; return np.stack([L, l[..., 0] - l[..., 1], l[..., 2] - l[..., 1]], -1)
def finish(p): p = p.copy(); p[..., 0] = (p[..., 0] - p[..., 0].mean((-2, -1), keepdims=True)) * 1.5; p[..., 1:] *= 2; return p
gw, gh = W // S, H // S; gx = np.arange(gw) * S + .5; gy = np.arange(gh) * S + .5
def targets(cards):                               # heat, weight of heat, regression (7) and its weight
    heat = np.zeros((gh, gw), 'f4'); mask = np.ones((gh, gw), 'f4'); reg = np.zeros((gh, gw, 7), 'f4'); wr = np.zeros((gh, gw), 'f4')
    for c in cards:
        q = c[:8].reshape(4, 2); area = abs(sum(q[i][0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * q[i][1] for i in range(4))) / 2; w = np.sqrt(area / 1.3968)
        d1, d2 = q[2] - q[0], q[3] - q[1]; den = d1[0] * d2[1] - d1[1] * d2[0]; t = ((q[1] - q[0])[0] * d2[1] - (q[1] - q[0])[1] * d2[0]) / (den if abs(den) > 1e-6 else 1e-6); m = q[0] + t * d1      # where the diagonals cross: the card's middle
        up = (q[0] + q[1] - q[2] - q[3]) / 2; a = np.arctan2(up[1], up[0]); r = max(.75, .13 * w / S); dx, dy = (gx - m[0]) / S, (gy - m[1]) / S; g = np.exp(-(dx[None] ** 2 + dy[:, None] ** 2) / (2 * r * r))
        seen = c[9]
        if seen < .6:
            if seen > .22: mask = np.where(g > .3, 0, mask)
            continue
        new = g > heat; heat = np.where(new, g, heat)
        i, j = int(round((m[0] - .5) / S)), int(round((m[1] - .5) / S))
        if 0 <= i < gw and 0 <= j < gh: heat[j, i] = 1; mask[j, i] = 1
        on = new & (g > .45)
        if 0 <= i < gw and 0 <= j < gh: on[j, i] = True
        jj, ii = np.nonzero(on); wr[jj, ii] = g[jj, ii]
        reg[jj, ii] = np.stack([-dx[ii], -dy[jj], np.full(len(ii), np.log(w / 60)), np.full(len(ii), np.cos(2 * a)), np.full(len(ii), np.sin(2 * a)), np.full(len(ii), np.cos(a)), np.full(len(ii), np.sin(a))], -1)
    return heat, mask, reg, wr
def mirror(c): c = c.copy(); c[:, [0, 2, 4, 6]] = W - c[:, [2, 0, 6, 4]]; c[:, [1, 3, 5, 7]] = c[:, [3, 1, 7, 5]]; return c
def halfturn(c): c = c.copy(); c[:, [0, 2, 4, 6]] = W - c[:, [0, 2, 4, 6]]; c[:, [1, 3, 5, 7]] = H - c[:, [1, 3, 5, 7]]; return c
rng = np.random.default_rng(int(time.time()))
def batch():
    xs, ts = [], []
    for k in rng.random(B):
        A, C_ = (X2, Y2) if len(Y2) and rng.random() < .6 else (X, Y); k = int(k * len(C_)); p = picture(A[k // PER][k % PER]); c = C_[k]
        if rng.random() < .5: p, c = p[:, ::-1], mirror(c)
        if rng.random() < .5: p, c = p[::-1, ::-1], halfturn(c)
        p = p * np.array([rng.uniform(.75, 1.3), rng.uniform(.6, 1.3), rng.uniform(.6, 1.3)], 'f4') + np.array([0, rng.normal() * .1, rng.normal() * .13], 'f4')
        if rng.random() < .4: p = p + rng.standard_normal(p.shape, 'f4') * rng.uniform(.01, .08)
        xs.append(p); ts.append(targets(c))
    return finish(np.stack(xs)).astype('f4'), [np.stack(t) for t in zip(*ts)]

# ---------- the net ----------
C = dict(L1=(3, 3, 16, 2), L2=(3, 16, 24, 2), L3=(3, 24, 32, 2), A1=(3, 32, 32, 1), D1=(3, 32, 48, 2), D2=(3, 48, 48, 1), D3=(3, 48, 48, 1), E1=(3, 48, 64, 2), E2=(3, 64, 64, 1), P1=(1, 64, 48, 1), U1=(3, 48, 48, 1), P2=(1, 48, 32, 1), U2=(3, 32, 32, 1), U3=(3, 32, 32, 1), H=(1, 32, 8, 1))
def fresh(key):
    P = {}
    for n, (k, a, b, s) in C.items():
        key, q = jax.random.split(key); P[n] = dict(w=jax.random.normal(q, (k, k, a, b)) * np.sqrt(2 / (k * k * a)) * (.1 if n == 'H' else 1), b=jnp.zeros(b), g=jnp.ones(b))
    P['H']['b'] = jnp.array([-3.] + [0] * 7); return P
def fwd(P, M, x, train):
    N = {}
    def layer(n, x, act=True):
        k, a, b, s = C[n]; y = jax.lax.conv_general_dilated(x, P[n]['w'], (s, s), [(k // 2, k // 2)] * 2, dimension_numbers=('NHWC', 'HWIO', 'NHWC'))
        if n == 'H': return y + P[n]['b']
        if train: m = y.mean((0, 1, 2)); v = y.var((0, 1, 2)); N[n] = (m, v)
        else: m, v = M[n]
        y = (y - m) / jnp.sqrt(v + 1e-4) * P[n]['g'] + P[n]['b']; return jax.nn.relu(y) if act else y
    up = lambda x, like: jnp.repeat(jnp.repeat(x, 2, 1), 2, 2)[:, :like.shape[1], :like.shape[2]]
    c = layer('L3', layer('L2', layer('L1', x))); a = c + layer('A1', c); d = layer('D1', a); d = d + layer('D2', d); d = d + layer('D3', d); e = layer('E1', d); e = e + layer('E2', e)
    d = d + up(layer('P1', e), d); d = d + layer('U1', d); a = a + up(layer('P2', d), a); a = a + layer('U2', a); a = a + layer('U3', a); return layer('H', a), N
def loss(P, x, t):
    o, N = fwd(P, None, x, True); heat, mask, reg, wr = t; z = o[..., 0]; p = jnp.clip(jax.nn.sigmoid(z), 1e-5, 1 - 1e-5); pos = heat >= .999
    n = jnp.maximum(1, pos.sum()); lh = -(jnp.where(pos, (1 - p) ** 2 * jnp.log(p), (1 - heat) ** 4 * p ** 2 * jnp.log(1 - p)) * mask).sum() / n
    e = o[..., 1:] - reg; h = jnp.where(jnp.abs(e) < .15, e * e / .3, jnp.abs(e) - .075) * jnp.array([1., 1., 2., 1., 1., .6, .6]); lr = (h.sum(-1) * wr).sum() / jnp.maximum(1, wr.sum())
    return lh + lr, (N, lh, lr)
@jax.jit
def step(P, V, M, x, t, lr, i):
    (l, (N, lh, le)), G = jax.value_and_grad(loss, has_aux=True)(P, x, t); gn = jnp.sqrt(sum(jnp.sum(g * g) for g in jax.tree.leaves(G))); G = jax.tree.map(lambda g: g * jnp.minimum(1, 5 / (gn + 1e-6)), G)
    m = jax.tree.map(lambda a, g: a * .9 + g * .1, V[0], G); v = jax.tree.map(lambda a, g: a * .99 + g * g * .01, V[1], G)
    P = jax.tree.map(lambda p, a, b: p - lr * ((a / (1 - .9 ** i)) / (jnp.sqrt(b / (1 - .99 ** i)) + 1e-8) + (1e-4 * p if p.ndim > 1 else 0)), P, m, v)
    M = {k: tuple(a * .98 + b * .02 for a, b in zip(M[k], N[k])) for k in N} if M else N; return P, (m, v), M, lh, le
infer = jax.jit(lambda P, M, x: fwd(P, M, x, False)[0])

# ---------- how good ----------
def find(o, least=.3):                             # peaks of one picture: x, y, w, angle of up, p
    p = 1 / (1 + np.exp(-o[..., 0])); q = np.pad(p, 1); top = np.max([q[1 + a:gh + 1 + a, 1 + b:gw + 1 + b] for a in (-1, 0, 1) for b in (-1, 0, 1)], 0); out = []
    for j, i in zip(*np.nonzero((p >= top) & (p > least))):
        r = o[j, i]; a = np.arctan2(r[5], r[4]) / 2; a += np.pi * (np.cos(a) * r[6] + np.sin(a) * r[7] < 0); out.append((gx[i] + r[1] * S, gy[j] + r[2] * S, 60 * np.exp(r[3]), a, p[j, i]))
    out.sort(key=lambda t: -t[4]); keep = []
    for t in out:
        if all(np.hypot(t[0] - k[0], t[1] - k[1]) > .35 * min(t[2], k[2]) for k in keep): keep.append(t)
    return keep
def check(P, M, X, Y, n=None):
    res = dict(cards=0, found=0, close=0, up=0, false=0, turn=[], off=[], size=[]); hard = [0, 0]
    for c0 in range(0, len(Y), PER):
        o = np.concatenate([np.asarray(infer(P, M, finish(picture(np.asarray(X[c0 // PER][k:k + 16]))).astype('f4'))) for k in range(0, PER, 16)])
        for k in range(PER):
            got = find(o[k]); used = set()
            for c in Y[c0 + k]:
                q = c[:8].reshape(4, 2); w = np.sqrt(abs(sum(q[i][0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * q[i][1] for i in range(4))) / 2 / 1.3968); m = q.mean(0); up = (q[0] + q[1] - q[2] - q[3]); a = np.arctan2(up[1], up[0])
                near = [(np.hypot(g[0] - m[0], g[1] - m[1]) / w, i) for i, g in enumerate(got) if i not in used]; near.sort(); hit = near and near[0][0] < .3 and abs(np.log(got[near[0][1]][2] / w)) < .35
                if hit: used.add(near[0][1])
                if c[9] < .85: hard[0] += c[9] >= .6; hard[1] += bool(hit and c[9] >= .6); continue
                res['cards'] += 1
                if not hit: continue
                g = got[near[0][1]]; d = np.angle(np.exp(1j * (g[3] - a))); t = abs(np.angle(np.exp(2j * d))) / 2; res['found'] += 1; res['close'] += near[0][0] < .12 and t < .2 and abs(np.log(g[2] / w)) < .12; res['up'] += abs(d) < np.pi / 2; res['turn'].append(t * 57.3); res['off'].append(near[0][0] * 63); res['size'].append(abs(np.log(g[2] / w)) * 100)
            res['false'] += sum(1 for i, g in enumerate(got) if i not in used and all(np.hypot(g[0] - c[:8:2].mean(), g[1] - c[1:8:2].mean()) > .5 * g[2] for c in Y[c0 + k]) and g[4] > .5)
    f = max(1, res['found']); med = lambda v: ' '.join(f'{np.quantile(v, q):.1f}' for q in (.5, .9)) if v else '-'
    return f"{res['cards']} cards in full view: found {res['found'] / max(1, res['cards']):.1%}, close {res['close'] / max(1, res['cards']):.1%}, right way up {res['up'] / f:.1%}; off mm {med(res['off'])}, turn {med(res['turn'])}, size% {med(res['size'])}; partly hidden {hard[1]}/{hard[0]}; nothing there {res['false']} in {len(Y)} pictures"
def save(P, M, i, V=None):
    np.savez(f'nets-{name}.npz', step=i, **{f'{n}.{k}': np.asarray(v) for n in P for k, v in P[n].items()}, **{f'{n}.m': np.asarray(M[n][0]) for n in M}, **{f'{n}.v': np.asarray(M[n][1]) for n in M})
def restore(f):
    z = np.load(f); return {n: {k: jnp.array(z[f'{n}.{k}']) for k in 'wbg'} for n in C}, {n: (jnp.array(z[f'{n}.m']), jnp.array(z[f'{n}.v'])) for n in C if f'{n}.m' in z}
if __name__ == '__main__':
    import threading, queue
    P = fresh(jax.random.PRNGKey(0)); M = None
    if init: P, M = restore(f'nets-{init}.npz')
    print(sum(p.size for p in jax.tree.leaves(P)), 'weights', flush=True); zero = jax.tree.map(jnp.zeros_like, P); V = (zero, zero); Q = queue.Queue(6)
    def feed():
        global X, Y, X2, Y2
        n = 0
        while True:
            Q.put(batch()); n += 1
            if n % 300 == 0: X2, Y2 = load('scenes2')      # more may have been drawn meanwhile
    threading.Thread(target=feed, daemon=True).start(); run = []; i = 0
    while i < steps and time.time() - t0 < LIMIT:
        i += 1; f = i / steps; lr = LR * min(1, i / 150) * (.5 + .5 * np.cos(np.pi * f)) + 1e-5; x, t = Q.get(); P, V, M, lh, le = step(P, V, M, x, t, lr, i); run.append((float(lh), float(le)))
        if i % 250 == 0 or i == steps:
            print(f'{i}: heat {np.mean([r[0] for r in run]):.3f} rest {np.mean([r[1] for r in run]):.3f} ({time.time() - t0:.0f} s)', flush=True); run = []; save(P, M, i)
        if i % 1000 == 0 or i == steps: print('   ', check(P, M, Xv, Yv), flush=True)
