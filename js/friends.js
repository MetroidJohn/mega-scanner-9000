// The page that a link for friends opens: cards/#... The link says which cards there are (link.js); their names, pictures and today's prices come from Scryfall.
// Nothing is kept anywhere. Where the app is installed, these scripts come from the phone and may be of an older version, so what this page needs from other
// files has to be in files that are new with it: nothing may be asked of pace.js that it did not have from the start.
import { unpack } from './link.js';
import { anyCards, listCards, fetchRate, asCard, toPrices, cheapest } from './ask.js';
import { front, lackOf } from './lack.js';
import { setPart, lacking, safe, many, sum, worth, unpriced, CSS } from './look.js';

const $ = id => document.getElementById(id), say = t => { $('how').textContent = t; };
const day = (t, timeZone) => new Date(t).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric', timeZone });
let rate = 0, money = null; const drawn = []; // the sets that are on the page: { code, cards }
const cad = usd => usd == null || !rate ? null : Math.round(usd * rate * 100) / 100; // whole cents, as in the app

async function open() {
  const link = unpack(location.hash.slice(1)), sets = link.sets.map(s => ({ ...s, cards: s.cards.filter(c => c.n + c.f) })).filter(s => s.cards.length), all = sets.flatMap(s => s.cards), total = many(sum(all, c => c.n + c.f), 'card'), from = `from ${many(sets.length, 'set')}, ${day(link.at, 'UTC')}`;
  $('total').textContent = total; $('what').textContent = from;
  if (link.prices) money = v => v.toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });
  // The rate of today, or that of the day the link was made
  const today = link.prices && Promise.race([fetchRate().then(r => r.cad), new Promise((ok, no) => setTimeout(no, 5000))]).catch(() => link.rate), known = new Map(), bar = $('bar');
  let before = 0;
  say(`Getting the pictures${money ? ' and prices' : ''}\u2026`); bar.hidden = false; bar.max = all.length;
  await anyCards(sets.flatMap(s => s.cards.map(c => ({ set: s.code, collector_number: c.num }))), async (found, done) => {
    if (money) rate = await today;
    const usd = toPrices(found); for (const c of found) known.set(`${c.set} ${c.collector_number}`, { ...asCard(c), sn: c.set_name, usd: usd[c.id] });
    // Each set comes onto the page as soon as all of its cards are there
    for (let s; (s = sets[drawn.length]) && before + s.cards.length <= done; before += s.cards.length) {
      const here = s.cards.map(c => [c, known.get(`${s.code} ${c.num}`)]), name = here.find(([, k]) => k)?.[1].sn || s.code.toUpperCase();
      const cards = here.map(([c, k]) => ({ num: c.num, name: k ? front(k) : 'A card that Scryfall does not know', official: k?.img, kinds: [[c.n, false], [c.f, true]].filter(([n]) => n).map(([count, foil]) => ({ count, foil, each: cad(k?.usd[foil ? 1 : 0]) })) }));
      const lack = s.lack ? `<details class="lack" data-set="${drawn.length}"><summary><h3>Missing cards</h3><span class="n">Tap to see them</span></summary>\n<p>One moment\u2026</p></details>\n` : '';
      $('sets').insertAdjacentHTML('beforeend', setPart({ name, cards }, drawn.length, money, lack, () => '')); drawn.push({ code: s.code, cards });
    }
    bar.value = done;
  });
  bar.hidden = true; say('Tap a set to see its cards. Tap a card to see its picture.');
  const cards = drawn.flatMap(s => s.cards), left = unpriced(cards);
  if (!money || left === sum(cards, c => sum(c.kinds, k => k.count))) return;
  $('total').innerHTML = `${safe(money(sum(cards, worth)))} <small>CAD</small>`; $('what').textContent = `${total} ${from}`;
  $('note').textContent = `Worth is TCGplayer\u2019s market price on ${day(Date.now())}, in Canadian dollars at $1 US = $${rate.toFixed(4)}. It is a guide, not an offer to buy.${left ? ` ${many(left, 'card')} without a price ${left === 1 ? 'is' : 'are'} not counted in it.` : ''}`;
}

// What is missing from a set is only looked up when someone wants to see it.
async function fill(d) {
  const { code, cards } = drawn[d.dataset.set], text = d.querySelector('p');
  if (d.dataset.busy) return;
  d.dataset.busy = 1; text.textContent = 'One moment\u2026';
  try {
    const list = await listCards(code), lack = lackOf(list.cards, cards, c => cad(cheapest(list.usd[c.id]))), t = document.createElement('template');
    delete d.dataset.set;
    if (lack.length) { t.innerHTML = lacking(lack, money); d.replaceChildren(...t.content.firstElementChild.childNodes); } else { d.querySelector('.n').textContent = 'None'; text.textContent = 'This set is complete.'; }
  } catch { text.textContent = 'The list could not be loaded. Close this and open it again.'; } finally { delete d.dataset.busy; }
}

document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
addEventListener('toggle', e => {
  const d = e.target, small = d.querySelector('img');
  if (!d.open) return;
  if (d.className === 'lack' && d.dataset.set) fill(d);
  if (d.className !== 'card') return;
  if (small) { const was = small.src; small.onerror = () => { small.onerror = null; small.src = was; }; small.src = was.replace('/small/', '/normal/'); }
  d.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}, true);
// The cards are in the part of the address behind the #, so a link within the page must not change it. Another link in the same window does.
addEventListener('click', e => { const a = e.target.closest?.('a[href^="#"]'); if (a) { e.preventDefault(); $(a.hash.slice(1))?.scrollIntoView(); } });
addEventListener('hashchange', () => location.reload());
open().catch(e => {
  $('bar').hidden = true;
  if (e.code === 'damaged') { $('total').textContent = ''; $('what').textContent = ''; return say(location.hash.length > 1 ? 'A part of this link got lost on the way. Ask for it again, and make sure that it is copied as a whole.' : 'There are no cards in this link.'); }
  if (e.code === 'newer') return say('This link is from a newer version of the app. Close this page and open the link once more.');
  say(e.message); $('sets').append(Object.assign(document.createElement('button'), { textContent: 'Try again', onclick: () => location.reload() }));
});
