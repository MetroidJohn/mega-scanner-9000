// The collection as one web page for friends: its worth at the top, a line per set, and per card your own photo of it beside the
// official picture. Everything but those official pictures is inside the one file. Lines open and close without a script, so it also works in mail and file previews.
import { safe, many, sum, copies, priced, worth, unpriced, setPart, lacking, CSS } from './look.js';

// sets: [{ name, cards }], with the cards as look.js has them. A set can also have `missing`: [{ num, name, each, official, other }], the cards of it that you do
// not have. `other` is the number of another version of the card that you do have.
export function collectionPage({ sets, date, note, money, prices = true }) {
  const cards = sets.flatMap(s => s.cards), total = many(sum(cards, copies), 'card'), show = prices && cards.some(c => priced(c).length), left = unpriced(cards);
  const parts = [`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#14201b">
<meta property="og:title" content="My Magic collection">
<meta property="og:description" content="${safe(`${total} from ${many(sets.length, 'set')}.`)}">
<title>My Magic collection</title>
<style>${CSS}</style>
</head>
<body>
<header>
<h1>My Magic collection</h1>
<p class="total">${show ? `${safe(money(sum(cards, worth)))} <small>CAD</small>` : safe(total)}</p>
<p>${safe(`${show ? `${total} ` : ''}from ${many(sets.length, 'set')}, ${date}`)}</p>
<p class="how">Tap a set to see its cards. Tap a card to see ${cards.some(c => c.photo && c.official) ? 'my photo of it next to the official picture' : cards.some(c => c.photo) ? 'my photo of it' : 'its picture'}.</p>
</header>
<main>
`];
  sets.forEach((s, i) => parts.push(setPart(s, i, show && money, s.missing?.length ? lacking(s.missing, show && money) : '')));
  parts.push(`</main>
${show ? `<footer>${safe(note)}${left ? ` ${many(left, 'card')} without a price ${left === 1 ? 'is' : 'are'} not counted in it.` : ''}</footer>
` : ''}<script>${SCRIPT}</script>
</body>
</html>
`);
  return new Blob(parts, { type: 'text/html' });
}

// Only a nicety: brings a photo that opens below the edge of the screen into view.
const SCRIPT = "addEventListener('toggle',e=>{const d=e.target;if(d.open&&d.className==='card')d.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})},true)";
