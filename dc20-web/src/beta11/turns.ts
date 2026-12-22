import { endTurn, type Book, type Hero } from './rules';
import type { Encounter, Slot } from './storage';

export function initiative(pcs: Hero[], enemyCount: number, assignments: Record<string, number> = {}): Slot[] {
  const enemiesFirst = pcs.filter((h) => h.conditions.includes('Surprised')).length * 2 >= pcs.length;
  const slot = (key: string, index: number) => Math.min(pcs.length - 1, assignments[key] ?? index % pcs.length);
  return pcs.flatMap((_, i) => {
    const pc: Slot = { team: 'PC', members: pcs.filter((h, j) => slot('PC' + h.id, j) === i).map((h) => h.id) };
    const foes: Slot = {
      team: 'Enemy',
      members: Array.from({ length: enemyCount }, (_, j) => j)
        .filter((j) => slot('Enemy' + j, j) === i)
        .map(String),
    };
    return enemiesFirst ? [foes, pc] : [pc, foes];
  });
}
export function advance(e: Encounter, heroes: Hero[], b: Book) {
  const active = e.order[e.turn];
  let turn = e.turn,
    round = e.round;
  do {
    turn = (turn + 1) % e.order.length;
    if (!turn) round++;
  } while (!e.order[turn].members.length && turn !== e.turn);
  const changed = heroes.map((h) => {
    if (active.team === 'PC' && active.members.includes(h.id)) h = endTurn(h, b);
    if (round !== e.round && e.order.some((x) => x.team === 'PC' && x.members.includes(h.id)))
      return { ...h, spent: { ...h.spent, AP: 0 } };
    return h;
  });
  return { encounter: { ...e, turn, round }, heroes: changed };
}
