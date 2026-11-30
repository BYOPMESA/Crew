import { BLOCKS, activitiesFor } from '../data/activities.js';
import { destinationByName } from '../data/destinations.js';

export class PlanError extends Error {
  constructor(code, message, status = 422) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const OPTIONS_PER_BLOCK = { chill: 2, balanced: 2, packed: 3 };
const DAY_MS = 86_400_000;
const utc = (iso) => Date.parse(`${iso}T00:00:00Z`);

export function crewVibe(vibes = {}) {
  const ranked = Object.entries(vibes).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!ranked.length || (ranked[1] && ranked[1][1] === ranked[0][1])) return 'balanced';
  return ranked[0][0];
}

/**
 * Day-by-day plan from the saved destination, dates, vibe and interests, using only the local list in
 * server/data/activities.js. Nothing is invented: a destination we have no data for is refused, not guessed.
 * Each time block offers a few options (flexible plan); the organiser picks which ones the crew goes with.
 */
export function buildPlan({ destination, startDate, endDate, vibes = {}, interests = {}, submitted = 0, now = () => new Date() }) {
  const dest = destinationByName(destination);
  if (!destination?.trim()) throw new PlanError('destination_needed', 'Choose a destination first.');
  if (!startDate || !endDate) throw new PlanError('dates_needed', 'Set the trip dates first.');
  const pool = dest ? activitiesFor(dest.id) : [];
  if (!dest || pool.length === 0) {
    throw new PlanError('no_local_data', `We do not have suggestions for ${destination.trim()} yet, so we will not make one up. Try one of the listed destinations.`);
  }

  const nights = Math.round((utc(endDate) - utc(startDate)) / DAY_MS);
  const dayCount = Math.min(7, Math.max(1, nights));
  const vibe = crewVibe(vibes);
  const perBlock = OPTIONS_PER_BLOCK[vibe];
  const score = (a) => a.tags.reduce((sum, t) => sum + Number(interests[t] ?? 0), 0);

  const byBlock = Object.fromEntries(
    BLOCKS.map((b) => [b, pool.filter((a) => a.block === b).map((a, i) => ({ a, i })).sort((x, y) => score(y.a) - score(x.a) || x.i - y.i).map((x) => x.a)]),
  );

  const days = Array.from({ length: dayCount }, (_, d) => {
    const blocks = {};
    for (const block of BLOCKS) {
      const list = byBlock[block];
      const picked = [];
      for (let k = 0; picked.length < Math.min(perBlock, list.length); k += 1) {
        const a = list[(d * perBlock + k) % list.length];
        if (!picked.includes(a)) picked.push(a);
      }
      blocks[block] = picked.map(({ id, title, tags }) => ({ id, title, tags }));
    }
    return { day: d + 1, date: new Date(utc(startDate) + d * DAY_MS).toISOString().slice(0, 10), blocks };
  });

  const used = new Set(days.flatMap((day) => BLOCKS.flatMap((b) => day.blocks[b].flatMap((o) => o.tags))));
  const matched = Object.keys(interests).filter((i) => Number(interests[i]) > 0 && used.has(i));
  const why = [
    matched.length ? `Includes ${matched.slice(0, 3).join(', ')} picks from the crew.` : 'No interests are saved yet, so these are general suggestions.',
    `${vibe[0].toUpperCase()}${vibe.slice(1)} pace: ${perBlock} options in each time block.`,
  ];
  return { version: 1, generated_at: now().toISOString(), destination: dest.name, vibe, days, selected: {}, why, basis: { submitted } };
}

/** Return a copy of the plan with `optionId` chosen for that day and block (null clears it). */
export function selectOption(plan, day, block, optionId) {
  const d = plan.days.find((x) => x.day === day);
  if (!d || !BLOCKS.includes(block)) throw new PlanError('bad_slot', 'That day or time block is not in the plan.', 400);
  if (optionId !== null && !d.blocks[block].some((o) => o.id === optionId)) {
    throw new PlanError('bad_option', 'That option is not offered in this time block.', 400);
  }
  const selected = { ...plan.selected };
  const key = `${day}.${block}`;
  if (optionId === null) delete selected[key];
  else selected[key] = optionId;
  return { ...plan, selected };
}
