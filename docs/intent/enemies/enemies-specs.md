# Enemies — EARS Specs

Specs for the enemies segment. Design: `enemies-design.md`.

Every stat and points rating on the roster, the encounter budget and how it grows, the
pot rate, notice range, and how long awareness takes to decay are content data. These
specs fix the rules those numbers are fed into.

## The roster

- [x] **ENEMY-ROSTER-001**: The system shall define each enemy with an id, a name, a role, a family, a points rating, the five attributes, skill ranks, maximum hit points, an attack, an armour, and whether it forbids escape.
- [x] **ENEMY-ROSTER-002**: The system shall give every enemy exactly one role from: melee, ranged, or caster.
- [x] **ENEMY-ROSTER-003**: The system shall give an enemy every field a character has except a class, and shall read the same fields from both wherever a combatant is used.
- [x] **ENEMY-ROSTER-009**: The system shall give an enemy no class, and shall take its maximum hit points as authored rather than deriving them from a class.
- [x] **ENEMY-ROSTER-011**: When an enemy's hit points reach zero, the system shall set its condition to `DEAD` rather than to `UNCONSCIOUS`.
- [x] **ENEMY-ROSTER-010**: The system shall report an enemy's total level as the sum of its skill ranks, by the same summation it uses for a character.
- [x] **ENEMY-ROSTER-004**: The system shall hold in the goblin family the Goblin Scout, the Goblin Warrior, and the Goblin Shaman, as a ranged enemy, a melee enemy, and a caster respectively, each dropping from a table of its own.
- [x] **ENEMY-ROSTER-013**: The system shall hold in the undead family the Zombie Lurker, the Skeleton Warrior, the Skeleton Archer, the Ghoul Stalker, and the Skeleton Mage, as melee, melee, ranged, melee, and caster enemies respectively, each dropping from the undead table.
- [x] **ENEMY-ROSTER-005**: The system shall read every enemy from its own authored file, and shall hold no behaviour particular to any named enemy.
- [x] **ENEMY-ROSTER-007**: The system shall give every enemy an authored armour, reducing what every blow against it is worth.
- [x] **ENEMY-ROSTER-008**: The system shall derive an enemy's pot value as its points times the pot rate in content data.
- [x] **ENEMY-ROSTER-014**: If an enemy's file states no family, a points rating that is not a whole number above zero, or a pot value of its own, then the system shall refuse it and name the file and the field.
- [x] **ENEMY-ROSTER-012**: The system shall carry on every roster entry the loot table it drops from when defeated, or none.

## Encounters

- [x] **ENEMY-BAND-001**: When a band is assembled for a floor, the system shall give it a points budget of the first-floor budget plus the per-floor increase for each floor below the first, both read from content data.
- [x] **ENEMY-BAND-002**: When a band is assembled, the system shall choose its family from the seed, each family alike, from those whose cheapest member costs no more than the budget.
- [x] **ENEMY-BAND-009**: When a band is assembled, the system shall draw each member from the chosen family alone, from the seed, each alike, from those members whose points the remaining budget affords, and shall subtract the points of each member drawn.
- [x] **ENEMY-BAND-010**: When no member of the chosen family is affordable from the remaining budget, or the band has reached the combat segment's limit on an enemy group, the system shall stop drawing.
- [x] **ENEMY-BAND-011**: If no family has a member the budget affords, then the system shall assemble no band.
- [x] **ENEMY-BAND-003**: The system shall assemble an identical band from an identical seed, floor number, and roster.
- [x] **ENEMY-BAND-008**: The system shall assemble a band as a flat group, giving its members no position among themselves.
- [x] **ENEMY-BAND-005**: The system shall not assemble a band larger than the combat segment's limit on an enemy group.

## Awareness

- [x] **ENEMY-AWARE-001**: When the party comes within a roamer's notice range, the system shall make that roamer aware.
- [x] **ENEMY-AWARE-003**: While the party stands in a roamer's line of sight, the system shall hold that roamer's awareness at full rather than letting it decay.
- [x] **ENEMY-AWARE-004**: While the party is out of a roamer's line of sight, the system shall decay that roamer's awareness by the ticks that pass.
- [x] **ENEMY-AWARE-005**: When a roamer's awareness has fully decayed, the system shall return it to unaware.
- [x] **ENEMY-AWARE-006**: The system shall treat a wall and a closed door as blocking a roamer's line of sight.
- [x] **ENEMY-AWARE-007**: When the party escapes an encounter, the system shall return the roamer it escaped from to unaware.

## Movement

- [x] **ENEMY-MOVE-001**: The system shall give every roamer a cost in ticks to cross one tile, derived from the Dexterity of its slowest member.
- [x] **ENEMY-MOVE-002**: When the party takes a step, the system shall give each roamer on that floor the ticks the step consumed to spend against its own crossing cost.
- [x] **ENEMY-MOVE-003**: The system shall carry a roamer's unspent ticks forward to the next step rather than discarding them.
- [x] **ENEMY-MOVE-004**: When a roamer has accumulated at least its crossing cost, the system shall move it one tile and deduct that cost, repeating while it can still afford to move.
- [x] **ENEMY-MOVE-005**: While a roamer is aware, the system shall move it one tile toward the party.
- [x] **ENEMY-MOVE-006**: While a roamer is unaware, the system shall move it one tile in a direction it can travel, chosen from the seed.
- [x] **ENEMY-MOVE-007**: The system shall not move a roamer through a wall or a closed door.
- [x] **ENEMY-MOVE-008**: The system shall let a party whose step cost is lower than a pursuing roamer's crossing cost increase its distance from that roamer over successive steps.

## Contact

- [x] **ENEMY-CONTACT-001**: When the tile a roamer would move into is the party's tile, the system shall begin an encounter with that roamer's band and leave the roamer on the tile it stood on.
- [x] **ENEMY-CONTACT-002**: The system shall not let the party and a roamer occupy the same tile, nor exchange tiles within one step.
- [x] **ENEMY-CONTACT-005**: When the party arrives on a roamer's tile by a relocation it cannot refuse, the system shall begin an encounter and move that roamer to an adjacent tile it can travel to.
- [x] **ENEMY-CONTACT-006**: The system shall place a newly stocked roamer on a tile other than the one the party occupies.

## Behaviour in a fight

- [x] **ENEMY-FIGHT-005**: When an enemy selects a target, the system shall draw it at random from every character able to act, each weighted by their weight as a target as the party segment reports it.
- [x] **ENEMY-FIGHT-006**: The system shall draw an enemy's target from the encounter's own seeded generator, so that an encounter replayed from the same seed picks the same targets.
- [x] **ENEMY-FIGHT-007**: The system shall never let an enemy select a target that is unable to act.

## Re-stocking

- [x] **ENEMY-STOCK-001**: When generation asks for a floor's occupants, the system shall return bands assembled to that floor's budget and the tiles they stand on.
- [x] **ENEMY-STOCK-002**: The system shall return no change to any floor's edges or tile features when asked for occupants.

## Deferred

- [D] **ENEMY-FIGHT-004**: The system shall resolve the abilities an enemy's roster entry gives it.
- [D] **ENEMY-BAND-012**: The system shall vary how much of its floor's budget an encounter spends.
- [D] **ENEMY-BAND-013**: The system shall weight the choice of family by the floor's number.
- [D] **ENEMY-ROSTER-006**: The system shall vary notice range per enemy rather than using one range for all.
