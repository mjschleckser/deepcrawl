/**
 * Reading the authored combatants.
 *
 * Every player and every enemy is a file of its own under `src/game-data`, which is
 * content rather than code: a goblin is edited without opening a module, and adding
 * one is adding a file. This module is the only place that knows the files exist.
 *
 * JSON cannot name an enum, so everything arrives as a string and is checked here
 * against the real ones. A misspelled skill in a hand-edited file should say so by
 * name rather than quietly producing a character missing a rank.
 */

import {
  Attribute, CharacterClass, CLASS_SKILLS, Condition, Skill, createCharacter,
} from '../sim/party.js';
// The classes are handed to the simulation before any character is built from them.
import { classDefinitions } from './classes.js';
import { Action, EnemyRole, createEnemy } from '../sim/combat.js';
import { Slot } from '../sim/items.js';
import { itemById } from './items.js';
import { lootTables } from './loot.js';

import ENCOUNTER_RULES from '../game-data/encounters.json';

const PLAYER_FILES = import.meta.glob('../game-data/players/*.json', { eager: true, import: 'default' });
const ENEMY_FILES = import.meta.glob('../game-data/enemies/*.json', { eager: true, import: 'default' });
const PORTRAITS = import.meta.glob('../game-data/portraits/*.png', {
  eager: true, query: '?url', import: 'default',
});

/**
 * The image a combatant is drawn with, by the file name their own file names. A
 * portrait nobody authored is simply absent; the fight draws without one.
 *
 * @spec PRESENT-FIGHT-023
 * @spec PRESENT-FIGHT-024
 */
function portraitUrl(name) {
  if (!name) return null;
  const found = Object.entries(PORTRAITS).find(([path]) => path.endsWith(`/${name}`));
  return found ? found[1] : null;
}

/**
 * A value that must be one of a known set, or the file is wrong and says which value.
 *
 * @spec PARTY-DATA-004
 */
function oneOf(file, field, value, allowed) {
  if (!Object.prototype.hasOwnProperty.call(allowed, value)) {
    throw new Error(`${file}: ${field} "${value}" is not one of ${Object.keys(allowed).join(', ')}`);
  }
  return value;
}

function keysOf(file, field, table, allowed) {
  const checked = {};
  for (const [key, value] of Object.entries(table ?? {})) {
    checked[oneOf(file, field, key, allowed)] = value;
  }
  return checked;
}

/**
 * The fields every combatant carries, whichever side authored it.
 *
 * @spec PARTY-DATA-005
 * @spec PARTY-DATA-006
 */
function commonFields(file, data) {
  // Hit points are not among these: a classed character derives them from its class
  // and its Constitution, and only something authored whole has to state them.
  // @spec PARTY-DATA-005
  for (const required of ['id', 'name']) {
    if (data?.[required] === undefined) throw new Error(`${file}: no ${required}`);
  }
  return {
    id: data.id,
    name: data.name,
    // Omitted attributes are the default score; omitted ranks are whatever the
    // creation gives them.
    attributes: keysOf(file, 'attribute', data.attributes, Attribute),
    ranks: keysOf(file, 'skill', data.ranks, Skill),
    maxHitPoints: data.maxHitPoints,
    attack: data.attack ? { ...data.attack, skill: oneOf(file, 'skill', data.attack.skill, Skill) } : null,
    armour: data.armour ?? 0,
    portrait: portraitUrl(data.portrait),
  };
}

/**
 * An authored character, built through the same creation as any other.
 *
 * @spec PARTY-DATA-003
 */
export function buildPlayer(file, data) {
  const common = commonFields(file, data);
  const characterClass = oneOf(file, 'class', data.characterClass, CharacterClass);
  rejectClassSkills(file, common.ranks, classDefinitions()[characterClass]?.classSkill);
  const character = createCharacter({ ...common, characterClass });

  // What they start holding, resolved to the item itself rather than kept as a name:
  // the simulation never looks anything up, and a name that was never authored fails
  // here, beside the file that said it.
  // @spec ITEM-DATA-001
  // @spec PARTY-CHAR-004
  for (const [slot, id] of Object.entries(data.equipment ?? {})) {
    oneOf(file, 'slot', slot, Slot);
    const item = itemById(id);
    if (!item) throw new Error(`${file}: no item "${id}"`);
    character.equipment[slot] = item;
  }

  return character;
}

/**
 * How encounters are assembled and what an enemy's points are worth: the budget on the
 * first floor, how much it grows by each floor below, and the pot each point pays.
 *
 * @spec ENEMY-BAND-001
 * @spec ENEMY-ROSTER-008
 */
export function encounterRules() {
  return {
    budget: { ...ENCOUNTER_RULES.budget },
    potPerPoint: ENCOUNTER_RULES.potPerPoint,
  };
}

/**
 * An authored enemy: a character in every field but a class, which it has none of.
 *
 * @spec PARTY-DATA-003
 * @spec ENEMY-ROSTER-001
 * @spec ENEMY-ROSTER-009
 * @spec ENEMY-ROSTER-014
 */
export function buildEnemy(file, data) {
  // An enemy holds no class to derive a body from, so its file must say.
  // @spec PARTY-DATA-005
  if (data?.maxHitPoints === undefined) throw new Error(`${file}: no maxHitPoints`);
  if (typeof data.family !== 'string' || data.family === '') throw new Error(`${file}: no family`);
  if (!Number.isInteger(data.points) || data.points < 1) {
    throw new Error(`${file}: points ${JSON.stringify(data.points)} is not a whole number above zero`);
  }
  // What an enemy is worth follows from its points; a file stating it as well could
  // disagree with them.
  if (data.potValue !== undefined) throw new Error(`${file}: potValue is derived from points, not authored`);
  const common = commonFields(file, data);
  rejectClassSkills(file, common.ranks, null);

  return createEnemy({
    ...common,
    // Exactly one role, and one the roster knows.
    // @spec ENEMY-ROSTER-002
    role: oneOf(file, 'role', data.role ?? EnemyRole.MELEE, EnemyRole),
    family: data.family,
    points: data.points,
    // @spec ENEMY-ROSTER-008
    potValue: data.points * ENCOUNTER_RULES.potPerPoint,
    forbidsEscape: data.forbidsEscape ?? false,
    loot: lootTableName(file, data.loot),
  });
}

/**
 * A class skill belongs to its class alone: a character may hold only their own, and an
 * enemy, having no class, none at all.
 *
 * @spec PARTY-DATA-007
 */
function rejectClassSkills(file, ranks, own) {
  for (const skill of Object.keys(ranks)) {
    if (CLASS_SKILLS.includes(skill) && skill !== own) {
      throw new Error(`${file}: rank in ${skill}, a class skill this combatant cannot hold`);
    }
  }
}

/**
 * The table an enemy drops from, which must be one somebody authored.
 *
 * @spec ENEMY-ROSTER-012
 * @spec LOOT-DATA-002
 */
function lootTableName(file, name) {
  if (name === undefined || name === null) return null;
  if (!lootTables()[name]) throw new Error(`${file}: loot table "${name}" does not exist`);
  return name;
}

function read(files, build) {
  const built = {};
  for (const [file, data] of Object.entries(files)) {
    const one = build(file, data);
    built[one.id] = one;
  }
  return built;
}

/**
 * Every authored enemy, by id. Definitions rather than combatants: a band copies one
 * for each member it assembles, so two goblins are two goblins.
 *
 * @spec PARTY-DATA-001
 * @spec PARTY-DATA-002
 * @spec ENEMY-ROSTER-005
 */
export function enemyDefinitions() {
  return read(ENEMY_FILES, buildEnemy);
}

/**
 * The party a campaign starts with, in the order their files sort in.
 *
 * @spec PARTY-DATA-001
 * @spec PARTY-DATA-002
 */
export function startingCharacters() {
  // Ordered by the files themselves rather than by how they sort on disk: a party has
  // an order its author meant, and renaming a file should not change it.
  return Object.entries(PLAYER_FILES)
    .map(([file, data]) => ({ at: data.order ?? 0, character: buildPlayer(file, data) }))
    .sort((a, b) => a.at - b.at)
    .map(({ character }) => ({ ...character, condition: Condition.OK }));
}
