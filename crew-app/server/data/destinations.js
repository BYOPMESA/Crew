// A fixed local list of destinations. No external API and NO prices or ratings: each destination only carries
// editorial attributes used for ranking. `tier` is a rough budget band (budget < mid < premium), never a quote.
// Photos are the project's existing images in public/assets/photos.
export const DESTINATIONS = [
  { id: 'goa', name: 'Goa', photo: 'beach', interests: ['Beaches', 'Nightlife', 'Water sports', 'Seafood', 'Shopping'], vibes: ['balanced', 'packed', 'chill'], tier: 'mid' },
  { id: 'gokarna', name: 'Gokarna', photo: 'gokarna', interests: ['Beaches', 'Treks', 'Seafood'], vibes: ['chill', 'balanced'], tier: 'budget' },
  { id: 'pondicherry', name: 'Pondicherry', photo: 'pondicherry', interests: ['Cafes', 'Beaches', 'History', 'Shopping'], vibes: ['chill', 'balanced'], tier: 'mid' },
  { id: 'coorg', name: 'Coorg', photo: 'coorg', interests: ['Treks', 'Cafes'], vibes: ['chill', 'balanced'], tier: 'mid' },
  { id: 'munnar', name: 'Munnar', photo: 'munnar', interests: ['Treks', 'Cafes'], vibes: ['chill', 'balanced'], tier: 'mid' },
  { id: 'manali', name: 'Manali', photo: 'manali', interests: ['Treks', 'Cafes', 'Water sports'], vibes: ['balanced', 'packed'], tier: 'mid' },
  { id: 'rishikesh', name: 'Rishikesh', photo: 'river', interests: ['Water sports', 'Treks', 'Cafes'], vibes: ['balanced', 'packed'], tier: 'budget' },
  { id: 'jaipur', name: 'Jaipur', photo: 'fort', interests: ['History', 'Shopping', 'Cafes'], vibes: ['balanced', 'packed'], tier: 'mid' },
  { id: 'kasol', name: 'Kasol', photo: 'hills', interests: ['Treks', 'Cafes'], vibes: ['chill', 'balanced'], tier: 'budget' },
  { id: 'ooty', name: 'Ooty', photo: 'hills', interests: ['Treks', 'Cafes', 'Shopping'], vibes: ['chill'], tier: 'mid' },
];

export const destinationByName = (name) => {
  const wanted = String(name ?? '').trim().toLowerCase();
  return DESTINATIONS.find((d) => d.name.toLowerCase() === wanted) ?? null;
};
