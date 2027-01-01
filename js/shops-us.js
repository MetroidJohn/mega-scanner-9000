// The shops of the United States, for Shop Search (places.js says what the parts mean).
//
// None is read live. All that looked as if they could be were checked on 1 January 2027, and the terms of each (/policies/terms-of-service) speak against it. It is
// Shopify's model text at most of them: prohibited is "to spam, phish, pharm, pretext, spider, crawl, or scrape". Double Box Games: "use any robot, spider, scraping ...
// automated or manual means to access the Services". PokeBox USA has no such words, but one may not "duplicate, copy ... or otherwise reproduce or exploit, in any format, any of the content".
// Gamers Guild has moved to gamersguildusa.com, which nobody has looked at yet.
// A link whose address ends in "=" is a shop where the search page was seen to exist.
const find = site => `https://${site}/search?q=`;
const links = [
  ['Magic shops', [['ABU Games', 'Boise, ID', 'https://abugames.com', 'ID'], ['Bards & Cards', 'San Diego, CA', 'https://bardsandcards.com', 'CA'], ['Bootown’s Games', '', find('bootownsgamesandhobbies.com')], ['Card Kingdom', 'Seattle, WA', 'https://www.cardkingdom.com', 'WA'], ['CoolStuffInc', 'Florida', 'https://www.coolstuffinc.com', 'FL'],
    ['Double Box Games', '', find('doubleboxgames.com')], ['Flipside Gaming', 'Clifton Park, NY', find('flipsidegaming.com'), 'NY'], ['Forge and Fire Gaming', 'Maryland Heights, MO', 'https://forgeandfiregaming.com/magic/', 'MO'], ['Gamers Guild', 'Arizona', 'https://www.gamersguildusa.com', 'AZ'], ['Hobby Addicts', 'Livermore, CA', find('www.hobby-addicts.com'), 'CA'],
    ['Landfall Outpost', 'Newport, TN', 'https://www.landfalloutpost.com', 'TN'], ['Mighty Meeple', 'Concord, NC', find('mightymeeple.com'), 'NC'], ['Miniature Market', '', 'https://www.miniaturemarket.com'], ['Nerd Rage Gaming', 'Illinois', 'https://www.nerdragegaming.com', 'IL'], ['On-Board Gaming', 'Escondido, CA', find('on-boardgaming.com'), 'CA'],
    ['PokeBox USA', 'San Gabriel, CA', find('www.pokeboxusa.com'), 'CA'], ['Smoke and Mirrors Hobby', 'Deer Park, NY', find('www.smokeandmirrorshobby.com'), 'NY'], ['Star City Games', 'Roanoke, VA', 'https://starcitygames.com', 'VA'], ['The Booster Box', 'Virginia Beach, VA', 'https://www.theboosterbox.com', 'VA'], ['VGMX', 'Columbus, OH', find('vgmx.com'), 'OH']]],
  ['Marketplaces and big stores', [['TCGplayer', 'many shops in one', 'https://www.tcgplayer.com'], ['Amazon', '', 'https://www.amazon.com/s?k='], ['eBay', '', 'https://www.ebay.com/sch/i.html?_nkw='], ['Google Shopping', '', 'https://www.google.com/search?tbm=shop&q=']]],
];
export default { boxes: [], cards: [], waiting: [], links, noCards: ['Amazon', 'Double Box Games'] };
