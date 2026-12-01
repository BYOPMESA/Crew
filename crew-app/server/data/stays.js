// Stay IDEAS for each destination: an area and a kind of stay. These are NOT real listings (no property names,
// prices, ratings or booking links exist in Crew yet); they help a crew narrow down where and what kind of place to look for.
export const STAY_TYPES = {
  Hostel: 'hostel',
  '3-star hotel': 'hotel',
  Villa: 'villa',
  Resort: 'hotel',
  Cabin: 'cabin',
  'Beach shack': 'shack',
};

const RAW = {
  goa: [
    ['Palolem', 'Beach shack', 'Quiet south Goa beach with a relaxed feel.'],
    ['Baga', 'Hostel', 'Busy north Goa, close to beaches and nightlife.'],
    ['Anjuna', 'Villa', 'Cafes and markets; good for groups sharing a house.'],
    ['Panjim', '3-star hotel', 'The state capital, near the Latin Quarter and churches.'],
  ],
  gokarna: [
    ['Kudle Beach', 'Beach shack', 'Simple stays steps from the sand.'],
    ['Om Beach', 'Resort', 'Beach views and water sports nearby.'],
    ['Gokarna town', '3-star hotel', 'Close to the temple and the bazaar.'],
    ['Half Moon Beach', 'Cabin', 'Remote and quiet; reached on foot or by boat.'],
  ],
  pondicherry: [
    ['White Town', '3-star hotel', 'French Quarter streets, cafes and bakeries.'],
    ['Promenade seafront', 'Hostel', 'Walkable to the sea front and the main sights.'],
    ['Auroville area', 'Villa', 'Greener and quieter, a short ride from town.'],
    ['Serenity Beach area', 'Resort', 'Beachside, away from the town centre.'],
  ],
  coorg: [
    ['Madikeri', '3-star hotel', 'The main town, closest to viewpoints and falls.'],
    ['Coffee estate', 'Cabin', 'Stay among the plantations.'],
    ['Kushalnagar', 'Hostel', 'Near the Tibetan settlement and elephant camp.'],
    ['Virajpet', 'Villa', 'Quiet countryside for a group.'],
  ],
  munnar: [
    ['Munnar town', '3-star hotel', 'Close to the market and bus stand.'],
    ['Chinnakanal', 'Resort', 'Hill views toward waterfalls and tea estates.'],
    ['Pothamedu', 'Villa', 'Plantation views, a few minutes from town.'],
    ['Devikulam', 'Cabin', 'Cooler, quieter hill stay.'],
  ],
  manali: [
    ['Old Manali', 'Hostel', 'Cafes and a backpacker feel, across the river.'],
    ['Mall Road area', '3-star hotel', 'Central, near shops and transport.'],
    ['Vashisht', 'Cabin', 'Hot springs and mountain views.'],
    ['Solang Valley', 'Resort', 'Close to the adventure activities.'],
  ],
  rishikesh: [
    ['Tapovan', 'Hostel', 'Cafes and yoga studios by the river.'],
    ['Laxman Jhula', '3-star hotel', 'Walkable to the bridges and ghats.'],
    ['Shivpuri', 'Cabin', 'Riverside camps, near the rafting start points.'],
    ['Ram Jhula', 'Villa', 'Quieter side of the river for a group.'],
  ],
  jaipur: [
    ['Old City', '3-star hotel', 'Walkable to the palaces and bazaars.'],
    ['C-Scheme', 'Hostel', 'Modern area with cafes and easy transport.'],
    ['Bani Park', 'Villa', 'Residential and calm; heritage-style stays.'],
    ['Amer Road', 'Resort', 'Closer to Amber Fort, away from the centre.'],
  ],
  kasol: [
    ['Kasol village', 'Hostel', 'The main strip along the Parvati river.'],
    ['Chalal', 'Cabin', 'A quiet walk from Kasol through the forest.'],
    ['Manikaran', '3-star hotel', 'Near the hot springs and the gurdwara.'],
    ['Tosh', 'Villa', 'Hillside village with views, further out.'],
  ],
  ooty: [
    ['Ooty town', '3-star hotel', 'Close to the lake, market and railway station.'],
    ['Coonoor', 'Villa', 'Quieter and greener, a short drive away.'],
    ['Kotagiri', 'Cabin', 'Hill stay away from the crowds.'],
    ['Charing Cross area', 'Hostel', 'Central and walkable.'],
  ],
  hampi: [
    ['Hampi Bazaar', 'Hostel', 'Next to Virupaksha Temple; walkable to the main sights.'],
    ['Virupapur Gadde', 'Cabin', 'Across the river, relaxed and full of cafes (a coracle or boat ride from Hampi).'],
    ['Kamalapur', '3-star hotel', 'Near the Vittala-side monuments, with more standard hotels.'],
    ['Anegundi', 'Villa', 'Quiet village side of the river for a group.'],
  ],
  havelock: [
    ['Govind Nagar', 'Hostel', 'The main hub near the jetty, cafes and market.'],
    ['Radhanagar Beach area', 'Resort', 'Close to the best-known beach.'],
    ['Vijaynagar Beach', '3-star hotel', 'Quieter eastern side of the island.'],
    ['Kalapathar', 'Cabin', 'Simple stays along the road to Kalapathar Beach.'],
  ],
  udaipur: [
    ['Old City by Lake Pichola', '3-star hotel', 'Walkable to the City Palace and lakeside ghats.'],
    ['Fateh Sagar Lake', 'Hostel', 'Lake views and rooftop cafes, a short ride from the old town.'],
    ['Hiran Magri', 'Villa', 'Quiet residential area good for a group.'],
    ['Ambamata', 'Resort', 'Calmer lakeside area with larger properties.'],
  ],
};

export function staysFor(destinationId) {
  return (RAW[destinationId] ?? []).map(([area, type, note], i) => ({
    id: `${destinationId}-stay-${i}`,
    area,
    type,
    note,
    photo: STAY_TYPES[type],
    title: `${type} in ${area}`,
  }));
}
