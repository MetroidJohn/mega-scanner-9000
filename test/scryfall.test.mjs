// node --test test/scryfall.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { webPage } from '../js/scryfall.js';

// As Scryfall gives them itself (scryfall_uri), without the name at the end
test('the page of a printing on Scryfall', () => {
  const at = (code, num, lang = 'en') => webPage(code, { num, lang }).replace('https://scryfall.com/card/', '');
  assert.equal(at('tmt', '32'), 'tmt/32'); assert.equal(at('usg', '119s'), 'usg/119s'); assert.equal(at('plst', 'CLB-662'), 'plst/CLB-662');
  assert.equal(at('war', '113★', 'ja'), 'war/113%E2%98%85/ja'); assert.equal(at('sta', '111', 'ja'), 'sta/111/ja'); assert.equal(at('clb', '54', 'zhs'), 'clb/54/zhs');
  assert.equal(at('dmu', '370', 'ph'), 'dmu/370', 'Phyrexian'); assert.equal(at('ltc', '408', 'qya'), 'ltc/408', 'Quenya'); assert.equal(webPage('tmt', { num: '1' }), 'https://scryfall.com/card/tmt/1', 'a card kept without its language');
});
