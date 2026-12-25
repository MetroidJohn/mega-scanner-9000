// What a search has to know about a card, made small: a card as Scryfall gives it becomes about half a kilobyte.
//
//   faces     one for most cards, two for split, flip, double-faced and adventure cards: { name, cost, type, text, flavor, pow, tou, loy, def,
//             colors, ind, artist, wm }. Colors are letters of WUBRG: "WU". `ind` is a color indicator, `wm` a watermark.
//   colors    of the whole card, `ident` its color identity, `makes` the mana it can produce (also C)
//   flags     true ones of Scryfall's yes-or-no fields: full_art, promo, reprint, reserved, textless, oversized, digital, booster, ...
//   legal     { format: 'legal', 'banned' or 'restricted' }, without the formats it is not legal in
// The app adds `own` before a search: { n, f, usd, cad }, how many regular and foil copies you have, and the price of one.
export const FACTS = 1; // goes up when something is added here: what phones have stored is then fetched again
const FLAGS = ['full_art', 'textless', 'promo', 'reprint', 'reserved', 'variation', 'oversized', 'digital', 'booster', 'story_spotlight', 'game_changer', 'content_warning', 'highres_image'];
const slim = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
export function factsOf(c) {
  const letters = l => l?.join('') || undefined;
  return slim({
    id: c.id, v: FACTS, oid: c.oracle_id ?? c.card_faces?.[0].oracle_id, name: c.name, lang: c.lang === 'en' ? undefined : c.lang, layout: c.layout,
    faces: (c.card_faces?.length ? c.card_faces : [c]).map(f => slim({ name: f.name, cost: f.mana_cost, type: f.type_line ?? c.type_line, text: f.oracle_text, flavor: f.flavor_text, pow: f.power, tou: f.toughness, loy: f.loyalty, def: f.defense, colors: letters(f.colors), ind: letters(f.color_indicator), artist: f.artist ?? c.artist, wm: f.watermark ?? c.watermark })),
    type: c.type_line, cost: c.mana_cost, mv: c.cmc ?? c.card_faces?.[0].cmc, colors: letters(c.colors), ident: letters(c.color_identity), makes: letters(c.produced_mana), kw: c.keywords,
    pow: c.power, tou: c.toughness, loy: c.loyalty, def: c.defense, hand: c.hand_modifier, life: c.life_modifier,
    set: c.set, sn: c.set_name, st: c.set_type, num: c.collector_number, rarity: c.rarity, at: c.released_at, border: c.border_color, frame: c.frame, effects: c.frame_effects, stamp: c.security_stamp, promos: c.promo_types, finishes: c.finishes, games: c.games, edh: c.edhrec_rank,
    flags: FLAGS.filter(k => c[k] === true), legal: Object.fromEntries(Object.entries(c.legalities || {}).filter(([, v]) => v !== 'not_legal')),
  });
}
