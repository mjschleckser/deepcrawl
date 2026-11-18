import { describe, it, expect } from 'vitest';
import { makeRng } from './rng.js';
import { createFloor, setEdge, EdgeKind, Direction } from './floor.js';
import { totalLevel } from './party.js';
import { MAX_ENEMY_GROUP } from './combat.js';
import { armourOf } from './items.js';
import {
  ROSTER, EnemyRole,
  assembleBand, encounterBudget, createRoamer, crossingCost, noticeRange,
  giveTicks, roamerSees, awarenessOf, isAware, forgetParty,
  selectEnemyTarget, occupantsFor,
} from './enemies.js';

// An open 11x11 room, so movement has somewhere to go.
const openFloor = (id = 'f1', size = 11) => createFloor({ id, width: size, height: size });

// A one-wide north-south corridor at x=5, so line of sight can be broken deliberately.
function corridorFloor() {
  const floor = openFloor();
  for (let y = 0; y < 11; y++) {
    setEdge(floor, 5, y, Direction.WEST, EdgeKind.WALL);
    setEdge(floor, 5, y, Direction.EAST, EdgeKind.WALL);
  }
  return floor;
}

describe('the roster', () => {
  // @spec ENEMY-ROSTER-001
  // @spec ENEMY-ROSTER-002
  // @spec ENEMY-ROSTER-003
  it("gives every enemy a character's fields, a family, points, and exactly one role", () => {
    for (const enemy of Object.values(ROSTER)) {
      expect(enemy.id).toBeTruthy();
      expect(enemy.name).toBeTruthy();
      expect(enemy.family).toBeTruthy();
      expect(Number.isInteger(enemy.points)).toBe(true);
      expect(Object.values(EnemyRole)).toContain(enemy.role);
      expect(enemy.row).toBeUndefined();
      expect(Object.keys(enemy.attributes)).toHaveLength(5);
      expect(Object.keys(enemy.ranks).length).toBeGreaterThan(0);
      expect(enemy.attack).toMatchObject({ baseDamage: expect.any(Number) });
      for (const field of ['maxHitPoints', 'hitPoints', 'armour', 'potValue']) {
        expect(typeof enemy[field]).toBe('number');
      }
    }
  });

  // @spec ENEMY-ROSTER-009
  it('gives an enemy no class at all', () => {
    for (const enemy of Object.values(ROSTER)) expect(enemy.characterClass).toBeUndefined();
  });

  // @spec ENEMY-ROSTER-010
  it("sums an enemy's level from its ranks, as a character's is summed", () => {
    const summed = Object.values(ROSTER.GOBLIN_WARRIOR.ranks).reduce((a, b) => a + b, 0);

    expect(totalLevel(ROSTER.GOBLIN_WARRIOR)).toBe(summed);
    expect(totalLevel(ROSTER.GOBLIN_SHAMAN)).toBeGreaterThan(totalLevel(ROSTER.GOBLIN_SCOUT));
  });

  // @spec ENEMY-ROSTER-004
  it('holds the goblin family: a scout, a warrior, and a shaman', () => {
    const goblins = { GOBLIN_SCOUT: EnemyRole.RANGED, GOBLIN_WARRIOR: EnemyRole.MELEE, GOBLIN_SHAMAN: EnemyRole.CASTER };
    for (const [id, role] of Object.entries(goblins)) {
      expect(ROSTER[id]).toMatchObject({ family: 'GOBLIN', role, loot: id.toLowerCase() });
    }
    expect(Object.values(ROSTER).filter((e) => e.family === 'GOBLIN')).toHaveLength(3);
  });

  // @spec ENEMY-ROSTER-013
  it('holds the undead family: a lurker, a warrior, an archer, a stalker, and a mage', () => {
    const undead = {
      ZOMBIE_LURKER: EnemyRole.MELEE,
      SKELETON_WARRIOR: EnemyRole.MELEE,
      SKELETON_ARCHER: EnemyRole.RANGED,
      GHOUL_STALKER: EnemyRole.MELEE,
      SKELETON_MAGE: EnemyRole.CASTER,
    };
    for (const [id, role] of Object.entries(undead)) {
      expect(ROSTER[id]).toMatchObject({ family: 'UNDEAD', role, loot: 'undead' });
    }
    expect(Object.values(ROSTER).filter((e) => e.family === 'UNDEAD')).toHaveLength(5);
  });

  // @spec ENEMY-ROSTER-007
  it("takes an enemy's armour as authored", () => {
    const { SKELETON_WARRIOR: skeleton, GOBLIN_WARRIOR: goblin } = ROSTER;

    expect(armourOf(goblin)).toBe(2);
    // A skeleton turns aside far more of every blow than a goblin does.
    expect(armourOf(skeleton)).toBeGreaterThan(armourOf(goblin) * 2);
  });

  // @spec ENEMY-ROSTER-008
  it('is worth fourteen to the pot for every point', () => {
    for (const enemy of Object.values(ROSTER)) expect(enemy.potValue).toBe(enemy.points * 14);
  });

  // @spec ENEMY-ROSTER-005
  it('holds no behaviour peculiar to any named enemy', () => {
    // Every roster entry is plain data: nothing callable hides on it.
    for (const enemy of Object.values(ROSTER)) {
      for (const value of Object.values(enemy)) {
        expect(typeof value).not.toBe('function');
      }
    }
  });
});

describe('encounters', () => {
  // A roster made for the arithmetic: two families, and one point costs one.
  const member = (id, family, points) => ({ id, name: id, family, points, attributes: { DEXTERITY: 10 } });
  const roster = {
    ONE: member('ONE', 'SMALL', 1),
    THREE: member('THREE', 'SMALL', 3),
    FIVE: member('FIVE', 'BIG', 5),
    NINE: member('NINE', 'BIG', 9),
  };
  const rules = { budget: { firstFloor: 6, perFloor: 2 }, potPerPoint: 14 };
  const band = (floorNumber, seed, over = {}) => assembleBand({ floorNumber, rng: makeRng(seed), roster, rules, ...over });
  const spent = (b) => b.members.reduce((sum, m) => sum + m.points, 0);

  // @spec ENEMY-BAND-001
  it('budgets six points on the first floor and two more on each floor below', () => {
    expect(encounterBudget(1, rules)).toBe(6);
    expect(encounterBudget(2, rules)).toBe(8);
    expect(encounterBudget(4, rules)).toBe(12);
    expect(encounterBudget(1)).toBe(6);
  });

  // @spec ENEMY-BAND-002
  it('chooses among the families that can field anything, each alike', () => {
    const tiny = { budget: { firstFloor: 3, perFloor: 0 }, potPerPoint: 14 };
    // Nothing in BIG fits three points, so every band is SMALL.
    for (let seed = 1; seed < 30; seed++) expect(band(1, seed, { rules: tiny }).family).toBe('SMALL');

    const families = new Set();
    for (let seed = 1; seed < 30; seed++) families.add(band(1, seed).family);
    expect(families).toEqual(new Set(['SMALL', 'BIG']));
  });

  // @spec ENEMY-BAND-009
  // @spec ENEMY-BAND-010
  it('draws only from its family, only what it can afford, until nothing more fits', () => {
    for (let seed = 1; seed < 60; seed++) {
      for (const floorNumber of [1, 2, 3, 4]) {
        const b = band(floorNumber, seed);
        const budget = encounterBudget(floorNumber, rules);
        expect(b.members.every((m) => m.family === b.family)).toBe(true);
        expect(spent(b)).toBeLessThanOrEqual(budget);
        // Stopped because nothing the family holds fits what is left.
        const cheapest = Math.min(...Object.values(roster).filter((m) => m.family === b.family).map((m) => m.points));
        expect(budget - spent(b)).toBeLessThan(cheapest);
      }
    }
  });

  // @spec ENEMY-BAND-009
  it('varies which members it draws from the seed', () => {
    const mixes = new Set();
    for (let seed = 1; seed < 60; seed++) {
      const b = band(2, seed);
      if (b.family === 'SMALL') mixes.add(b.members.map((m) => m.id).sort().join());
    }
    expect(mixes.size).toBeGreaterThan(1);
  });

  // @spec ENEMY-BAND-011
  it('assembles no band when no family has anything the budget affords', () => {
    const none = { budget: { firstFloor: 0, perFloor: 0 }, potPerPoint: 14 };
    expect(band(1, 1, { rules: none })).toBeNull();
  });

  // @spec ENEMY-BAND-003
  it('assembles an identical band from an identical seed, floor and roster', () => {
    expect(band(3, 88)).toEqual(band(3, 88));
  });

  // @spec ENEMY-BAND-008
  it('assembles a flat band, its members arranged not at all', () => {
    const b = band(4, 5);
    expect(b.members.length).toBeGreaterThan(1);
    for (const m of b.members) expect(m.row).toBeUndefined();
    // Two of the same enemy are two enemies.
    expect(new Set(b.members.map((m) => m.instanceId)).size).toBe(b.members.length);
  });

  // @spec ENEMY-BAND-005
  // @spec ENEMY-BAND-010
  it('never exceeds the limit on an enemy group', () => {
    const vast = { budget: { firstFloor: 500, perFloor: 0 }, potPerPoint: 14 };
    const swarm = assembleBand({ floorNumber: 1, rng: makeRng(1), roster: { ONE: roster.ONE }, rules: vast });

    expect(swarm.members.length).toBe(MAX_ENEMY_GROUP);
  });

  it('fields the authored families on the first floor', () => {
    const families = new Set();
    for (let seed = 1; seed < 40; seed++) families.add(assembleBand({ floorNumber: 1, rng: makeRng(seed) }).family);
    expect(families).toEqual(new Set(['GOBLIN', 'UNDEAD']));
  });
});

describe('awareness', () => {
  const roamerAt = (x, y, over = {}) =>
    createRoamer({ id: 'r1', floorId: 'f1', x, y, band: assembleBand({ floorNumber: 1, rng: makeRng(2) }), ...over });

  // @spec ENEMY-AWARE-001
  it('notices the party once it is close enough', () => {
    const floor = openFloor();
    const far = roamerAt(0, 0);
    const near = roamerAt(5, 5);

    expect(isAware(giveTicks(far, 0, { floor, party: { x: 10, y: 10 } }))).toBe(false);
    expect(isAware(giveTicks(near, 0, { floor, party: { x: 5, y: 6 } }))).toBe(true);
  });

  // @spec ENEMY-AWARE-003
  it('stays certain while the party is in sight, however long the chase runs', () => {
    const floor = openFloor();
    let roamer = giveTicks(roamerAt(5, 5), 0, { floor, party: { x: 5, y: 6 } });
    const full = awarenessOf(roamer);

    for (let i = 0; i < 20; i++) {
      roamer = giveTicks(roamer, 8, { floor, party: { x: roamer.x, y: roamer.y + 1 } });
    }

    expect(awarenessOf(roamer)).toBe(full);
    expect(isAware(roamer)).toBe(true);
  });

  // @spec ENEMY-AWARE-004
  // @spec ENEMY-AWARE-005
  it('forgets the party once sight is broken and enough ticks pass', () => {
    const floor = corridorFloor();
    // Aware, then the party leaves the corridor entirely.
    let roamer = giveTicks(roamerAt(5, 8), 0, { floor, party: { x: 5, y: 7 } });
    expect(isAware(roamer)).toBe(true);

    const hidden = { x: 0, y: 0 };
    let decayed = awarenessOf(roamer);
    for (let i = 0; i < 30 && isAware(roamer); i++) {
      roamer = giveTicks(roamer, 8, { floor, party: hidden });
      expect(awarenessOf(roamer)).toBeLessThanOrEqual(decayed);
      decayed = awarenessOf(roamer);
    }

    expect(isAware(roamer)).toBe(false);
  });

  // @spec ENEMY-AWARE-006
  it('cannot see the party through a wall or a closed door', () => {
    const floor = openFloor();
    const roamer = roamerAt(5, 5);
    const party = { x: 5, y: 3 };
    expect(roamerSees(roamer, floor, party)).toBe(true);

    for (const kind of [EdgeKind.WALL, EdgeKind.DOOR]) {
      const blocked = openFloor();
      setEdge(blocked, 5, 4, Direction.NORTH, kind);
      expect(roamerSees(roamer, blocked, party)).toBe(false);
    }
  });

  // @spec ENEMY-AWARE-006
  it('sees through a door that stands open', () => {
    const floor = openFloor();
    setEdge(floor, 5, 4, Direction.NORTH, EdgeKind.DOOR, { open: true });

    expect(roamerSees(roamerAt(5, 5), floor, { x: 5, y: 3 })).toBe(true);
  });

  // @spec ENEMY-AWARE-007
  it('forgets the party when they escape an encounter with it', () => {
    const floor = openFloor();
    const roamer = giveTicks(roamerAt(5, 5), 0, { floor, party: { x: 5, y: 6 } });
    expect(isAware(roamer)).toBe(true);

    expect(isAware(forgetParty(roamer))).toBe(false);
  });
});

describe('movement', () => {
  const band = () => assembleBand({ floorNumber: 1, rng: makeRng(2) });
  const roamer = (over = {}) => createRoamer({ id: 'r1', floorId: 'f1', x: 5, y: 8, band: band(), ...over });

  // @spec ENEMY-MOVE-001
  it('costs fewer ticks to cross a tile the quicker the enemy', () => {
    expect(crossingCost(16)).toBeLessThan(crossingCost(6));
  });

  // @spec ENEMY-MOVE-001
  it('moves a band at the pace of its slowest member', () => {
    const { GHOUL_STALKER: ghoul, ZOMBIE_LURKER: zombie } = ROSTER;
    const pack = { family: 'UNDEAD', members: [ghoul, zombie, ghoul] };
    const mixed = createRoamer({ id: 'r', floorId: 'f1', x: 1, y: 1, band: pack });

    expect(mixed.crossing).toBe(crossingCost(zombie.attributes.DEXTERITY));
    expect(mixed.crossing).toBeGreaterThan(crossingCost(ghoul.attributes.DEXTERITY));
  });

  // @spec ENEMY-MOVE-002
  // @spec ENEMY-MOVE-005
  it('closes on the party when it can afford to move', () => {
    const floor = corridorFloor();
    const chaser = roamer({ dexterity: 12 });
    const before = chaser.y;

    const moved = giveTicks(chaser, crossingCost(12), { floor, party: { x: 5, y: 2 } });

    expect(moved.y).toBeLessThan(before);
    expect(moved.x).toBe(5);
  });

  // @spec ENEMY-MOVE-003
  it('carries unspent ticks forward rather than discarding them', () => {
    const floor = corridorFloor();
    const chaser = roamer({ dexterity: 10 });
    const cost = crossingCost(10);

    const half = giveTicks(chaser, cost - 1, { floor, party: { x: 5, y: 2 } });
    expect(half.y).toBe(chaser.y); // could not afford a step yet

    const moved = giveTicks(half, 1, { floor, party: { x: 5, y: 2 } });
    expect(moved.y).toBeLessThan(chaser.y); // the carried tick paid for it
  });

  // @spec ENEMY-MOVE-004
  it('moves more than once when given ticks enough for several crossings', () => {
    const floor = corridorFloor();
    const chaser = roamer({ dexterity: 10, y: 9 });

    const moved = giveTicks(chaser, crossingCost(10) * 3, { floor, party: { x: 5, y: 1 } });

    expect(chaser.y - moved.y).toBe(3);
  });

  // @spec ENEMY-MOVE-007
  it('will not walk through a wall', () => {
    const floor = corridorFloor();
    setEdge(floor, 5, 7, Direction.NORTH, EdgeKind.WALL);
    // Close enough to have noticed, so it is genuinely trying to reach them.
    const chaser = roamer({ dexterity: 10, y: 7 });
    const party = { x: 5, y: 5 };

    const moved = giveTicks(chaser, crossingCost(10) * 5, { floor, party });

    expect(moved.y).toBe(7);
  });

  // @spec ENEMY-MOVE-008
  it('is outrun by a party quicker than it', () => {
    const floor = corridorFloor();
    let chaser = roamer({ dexterity: 6, y: 10 });
    const slowCost = crossingCost(6);
    const partyStepCost = 5; // a nimble party

    let partyY = 9;
    const gapBefore = chaser.y - partyY;
    for (let step = 0; step < 6 && partyY > 1; step++) {
      partyY -= 1;
      chaser = giveTicks(chaser, partyStepCost, { floor, party: { x: 5, y: partyY } });
    }

    expect(slowCost).toBeGreaterThan(partyStepCost);
    expect(chaser.y - partyY).toBeGreaterThan(gapBefore);
  });

  // @spec ENEMY-MOVE-006
  it('drifts rather than closing while it has not noticed anyone', () => {
    const floor = openFloor();
    const wanderer = createRoamer({
      id: 'w', floorId: 'f1', x: 5, y: 5, band: band(), dexterity: 10, rng: makeRng(9),
    });

    // The party is far away, so it is never noticed.
    const moved = giveTicks(wanderer, crossingCost(10) * 4, { floor, party: { x: 0, y: 0 } });

    expect(isAware(moved)).toBe(false);
    expect(moved.x !== 5 || moved.y !== 5).toBe(true);
  });
});

describe('contact', () => {
  const band = () => assembleBand({ floorNumber: 1, rng: makeRng(2) });

  // @spec ENEMY-CONTACT-001
  // @spec ENEMY-CONTACT-002
  it('stops short of the party rather than standing on them', () => {
    const floor = corridorFloor();
    const chaser = createRoamer({ id: 'r1', floorId: 'f1', x: 5, y: 6, band: band(), dexterity: 20 });

    const moved = giveTicks(chaser, crossingCost(20), { floor, party: { x: 5, y: 5 } });

    expect(moved.contacted).toBe(true);
    expect({ x: moved.x, y: moved.y }).toEqual({ x: 5, y: 6 });
  });

  // @spec ENEMY-CONTACT-002
  // @spec ENEMY-MOVE-008
  it('never overtakes a party no slower than it, however long the chase runs', () => {
    const floor = corridorFloor();
    let chaser = createRoamer({ id: 'r1', floorId: 'f1', x: 5, y: 6, band: band(), dexterity: 10 });
    let partyY = 5;

    // The party walks up the corridor at the same pace the goblins cross a tile.
    for (let step = 0; step < 4 && partyY > 1; step++) {
      partyY -= 1;
      chaser = giveTicks(chaser, crossingCost(10), { floor, party: { x: 5, y: partyY } });
      expect({ x: chaser.x, y: chaser.y }).not.toEqual({ x: 5, y: partyY });
      expect(chaser.contacted).toBe(false);
    }
  });

  // @spec ENEMY-CONTACT-005
  it('gives ground when the party lands on it by a route they could not refuse', () => {
    const floor = corridorFloor();
    // A pit has dropped the party onto the tile this band was standing on.
    const surprised = createRoamer({ id: 'r1', floorId: 'f1', x: 5, y: 5, band: band(), dexterity: 20 });

    const moved = giveTicks(surprised, crossingCost(20) * 3, { floor, party: { x: 5, y: 5 } });

    expect(moved.contacted).toBe(true);
    expect({ x: moved.x, y: moved.y }).not.toEqual({ x: 5, y: 5 });
  });

  // @spec ENEMY-AWARE-001
  it('reports a roamer the party never came near as unaware', () => {
    const floor = openFloor();
    const distant = createRoamer({ id: 'r1', floorId: 'f1', x: 0, y: 0, band: band(), dexterity: 10 });

    expect(isAware(giveTicks(distant, 0, { floor, party: { x: 10, y: 10 } }))).toBe(false);
  });
});

describe('choosing a target', () => {
  const standing = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  // @spec ENEMY-FIGHT-005
  it('spreads its choice across everyone still able to act', () => {
    const picked = new Set();
    for (let seed = 1; seed < 40; seed++) {
      picked.add(selectEnemyTarget(EnemyRole.MELEE, standing, makeRng(seed)).id);
    }

    expect(picked).toEqual(new Set(['a', 'b', 'c']));
  });

  // @spec ENEMY-FIGHT-006
  it('picks the same target from the same seed', () => {
    const once = selectEnemyTarget(EnemyRole.RANGED, standing, makeRng(17));
    const again = selectEnemyTarget(EnemyRole.RANGED, standing, makeRng(17));

    expect(again.id).toBe(once.id);
  });

  // @spec ENEMY-FIGHT-007
  it('picks nobody at all when nobody is left to pick', () => {
    expect(selectEnemyTarget(EnemyRole.MELEE, [], makeRng(1))).toBeNull();
  });
});

describe('re-stocking', () => {
  // @spec ENEMY-STOCK-001
  // @spec ENEMY-STOCK-002
  it('answers with bands and where they stand, and with nothing about construction', () => {
    const rooms = [{ x: 1, y: 1, width: 3, height: 3 }, { x: 6, y: 6, width: 3, height: 3 }];

    const occupants = occupantsFor({ floorId: 'f1', floorNumber: 3, rooms, rng: makeRng(4), count: 2 });

    expect(occupants).toHaveLength(2);
    for (const occupant of occupants) {
      expect(occupant.band.members.length).toBeGreaterThan(0);
      // Assembled to the third floor's budget.
      const spent = occupant.band.members.reduce((sum, m) => sum + m.points, 0);
      expect(spent).toBeLessThanOrEqual(encounterBudget(3));
      expect(spent).toBeGreaterThan(encounterBudget(3) - 3);
      expect(typeof occupant.x).toBe('number');
      expect(typeof occupant.y).toBe('number');
      // Nothing here describes the floor itself.
      expect(occupant).not.toHaveProperty('edges');
      expect(occupant).not.toHaveProperty('feature');
    }
  });
});
