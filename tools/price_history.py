"""Keeps the past market prices of all Magic cards, for the graph on each card.

    python3 tools/price_history.py HISTORY_DIR [MARKET_JSON]

HISTORY_DIR is a copy of the `history` branch and is updated in place. MARKET_JSON is what lowest_prices.py found today.

If HISTORY_DIR has no history yet, it is filled from the price archive of tcgcsv.com, which goes back to February 8, 2024. That archive
is meant to be downloaded once and kept, and slowly: it answers "too many requests" to 50 days in three minutes. So this takes one day every
ten seconds, the newest first, and todo.json lists the days that are still to come. If the site wants us to stop, what we have is saved,
and the next run goes on from there. No day is asked for twice, and once all are here, new days come only from the daily prices.

For every 1000 TCGplayer product ids there are two files of the same form, base/N.json and tail/N.json:
{"base": day, "days": [day, ...], "cards": {"id": [[cents, ...], [cents, ...]]}}. The two lists are regular and foil, with one number for each
of `days`, 0 for no price, and an empty list if there never was one. A day is a number of days since 1970. `base` has all up to its day
`base`, and `tail` what came after it, so that only small files change with a new day, and the large ones about once a month.
"""
import array, datetime, glob, json, os, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request

SITE = os.environ.get('TCGCSV', 'https://tcgcsv.com/')
PAUSE = float(os.environ.get('PAUSE', 10))  # seconds between two days of the archive
START = datetime.date(2024, 2, 8)
EPOCH = datetime.date(1970, 1, 1)
folder, market = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None
number = lambda date: (date - EPOCH).days
date_of = lambda day: EPOCH + datetime.timedelta(days=day)


def kept(day, today):
    """Three days a week for the last three months, one a week for a year, and one every four weeks before that."""
    age = today - day
    return day % 7 in (0, 2, 4) if age <= 91 else day % 7 == 0 if age <= 371 else day % 28 == 0


class Busy(Exception):
    """The site wants us to stop for now."""


def get(path):
    for attempt in range(4):
        try:
            req = urllib.request.Request(SITE + path, headers={'User-Agent': 'mega-scanner-9000/1.0'})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 429:
                raise Busy
            if e.code in (403, 404):
                return None
            error = e
        except OSError as e:
            error = e
        time.sleep(5 * (attempt + 1))
    raise error


def archived(day):
    """The market prices of that day, {(id, foil): cents}, or None if the archive does not have it."""
    name = date_of(day).isoformat()
    data = get(f'archive/tcgplayer/prices-{name}.ppmd.7z')
    if not data:
        return None
    prices = {}
    with tempfile.TemporaryDirectory() as tmp:
        with open(f'{tmp}/a.7z', 'wb') as f:
            f.write(data)
        subprocess.run(['7z', 'x', '-y', '-bso0', '-bsp0', f'-o{tmp}', f'{tmp}/a.7z', f'{name}/1/*'], check=True)
        for path in glob.glob(f'{tmp}/{name}/1/*/prices'):
            with open(path) as f:
                rows = json.load(f)['results']
            for r in rows:
                price, foil = r.get('marketPrice'), {'Normal': 0, 'Foil': 1}.get(r.get('subTypeName'))
                if isinstance(price, (int, float)) and price > 0 and foil is not None:
                    prices[int(r['productId']), foil] = max(1, round(price * 100))
    return prices if len(prices) > 50000 else None


class History:
    """The prices of some days: `lists` has one list per card and finish, as long as `days`."""
    def __init__(self):
        self.days, self.lists = [], {}

    def add(self, day, prices):
        n = len(self.days)
        for key, cents in prices.items():
            one = self.lists.get(key)
            if one is None:
                one = self.lists[key] = array.array('i')
            one.extend([0] * (n - len(one)))
            one.append(cents)
        self.days.append(day)

    def even(self):
        for one in self.lists.values():
            one.extend([0] * (len(self.days) - len(one)))

    def thin(self, today):
        self.even()
        keep = [i for i, d in enumerate(self.days) if kept(d, today)]
        self.days = [self.days[i] for i in keep]
        self.lists = {k: array.array('i', [v[i] for i in keep]) for k, v in self.lists.items() if any(v[i] for i in keep)}

    @staticmethod
    def read(kind):
        """The history in that folder, and the day in its `base`."""
        h, base = History(), None
        for path in glob.glob(f'{folder}/{kind}/*.json'):
            with open(path) as f:
                part = json.load(f)
            h.days, base = part['days'], part['base']
            for i, finishes in part['cards'].items():
                for foil, cents in enumerate(finishes):
                    if cents:
                        h.lists[int(i), foil] = array.array('i', cents)
        return h, base

    def write(self, kind, base, parts=()):
        """`parts` are files that have to be there, even without a price in them."""
        self.even()
        files = {n: {} for n in parts}
        for (i, foil), cents in self.lists.items():
            files.setdefault(i // 1000, {}).setdefault(i, [[], []])[foil] = cents.tolist()
        shutil.rmtree(f'{folder}/{kind}', ignore_errors=True)
        os.makedirs(f'{folder}/{kind}')
        for n, cards in files.items():
            with open(f'{folder}/{kind}/{n}.json', 'w') as f:
                json.dump({'base': base, 'days': self.days, 'cards': dict(sorted(cards.items()))}, f, separators=(',', ':'))
        return set(files)


day, today = None, {}
if market and os.path.exists(market):
    with open(market) as f:
        found = json.load(f)
    day = number(datetime.date.fromisoformat(found['day']))
    today = {(int(i), foil): cents for i, both in found['prices'].items() for foil, cents in enumerate(both) if cents}

TODO = f'{folder}/todo.json'
fresh = not os.path.isdir(f'{folder}/base')
if fresh:
    last = day or number(datetime.date.fromisoformat(get('last-updated.txt').decode().strip()[:10]))
    todo = [d for d in range(last, number(START) - 1, -1) if kept(d, last) and d != day]
else:
    with open(TODO) as f:
        todo = json.load(f)
if todo:
    print(len(todo), 'days to get from the archive')
    older, asked = History(), set(todo)  # `older` runs backwards while it grows
    try:
        while todo:
            # A day that the archive does not have is replaced by the next one, if that is not wanted anyway.
            for other in range(todo[0], todo[0] + 4):
                if other != todo[0] and other in asked:
                    break
                time.sleep(PAUSE)
                prices = archived(other)
                if prices:
                    older.add(other, prices)
                    break
            else:
                print('Nothing around', date_of(todo[0]))
            todo.pop(0)
    except (Busy, OSError) as e:
        print('Stopped,', len(todo), 'days are left for the next time:', type(e).__name__)
    if older.days:
        older.even()
        newer, base = (History(), None) if fresh else History.read('base')
        both = History()
        both.days = older.days[::-1] + newer.days
        none = lambda h: array.array('i', [0] * len(h.days))
        both.lists = {k: older.lists.get(k, none(older))[::-1] + newer.lists.get(k, none(newer)) for k in older.lists.keys() | newer.lists.keys()}
        if fresh:
            base = both.days[-1]
        parts = both.write('base', base)
        after = History() if fresh else History.read('tail')[0]
        after.write('tail', base, parts)
        print(len(older.days), 'days added, now', len(both.days), 'days and', len(both.lists), 'lists of prices in', len(parts), 'files')
    elif fresh:
        sys.exit('Nothing came from the archive, so nothing was saved.')
    with open(TODO, 'w') as f:
        json.dump(todo, f)

tail, base = History.read('tail')
if day and day > base and day % 7 in (0, 2, 4) and day not in tail.days:
    if len(today) < 100000:
        sys.exit(f'Only {len(today)} market prices, which looks wrong. The history stays as it is.')
    tail.add(day, today)
    parts = {int(os.path.basename(p)[:-5]) for p in glob.glob(f'{folder}/base/*.json')}
    if len(tail.days) >= 12:
        all_days, _ = History.read('base')
        tail.even()
        for i, d in enumerate(tail.days):
            all_days.add(d, {k: v[i] for k, v in tail.lists.items() if v[i]})
        all_days.thin(day)
        parts |= all_days.write('base', day)
        tail, base = History(), day
        print('Everything up to', date_of(day), 'is in the large files now:', len(all_days.days), 'days')
    tail.write('tail', base, parts)
    print('Added', date_of(day), 'with', len(today), 'prices')
with open(f'{folder}/README.md', 'w') as f:
    f.write('Past market prices from TCGplayer, for the graph on each card. Kept up by the workflow on the main branch. Thanks to https://tcgcsv.com\n')
