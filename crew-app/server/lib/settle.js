// Settle-up maths. Everything is integer paise: no floats, so the books always balance to exactly zero.

/**
 * Net balance per person: positive means the crew owes them, negative means they owe the crew.
 *   + what they paid for the crew, - their share of every expense,
 *   + what they have paid back, - what they have been paid back (settlements marked "paid").
 */
export function balancesFrom({ members, expenses, splits, settlements = [] }) {
  const net = Object.fromEntries(members.map((id) => [id, 0]));
  const add = (id, v) => {
    net[id] = (net[id] ?? 0) + v;
  };
  for (const e of expenses) add(e.payer_id, Number(e.amount_minor));
  for (const s of splits) add(s.user_id, -Number(s.share_minor));
  for (const s of settlements.filter((x) => x.status === 'paid')) {
    add(s.from_user, Number(s.amount_minor));
    add(s.to_user, -Number(s.amount_minor));
  }
  return net;
}

function payGroup(people) {
  const debtors = people.filter(([, v]) => v < 0).map(([id, v]) => ({ id, left: -v })).sort((a, b) => b.left - a.left || (a.id < b.id ? -1 : 1));
  const creditors = people.filter(([, v]) => v > 0).map(([id, v]) => ({ id, left: v })).sort((a, b) => b.left - a.left || (a.id < b.id ? -1 : 1));
  const payments = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].left, creditors[j].left);
    payments.push({ from: debtors[i].id, to: creditors[j].id, amount_minor: amount });
    debtors[i].left -= amount;
    creditors[j].left -= amount;
    if (debtors[i].left === 0) i += 1;
    if (creditors[j].left === 0) j += 1;
  }
  return payments;
}

/**
 * The fewest payments that settle everyone. Splitting the crew into as many independent groups as possible whose
 * balances each add up to zero is what minimises the count (a group of k people needs at most k-1 payments), so
 * for up to 20 people that split is found exactly (bitmask search); beyond that a greedy match is used.
 */
export function minimalPayments(balances) {
  const people = Object.entries(balances).filter(([, v]) => v !== 0).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (!people.length) return [];
  if (people[0] && people.reduce((a, [, v]) => a + v, 0) !== 0) throw new RangeError('balances must add up to zero');
  const n = people.length;
  if (n > 20) return payGroup(people);

  const full = (1 << n) - 1;
  const sum = new Float64Array(full + 1);
  const best = new Int8Array(full + 1);
  for (let m = 1; m <= full; m += 1) {
    const low = 31 - Math.clz32(m & -m);
    sum[m] = sum[m & (m - 1)] + people[low][1];
  }
  for (let m = 1; m <= full; m += 1) {
    let top = 0;
    for (let i = 0; i < n; i += 1) if (m & (1 << i)) top = Math.max(top, best[m ^ (1 << i)]);
    best[m] = top + (sum[m] === 0 ? 1 : 0);
  }
  // Walk back from everyone to nobody along a path that keeps the group count; zero-sum masks on it are group edges.
  const edges = [full];
  let m = full;
  while (m) {
    const want = best[m] - (sum[m] === 0 ? 1 : 0);
    let next = -1;
    for (let i = 0; i < n; i += 1) if (m & (1 << i) && best[m ^ (1 << i)] === want) { next = m ^ (1 << i); break; }
    m = next;
    if (sum[m] === 0) edges.push(m);
  }
  const payments = [];
  for (let k = 0; k < edges.length - 1; k += 1) {
    const group = [];
    for (let i = 0; i < n; i += 1) if (edges[k] & ~edges[k + 1] & (1 << i)) group.push(people[i]);
    payments.push(...payGroup(group));
  }
  return payments;
}
