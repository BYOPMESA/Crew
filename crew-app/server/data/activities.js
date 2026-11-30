// Local list of well-known things to do, per place (keyed by lower-cased name: see placeKey below).
// Titles only: no prices, ratings, opening hours or "reviews" (none of that is real data here).
// Format: [title, block, interests it suits]. Four per time block.
const RAW = {
  goa: [
    ['Old Goa churches and the Basilica of Bom Jesus', 'morning', ['History']],
    ['Fontainhas Latin Quarter walk', 'morning', ['History', 'Cafes']],
    ['Cafe breakfast in Panjim', 'morning', ['Cafes']],
    ['Dudhsagar Falls day trip', 'morning', ['Treks']],
    ['Baga Beach and water sports', 'afternoon', ['Beaches', 'Water sports']],
    ['Chapora Fort', 'afternoon', ['History']],
    ['Seafood lunch at a beach shack', 'afternoon', ['Seafood', 'Beaches']],
    ['Browsing the Anjuna and Arpora markets', 'afternoon', ['Shopping']],
    ['Sunset at Vagator Beach', 'evening', ['Beaches']],
    ['Mandovi river sunset cruise', 'evening', ['Water sports']],
    ['Nightlife around Baga and Calangute', 'evening', ['Nightlife']],
    ['Seafood dinner by the beach', 'evening', ['Seafood']],
  ],
  gokarna: [
    ['Mahabaleshwar Temple visit', 'morning', ['History']],
    ['Sunrise at Om Beach', 'morning', ['Beaches']],
    ['Cafe breakfast near Kudle Beach', 'morning', ['Cafes']],
    ['Easy coastal walk to Paradise Beach', 'morning', ['Treks', 'Beaches']],
    ['Beach trek: Kudle to Om to Half Moon Beach', 'afternoon', ['Treks', 'Beaches']],
    ['Water sports at Om Beach', 'afternoon', ['Water sports']],
    ['Seafood lunch at a beach cafe', 'afternoon', ['Seafood']],
    ['Browsing Gokarna town bazaar', 'afternoon', ['Shopping']],
    ['Sunset at Kudle Beach', 'evening', ['Beaches']],
    ['Beach bonfire and music', 'evening', ['Nightlife']],
    ['Seafood dinner', 'evening', ['Seafood']],
    ['Evening stroll through the town and temple street', 'evening', ['History']],
  ],
  pondicherry: [
    ['Promenade Beach walk', 'morning', ['Beaches']],
    ['Auroville and the Matrimandir viewpoint', 'morning', ['History']],
    ['Bakery breakfast in White Town', 'morning', ['Cafes']],
    ['Sri Aurobindo Ashram', 'morning', ['History']],
    ['French Quarter walking tour', 'afternoon', ['History']],
    ['Boat ride to Paradise Beach', 'afternoon', ['Beaches', 'Water sports']],
    ['Seafood lunch', 'afternoon', ['Seafood']],
    ['Shopping on Mission Street', 'afternoon', ['Shopping']],
    ['Sunset on the Promenade', 'evening', ['Beaches']],
    ['Cafe hopping in White Town', 'evening', ['Cafes']],
    ['Seafood dinner on the seafront', 'evening', ['Seafood']],
    ['Evening at the Rock Beach', 'evening', ['Beaches']],
  ],
  coorg: [
    ['Abbey Falls', 'morning', ['Treks']],
    ['Coffee estate walk', 'morning', ['Cafes', 'Treks']],
    ["Sunrise at Raja's Seat", 'morning', ['Treks']],
    ['Dubare Elephant Camp', 'morning', ['Treks']],
    ['Namdroling Monastery in Bylakuppe', 'afternoon', ['History']],
    ['Talacauvery', 'afternoon', ['History']],
    ['Coffee tasting', 'afternoon', ['Cafes']],
    ['Spice and honey shopping in Madikeri', 'afternoon', ['Shopping']],
    ["Sunset at Raja's Seat", 'evening', ['Treks']],
    ['Bonfire at the stay', 'evening', ['Nightlife']],
    ['Cafe time in Madikeri', 'evening', ['Cafes']],
    ['Local Coorg dinner', 'evening', []],
  ],
  munnar: [
    ['Tea plantation walk', 'morning', ['Treks', 'Cafes']],
    ['Eravikulam National Park', 'morning', ['Treks']],
    ['Tea Museum', 'morning', ['History']],
    ['Mattupetty Dam boating', 'morning', ['Water sports']],
    ['Top Station viewpoint', 'afternoon', ['Treks']],
    ['Attukal Waterfalls', 'afternoon', ['Treks']],
    ['Echo Point', 'afternoon', []],
    ['Munnar market stroll', 'afternoon', ['Shopping']],
    ['Tea-estate sunset walk', 'evening', ['Treks']],
    ['Kerala dinner at the stay', 'evening', ['Seafood']],
    ['Cafe evening', 'evening', ['Cafes']],
    ['Campfire at the stay', 'evening', ['Nightlife']],
  ],
  manali: [
    ['Hadimba Temple', 'morning', ['History']],
    ['Solang Valley', 'morning', ['Treks']],
    ['Old Manali cafe breakfast', 'morning', ['Cafes']],
    ['Vashisht village and hot springs', 'morning', []],
    ['Jogini Waterfall trek', 'afternoon', ['Treks']],
    ['Beas river walk', 'afternoon', ['Water sports']],
    ['Mall Road shopping', 'afternoon', ['Shopping']],
    ['Day trip toward the Atal Tunnel', 'afternoon', ['Treks']],
    ['Old Manali cafes and live music', 'evening', ['Cafes', 'Nightlife']],
    ['Mall Road evening walk', 'evening', ['Shopping']],
    ['Tibetan food dinner', 'evening', []],
    ['Bonfire at the stay', 'evening', ['Nightlife']],
  ],
  rishikesh: [
    ['Yoga session by the Ganga', 'morning', []],
    ['Walk across Laxman Jhula and Ram Jhula', 'morning', ['History']],
    ['Riverside cafe breakfast', 'morning', ['Cafes']],
    ['Neer Garh waterfall trek', 'morning', ['Treks']],
    ['River rafting on the Ganga', 'afternoon', ['Water sports']],
    ['Beatles Ashram', 'afternoon', ['History']],
    ['Cafe lunch in Tapovan', 'afternoon', ['Cafes']],
    ['Local market shopping', 'afternoon', ['Shopping']],
    ['Ganga Aarti at Triveni Ghat', 'evening', ['History']],
    ['Sunset on the ghats', 'evening', []],
    ['Tapovan cafes', 'evening', ['Cafes']],
    ['Bonfire and music at a riverside camp', 'evening', ['Nightlife']],
  ],
  jaipur: [
    ['Amber Fort', 'morning', ['History']],
    ['City Palace', 'morning', ['History']],
    ['Hawa Mahal', 'morning', ['History']],
    ['Jantar Mantar', 'morning', ['History']],
    ['Nahargarh Fort', 'afternoon', ['History', 'Treks']],
    ['Johari Bazaar and Bapu Bazaar shopping', 'afternoon', ['Shopping']],
    ['Rajasthani thali lunch', 'afternoon', []],
    ['Albert Hall Museum', 'afternoon', ['History']],
    ['Sunset at Nahargarh', 'evening', ['Treks']],
    ['Village-style Rajasthani dinner', 'evening', []],
    ['Cafes around MI Road', 'evening', ['Cafes']],
    ['Jal Mahal view and lakeside walk', 'evening', []],
  ],
  kasol: [
    ['Parvati river walk', 'morning', ['Treks']],
    ['Cafe breakfast by the river', 'morning', ['Cafes']],
    ['Manikaran Sahib', 'morning', ['History']],
    ['Chalal village walk', 'morning', ['Treks']],
    ['Kheerganga trek', 'afternoon', ['Treks']],
    ['Tosh village', 'afternoon', ['Treks']],
    ['Riverside cafe lunch', 'afternoon', ['Cafes']],
    ['Handicraft shopping in the market', 'afternoon', ['Shopping']],
    ['Riverside bonfire', 'evening', ['Nightlife']],
    ['Cafe music evening', 'evening', ['Cafes']],
    ['Stargazing', 'evening', []],
    ['Market stroll', 'evening', ['Shopping']],
  ],
  ooty: [
    ['Government Botanical Gardens', 'morning', []],
    ['Nilgiri Mountain Railway ride', 'morning', ['History']],
    ['Doddabetta Peak', 'morning', ['Treks']],
    ['Tea factory visit', 'morning', ['Cafes']],
    ['Ooty Lake boating', 'afternoon', ['Water sports']],
    ['Rose Garden', 'afternoon', []],
    ['Pykara Falls', 'afternoon', ['Treks']],
    ['Homemade chocolate shopping', 'afternoon', ['Shopping']],
    ['Charing Cross market stroll', 'evening', ['Shopping']],
    ['Sunset by the lake', 'evening', []],
    ['Cafe evening', 'evening', ['Cafes']],
    ['Bonfire at the stay', 'evening', ['Nightlife']],
  ],
  hampi: [
    ['Virupaksha Temple', 'morning', ['History']],
    ['Sunrise from Matanga Hill', 'morning', ['Treks']],
    ['Vittala Temple and the Stone Chariot', 'morning', ['History']],
    ['Breakfast at a cafe near Hampi Bazaar', 'morning', ['Cafes']],
    ['Hemakuta Hill temples', 'afternoon', ['History']],
    ['Lotus Mahal and the Elephant Stables', 'afternoon', ['History']],
    ['Coracle ride on the Tungabhadra', 'afternoon', ['Water sports']],
    ['Browsing Hampi Bazaar', 'afternoon', ['Shopping']],
    ['Sunset from Hemakuta Hill', 'evening', ['History']],
    ['Cafes across the river at Virupapur Gadde', 'evening', ['Cafes']],
    ['Evening walk along the Tungabhadra', 'evening', []],
    ['Dinner near the bazaar', 'evening', []],
  ],
  havelock: [
    ['Sunrise at Govind Nagar Beach', 'morning', ['Beaches']],
    ['Elephant Beach snorkelling', 'morning', ['Water sports', 'Beaches']],
    ['Scuba diving at Havelock', 'morning', ['Water sports']],
    ['Breakfast at a cafe in Govind Nagar', 'morning', ['Cafes']],
    ['Radhanagar Beach', 'afternoon', ['Beaches']],
    ['Kalapathar Beach', 'afternoon', ['Beaches']],
    ['Seafood lunch', 'afternoon', ['Seafood']],
    ['Kayaking through the mangroves', 'afternoon', ['Water sports']],
    ['Sunset at Radhanagar Beach', 'evening', ['Beaches']],
    ['Seafood dinner in Govind Nagar', 'evening', ['Seafood']],
    ['Evening stroll through Govind Nagar market', 'evening', ['Shopping']],
    ['Beach bonfire evening', 'evening', ['Nightlife']],
  ],
  udaipur: [
    ['City Palace', 'morning', ['History']],
    ['Jagdish Temple', 'morning', ['History']],
    ['Bagore Ki Haveli', 'morning', ['History']],
    ['Cafe breakfast by Lake Pichola', 'morning', ['Cafes']],
    ['Boat ride on Lake Pichola', 'afternoon', ['Water sports']],
    ['Saheliyon Ki Bari', 'afternoon', ['History']],
    ['Shopping in Hathi Pol bazaar', 'afternoon', ['Shopping']],
    ['Fateh Sagar Lake', 'afternoon', []],
    ['Sunset at Ambrai Ghat', 'evening', []],
    ['Rooftop dinner with a lake view', 'evening', []],
    ['Cultural show at Bagore Ki Haveli', 'evening', ['History']],
    ['Evening walk around the lake ghats', 'evening', []],
  ],
};

export const BLOCKS = ['morning', 'afternoon', 'evening'];

/**
 * The key a destination's content is stored under: its name, lower-cased ("Goa" -> "goa"). This is NOT a list of
 * destinations to choose from (that is the sourced catalogue in server/data/destinations.js); it only finds the
 * things-to-do and stay ideas written for a place, if we have any. A freely typed place with no content gets none.
 */
export const placeKey = (name) => String(name ?? '').trim().toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
export const placesWithContent = () => Object.keys(RAW);

/** Activities for a destination id, each with a stable id such as "goa-3", or [] if we have nothing for it. */
export function activitiesFor(destinationId) {
  return (RAW[destinationId] ?? []).map(([title, block, tags], i) => ({ id: `${destinationId}-${i}`, title, block, tags }));
}

/** Experiences are the same real places, grouped for browsing (A14). */
export function experienceCategory(tags) {
  if (tags.includes('Water sports')) return 'Water';
  if (tags.includes('Nightlife')) return 'Night';
  if (tags.includes('Seafood') || tags.includes('Cafes')) return 'Food';
  if (tags.includes('History')) return 'Culture';
  return 'Outdoors';
}
export const experiencesFor = (destinationId) =>
  activitiesFor(destinationId).map((a) => ({ id: a.id, title: a.title, block: a.block, tags: a.tags, category: experienceCategory(a.tags) }));
