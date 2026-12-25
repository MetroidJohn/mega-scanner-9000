# Both nets and their program into js/spot.bin: python pack2.py spots corners out.bin
import sys, numpy as np
prog = open('net/spot.wasm', 'rb').read(); size = len(prog); prog += b'\0' * (-len(prog) % 4); head, floats, weights = [], [], []
def put(z, layers, last):
    for n, s in layers.items():
        w, b = z[f'{n}.w'].astype('f8'), z[f'{n}.b'].astype('f8')
        if n != last: k = z[f'{n}.g'].astype('f8') / np.sqrt(z[f'{n}.v'].astype('f8') + 1e-4); b = b - z[f'{n}.m'] * k; w = w * k       # the evening out during training becomes part of the weights
        a = np.maximum(np.abs(w).max((0, 1, 2)), 1e-9) / 127; head.extend([w.shape[0], w.shape[2], w.shape[3], s]); floats.extend([b.astype('<f4'), a.astype('<f4')]); weights.append(np.round(w / a).astype('i1').ravel())
put(np.load(f'nets-{sys.argv[1]}.npz'), dict(L1=2, L2=2, L3=2, A1=1, D1=2, D2=1, D3=1, E1=2, E2=1, P1=1, U1=1, P2=1, U2=1, U3=1, H=1), 'H')
put(np.load(f'corner-{sys.argv[2]}.npz'), dict(C1=2, C2=2, C3=2, C4=2, D1=1, D2=1), 'D2')
out = np.array([size], '<u4').tobytes() + prog + np.array(head, '<u4').tobytes() + np.concatenate(floats).tobytes() + np.concatenate(weights).tobytes(); open(sys.argv[3], 'wb').write(out); print(sys.argv[3], len(out), 'bytes')
