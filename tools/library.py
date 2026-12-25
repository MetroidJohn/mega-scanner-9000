"""Builds the library of fingerprints of every paper Magic card, for the app to know a card without being told its set.

    python3 tools/library.py OUT [PUBLISHED] [--keep FILE]      from Scryfall; PUBLISHED holds the files published last time, and FILE the
                                                                pictures seen so far, already small, so that none is fetched twice
    python3 tools/library.py OUT [PUBLISHED] --from PRINTS PICTURES LOOKS   from files on disk, to try things out

Cards that look alike share one "look": the same art in the same kind of frame. Each look is kept as a few numbers worked out
from its small official picture, so that no picture has to be downloaded by a phone, and each picture is fetched here only once.
The same art in the same kind of frame may still not look alike: the frame of a reprint can have another colour, or its whole print
is paler. So the picture of every print is compared with the look it would share, and if they are too different it gets its own.
A part, once published, never changes. New cards go into a new part, so a phone that has the others fetches only that one.

Files, all described in library.json. Their names end in the start of their checksum, so what has a name never changes:
- basis-....gz: the numbers that turn a photo into the same kind of fingerprint. They were learned once and are in basis.npz.
- part-000-....gz, ...: looks (first: the first look, 1 signed byte per number; close: the closer look, 1 byte per piece of the card;
  strong: contrast of the print; art: which looks have the same art; kin: the first look that was made of the same art in the same kind
  of frame) and prints (id, set, number, name, language, finishes, ...; again: which of them stand for an entry of an earlier part).
- known.gz: what this script needs to go on next time. Phones do not read it.
"""
import datetime, gzip, hashlib, io, json, os, sys, time, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
FORMAT = 1                       # goes up when js/search.js can no longer read older files; js/catalog.js has the same number
PER_PART = 8192                  # looks in one part, so that a phone never has to hold much at once
NONE = 0xffffffff
FINISHES, RARITIES = ['nonfoil', 'foil', 'etched'], ['common', 'uncommon', 'rare', 'mythic', 'special', 'bonus']

# ---------- fingerprints ----------
# The same sums as in search.mjs, for many pictures at once. A picture is brought down to 32 by 48 cells of its average colour.
GX, GY, PX, PY = 32, 48, 8, 12   # cells of a card, and pieces of 4 by 4 cells
OFF = 14.                        # added before taking logarithms, so that noise in the dark does not count
WINDOW, EPS = 8, .5              # a piece is judged with 2 cells around it; how faint a pattern must be to be no pattern


def small_picture(im):
    """Average colours of 32 by 48 cells of a picture [h, w, 3]."""
    h, w = im.shape[:2]
    I = np.zeros((h + 1, w + 1, 3))
    I[1:, 1:] = im[..., :3].astype('f8').cumsum(0).cumsum(1)
    x, y = np.floor(w * np.arange(GX + 1) / GX + .5).astype(int), np.floor(h * np.arange(GY + 1) / GY + .5).astype(int)
    c = I[y][:, x]
    s = c[1:, 1:] - c[:-1, 1:] - c[1:, :-1] + c[:-1, :-1]
    return np.uint8(np.floor(s / (np.diff(y)[:, None] * np.diff(x)[None])[..., None] + .5))


def halve(p):
    return (p[:, ::2, ::2].astype('f4') + p[:, 1::2, ::2] + p[:, ::2, 1::2] + p[:, 1::2, 1::2]) / 4


def surroundings(v, R):
    """For each cell of [n, h, w, ...] the average of the (2R + 1)^2 cells around it, as far as there are any."""
    n, h, w = v.shape[:3]
    I = np.zeros((n, h + 1, w + 1) + v.shape[3:], 'f4')
    I[:, 1:, 1:] = v.cumsum(1).cumsum(2)
    ya, yb, xa, xb = np.maximum(0, np.arange(h) - R), np.minimum(h, np.arange(h) + R + 1), np.maximum(0, np.arange(w) - R), np.minimum(w, np.arange(w) + R + 1)
    at = lambda y, x: I[:, y][:, :, x]
    area = ((yb - ya)[:, None] * (xb - xa)[None]).reshape((1, h, w) + (1,) * (v.ndim - 3))
    return (at(yb, xb) - at(ya, xb) - at(yb, xa) + at(ya, xa)) / area


def describe(raw):
    """[n, 24, 16, 3] colours to [n, 1152] numbers without the light. This is `describe` of js/recognize.js."""
    L = np.log(raw.astype('f4') + OFF)
    r, g, b = L[..., 0], L[..., 1], L[..., 2]
    v = np.stack([.3 * r + .59 * g + .11 * b, r - g, b - g], -1)
    d = v - .8 * surroundings(v, 3)
    d -= d.mean((1, 2), keepdims=True)
    k = np.array([1, .6, .6], 'f4') / (np.sqrt((d ** 2).mean((1, 2), keepdims=True)) + .04)
    return np.clip(d * k, -2.5, 2.5).reshape(len(raw), -1)


def luma(c):
    return .3 * c[..., 0] + .59 * c[..., 1] + .11 * c[..., 2]


def flat(l):
    """[n, 48, 32] brightness to logarithms less their surroundings."""
    v = np.log(l.astype('f4') + OFF)
    return v - surroundings(v, 6)


def windows(v):
    """[n, 48, 32] to [n, 96, 64]: every piece with the cells around it; at the edge of the card its last cells repeat."""
    p = (WINDOW - 4) // 2
    w = np.lib.stride_tricks.sliding_window_view(np.pad(v, ((0, 0), (p, p), (p, p)), mode='edge'), (WINDOW, WINDOW), axis=(1, 2))
    return w[:, ::4, ::4].reshape(len(v), PX * PY, -1)


def even(w):
    """Pieces made about equally strong, so that light and haze do not count, but faint ones kept faint."""
    return w / (np.linalg.norm(w, axis=2, keepdims=True) + EPS)


def pieces(l, B):
    """[n, 48, 32] brightness to [n, 96, K] numbers per piece, and how strong they were before the last step."""
    y = even(windows(flat(l))) @ B['pattern']
    s = np.linalg.norm(y, axis=2, keepdims=True)
    return y / (s + B['faint']), s[..., 0]


def nearest(x, c):
    """Which of the rows of c is nearest to each row of x."""
    h = (c ** 2).sum(1) / 2
    return np.concatenate([(x[i:i + 20000] @ c.T - h).argmax(1) for i in range(0, len(x), 20000)] or [np.zeros(0, int)])


def fingerprints(small, B):
    """What the library keeps of small pictures [n, 48, 32, 3]: first look, closer look, contrast."""
    first, close, strong = [], [], []
    for i in range(0, len(small), 2000):
        s = np.asarray(small[i:i + 2000])
        v = (describe(halve(s)) - B['mean']) @ B['W']
        v /= np.linalg.norm(v, axis=1, keepdims=True)
        first.append(np.clip(np.round(v * B['k']), -127, 127).astype('i1'))
        l = luma(s.astype('f4'))
        v, _ = pieces(l, B)
        close.append(nearest(v.reshape(-1, v.shape[2]), B['typical']).astype('u1').reshape(len(s), -1))
        # How strong the patterns of its pieces are, all in all
        strong.append(np.clip(np.round(np.linalg.norm(windows(flat(l)) @ B['pattern'], axis=2).mean(1) * STRONG), 1, 255).astype('u1'))
    return np.concatenate(first), np.concatenate(close), np.concatenate(strong)


STRONG = 8.


# ---------- files ----------
def pack(**what):
    """A gzipped file: the length of a table of contents, the table (JSON), then plain arrays. The table also holds what is not an array."""
    table, body, at = {'arrays': {}}, [], 0
    for k, v in what.items():
        if not isinstance(v, np.ndarray):
            table[k] = v
            continue
        scale = 1
        if v.dtype.kind == 'f':  # 16 bits are plenty
            scale = float(abs(v).max() / 32767) or 1.
            v = np.round(v / scale).astype('i2')
        b = v.astype(v.dtype.newbyteorder('<')).tobytes()
        b += bytes(-len(b) % 8)
        table['arrays'][k] = [v.dtype.str[1:], at, v.size, scale]
        body.append(b)
        at += len(b)
    head = json.dumps(table, ensure_ascii=False, separators=(',', ':')).encode()
    head += b' ' * (-(len(head) + 4) % 8)
    return gzip.compress(np.uint32(len(head)).tobytes() + head + b''.join(body), 9, mtime=0)


def unpack(data):
    data = gzip.decompress(data)
    n = int(np.frombuffer(data, '<u4', 1)[0])
    t = json.loads(data[4:4 + n])
    for k, (kind, at, size, scale) in t.pop('arrays').items():
        v = np.frombuffer(data, '<' + kind, size, 4 + n + at)
        t[k] = v if scale == 1 else v * np.float32(scale)
    return t


# ---------- Scryfall ----------
def get(url, tries=5):
    for n in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'mega-scanner-9000/1.0', 'Accept': 'application/json;q=0.9,*/*;q=0.8', 'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=120) as r:
                b = r.read()
                return gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
        except OSError as e:
            error = e
            time.sleep(3 * (n + 1))
    raise error


# Not cards that sit in a binder page of a set, or larger than a pocket. Searching Scryfall for paper cards leaves them out too.
EXTRA = {'token', 'double_faced_token', 'emblem', 'art_series', 'planar', 'scheme', 'vanguard'}


def from_scryfall():
    """Every paper card, from the file that Scryfall makes once a day for this purpose. Two questions to its server, not a hundred thousand."""
    lists = json.loads(get('https://api.scryfall.com/bulk-data'))['data']
    out = []
    # One card per line
    for c in map(json.loads, get(next(l for l in lists if l['type'] == 'default_cards')['jsonl_download_uri']).splitlines()):
        if 'paper' not in c['games'] or c['oversized'] or c['layout'] in EXTRA or c['set_type'] in ('token', 'memorabilia') or c.get('image_status') in ('missing', 'placeholder'):
            continue
        faces = [f for f in ([c] if 'image_uris' in c else c.get('card_faces', [])) if 'image_uris' in f]
        out.append({'id': c['id'], 'set': c['set'], 'sn': c['set_name'], 'st': c['set_type'], 'num': c['collector_number'], 'name': c['name'], 'rel': c['released_at'], 'lang': c['lang'],
                    'rar': c['rarity'], 'fin': c['finishes'], 'isp': c['promo'], 'frame': c['frame'], 'border': c['border_color'], 'full': c['full_art'], 'fx': c.get('frame_effects', []),
                    'faces': [{'ill': f.get('illustration_id') or c.get('illustration_id'), 'img': f['image_uris']['small']} for f in faces]})
    # Newest first, always in the same order
    return sorted(out, key=lambda c: (c['rel'], c['set'], c['num'], c['id']), reverse=True)


class Kept:
    """Small pictures by their address, in one file. An address changes with its picture."""
    def __init__(self, file):
        self.file, self.have = file, {}
        if os.path.exists(file):
            with np.load(file) as f:
                self.have = dict(zip(f['at'].tolist(), f['small']))
            print(len(self.have), 'pictures from last time', flush=True)

    def __call__(self, url):
        at = digest(url)
        if at not in self.have:
            small = picture(url)
            if small is None:
                return None
            self.have[at] = small
        return self.have[at]

    def save(self):
        os.makedirs(os.path.dirname(self.file) or '.', exist_ok=True)
        np.savez_compressed(self.file, at=np.array(list(self.have), 'u8'), small=np.array(list(self.have.values()), 'u1').reshape(-1, GY, GX, 3))


def picture(url):
    try:
        return small_picture(np.asarray(Image.open(io.BytesIO(get(url))).convert('RGB')))
    except (OSError, ValueError) as e:
        print('No picture', url, e)


# ---------- looks ----------
FX = {'showcase', 'extendedart', 'inverted', 'etched', 'fullart', 'nyxtouched', 'miracle', 'colorshifted', 'shatteredglass'}
# Ordinary sets, as in search.mjs. The List and Mystery Booster call themselves masters sets, but copy cards of other sets.
PLAIN, LISTS = {'expansion', 'core', 'masters', 'draft_innovation', 'commander', 'starter'}, {'plst', 'mb1', 'mb2', 'fmb1', 'cmb1', 'cmb2', 'ulst'}


def look_key(c, f):
    return '|'.join([str(f['ill'] or c['id']), c['frame'], c['border'], '1' if c['full'] else '0', ','.join(sorted(FX & set(c['fx'])))])


def digest(s):
    return int.from_bytes(hashlib.sha256(s.encode()).digest()[:8], 'little')


def face_name(name, k):
    return (name.split(' // ') + [name] * 2)[k] if ' // ' in name else name


def main(out, published, prints, pictures):
    B = dict(np.load(os.path.join(HERE, 'basis.npz')))
    basis = pack(**{k: v.astype('f4') if v.dtype.kind == 'f' else v for k, v in B.items()})
    version = hashlib.sha256(basis).hexdigest()[:12]
    old = json.load(open(f'{published}/library.json')) if published and os.path.exists(f'{published}/library.json') else {}
    if (old.get('version'), old.get('format')) != (version, FORMAT):
        old = {'parts': [], 'sets': {}}  # other numbers: every fingerprint has to be made anew
    os.makedirs(out, exist_ok=True)

    def save(name, data):
        with open(f'{out}/{name}', 'wb') as f:
            f.write(data)
        return {'file': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}

    def fresh(name, data):
        return save(f'{name}-{hashlib.sha256(data).hexdigest()[:8]}.gz', data)

    # What is there already. ids: the number of each print's entry, and its looks; `late` waits for its picture since last time.
    keys, arts, ids, close, names, kin, late, at = {}, {}, {}, [], [], None, set(), 0
    parts = old['parts']
    if parts:
        known = unpack(open(f'{published}/known.gz', 'rb').read())
        keys = {int(k): j for j, k in enumerate(known['looks'])}
        arts = {int(k): int(a) for k, a in zip(known['arts'], known['art'])}
        if 'kin' in known:
            kin, late = known['kin'].tolist(), {bytes(b).hex() for b in known['late'].reshape(-1, 16)}
    for p in parts:
        data = open(f"{published}/{p['file']}", 'rb').read()
        save(p['file'], data)
        d = unpack(data)
        close.append(d['close'].reshape(-1, PX * PY))
        first = sum(len(c) for c in close[:-1])
        names += [''] * (first + len(close[-1]) - len(names))
        for i, (n, j) in enumerate(zip(d['name'], d['look'])):
            if j != NONE and not names[j]:
                names[j] = face_name(d['names'][n], 0)
        mine = [bytes(b).hex() for b in d['id'].reshape(-1, 16)]
        ids.update((h, (at + i, [int(d['look'][i])])) for i, h in enumerate(mine))
        for i, j in d['back'].reshape(-1, 2):
            names[j] = names[j] or face_name(d['names'][d['name'][i]], 1)
            ids[mine[i]][1].append(int(j))
        at += len(mine)
    had = len(keys)
    all_again, kin = kin is None, kin or list(range(had))  # what was published before pictures were compared is looked at once more
    family = {}
    for j, m in enumerate(kin):
        family.setdefault(m, []).append(j)

    # Which prints would share a look: those that are new or late, and, once, all of them
    plain = lambda c: c['id'].replace('-', '')
    todo = [c for c in prints if c['faces'] and (plain(c) not in ids or all_again or plain(c) in late)]
    groups = {}
    for c in todo:
        for k, f in enumerate(c['faces']):
            groups.setdefault(digest(look_key(c, f)), []).append((c, k))
    best = lambda ck: (ck[0]['lang'] == 'en', ck[0]['st'] in PLAIN and ck[0]['set'] not in LISTS, not ck[0]['isp'], ck[0]['rel'])
    for h, l in list(groups.items()):
        l.sort(key=best, reverse=True)
        if h in keys and len(l) == 1 and plain(l[0][0]) in ids and plain(l[0][0]) not in late:
            del groups[h]  # the only one of its kind, and its look is there
    urls = list(dict.fromkeys(c['faces'][k]['img'] for l in groups.values() for c, k in l))
    with ThreadPoolExecutor(16) as ex:
        small = {u: s for u, s in zip(urls, ex.map(pictures, urls)) if s is not None}
    row = {u: i for i, u in enumerate(small)}
    print(len(prints), 'prints,', sum(plain(c) not in ids for c in todo), 'of them new;', len(urls), 'pictures to compare,', len(urls) - len(small), 'of them missing', flush=True)
    F1, F2, F3 = fingerprints(np.stack(list(small.values())), B) if small else (np.zeros((0, B['W'].shape[1]), 'i1'), np.zeros((0, PX * PY), 'u1'), np.zeros(0, 'u1'))
    close, unit = np.concatenate(close + [np.zeros((0, PX * PY), 'u1')]), B['typical'] / np.maximum(1e-6, np.linalg.norm(B['typical'], axis=1, keepdims=True))

    # The best print of a kind makes its first look, and any that is like none so far makes one of its own. Then each takes the one it is most like.
    chosen, shows, late = [], {}, set()
    code = lambda j: close[j] if j < had else F2[row[chosen[j - had][1]['faces'][chosen[j - had][2]]['img']]]
    like = lambda i, looks: (unit[np.stack([code(j) for j in looks])] * unit[F2[i]][None]).sum(2).mean(1)  # how alike picture i is to each of these

    def add(h, c, k, m=None):
        j = keys[h] = len(keys)
        chosen.append((h, c, k))
        names.append(face_name(c['name'], k))
        kin.append(j if m is None else m)
        family.setdefault(kin[j], []).append(j)
        return j
    for h, l in groups.items():
        if h not in keys:
            first = next((ck for ck in l if ck[0]['faces'][ck[1]]['img'] in row), None)
            if first is None:
                continue  # without a picture; they wait for next time
            add(h, *first)
        m = keys[h]
        for c, k in l:
            i = row.get(c['faces'][k]['img'])
            if i is None:
                late.add(plain(c))
                shows[plain(c), k] = ids[plain(c)][1][k] if plain(c) in ids else m
            elif like(i, family[m]).max() < UNLIKE:
                add(digest(f'{look_key(c, c["faces"][k])}|{c["id"]}'), c, k, m)
        for c, k in l:  # now that all looks of this kind are there
            i = row.get(c['faces'][k]['img'])
            if i is not None:
                shows[plain(c), k] = family[m][int(like(i, family[m]).argmax())]
    new = [row[c['faces'][k]['img']] for _, c, k in chosen]
    F1, F2, F3 = F1[new], F2[new], F3[new]
    close = np.concatenate([close, F2])
    print(len(chosen), 'new looks,', sum(kin[j] != j for j in range(had, len(keys))), 'of them because a print is unlike the others of its kind', flush=True)

    # Looks with the same art get the same number. Now and then Scryfall gives one picture two ids: pictures of cards with the same name
    # that are all but equal count as the same art too.
    art = np.zeros(len(keys), 'u4')
    if had:
        art[:had] = known['lookart']
    by_name = {}
    for j, n in enumerate(names):
        by_name.setdefault(n, []).append(j)
    count = int(max(arts.values(), default=-1)) + 1
    for j in range(had, len(keys)):
        h, c, k = chosen[j - had]
        ill = digest(str(c['faces'][k]['ill'] or c['id']))
        if ill not in arts:
            twins = [t for t in by_name[names[j]] if t < j]
            if twins:
                like = (unit[close[twins]] * unit[close[j]][None]).sum(2).mean(1)
                if like.max() > ALIKE:
                    arts[ill] = int(art[twins[int(like.argmax())]])
        if ill not in arts:
            arts[ill] = count
            count += 1
        art[j] = arts[ill]

    # Prints go into the first part that has all their looks: the new ones, and those that have another look than before
    sets = dict(old['sets'])
    rows = []
    for c in todo:
        was = ids.get(plain(c), (NONE, [None] * len(c['faces'])))
        looks = [shows.get((plain(c), k), was[1][k] if k < len(was[1]) else None) for k in range(len(c['faces']))]
        if None not in looks and looks != was[1]:
            rows.append((max(looks), looks, c))
            sets[c['set']] = [c['sn'], c['st'], min(c['rel'], sets.get(c['set'], [0, 0, '9'])[2])]
    print(len(rows), 'entries,', sum(plain(c) in ids for _, _, c in rows), 'of them for prints that have another look than before', flush=True)
    cuts = list(range(had, len(keys), PER_PART)) + [len(keys)] if len(keys) > had else [had, had]
    parts = list(parts)
    for a, b in zip(cuts, cuts[1:]):
        last = b == len(keys)
        mine = [r for r in rows if (r[0] >= a or a == had) and (r[0] < b or last)]
        if a == b and not mine:
            break
        codes, texts, langs = (list(dict.fromkeys(f(c) for _, _, c in mine)) for f in (lambda c: c['set'], lambda c: c['name'], lambda c: c['lang']))
        at = [{v: i for i, v in enumerate(t)} for t in (codes, texts, langs)]
        day = lambda s: (datetime.date.fromisoformat(s) - datetime.date(1993, 1, 1)).days
        kind = lambda c: sum(1 << i for i, f in enumerate(FINISHES) if f in c['fin']) | RARITIES.index(c['rar']) << 3 | c['isp'] << 6
        u = lambda t, f: np.array([f(l, c) for _, l, c in mine], t)
        data = pack(looks=b - a, prints=len(mine), start=a, sets=codes, names=texts, langs=langs, nums='\n'.join(c['num'] for _, _, c in mine),
                    first=F1[a - had:b - had].T.ravel(), close=F2[a - had:b - had].ravel(), strong=F3[a - had:b - had], art=art[a:b], kin=np.array(kin[a:b], 'u4'),
                    again=np.array([v for i, (_, _, c) in enumerate(mine) if plain(c) in ids for v in (i, ids[plain(c)][0])], 'u4'),
                    id=np.frombuffer(bytes.fromhex(''.join(c['id'].replace('-', '') for _, _, c in mine)), 'u1'), set=u('u2', lambda l, c: at[0][c['set']]),
                    name=u('u4', lambda l, c: at[1][c['name']]), lang=u('u1', lambda l, c: at[2][c['lang']]), kind=u('u1', lambda l, c: kind(c)), day=u('u2', lambda l, c: day(c['rel'])),
                    look=u('u4', lambda l, c: l[0]), back=np.array([v for i, (_, l, _) in enumerate(mine) if len(l) > 1 for v in (i, l[1])], 'u4'))
        parts.append({**fresh(f'part-{len(parts):03d}', data), 'looks': b - a, 'prints': len(mine)})
    save('known.gz', pack(looks=np.array(list(keys), 'u8'), lookart=art, arts=np.array(list(arts), 'u8'), art=np.array(list(arts.values()), 'u4'), kin=np.array(kin, 'u4'),
                          late=np.frombuffer(bytes.fromhex(''.join(sorted(late))), 'u1')))
    index = {'format': FORMAT, 'version': version, 'date': datetime.date.today().isoformat(), 'looks': sum(p['looks'] for p in parts), 'prints': sum(p['prints'] for p in parts),
             'basis': fresh('basis', basis), 'parts': parts, 'sets': dict(sorted(sets.items(), key=lambda s: s[1][2], reverse=True))}
    with open(f'{out}/library.json', 'w') as f:
        json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
    print(index['looks'], 'looks and', index['prints'], 'prints in', len(parts), 'parts,', round(sum(p['bytes'] for p in parts) / 1e6, 1), 'MB')


# How alike two pictures are, 0 to 1. From ALIKE on it is one picture with two ids. Below UNLIKE a print needs a look of its own: from poor photos
# only half of the cards were known by a look that was less than .6 like them, nearly all from .8 on, and all by their own.
ALIKE, UNLIKE = .94, .8

if __name__ == '__main__':
    args = sys.argv[1:]
    if '--from' in args:
        i = args.index('--from')
        prints, folder, looks = args[i + 1:i + 4]
        args = args[:i]
        at = {o['img']: j for j, o in enumerate(json.load(open(looks)))}
        cards = [c for c in map(json.loads, open(prints)) if not c['size']]
        pictures = lambda url: small_picture(np.asarray(Image.open(f'{folder}/{at[url]}.jpg').convert('RGB'))) if url in at else None
    else:
        kept = None
        if '--keep' in args:
            i = args.index('--keep')
            kept = Kept(args[i + 1])
            args = args[:i]
        cards, pictures = from_scryfall(), kept or picture
    main(args[0], args[1] if len(args) > 1 else None, cards, pictures)
    if isinstance(pictures, Kept):
        pictures.save()
