// Keeps one complete version of the app on the phone, so that it starts at once, also without internet. When a new version is out, all of
// its files are fetched and checked, and only if every one is right can it take over: for some minutes after an update, GitHub may still
// hand out old files, and an app made of both would not work. js/update.js decides when to switch.
// The list is written by tools/version.mjs.
const FILES = {
  'index.html': '8fb8a6e737949a35',
  'manifest.webmanifest': 'bf0991cf59eaefdf',
  'icon.svg': 'd64df2aa12e580ae',
  'icon.png': 'ebc502d4e31204e4',
  'icon-192.png': '10b0b285df83c2ef',
  'icon-mask.png': '9e0789bbd0536bbd',
  'css/decks.css': '3a3220b05cdb44f0',
  'css/life.css': 'a1abe8f6855cdccd',
  'css/style.css': '262ec9c1927e14e8',
  'css/tricks.css': '91cbc99c54484500',
  'img/chest-back.webp': '4da8af4254856188',
  'img/chest-front.webp': '509ebe0301a9f964',
  'js/anypage.js': '56b1a0868b9bc03f',
  'js/anyset.js': 'b3456d81214da212',
  'js/app.js': '53feda80d0f2b675',
  'js/ask.js': '3ebfe43930c9d71a',
  'js/auto.js': '9aba5230196b9ea6',
  'js/autoview.js': '5f8be810b523ab0f',
  'js/autoworker.js': '89da05284a1c1859',
  'js/backup.js': '99790a405309264a',
  'js/boxshops.js': 'c8ea16e3834993e9',
  'js/brackets.js': '26d0d899b36c71c3',
  'js/byset.js': '0d4b8f18bf4809f0',
  'js/camera.js': 'c284344d277b32b7',
  'js/cardshops.js': '208392a796a80176',
  'js/catalog.js': '5ab7459f0687c4c7',
  'js/combos.js': 'f7b5b73605ae5ef0',
  'js/corners.js': 'a726cf5a4f876b31',
  'js/cutout.js': '15aa8b998c40e40d',
  'js/deck.js': 'd3f6fa42bbc6daec',
  'js/decks.js': '05f08161149c1305',
  'js/drift.js': 'ea1ea88202466ce7',
  'js/driftworker.js': '54b3ac79c6337648',
  'js/edges.js': 'da4974c00ac1a88f',
  'js/facetoface.js': '1b9d71b2670ccd62',
  'js/facts.js': 'f14b9329880e45ce',
  'js/finder.js': '9b14c54f9bfd5c4d',
  'js/folders.js': '3f9d196dede443e0',
  'js/friends.js': '61637eaaaccf4861',
  'js/graph.js': '211a0a1987b1a94d',
  'js/history.js': '6fa9f3865e67ae31',
  'js/kernel.js': 'd1b676858c1d29c8',
  'js/lack.js': 'fcbd178c0d3fc0c6',
  'js/layout.js': 'd43dad69160d66b6',
  'js/life.js': '912389057532d512',
  'js/lifegame.js': 'd4c8c3f435efabb2',
  'js/light.js': '35252ad25f898e93',
  'js/link.js': '3a0a47ef13c26eb4',
  'js/look.js': '5c9c55d1d98c4c85',
  'js/mats.js': 'c3ad2f7522401954',
  'js/onecard.js': '00415102c76a6c0f',
  'js/outline.js': 'd08fbdb52e28ff9d',
  'js/pace.js': '10f4e002b0502f4b',
  'js/page.js': '4c7f22e1610f470b',
  'js/pages.js': '71e84be0d60a7f78',
  'js/photo.js': 'a2ad5b21893f3b5f',
  'js/photoworker.js': '75748b6b378cd2b9',
  'js/places.js': '747ddeb8ee58a086',
  'js/pockets.bin': '7d2c955f3a3e898a',
  'js/pockets.js': '65c31095d81ecc09',
  'js/query.js': '1ed8841cfcde8b8f',
  'js/recognize.js': 'e48e517e7c6b15a6',
  'js/scryfall.js': 'ff62135627053c6c',
  'js/search.js': '0f593f970b8d8248',
  'js/shops-au.js': '4aedbc700ee16d36',
  'js/shops-ca.js': '3156fd6bb2ec86a7',
  'js/shops-de.js': '7d22e99addcd6d6a',
  'js/shops-es.js': '0915d73c1e37fc7c',
  'js/shops-fr.js': 'fab4d14df13c9f51',
  'js/shops-gb.js': 'bee746b954131f56',
  'js/shops-it.js': '916422043539c5f3',
  'js/shops-jp.js': '1e4c669d506178ec',
  'js/shops-nl.js': '5205be7538ee5622',
  'js/shops-nz.js': 'b2f09480d31e3b4e',
  'js/shops-us.js': '6814fe2112556508',
  'js/signal.js': '5dd9516f6456c255',
  'js/single.bin': 'b21c5872cdbe97a5',
  'js/single.js': '8af0c3d2e2465405',
  'js/spot.bin': '4eaba59b6c262ef1',
  'js/spot.js': '016e43dc175e1231',
  'js/store.js': 'd6ed237148b0c242',
  'js/table.js': 'fe1e887402d2fa88',
  'js/tellworker.js': '5d806db801e0641e',
  'js/terms-mana.js': '0a7dccba9ee3d589',
  'js/terms-rest.js': '599dff01477d25eb',
  'js/terms-text.js': '8953ba7538b1fde4',
  'js/texts.js': 'e93cd0878d9f37ea',
  'js/trick-blue.js': '609365b69284aa42',
  'js/trick-bronze.js': '7f9fcfec084ebba4',
  'js/trick-gold.js': 'dd2e2349b5b9b3d3',
  'js/trick-rainbow.js': '5afb5ce0d66ba9b7',
  'js/trick-red.js': 'd28c886c8345df16',
  'js/trick-silver.js': 'a7383104606a9e6f',
  'js/trickkit.js': 'f4147bb9fb9df133',
  'js/tricks.js': 'a79d21eef9358638',
  'js/update.js': '77c6dc883a41d333',
  'js/version.js': '6e51f6b5a1c4b031',
  'js/view.js': '29129ce65f40966f',
  'js/watch.js': 'b82ae60df56bbec3',
  'js/which.js': '1a756ed2256088be',
  'js/worker.js': '8ae9c4c993d25941',
  'js/xlsx.js': '7b57baaf21af2695',
  'js/zip.js': '6746cbeb90be022e',
  'sounds/own.wav': '36ccb8eb6aa61c58',
  'sounds/price-1.mp3': '4f90da6dc99cff46',
  'sounds/price-2.mp3': '644e6b87468e94c9',
  'sounds/price-3.mp3': '8f2142e03ef558ab',
  'sounds/price-4.mp3': 'a268526042eea142',
  'sounds/price-5.mp3': '639bbee4cb254ca0',
  'sounds/price-6.mp3': 'dad2f01b0d9e2790',
};
const HOME = new URL('./', location), PRE = 'mega-files-', CACHE = PRE + Object.values(FILES).map(h => h.slice(0, 3)).join('').slice(0, 24) + Object.keys(FILES).length;
const sum = async r => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);

self.addEventListener('install', e => e.waitUntil((async () => {
  const to = await caches.open(CACHE), old = await Promise.all((await caches.keys()).filter(k => k.startsWith(PRE) && k !== CACHE).map(k => caches.open(k)));
  await Promise.all(Object.entries(FILES).map(async ([name, hash]) => {
    const url = new URL(name, HOME).href, right = async r => r?.ok && await sum(r.clone()) === hash ? r : null;
    // What has not changed is here already. The hash in the address is for servers in between, which would answer with an older file.
    let r = await right(await to.match(url));
    for (const c of old) r ||= await right(await c.match(url));
    r ||= await right(await fetch(`${url}?${hash}`, { cache: 'no-store' }));
    if (!r) throw new Error(`${name} is not there yet`); // the browser tries again when the app is opened the next time
    await to.put(url, r);
  }));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k === 'mega-1' || (k.startsWith(PRE) && k !== CACHE)) await caches.delete(k);
  await clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'switch') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), name = u.pathname.slice(HOME.pathname.length) || 'index.html';
  if (e.request.method !== 'GET' || u.origin !== HOME.origin || !u.pathname.startsWith(HOME.pathname) || !(name in FILES)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(new URL(name, HOME).href)).then(r => r || fetch(e.request)));
});
