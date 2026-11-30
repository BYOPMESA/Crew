import { DESTINATIONS } from '../data/destinations.js';

// Rough budget bands from the crew's average budget (integer paise). Used only to rank, never shown as a price.
const TIERS = ['budget', 'mid', 'premium'];
export function crewTier(averageMinor) {
  if (averageMinor == null) return null;
  if (averageMinor <= 600_000) return 'budget'; // up to Rs 6,000
  if (averageMinor <= 1_200_000) return 'mid'; // up to Rs 12,000
  return 'premium';
}

const WEIGHTS = { interests: 0.5, vibe: 0.2, budget: 0.3 };
const count = (map, key) => Number(map?.[key] ?? 0);

/**
 * Rank the fixed local destination list for a crew. Inputs are aggregates only (never one person's answers):
 *   interests: { Beaches: 3, Cafes: 1 }   how many people picked each interest
 *   vibes:     { chill: 2, packed: 1 }     how many people chose each vibe
 *   averageMinor: crew average budget in paise, or null when it is not shown yet
 *   submitted: how many people have saved preferences
 * A part with no data is left out and the others are re-weighted, so a crew with no budget yet is ranked on
 * interests and vibe only. Ties keep the list order, so the result is deterministic.
 */
export function rankDestinations({ interests = {}, vibes = {}, averageMinor = null, submitted = 0 } = {}, limit = 5) {
  const people = Math.max(1, submitted);
  const interestTotal = Object.values(interests).reduce((a, b) => a + Number(b), 0);
  const vibeTotal = Object.values(vibes).reduce((a, b) => a + Number(b), 0);
  const tier = crewTier(averageMinor);
  const topVibe = Object.entries(vibes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const ranked = DESTINATIONS.map((d, order) => {
    const matched = d.interests.filter((i) => count(interests, i) > 0).sort((a, b) => count(interests, b) - count(interests, a));
    const parts = [];
    if (interestTotal > 0) {
      const sum = d.interests.reduce((a, i) => a + count(interests, i), 0);
      parts.push(['interests', Math.min(1, sum / (people * 3))]);
    }
    if (vibeTotal > 0) parts.push(['vibe', d.vibes.reduce((a, v) => a + count(vibes, v), 0) / vibeTotal]);
    if (tier) {
      const gap = TIERS.indexOf(tier) - TIERS.indexOf(d.tier); // >= 0: the crew can afford this band
      parts.push(['budget', gap >= 0 ? 1 : gap === -1 ? 0.4 : 0]);
    }
    const weight = parts.reduce((a, [k]) => a + WEIGHTS[k], 0);
    const score = weight ? parts.reduce((a, [k, v]) => a + WEIGHTS[k] * v, 0) / weight : 0;
    const byPart = Object.fromEntries(parts);

    const why = [];
    if (matched.length) why.push(`Matches your ${matched.slice(0, 2).join(' + ')} picks`);
    if (byPart.vibe >= 0.5 && topVibe && d.vibes.includes(topVibe)) why.push(`suits a ${topVibe} trip`);
    if (byPart.budget === 1) why.push("fits the crew's budget range");
    const line = why.length ? `${why[0]}${why.slice(1).map((w) => `, ${w}`).join('')}.` : 'A popular place to start.';
    return { id: d.id, name: d.name, photo: d.photo, why: line, score, order };
  });

  return ranked
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, Math.min(5, Math.max(3, limit)))
    .map(({ order, ...rest }) => rest);
}
