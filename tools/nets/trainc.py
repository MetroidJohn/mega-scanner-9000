# Trains the net that puts the corners of a card in place: python trainc.py name steps [init]. Examples of genc.mjs in cut/; chunks 0 and 30 are held back.
import os, sys, json, glob, time
os.environ.setdefault('XLA_FLAGS', '--xla_cpu_multi_thread_eigen=true intra_op_parallelism_threads=2')
import numpy as np, jax, jax.numpy as jnp
name, steps = sys.argv[1], int(sys.argv[2]); init = sys.argv[3] if len(sys.argv) > 3 else None
CW, CH, PW, PH, B = 124, 148, 48, 64, 128; LR = float(os.environ.get('LR', 3e-3)); t0 = time.time(); HELD = ('0', '30')
def load():
    X, Y = [], []
    for f in sorted(glob.glob('cut/*.json')):
        k = f.split('/')[-1][:-5]
        if k in HELD: continue
        X.append(np.memmap(f[:-5] + '.raw', 'u1', 'r').reshape(-1, CH, CW, 3)); Y.append(np.array(json.load(open(f)), 'f4'))
    return X, Y
def held():
    X, Y = [], []
    for k in HELD:
        if os.path.exists(f'cut/{k}.json'): X.append(np.fromfile(f'cut/{k}.raw', 'u1').reshape(-1, CH, CW, 3)); Y.append(np.array(json.load(open(f'cut/{k}.json')), 'f4'))
    return np.concatenate(X), np.concatenate(Y)
CARD = jnp.array([[0., 0.], [63., 0.], [63., 88.], [0., 88.]]); gx = -10 + (jnp.arange(PW) + .5) * 83 / PW; gy = -10 + (jnp.arange(PH) + .5) * 108 / PH; GRID = jnp.stack([jnp.tile(gx, (PH, 1)), jnp.tile(gy[:, None], (1, PW))], -1)
def fit(q):                                       # the map from card mm to four points
    x0, y0, x1, y1, x2, y2, x3, y3 = q.reshape(8); sx, sy = x0 - x1 + x2 - x3, y0 - y1 + y2 - y3; ax, ay, bx, by = x1 - x2, y1 - y2, x3 - x2, y3 - y2; d = ax * by - bx * ay; g, h = (sx * by - bx * sy) / d, (ax * sy - sx * ay) / d
    return jnp.array([[(x1 - x0 + g * x1) / 63, (x3 - x0 + h * x3) / 88, x0], [(y1 - y0 + g * y1) / 63, (y3 - y0 + h * y3) / 88, y0], [g / 63, h / 88, 1.]])
def use(M, p): v = jnp.concatenate([p, jnp.ones(p.shape[:-1] + (1,))], -1) @ M.T; return v[..., :2] / v[..., 2:]
def window(ctx, q):                               # ctx: uint8 context; q: the window's corners in true card mm
    p = use(fit(q), GRID); u = jnp.clip(p[..., 0] + 30, 0, CW - 1.001); v = jnp.clip(p[..., 1] + 29.5, 0, CH - 1.001); a, b = u.astype(int), v.astype(int); e, f = (u - a)[..., None], (v - b)[..., None]
    c = ctx.astype(jnp.float32); z = (c[b, a] * (1 - e) + c[b, a + 1] * e) * (1 - f) + (c[b + 1, a] * (1 - e) + c[b + 1, a + 1] * e) * f
    return jnp.stack([z[..., 0] / 85 + 2.6, z[..., 1] / 127.5 - 1, z[..., 2] / 127.5 - 1], -1)
def even(x): m = x.mean((0, 1)); s = x[..., 0].std(); return jnp.stack([(x[..., 0] - m[0]) / (s + .2), (x[..., 1] - m[1]) * 2.5, (x[..., 2] - m[2]) * 2.5], -1)
def goal(q): return use(jnp.linalg.inv(fit(q)), CARD) - CARD      # where the true corners are, seen from the window
def shake(key, big):
    k = jax.random.split(key, 6); s = jnp.where(big, 1., .33); sh = jax.random.normal(k[0], (2,)) * jnp.array([4.5, 5.]) * s; t = jax.random.normal(k[1]) * .11 * s; z = jnp.exp(jax.random.normal(k[2]) * .07 * s + jax.random.normal(k[3], (2,)) * .05 * s); sk = jax.random.normal(k[4]) * .06 * s
    c = (CARD - jnp.array([31.5, 44.])) * z; c = jnp.stack([c[:, 0] + sk * c[:, 1], c[:, 1]], -1); R = jnp.array([[jnp.cos(t), -jnp.sin(t)], [jnp.sin(t), jnp.cos(t)]]); return c @ R.T + jnp.array([31.5, 44.]) + sh + jax.random.normal(k[5], (4, 2)) * jnp.where(big, 1.5, .8)
def example(key, ctx, card):
    k = jax.random.split(key, 12); q = shake(k[0], jax.random.uniform(k[1]) < .55); a = jax.random.uniform(k[2]) * 6.2832; q = q + jnp.where(jax.random.uniform(k[3]) < .1, 1., 0.) * jax.random.uniform(k[4], minval=14., maxval=30.) * jnp.array([jnp.cos(a), jnp.sin(a)])
    g = goal(q); e = jnp.sqrt((g ** 2).sum(-1)).max(); over = jax.random.uniform(k[5]) < .3; q2 = jnp.where(over, jnp.roll(q, 2, 0), q); g = jnp.where(over, use(jnp.linalg.inv(fit(q2)), jnp.roll(CARD, 2, 0)) - CARD, g)
    x = window(ctx, q2); m = jax.random.uniform(k[6]) < .5; x = jnp.where(m, x[:, ::-1], x); gm = g[jnp.array([1, 0, 3, 2])] * jnp.array([-1., 1.]); g = jnp.where(m, gm, g)
    x = x * jnp.array([jax.random.uniform(k[7], minval=.75, maxval=1.3), 1., 1.]) + jax.random.normal(k[8], x.shape) * jax.random.uniform(k[9], minval=.005, maxval=.06)
    r = jax.random.uniform(k[10], (5,)); hide = (jnp.abs(jnp.arange(PW) - r[0] * PW) < 3 + 7 * r[1])[None] & (jnp.abs(jnp.arange(PH) - r[2] * PH) < 3 + 9 * r[3])[:, None] & (r[4] < .2); x = jnp.where(hide[..., None], jnp.array([3.2 + 2 * r[1], .3 * r[0] - .1, -.3 * r[2]]), x)
    near = card * (e < 16); return even(x), g / 8, jnp.clip((10 - e) / 7, 0, 1) * card, near, 1. - over
C = dict(C1=(3, 3, 16, 2), C2=(3, 16, 32, 2), C3=(3, 32, 48, 2), C4=(3, 48, 64, 2), D1=(1, 768, 96, 1), D2=(1, 96, 16, 1))
def fresh(key):
    P = {}
    for n, (k, a, b, s) in C.items(): key, q = jax.random.split(key); P[n] = dict(w=jax.random.normal(q, (k, k, a, b)) * np.sqrt(2 / (k * k * a)) * (.1 if n == 'D2' else 1), b=jnp.zeros(b), g=jnp.ones(b))
    return P
def fwd(P, M, x, train, key=None):
    N = {}
    def layer(n, x):
        k, a, b, s = C[n]; y = jax.lax.conv_general_dilated(x, P[n]['w'], (s, s), [(k // 2, k // 2)] * 2, dimension_numbers=('NHWC', 'HWIO', 'NHWC'))
        if n == 'D2': return y + P[n]['b']
        if train: m, v = y.mean((0, 1, 2)), y.var((0, 1, 2)); N[n] = (m, v)
        else: m, v = M[n]
        return jax.nn.relu((y - m) / jnp.sqrt(v + 1e-4) * P[n]['g'] + P[n]['b'])
    x = layer('C4', layer('C3', layer('C2', layer('C1', x)))); x = x.reshape(len(x), 1, 1, 768)
    if key is not None: x = x * (jax.random.uniform(key, x.shape) > .1) / .9
    return layer('D2', layer('D1', x))[:, 0, 0], N
bce = lambda z, t: jnp.maximum(z, 0) - z * t + jnp.log1p(jnp.exp(-jnp.abs(z)))
def loss(P, key, ctx, card):
    k = jax.random.split(key, len(ctx) + 1); x, g, sc, near, up = jax.vmap(example)(k[1:], ctx, card); o, N = fwd(P, None, x, True, k[0]); e = o[:, :8] - g.reshape(-1, 8); h = jnp.where(jnp.abs(e) < .1, e * e / .2, jnp.abs(e) - .05); n = jnp.maximum(1, near.sum())
    lr = (h.mean(-1) * near).sum() / n; ls = bce(o[:, 8], sc).mean(); lu = (bce(o[:, 9], up) * near).sum() / n; return 4 * lr + .5 * ls + .25 * lu, (N, lr, ls, lu)
@jax.jit
def step(P, V, M, key, ctx, card, lr, i):
    (l, (N, a, b, c)), G = jax.value_and_grad(loss, has_aux=True)(P, key, ctx, card); m = jax.tree.map(lambda a, g: a * .9 + g * .1, V[0], G); v = jax.tree.map(lambda a, g: a * .99 + g * g * .01, V[1], G)
    P = jax.tree.map(lambda p, a, b: p - lr * ((a / (1 - .9 ** i)) / (jnp.sqrt(b / (1 - .99 ** i)) + 1e-8) + (1e-4 * p if p.ndim > 1 else 0)), P, m, v); M = {k: tuple(a * .98 + b * .02 for a, b in zip(M[k], N[k])) for k in N} if M else N; return P, (m, v), M, a, b, c
@jax.jit
def go(P, M, ctx, q): x = jax.vmap(lambda c, q: even(window(c, q)))(ctx, q); o, _ = fwd(P, M, x, False); d = o[:, :8].reshape(-1, 4, 2) * 8; return jax.vmap(lambda q, d: use(fit(q), CARD + d))(q, d), o[:, 8], o[:, 9]
def check(P, M, X, Y):
    on = Y[:, 0] > 0; Xc, Yc = X[on], Y[on]; key = jax.random.PRNGKey(1); q = jax.vmap(lambda k: shake(k, True))(jax.random.split(key, len(Xc))); err = lambda q: np.sqrt(((np.asarray(q) - np.asarray(CARD)) ** 2).sum(-1)).max(-1); e0 = err(q); out = []
    for n in range(3): q, sc, up = go(P, M, Xc, q); out.append(err(q))
    steep = Yc[:, 3] > .6; small = Yc[:, 2] < 1; whole = Yc[:, 1] > .95; o = out[-1]; f = lambda e: ' '.join(f'{np.quantile(e, p):.1f}' for p in (.5, .8, .95)); _, s0, _ = go(P, M, X[~on], jnp.tile(CARD, (int((~on).sum()), 1, 1))); _, _, ud = go(P, M, Xc, jnp.tile(jnp.roll(CARD, 2, 0), (len(Xc), 1, 1)))
    return f'worst corner mm (half, 80%, 95%): start {f(e0)} | 1 look {f(out[0])} | 2 {f(out[1])} | 3 {f(o)}; steep {f(o[steep])}; small {f(o[small])}; whole {f(o[whole])}; score {np.quantile(np.asarray(sc), [.05, .2, .5]).round(1).tolist()} against {np.quantile(np.asarray(s0), [.5, .8, .95]).round(1).tolist()} for no cards; right way up {(np.asarray(up) > 0).mean():.1%} {(np.asarray(ud) < 0).mean():.1%}'
if __name__ == '__main__':
    import threading, queue
    X, Y = load(); Xv, Yv = held(); print(sum(map(len, Y)), 'places,', len(Yv), 'for checking', flush=True); P = fresh(jax.random.PRNGKey(0)); M = None; rng = np.random.default_rng(1)
    if init: z = np.load(f'corner-{init}.npz'); P = {n: {k: jnp.array(z[f'{n}.{k}']) for k in 'wbg'} for n in C}; M = {n: (jnp.array(z[f'{n}.m']), jnp.array(z[f'{n}.v'])) for n in C if f'{n}.m' in z}
    print(sum(p.size for p in jax.tree.leaves(P)), 'weights', flush=True); zero = jax.tree.map(jnp.zeros_like, P); V = (zero, zero); Q = queue.Queue(8)
    def feed():
        global X, Y
        n = 0
        while True:
            c = rng.integers(0, len(X), 16); idx = [rng.integers(0, len(X[k]), B // 16) for k in c]; Q.put((np.concatenate([X[k][np.sort(i)] for k, i in zip(c, idx)]), np.concatenate([Y[k][np.sort(i), 0] for k, i in zip(c, idx)]))); n += 1
            if n % 500 == 0: X, Y = load()
    threading.Thread(target=feed, daemon=True).start(); key = jax.random.PRNGKey(int(time.time())); run = []
    for i in range(1, steps + 1):
        key, k = jax.random.split(key); lr = LR * min(1, i / 150) * (.5 + .5 * np.cos(np.pi * i / steps)) + 1e-5; x, c = Q.get(); P, V, M, a, b, d = step(P, V, M, k, x, c, lr, i); run.append((float(a), float(b), float(d)))
        if i % 500 == 0 or i == steps:
            print(f'{i}: corners {np.mean([r[0] for r in run]):.4f} score {np.mean([r[1] for r in run]):.3f} up {np.mean([r[2] for r in run]):.3f} ({time.time() - t0:.0f} s)', flush=True); run = []
            np.savez(f'corner-{name}.npz', step=i, **{f'{n}.{k}': np.asarray(v) for n in P for k, v in P[n].items()}, **{f'{n}.m': np.asarray(M[n][0]) for n in M}, **{f'{n}.v': np.asarray(M[n][1]) for n in M})
        if i % 1500 == 0 or i == steps: print('   ', check(P, M, Xv, Yv), flush=True)
