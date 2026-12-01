// Destination ranking for A07 "Where to?" and A08 picks.
//
// Catalogue: server/data/destinations.js, hand-qualified from Wikivoyage (each activity carries its supporting sentence).
// It holds no prices, ratings, flights, weather or stay data: the PRD lists "price data source" as open.
//
// What this is: GENERAL DESTINATION FIT on the crew's interests only. A place's score is how many of the interests
// the crew picked it has a named activity for. It does NOT use budget, vibe, stay style or dates, and it is not cost
// feasibility. The screens say so.
//
// Privacy: the crew's interests never leave the database. crew_destination_ranking returns only place ids and ranks, and
// each place's highlights are the same for every crew. Rank order still carries some information about the crew's interests
// (for example, watching the order change when someone joins). This is reduced exposure, not an inference guarantee.
import { CATALOGUE, SOURCE } from '../data/destinations.js';

export { CATALOGUE, SOURCE };

const covers = (d) => new Set(d.activities.map((a) => a.interest));

const present = (ranks, ranked, mustVisit) => {
  const must = (mustVisit ?? '').trim().toLowerCase();
  const rows = CATALOGUE.map((d) => ({ d, rank: ranks.get(d.id) ?? null }));
  rows.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || a.d.name.localeCompare(b.d.name));
  return {
    basis: { ranked },
    destinations: rows.map(({ d, rank }) => ({
      id: d.id,
      name: d.name,
      photo: d.photo,
      source: d.source,
      // Neutral: the place's own activities, identical for every crew.
      highlights: d.activities.map((a) => ({ interest: a.interest, label: a.label, tier: a.tier, url: a.url })),
      must_visit: Boolean(must) && (must.includes(d.name.toLowerCase()) || d.name.toLowerCase().includes(must)),
      rank: ranked ? rank : null,
    })),
    source: SOURCE,
  };
};

/** The coverage the database function ranks on: place id -> interests it has a named activity for. Kept in sync by test. */
export const coverage = () => CATALOGUE.map((d) => ({ id: d.id, interests: [...covers(d)].sort() }));

/**
 * Rank from a list of interests (used for the caller's OWN interests only, when the database function is not installed).
 * Equal fit shares a rank (competition ranking); places that cover none get no rank.
 */
export function rankDestinations({ interests = [], mustVisit = null } = {}) {
  const wanted = new Set(interests);
  const scored = CATALOGUE.map((d) => ({ id: d.id, fit: [...covers(d)].filter((i) => wanted.has(i)).length }));
  const ranks = new Map(scored.filter((s) => s.fit > 0).map((s) => [s.id, 1 + scored.filter((o) => o.fit > s.fit).length]));
  return present(ranks, wanted.size > 0, mustVisit);
}

/** Rank from the database function's answer: { saved, places: [{ id, rank }] }, nothing else about the crew. */
export function rankFromServer({ saved = false, places = [], mustVisit = null } = {}) {
  const ranks = new Map(places.filter((r) => CATALOGUE.some((d) => d.id === r.id)).map((r) => [r.id, Number(r.rank)]));
  return present(ranks, Boolean(saved), mustVisit);
}
