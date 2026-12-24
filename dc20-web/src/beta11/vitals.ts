import { stats, longRest, type Book, type Hero } from './rules';

// Only crossing the threshold adds Exhaustion. Remaining at negative HP or
// rehydrating an existing save must never apply the penalty a second time.
export function reconcileVitals(before: Hero, next: Hero, b: Book): Hero {
  const previous = stats(before, b);
  const s = stats(next, b);
  let conditions = next.conditions;
  if (!previous.onDoor && s.onDoor) conditions = [...conditions, 'Exhausted X'];
  if (!s.onDoor && next.deathUnconscious) conditions = conditions.filter((c) => c !== 'Unconscious');
  const states = { ...next.featureStates };
  if (conditions.includes('Unconscious') || s.dead) delete states.rage;
  if (conditions.includes('Dazed X') && !s.immunity('Dazed X')) {
    for (const key of Object.keys(states)) if (key.startsWith('power.sustain.')) delete states[key];
  }
  // When a temporary AP reduction expires, the maximum returns immediately,
  // but lost points are not refunded until turn end (p. 178).
  const spent = { ...next.spent };
  if (s.max.AP > previous.max.AP) spent.AP = Math.max(spent.AP ?? 0, s.max.AP - previous.current('AP'));
  return {
    ...next,
    spent,
    conditions,
    featureStates: states,
    deathUnconscious: Boolean(next.deathUnconscious && s.onDoor && conditions.includes('Unconscious')),
  };
}

export function setHealth(h: Hero, b: Book, hp: number) {
  const s = stats(h, b);
  return reconcileVitals(h, { ...h, spent: { ...h.spent, HP: Math.max(0, s.max.HP - Math.max(-99, hp)) } }, b);
}

export function takeDamage(h: Hero, b: Book, amount: number) {
  const absorbed = Math.min(h.temporaryHP ?? 0, amount);
  return {
    ...setHealth(h, b, stats(h, b).current('HP') - amount + absorbed),
    temporaryHP: (h.temporaryHP ?? 0) - absorbed,
  };
}

export function heal(h: Hero, b: Book, amount: number) {
  const s = stats(h, b);
  return setHealth(h, b, s.current('HP') + Math.max(0, amount - s.healingPenalty));
}

export function spendRest(h: Hero, b: Book, points: number) {
  const s = stats(h, b);
  const cost = Math.min(s.current('Rest'), Math.max(0, Math.floor(points)));
  if (cost <= s.healingPenalty || s.current('HP') >= s.max.HP) return h;
  return heal({ ...h, spent: { ...h.spent, Rest: (h.spent.Rest ?? 0) + cost } }, b, cost);
}

export function rest(h: Hero, kind: 'Short' | 'Half long' | 'Long' | 'Full'): Hero {
  if (kind === 'Long' || kind === 'Full') {
    const next = longRest(h);
    if (kind === 'Full') next.conditions = next.conditions.filter((c) => c !== 'Exhausted X');
    return next;
  }
  if (kind === 'Short' && (h.spent.shortRests ?? 0) >= 2) return h;
  return {
    ...h,
    spent: {
      ...h.spent,
      SP: 0,
      AP: 0,
      ...(kind === 'Short' ? { shortRests: (h.spent.shortRests ?? 0) + 1 } : { Rest: 0 }),
    },
  };
}

export function deathSave(h: Hero, b: Book, die: number) {
  const s = stats(h, b);
  if (!s.onDoor || s.dead) return h;
  if (die === 20) return setHealth(h, b, 1);
  const total = die + s.saveBonus - s.exhaustion;
  if (total >= 15) return heal(h, b, 1);
  if (total >= 10) return h;
  const conditions = [...h.conditions, 'Bleeding X'];
  if (total <= 5) conditions.push('Bleeding X');
  const unconscious = die === 1 && !conditions.includes('Unconscious');
  if (unconscious) conditions.push('Unconscious');
  return reconcileVitals(h, { ...h, conditions, deathUnconscious: unconscious || h.deathUnconscious }, b);
}

export function startTurn(h: Hero, b: Book, fireDamage = stats(h, b).stacks('Burning X')) {
  return takeDamage(h, b, stats(h, b).stacks('Bleeding X') + Math.max(0, fireDamage));
}
