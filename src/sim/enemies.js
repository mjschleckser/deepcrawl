/**
 * Enemies: what lives in the dungeon, how it gathers, and how it moves before anyone
 * fights it.
 *
 * The roster is data. Nothing here knows what a goblin is — which is what lets the
 * dungeon grow without the machinery moving.
 */

import { Attribute, targetWeight } from './party.js';
import { MAX_ENEMY_GROUP, EnemyRole } from './combat.js';
import { enemyDefinitions, encounterRules } from '../content/combatants.js';
import { hasLineOfSight } from './sight.js';
import { STEP_DELTA, Direction, EdgeKind, contains, getEdge, isEdgeOpen } from './floor.js';
import { makeRng } from './rng.js';

export { EnemyRole };

/**
 * Everything that lives in the dungeon, read from its own authored files rather than
 * written here: adding a monster is adding a file, and naming a new family in it is
 * that family begun.
 *
 * @spec ENEMY-ROSTER-004
 * @spec ENEMY-ROSTER-005
 * @spec ENEMY-ROSTER-013
 */
export const ROSTER = enemyDefinitions();

/** The encounter budget and what a point is worth, as authored. */
export const ENCOUNTER_RULES = encounterRules();

/** How far a roamer notices the party, regardless of light. */
export const NOTICE_RANGE = 4;

/** Ticks of certainty a roamer holds after losing sight of the party. */
export const AWARENESS_TICKS = 40;

/** Bounds on how long anything takes to cross a tile. */
export const MIN_CROSSING = 5;
export const MAX_CROSSING = 10;

/** Tries at finding a tile for a band before its placement is given up on. */
export const PLACEMENT_ATTEMPTS = 8;

/**
 * Ticks to cross one tile, from Dexterity. Quicker is cheaper, bounded at both ends so
 * nothing is ever twice the speed of anything else.
 *
 * @spec ENEMY-MOVE-001
 */
export function crossingCost(dexterity) {
  const span = MAX_CROSSING - MIN_CROSSING;
  const scaled = MAX_CROSSING - Math.round(((dexterity - 6) / 12) * span);
  return Math.min(MAX_CROSSING, Math.max(MIN_CROSSING, scaled));
}

export function noticeRange() {
  return NOTICE_RANGE;
}

/**
 * What a floor's encounter may spend: the first floor's budget, and a further step for
 * every floor below it.
 *
 * @spec ENEMY-BAND-001
 */
export function encounterBudget(floorNumber, rules = ENCOUNTER_RULES) {
  return rules.budget.firstFloor + rules.budget.perFloor * (Math.max(1, floorNumber) - 1);
}

/** Each family's members, in a fixed order so a seed always draws the same thing. */
function familiesOf(roster) {
  const families = new Map();
  const byId = Object.values(roster).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const definition of byId) {
    if (!families.has(definition.family)) families.set(definition.family, []);
    families.get(definition.family).push(definition);
  }
  return new Map([...families].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * Spend a floor's budget on one family: choose a family that can field anything here,
 * then draw what the remainder still affords until nothing more fits. No family that
 * can field anything means no band at all.
 *
 * @spec ENEMY-BAND-001
 * @spec ENEMY-BAND-002
 * @spec ENEMY-BAND-003
 * @spec ENEMY-BAND-005
 * @spec ENEMY-BAND-008
 * @spec ENEMY-BAND-009
 * @spec ENEMY-BAND-010
 * @spec ENEMY-BAND-011
 * @spec ENEMY-ROSTER-003
 */
export function assembleBand({
  floorNumber, rng, roster = ROSTER, rules = ENCOUNTER_RULES, limit = MAX_ENEMY_GROUP,
}) {
  const budget = encounterBudget(floorNumber, rules);
  const eligible = [...familiesOf(roster)]
    .filter(([, members]) => Math.min(...members.map((m) => m.points)) <= budget);
  if (eligible.length === 0) return null;

  const [family, candidates] = rng.pick(eligible);
  const members = [];
  let remaining = budget;
  while (members.length < limit) {
    const affordable = candidates.filter((m) => m.points <= remaining);
    if (affordable.length === 0) break;
    const definition = rng.pick(affordable);
    remaining -= definition.points;
    // A flat band: its members have no arrangement among themselves, only an order
    // in a list, because a fight has nowhere to stand.
    members.push({ ...definition, instanceId: `${definition.id}-${members.length}` });
  }
  return { name: family, family, members };
}

/**
 * The Dexterity a band roams at, which is its slowest member's: a band moves as one
 * thing, so nothing in it outpaces the rest.
 *
 * @spec ENEMY-MOVE-001
 */
export function bandDexterity(band) {
  const scores = (band?.members ?? []).map((m) => m.attributes?.[Attribute.DEXTERITY] ?? 10);
  return scores.length > 0 ? Math.min(...scores) : 10;
}

/**
 * @spec ENEMY-ROSTER-001
 */
export function createRoamer({ id, floorId, x, y, band, dexterity = bandDexterity(band), rng = makeRng(1) }) {
  return {
    id, floorId, x, y, band, dexterity,
    crossing: crossingCost(dexterity),
    banked: 0,
    awareness: 0,
    rng,
    contacted: false,
  };
}

export const awarenessOf = (roamer) => roamer.awareness;
export const isAware = (roamer) => roamer.awareness > 0;

/**
 * An escape breaks the chase: the roamer no longer knows where the party went.
 *
 * @spec ENEMY-AWARE-007
 */
export function forgetParty(roamer) {
  return { ...roamer, awareness: 0 };
}

/**
 * Whether a roamer can see the party, by the same opacity rules the party's own sight
 * uses: a wall or a closed door between them hides the party.
 *
 * @spec ENEMY-AWARE-006
 */
export function roamerSees(roamer, floor, party) {
  return hasLineOfSight(new Set(), floor, { x: roamer.x, y: roamer.y }, party);
}

const chebyshev = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * What stops a roamer: a wall, or a door that stands closed.
 *
 * @spec ENEMY-MOVE-007
 */
function blocksRoamer(floor, x, y, direction) {
  const kind = getEdge(floor, x, y, direction);
  if (kind === EdgeKind.WALL) return true;
  if (kind === EdgeKind.DOOR || kind === EdgeKind.LOCKED_DOOR) {
    return !isEdgeOpen(floor, x, y, direction);
  }
  return false;
}

function stepToward(roamer, floor, party, blocked) {
  // Close the larger gap first; it makes a pursuer read as heading for you.
  const dx = Math.sign(party.x - roamer.x);
  const dy = Math.sign(party.y - roamer.y);
  const preferred = Math.abs(party.x - roamer.x) >= Math.abs(party.y - roamer.y)
    ? [dx !== 0 && (dx > 0 ? Direction.EAST : Direction.WEST), dy !== 0 && (dy > 0 ? Direction.SOUTH : Direction.NORTH)]
    : [dy !== 0 && (dy > 0 ? Direction.SOUTH : Direction.NORTH), dx !== 0 && (dx > 0 ? Direction.EAST : Direction.WEST)];

  for (const direction of preferred) {
    if (!direction) continue;
    if (blocked(roamer.x, roamer.y, direction)) continue;
    const { dx: sx, dy: sy } = STEP_DELTA[direction];
    if (!contains(floor, roamer.x + sx, roamer.y + sy)) continue;
    return { x: roamer.x + sx, y: roamer.y + sy };
  }
  return null;
}

function stepAdrift(roamer, floor, blocked, avoid = null) {
  const directions = roamer.rng.shuffle(Object.values(Direction));
  for (const direction of directions) {
    if (blocked(roamer.x, roamer.y, direction)) continue;
    const { dx, dy } = STEP_DELTA[direction];
    const to = { x: roamer.x + dx, y: roamer.y + dy };
    if (!contains(floor, to.x, to.y)) continue;
    if (avoid && to.x === avoid.x && to.y === avoid.y) continue;
    return to;
  }
  return null;
}

/**
 * Move a roamer off the tile the party is on, to any tile beside it that it could
 * travel to. Nothing shares a tile with the party, and a placement made before the
 * party's own tile was settled is the one case that has to be corrected rather than
 * prevented.
 *
 * @spec ENEMY-CONTACT-006
 */
export function giveGround(roamer, floor, party) {
  if (roamer.x !== party.x || roamer.y !== party.y) return roamer;
  const aside = stepAdrift(roamer, floor, (x, y, d) => blocksRoamer(floor, x, y, d), party);
  return aside ? { ...roamer, x: aside.x, y: aside.y } : roamer;
}

/**
 * Hand a roamer the ticks a party's step consumed, and let it spend them.
 *
 * Nothing moves once per party step. A roamer quicker than the party moves more than
 * once; a slower one waits through several, which is what lets a fast party outrun a
 * slow pursuer rather than merely staying ahead of it.
 *
 * @spec ENEMY-AWARE-001
 * @spec ENEMY-AWARE-003
 * @spec ENEMY-AWARE-004
 * @spec ENEMY-AWARE-005
 * @spec ENEMY-MOVE-002
 * @spec ENEMY-MOVE-003
 * @spec ENEMY-MOVE-004
 * @spec ENEMY-MOVE-005
 * @spec ENEMY-MOVE-006
 * @spec ENEMY-MOVE-007
 * @spec ENEMY-MOVE-008
 * @spec ENEMY-CONTACT-001
 * @spec ENEMY-CONTACT-002
 * @spec ENEMY-CONTACT-005
 */
export function giveTicks(roamer, ticks, { floor, party }) {
  const blocked = (x, y, direction) => blocksRoamer(floor, x, y, direction);

  const next = { ...roamer, contacted: false };

  // Proximity alone, walls or no walls: a roamer can hear a party it cannot see.
  if (chebyshev(next, party) <= NOTICE_RANGE) {
    next.awareness = AWARENESS_TICKS;
  } else if (roamerSees(next, floor, party) && next.awareness > 0) {
    // Certainty does not run down while they are being watched.
    next.awareness = AWARENESS_TICKS;
  } else {
    next.awareness = Math.max(0, next.awareness - ticks);
  }

  next.banked += ticks;

  // The party may have arrived on top of the roamer by a route they could not refuse —
  // a pit, or a stair. Nothing shares a tile with the party, so the band gives ground,
  // and the arrival is contact.
  if (next.x === party.x && next.y === party.y) {
    next.contacted = true;
    const aside = stepAdrift(next, floor, blocked, party);
    if (aside) {
      next.x = aside.x;
      next.y = aside.y;
    }
    return next;
  }

  while (next.banked >= next.crossing) {
    next.banked -= next.crossing;
    const destination = isAware(next)
      ? stepToward(next, floor, party, blocked)
      : stepAdrift(next, floor, blocked);
    if (!destination) break;

    // Reaching the party is the encounter, not a tile to stand on. Holding the ground
    // it already had is what lets a party outwalk anything no quicker than they are:
    // a pursuer spends its ticks arriving where they last stood, never on them.
    if (destination.x === party.x && destination.y === party.y) {
      next.contacted = true;
      break;
    }

    next.x = destination.x;
    next.y = destination.y;
  }

  return next;
}

/**
 * Choose somebody to attack, drawn from everyone still able to act.
 *
 * Spread rather than fixed: with nobody shielded by anybody, a band that always struck
 * whoever was listed first would delete one character before the second had acted,
 * which is arithmetic rather than difficulty. Aiming at the weakest is a real
 * behaviour and belongs with the rest of enemy intelligence, not here.
 *
 * @spec ENEMY-FIGHT-005
 * @spec ENEMY-FIGHT-006
 * @spec ENEMY-FIGHT-007
 */
export function selectEnemyTarget(role, candidates, rng) {
  if (candidates.length === 0) return null;
  // Everyone is in the draw; a fighter's Ironclad only makes them likelier.
  return rng.weighted(candidates, targetWeight);
}

/**
 * What refills a floor's rooms. Occupants only — never a word about construction.
 *
 * @spec ENEMY-STOCK-001
 * @spec ENEMY-STOCK-002
 * @spec ENEMY-CONTACT-006
 */
export function occupantsFor({
  floorId, floorNumber = 1, rooms, rng, count, avoid = null, idPrefix = `${floorId}-roamer-`,
}) {
  const occupants = [];
  for (let i = 0; i < count && rooms.length > 0; i++) {
    let tile = null;
    // Nothing is placed where the party stands, so a floor re-stocking around them
    // cannot hand back a band already on top of them.
    for (let attempt = 0; attempt < PLACEMENT_ATTEMPTS && tile === null; attempt++) {
      const room = rng.pick(rooms);
      const candidate = {
        x: room.x + rng.int(0, room.width - 1),
        y: room.y + rng.int(0, room.height - 1),
      };
      if (!avoid || candidate.x !== avoid.x || candidate.y !== avoid.y) tile = candidate;
    }
    if (!tile) continue;

    // Assembled to this floor's own budget, whether it is a first stocking or a later one.
    const band = assembleBand({ floorNumber, rng });
    if (!band) continue;
    occupants.push({ id: `${idPrefix}${i}`, floorId, ...tile, band });
  }
  return occupants;
}
