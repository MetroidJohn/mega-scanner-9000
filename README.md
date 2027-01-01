# MetroidJohn Multi Tool

Lay your Magic: The Gathering cards on the table or open your binder, hold your phone above them, and this app knows every card. It keeps your collection, with prices in Canadian dollars. It runs in the browser of your phone: https://metroidjohn.github.io/mega-scanner-9000/

## Using it

The app opens with a menu. "Scan" leads to the scanner and your collection, "Shop Search" to the shops, and "Menu" at the top, or the phone's Back, leads out again. "Deck Builder" makes decks from "Cards in my collection" or in "Free form" from every card in the game, for Commander, Standard or without rules. Its search looks through names and the card text, understands Scryfall's way of searching, and keeps to the colors of your commander. Basic lands are always there. What the format has to say is only said, nothing is forbidden. A Commander deck shows the bracket that its cards ask for, with the reasons, and Game Changers are marked in the color of the lowest bracket they fit into (`js/brackets.js`, with the rules of December 2026). Decks are kept with every change and are in the backup (`js/deck.js`, `js/decks.js`).

"Life counter" is for the game itself: Commander with 40 life for 2 to 6 players, or 1v1 with 20. It always lies on its long edge, and the players across can read their side. A tap counts one, holding counts ten at a time. The small row under each number opens commander damage from every opponent, which comes off the life too, and poison. 21 from one commander, 10 poison or no life left: out. A tap on a player's name changes it. "Names, play mats" in the middle menu also puts pictures from the phone behind the fields; they stay on the phone and are in no backup. A game goes on where it was after the app was closed (`js/life.js`, `js/lifegame.js`, `js/mats.js`).

1. Open the link on your phone. "Install" puts the app on your home screen.
2. Choose "Any set". The app gets a small fingerprint of every Magic card, about 12 MB, once. After that it also recognizes cards without internet.
3. Choose how to scan:
   - "Auto" starts the camera at once. Lay the cards on the table in any pattern and at any angle, and hold the phone above them. Every card is captured by itself and gets a green outline. While it cannot tell which card it is, the outline is orange, and it goes on trying. A card counts once for as long as it stays in its place, and a second copy beside it counts as another. After a card has been gone for 4 seconds, it can count again. You can also deal cards onto a pile, one after the other: each needs to lie on top for about a second. Only two copies of the same card directly on top of each other count as one, so lay those side by side.
   - "3 × 3" is for a page of a binder: fit it in the grid and tap the round button. A ping means that all cards were recognized. Turn the page and go on, it reads the last one meanwhile.
   - "Single" is for one card at a time. In both, two fingers zoom, as in your phone's own camera. "From photos" takes pictures you already have, with "Auto" also of a whole table.
4. The switch "To Collection" says where they go. On: straight into My Collection. Off: they are only shown under the camera, until you add them, all at once, page by page or card by card, or clear them.
5. Orange cards need a tap to confirm. Tap any card to change it or its set, to add copies or to mark a foil.
6. The tab My Collection has all your cards. Its search box takes names and numbers, and searches written the way Scryfall has them, for the cards you have: `o:"draw a card"`, `t:creature pow>=4`, `c:green mv<=2`, `cad>=5`, with `or`, `-` and brackets. The ? beside it has examples. "Show friends" opens the last web page of it, or makes one, where each of your sets also lists the cards you are missing from it. It goes out as a link, with official pictures, or as a file with your own photos. There is also "Spreadsheet", a file for Google Sheets or Excel, and "Backup", one file with everything, to keep in Google Drive or to move to another phone.

Every card has a graph of its market price, green when it went up and red when it went down, for a month, three months, a year or all the time since February 2024 (`js/history.js`, `js/graph.js`). The past prices are kept on the `history` branch.

Cards can go into folders, like "To trade" or a deck you are building: right after a picture with the button that appears, from the list with the squares on the cards, which stay selected while you search on, or on a single card. The Folders view in My Collection shows them all. Folders are part of the backup (`js/folders.js`).

Selected cards can also be removed, for example because you traded them away. All their copies leave the collection, the folders and the pages. If you scan them again, they come back.

If your binder is sorted by number, you can also open its set. Then the app shows which cards are missing, and where to get them.

Open any card, and below its graph you see which of eleven Canadian shops have that very printing in stock, live, those in your province first, each by the price with shipping there. Shop Search, a part of its own on the menu, does the same for any card by its name, and finds the cheapest booster boxes and Commander decks.

Hold the phone flat above the page. Tilt it slightly if there is glare, and turn on the flashlight if the phone's shadow falls on the page. For "Auto", 25 to 40 cm above the cards is best, not tilted by more than about 30 degrees. Cards that are half covered are captured as soon as they lie free, and those at the edge of the screen once most of them is in the picture.

## Good to know

- If you used Binder Scanner on the same phone, the app asks once whether to bring those cards over. You find it under "Backup" later, too.
- Everything is stored in this browser on this phone. Nothing is uploaded. Clearing the site data deletes it, so make a backup now and then.
- What is only shown never counts: it is in no total, no export and no backup (`out` on the page, see `js/store.js`). Adding it counts just as if it had been scanned with "To Collection" on.
- On pages without a set, every pocket counts as a copy of its own, and so does every card of the auto scanner. The same page scanned again is not counted again. A card of the next page that shows through an empty pocket counts once.
- Foils cannot be told apart reliably from a photo, so cards are saved as regular unless they only exist in foil.
- The same picture often came out in several sets. The app compares the set symbol and the line at the bottom with the official pictures. Where that is not clear, it says so, and you can tap the card to choose. Cards of The List are the same as the original but for a small white symbol in the bottom left corner. The app looks for it, because they can cost several times as much, or less.
- "To Folder", beside "To Collection", asks which folder, and from then on what you scan goes in there. It does not need "To Collection": a card that is only in a folder shows there as "Not in My Collection" and does not count as yours. Cards that you only confirm or correct later follow. One that you take out of the folder does not come back by itself (`sortIn` in `js/folders.js`).
- "To Deck" puts what you scan into one of your decks. With a commander, only cards in its colors go in, and no more of a card than the format allows; the app says what stays out. A deck in free form does not need "To Collection" (`toDeck` in `js/app.js`, `refused` in `js/deck.js`).
- The sound button in the corner of the camera view goes from a normal ping to off to MetroidJohn's voice, which says what a card is worth: "Eh?!" below $1, "Well hello" up to $5, "Hold up now" up to $10, "Holy smokes!" up to $25, "Katching!" up to $50, and above that "Ding dong pookie, ding dong!" A page gets one, for its most valuable card. Without the files in `sounds/` there is no such choice (`js/signal.js`).
- With any sound, the price shows for a moment at the bottom when you scan, in the color of the same six levels: red, blue, bronze, silver, rainbow, gold.
- The button next to it is for the little show of every scanned card. A tiny copy of it joins the others: red floats and drops, blue hops, bronze spins, silver folds into a paper plane, rainbow bounces with sparkles, and for gold a chest bursts open (`js/tricks.js`). It stays off on phones that are set to reduce motion, until you switch it on.

## How it reads a page

1. `js/pockets.js` finds the pockets with two small neural nets (`js/pockets.bin`), trained on drawn pages, that know what any Magic card looks like. Cards too dark for them are found by their outline against the plastic. `js/edges.js` lays the page straight along the edges of its cards. Single cards have nets of their own, `js/single.js` with `js/single.bin`, and can lie any way round.
2. `js/search.js` compares each pocket with all 66,000 different pictures: first roughly, by colours, then the 300 likeliest piece by piece, so that glare, a shadow or a finger only costs the pieces it covers.
3. `js/anypage.js` gives pockets that are still unclear another look, also in a brightened copy of the photo, and `js/byset.js` compares them with all cards of the set the page seems to be from, and with cards that lie in several other pockets of the page.
4. `js/anyset.js` picks the set where a picture was printed in several: the one that the rest of the page is from, else one you already have cards of, else the newest. Then `js/which.js` compares the photo with the official pictures of those printings and corrects it.
5. With a set open, `js/recognize.js` reads the page by the order of its cards first. Anything that is not clear is flagged instead of guessed.

## How the auto scanner works

1. `js/auto.js` hands one picture of the camera after the other to a worker, `js/autoworker.js`. There `js/spot.js` finds all cards in it at once, whichever way they lie, with a small net trained on drawn tables, and `js/outline.js` lays an exact outline around each, with a second small net for the corners (`js/corners.js`). That takes a moment, so `js/drift.js` watches how the picture moves meanwhile, and the outlines stay on the cards. Both nets lie in `js/spot.bin`. How they were trained, on drawn tables with real card pictures, is in `tools/nets/`, as it was used on 2026-12-25: `gen2.mjs` and `genc.mjs` draw the examples, `train.py` and `trainc.py` learn from them, `pack2.py` packs the result.
2. `js/table.js` remembers where every card lies on the table, in mm, reckoned from the cards around it (`js/view.js` works out where the camera is). So a card stays the same card while the phone shakes, turns or moves away and comes back, and counts once. When a card counts again is written at the top of that file, and tested in `test/table.test.mjs`.
3. `js/cutout.js` straightens a card, and `js/onecard.js` looks it up among all 66,000 pictures, in a few thousandths of a second with a little WebAssembly (`js/kernel.js`, made from `tools/kernel.c`). What is not certain is read again from the next pictures instead of guessed.
4. `js/autoview.js` draws the outlines and the row of captured cards, and `capture` in `js/app.js` puts them onto a page of their own kind (`auto`), with the photo of each card.

Photos of a table from your gallery go through `js/photo.js`, which reads every card several times, since there is no next picture.

## How it searches

`js/query.js` takes a search apart, and three files say what its words mean: `js/terms-text.js` (names, rules text, keywords, flavor text, artists, regular expressions), `js/terms-mana.js` (types, colors, mana, power and other numbers) and `js/terms-rest.js` (sets, rarity, formats, dates, prices, and the many `is:` words). They were compared with the real Scryfall on 5,500 cards, with several hundred searches. What they need to know of a card is made small by `js/facts.js`, and `js/texts.js` fetches it once and keeps it on the phone, so that searching works without internet.

`js/anyset.js` also decides whether two photos show the same page, and `record` and `takeBack` in `js/app.js` do the counting.

## How a link for friends works

The cards are in the link itself. `js/link.js` packs which they are, and how many of each, into the part of the address behind the #, in two or three letters a card or less. So there is no server, nothing is stored anywhere, and only those who have the link can see them. It opens `cards/index.html`, where `js/friends.js` unpacks them and gets their names, pictures and the prices of the day from Scryfall. It shows the cards you had when you made the link.

## Where the data comes from

Cards, pictures and TCGplayer's market prices are from [Scryfall](https://scryfall.com), the exchange rate from the European Central Bank through [Frankfurter](https://frankfurter.dev), and the lowest TCGplayer listings from [TCGCSV](https://tcgcsv.com). Thank you!

The Actions of this repository prepare what the app reads, each in a branch of its own:

- `library`: a small fingerprint of every paper card there is, about 12 MB in all. `tools/library.py` adds new cards once a week, from Scryfall's list and small pictures. Reprints with the same picture share a fingerprint, unless they look clearly different, like an old card in a frame of another color.
- `prices`: the lowest TCGplayer listing of each card and the usual price of every sealed box, once a day, by `tools/lowest_prices.py`.
- `lists`: which product lists of each shop hold its Magic boxes and decks, once a day, by `tools/find_lists.mjs`.
- `cards`: which product page each shop has for each Magic card, once a week, by `tools/find_cards.mjs`, from the lists of pages that the shops publish for search engines.

Shop Search finds the cheapest sealed box or Commander deck of a set, delivered to you. "Change" at its top chooses the country, and in Canada, the United States and Australia the province or state: shops there come first, then the rest of the country. In Canada it reads the 18 shops that publish their lists for other pages and whose terms allow it, and has links to 48 more. In the other countries there are only links: most shops forbid programs to read their pages, and the few that do not are still to be checked. Each country's shops are in a file of their own, `js/shops-ca.js` and so on; `js/places.js` explains what is in them, and how to switch a shop on. Delivery prices for a province are only shown where the shop states them. Prices are a guide.

A single card is looked up at the shop itself when you open it: with the `cards` branch the app knows the pages that can be this printing, and the code on the product, which has the set and the number, says whether it is (`js/cardshops.js`). Shipping costs are from the shops' own pages, December 2026.

MetroidJohn Multi Tool is unofficial Fan Content permitted under the [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy). Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. It is not affiliated with Scryfall or any store either.

## Running it

No build step: serve the folder with any static web server. The camera only works over `https://` or on `localhost`.

After every change to the app, run `node tools/version.mjs`: it writes the list of all files with their checksums into `sw.js`. Phones notice that, fetch what has changed, and switch once every file of the new version is there and right (`js/update.js`).

Tests: `node --test test/*.test.mjs`.

How well pages of an open set are read can be measured with real card pictures, which are not stored here:

    npm install sharp
    python3 test/fetch-cards.py data tdm
    node test/simulate.mjs data tdm 10 ordered photo
    node test/photos.mjs data tdm my-photo.jpg
