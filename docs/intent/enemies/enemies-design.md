---
parent: high-level-design
prefix: ENEMY
---

# Enemies

## Context and Design Philosophy

Enemies are what the dungeon is made dangerous with. This segment owns what they are,
how they gather into encounters, and how they move around a floor before anyone fights
them.

Two principles shape the design.

**A roster is content, not code.** An enemy is a row in a table: some numbers, a role,
a family, and how much trouble it is. Adding a goblin shaman is authoring. Nothing in the machinery
knows what a goblin is, which is what lets the dungeon grow without the systems moving.

**Enemies fight by the rules the party fights by.** They fill a readiness bar, act
alone when it is full, may be struck by anybody and may strike anybody. A monster
exempt from the fight's own rules would quietly undo the thing the whole combat
design is built on.

## What This Segment Owns

| | Owned by enemies | Owned elsewhere |
|---|---|---|
| Roster | which combatants exist, their role and family, their points and what each is worth, and which loot table each carries | the shape of a combatant, which the party segment defines; what a table yields, which loot decides |
| Encounters | which enemies gather, and how many, to a floor's budget | generation decides where a band goes, and gives each floor its number |
| Roaming | where a roamer stands, and how it moves on a floor | exploration owns the tick that moves it |
| Awareness | whether a roamer knows where the party is, and so whether it gives chase | nothing outside this segment reads it |
| Behaviour in a fight | choosing a legal target | combat resolves the attack |

## The Roster

**An enemy is a character.** It carries the same fields a party member does — the six
attributes, skill ranks, a condition, hit points, an attack — and its **total level is
the sum of its skill ranks**, computed exactly as a character's is. A goblin and a
fighter are the same kind of thing, differing in what is written in their fields.

That symmetry is the point. Every rule that reads a combatant is written once: combat
resolves an attack without asking which side swung, the display draws a column without
asking what it holds, and anything a character can be given — a skill, an attribute, a
status — can be given to a monster without new machinery.

| Field | Meaning |
|---|---|
| `id`, `name` | identity |
| `role` | `MELEE`, `RANGED`, or `CASTER` |
| `attributes` | the same five a character has |
| `ranks` | skill ranks, which are also what its total level is summed from |
| `maxHitPoints` | authored rather than derived from a class |
| `family` | the kind of thing it is — goblin, undead — which is what an encounter is drawn from |
| `points` | how much trouble it is, which is what an encounter's budget is spent in |
| `attack` | its natural weapon: the skill it trains and its base damage |
| `armour` | what every blow against it is reduced by |
| `potValue` | what defeating it is worth in skill experience, derived from its points and never authored |
| `forbidsEscape` | whether a party can flee from it |
| `loot` | the loot table it drops from when defeated, or nothing for an enemy that carries nothing |

**A fallen enemy is dead**, where a fallen character is unconscious. The condition
machinery is the same; what differs is that nobody carries a goblin out. This is the one
place the two sides part, and it is a statement about the campaign rather than about the
fight.

**An enemy has no class.** Class is the shape of a career — what may be learned, how
fast, and what a body grows into — and an enemy has no career: it is authored whole,
fights once, and never trains. So its hit points are stated outright rather than
derived from a class base, and its ranks are stated rather than grown. Everything class
exists to govern is already settled by the time a goblin is written down.

Role says what an enemy fights with, and nothing about where it stands — there is
nowhere to stand. It is what a later behaviour, an ability set, or a portrait reads to
tell a swordsman from a caster.

**Every enemy's name is its family and a role noun**: Goblin Warrior, Skeleton Archer,
Zombie Lurker. A bare "Skeleton" says what it is and not what it does, and the role
noun is what lets a player reading the fight's columns pick a target without opening
anything. This is an authoring rule, not something the machinery checks.

### Where a roster lives

Every enemy is **one file of its own**, authored as JSON under `src/game-data/enemies`,
beside the party's own combatants in `src/game-data/players`. Adding a monster is
adding a file; changing one is changing a file; neither is a code change, and neither
requires opening the module that loads them.

JSON rather than a module: content that cannot contain logic cannot quietly become
logic. The cost is that a data file names its enums as plain strings, which the loader
checks when it reads them — a check worth having on hand-edited content anyway.

### Families

A family is a kind of thing that lives in the dungeon together: goblins, the undead.
An encounter is always one family, so a fight has a character of its own — a goblin
warband is numbers and a shaman to find among them, the undead are armour and patience
— and the family is named on every enemy rather than declared anywhere else: an enemy
file naming a new family is that family begun.

A family is meant to hold enemies across a spread of points, cheap ones and costly
ones and every role it has a use for. The cheap members are what let it appear on a
shallow floor at all, and the costly ones are what keep it a threat further down.

| Family | Enemy | Role | Points | Character |
|---|---|---|---|---|
| Goblin | Goblin Scout | ranged | 1 | half a warrior's body and bite; quick, and worth killing only when nothing worse is standing |
| Goblin | Goblin Warrior | melee | 2 | the body of a warband; weak alone, a problem in numbers |
| Goblin | Goblin Shaman | caster | 3 | frail, hits hard, and the first thing worth finding |
| Undead | Zombie Lurker | melee | 3 | the slowest thing in the dungeon, and slow to put down |
| Undead | Skeleton Warrior | melee | 4 | shrugs off a weak blow almost entirely |
| Undead | Skeleton Archer | ranged | 4 | armoured, and as quick to loose as anything down here |
| Undead | Ghoul Stalker | melee | 5 | quick enough to run a party down in a corridor |
| Undead | Skeleton Mage | caster | 5 | the priority in any undead fight |

The goblins are made of the same small, ill-fed bodies, so their attributes sit on one
scale; what separates a scout from a warrior is how much of them there is and what they
carry. The Goblin Warrior is the anchor combat's numbers are calibrated against, so its
stats are the fixed point the rest of the roster is judged from.

The undead are what armour and hit points are for: a skeleton turns aside what a weak
weapon does to it, a zombie takes a long time to put down and is the slowest thing in
the dungeon, and a ghoul is what makes a slow party's corridor dangerous.

Every enemy names the loot table it drops from. The goblins keep tables of their own,
since what each carries differs — the scout's adds spit-roast rat, the shaman's a tome —
and the undead share one, since nothing in a crypt is carrying its lunch.

An enemy has **armour**, exactly as a character does, and it decides what every blow
against it is worth. It is authored, since an enemy wears nothing it could take off. A
goblin is lightly protected; a skeleton shrugs off a weak blow almost entirely, down to
the floor every blow is held to.

### Points, and what an enemy is worth

`points` is authored: it is a judgement of how much trouble an enemy is, made by
whoever writes it down. A scout with half a warrior's hit points and half its bite is
worth about half the points. Nothing computes points from the other fields, because
how dangerous a stat block is depends on things a formula would weigh badly — a caster
that dies to one blow and hits like a hammer is not the sum of its numbers.

**What defeating an enemy is worth follows from its points**: its pot value is its
points times a fixed rate, fourteen, so a two-point Goblin Warrior is worth twenty-eight. An
enemy that is dangerous is one rated at more points, and it pays for itself in the same
step. Authoring pot separately would let the two disagree, and an enemy that is cheap
to field and generous to kill is a farm.

Because a floor's budget grows with its number, so does what a floor-appropriate fight
pays. A full encounter on the first floor is six points, which is eighty-four to the
pot — the figure the party's rank costs are set against. The rate is set for a game in
which every skill advances at one rate, so a pot reaches a character's skill undiluted
by any class multiplier. The pot grows a floor at a time
while a rank's cost grows a rank at a time, so advancing takes a similar number of
floor-appropriate fights at any depth, and the same rank bought on the first floor
takes ever more of them. Farming decays without being forbidden.

## Encounters

An encounter is assembled from **one family, to a points budget**. The budget belongs to
the floor and grows with the floor's number: six points on the first floor and two more
on each one below it. Both numbers are content data rather than code.

Assembling one is a matter of spending the budget:

1. **Choose a family** from those that can field anything on this floor — a family whose
   cheapest member costs more than the budget cannot, and is passed over. The choice is
   drawn from the seed, each eligible family alike.
2. **Draw a member** of that family, from those the remaining budget can still afford,
   each alike, and subtract what it costs.
3. **Repeat** until nothing the family holds is affordable, or the group has reached the
   limit combat sets on an enemy group.

```
first floor, budget 6, goblin    →  Warrior, Scout, Shaman        (2 + 1 + 3)
first floor, budget 6, undead    →  Zombie Lurker, Zombie Lurker  (3 + 3)
fourth floor, budget 12, undead  →  Ghoul Stalker, Skeleton Archer, Zombie Lurker
```

Nothing is assigned to a depth. **An enemy appears wherever it is affordable**: a
skeleton mage can turn up on the first floor only as the bulk of a fight, while deeper
down it arrives with company. Difficulty rises a floor at a time rather than at
boundaries, and authoring a new enemy into a family is enough for it to start appearing
wherever its points fit.

The draw is from the seed, so the same seed, floor and budget assemble the same
encounter. The result is a flat band: its members have no positions among themselves,
only an order the display reads them in.

**A band moves at the pace of its slowest member.** A group roams as one thing, and a
band that left its zombies behind would no longer be a band. So a band's cost to cross a
tile is the highest of its members' costs, which also means a ghoul running with zombies
is no quicker than they are — the ghoul's speed is a threat when it is fielded among its
own kind.

## Roaming

A roamer is a band standing on a tile of a floor, moving as the party moves.

### Awareness

A roamer is **unaware** until the party comes within its notice range, and aware
thereafter. Notice range is a matter of distance alone, walls or no walls, and it is
the same four tiles the party sees: a roamer can hear a party it cannot see, so the
first sight of one round a corner may be of something already coming.

**Awareness decays with time, but never while the party is in sight.** A roamer that
can see the party stays certain of where they are, however long the chase runs. Once
the party breaks line of sight — around a corner or through a closed door — the roamer's certainty runs down over ticks, and when it is spent the
roamer goes back to drifting.

Breaking line of sight is therefore the thing that ends a chase, and it is a skill
rather than a die roll: corners, doors, and the shape of the floor are what a party
escapes with.

**A party that escapes a fight leaves the roamer unaware**, its certainty spent along
with the encounter. Fleeing already returns the party to the tile it came from; if the
band it broke off from were still certain where they stood, it would set off after them
at once and the escape would have bought a single step. Losing them is what the flee
was for, and the roamer has to re-notice the party like anything else.

### Movement

Every roamer, like the party, pays a number of ticks to cross a tile, drawn from the
Dexterity of its slowest member. When the party takes a step, the ticks that step consumed are handed to each
roamer to spend against its own cost, with any remainder carried forward.

| State | Behaviour |
|---|---|
| Unaware | drifts, one tile in a direction it can go |
| Aware | moves one tile toward the party |

Nothing moves once per party step. A roamer quicker than the party moves more than once
for each step they take; a slower one waits through several. **A party faster than what
is chasing it opens a gap and eventually loses its pursuer altogether** — not by
turning cleverly, but by being quicker, which is a decision made when the party was
assembled rather than in the corridor.

Movement is over the floor's own passages: a roamer cannot walk through a wall, and a
closed door stops it exactly as it stops the party.

### Contact

**The party and a roamer never stand on the same tile.** Reaching one another *is* the
encounter, and it happens instead of the step that would have closed the gap.

| What moved | What happens |
|---|---|
| The party, into a roamer's tile | The step is not taken; the encounter begins |
| A roamer, into the party's tile | The roamer holds the tile it stood on; the encounter begins |
| The party, onto a roamer, by a route it cannot refuse | The encounter begins, and the roamer gives ground to a tile beside it |

A roamer that stops short rather than stepping onto the party is what makes a chase
legible. A pursuer no quicker than the party spends its ticks arriving where the party
last stood and never reaches them; one quicker has ticks left over to attempt the tile
they are standing in, and that attempt is the fight. Speed decides a chase, which is
what paying separate tick costs was for.

It is also what makes breaking off a fight worth anything. A roamer left standing on
the party would re-open the encounter with their very next step, whatever their
Dexterity — there is no distance to open when the thing chased them into their own
tile.

The one route the party cannot refuse is a relocation: a pit drops them where it drops
them, and a stair lands them on its arrival tile. If something is already standing
there, the encounter begins and the roamer steps aside, because the invariant holds
however the two came to meet.

**Awareness ends at contact.** It decides whether a roamer chases and nothing else; it
is not handed to combat, and neither side opens a fight ahead because it noticed the
other first. Who acts first is decided by combat's own opening draw.

## Re-stocking

When exploration re-stocks a floor, it asks generation what refills the rooms, and
generation asks here. What comes back is a set of bands and where they stand.

A re-stocking never touches the floor's construction, so this segment answers only with
occupants. A band that returns is assembled to the budget of the floor it returns to,
exactly as the floor's first stocking was. A warband that is moved keeps who it is — its members, their
wounds, its loot — and forgets the party: it arrives unaware.

Nothing is ever placed on the tile the party occupies: a floor that re-stocks around a
standing party puts its new bands elsewhere, so the invariant holds from the moment
anything arrives.

## Behaviour in a Fight

Deliberately thin at this stage. An enemy picks a standing character and attacks.

**The pick is spread rather than fixed.** Every standing character is a candidate and
the choice is drawn from them, so a band does not put its whole weight on whoever
happens to be listed first. Each candidate is drawn with equal weight except a fighter,
whose Ironclad weights the draw toward them by what the party segment says it is worth;
weighting never removes anyone from the draw. With no rows to shield anybody, a band that always struck
the same character would delete one member of the party before the second had acted —
which is not difficulty, only arithmetic nobody can answer.

Focus fire on the weakest, protecting casters, retreating when hurt, and using
abilities are all later, and all want a reason more interesting than list order.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Roster | Content data with no behaviour attached | Enemy subclasses with their own logic | Adding a monster should be authoring rather than programming. Behaviour that varies per enemy arrives later as data the machinery reads, not as code it dispatches to. |
| What an enemy is | A character: the same attributes, ranks, condition, hit points and attack | A reduced stat block of only what combat resolves against | A separate shape needs every rule about a combatant written twice, and the copies drift the first time one gains a field. One shape also means a monster can be given anything a character can have — a skill, a status, an ability — without inventing a parallel mechanism for it. |
| Enemy classes | None: an enemy has no class, and so holds no class skill | Reusing the party's four; authoring monster classes of their own | Class governs what a character may hold and cast and gives them a skill of their own, and an enemy is authored whole with exactly what it fights with. Reusing the party's four would put a goblin in a career it cannot have; authoring monster classes would make class content and cascade into the party segment for no gain an enemy can use. |
| Total level | Summed from ranks, exactly as a character's is | An authored level field per enemy | Two ways of arriving at the same number is one of them eventually disagreeing with the ranks it claims to summarise. Summing also means an authored enemy cannot be given a level its skills do not support. |
| Where a roster lives | One JSON file per enemy under `src/game-data/enemies` | A table inside the module that reads it; one file holding every enemy | A file per enemy is hand-editable, diffs cleanly, and is added without touching code. One big table makes every content edit a change to a module, and puts authoring inside a programming language. |
| What role is for | What an enemy fights with, and nothing positional | A field deciding where an enemy stands | There is nowhere to stand: combat has no positions. Role survives because a swordsman and a caster still differ in what they do, what they can be given, and how they are drawn. |
| Choosing a target | Drawn from every standing character, weighted only by Ironclad | The first legal target; the weakest character | With everyone reachable, striking the first every time concentrates a whole band on one character by accident of list order, which kills them before the fight is a fight. Aiming at the weakest is a real behaviour worth having, but it belongs with the rest of enemy intelligence rather than arriving as a side effect of removing rows. |
| Group composition | One family, drawn to a points budget that grows with the floor number | Named band templates with count ranges; enemies assigned to depth tiers | A named band is the same fight each time, and a deeper floor needs another band written for it. Tiers make difficulty jump at each boundary and tie an enemy to one stretch of the dungeon. A budget rises a floor at a time, and an enemy appears wherever it is affordable. |
| One family per encounter | Every member drawn from one family | Drawing members from the whole roster | A fight of goblins and skeletons together is a fight with no character. One family gives each encounter a shape a player learns to read, and makes what a family holds a design decision rather than a pool. |
| Points | Authored per enemy | Computed from hit points, damage and armour | A formula weighs a stat block badly: a caster that dies to one blow and hits like a hammer is more dangerous than its sum. The author is in the better position to judge. |
| Pot value | Derived from points at a fixed rate | Authored separately; scaled with depth | Two authored numbers for one enemy can disagree, and one that is cheap to field and generous to kill is a farm. Deriving it makes a fight's reward grow with the floor's budget, which is the growth the rank costs are set against. |
| A band's pace | Its slowest member's | Its first member's; its quickest member's | A band roams as one thing. Taking the quickest would let one ghoul drag zombies through a corridor at its own speed. |
| Role in the name | Every enemy named as family plus role noun | A bare creature name | A player picks targets from names in a column; "Skeleton" does not say whether it is the archer or the mage. |
| Awareness | Proximity alone | Line of sight, as the party sees | Proximity lets a roamer hear a party it cannot see, so something round a corner can already be coming when the party first lays eyes on it. That keeps corners dangerous, which line of sight on both sides would not. |
| Contact | Neither side may enter the other's tile; the attempted entry is the encounter | Contact when the two share a tile | Sharing a tile makes a chase unresolvable: a pursuer that follows the party step for step is never escaped, because every attempt to break off ends with it still on top of them. Barring the entry hands the outcome of a chase back to speed. |
| Pursuit speed | Each side pays its own tick cost to cross a tile | Aware roamers matching the party's pace exactly | Paying separately makes outrunning something a real possibility decided by who the party brought, rather than a chase nobody can ever win. It also makes Dexterity matter in a corridor and not only in a fight. |
| Awareness decay | Runs down over ticks, and never while the party is in sight | Permanent once gained; decaying on a timer regardless of sight | Permanent awareness means a single goblin band pursues forever. Decaying while visible would let a party escape by walking backwards down a lit corridor. Breaking line of sight is the skill worth rewarding. |
| Unaware movement | Drifting | Standing still; patrolling a route | A motionless roamer is furniture, and a patrol route is authored detail a generated floor cannot provide. Drifting gives a floor that changes without anyone designing its traffic. |
| Sight for a roamer | The same opacity rules the party uses | Roamers seeing through closed doors | Breaking line of sight is how a party sheds pursuit, and a door it just shut must count for something. |
| Fight behaviour | Choose a legal target, drawn from every standing character | Focus fire and target selection by threat | The rule that matters now is that an enemy never picks an illegal target. Cleverness added before that is solid would be cleverness built on sand. |

## Open Questions & Future Decisions

### Resolved

1. ✅ **The roster is content data**; the machinery knows nothing about any particular enemy.
2. ✅ **An enemy is a character in every field but class**, and its total level is summed from its ranks.
3. ✅ **Role says what an enemy fights with**, never where it stands.
4. ✅ **Every enemy is one JSON file** under `src/game-data/enemies`.
5. ✅ **An encounter is drawn from one family to the floor's points budget**, from the seed.
6. ✅ **Enemies fight under the same rules the party does**, reachable by anyone and able to reach anyone.
7. ✅ **An enemy's target is drawn from every standing character**, never taken by list order, with a fighter's Ironclad weighting the draw.
8. ✅ **Awareness is proximity alone.**
9. ✅ **Awareness decays over ticks**, but never while the party is in the roamer's line of sight.
10. ✅ **A successful escape from combat leaves the roamer unaware**, so fleeing buys something real.
11. ✅ **Every roamer pays its own tick cost to cross a tile**, so a faster party can outrun a slower pursuer.
12. ✅ **Roamers move through passages**, never through walls or closed doors.
13. ✅ **The party and a roamer never share a tile**; the attempted entry is the encounter.
14. ✅ **An enemy names the loot table it drops from**, and naming none means it carries nothing. Each goblin has a table of its own; the undead share one.
15. ✅ **Pot value is points times fourteen**, never authored.
16. ✅ **The budget is six on the first floor and two more for each floor below.**
17. ✅ **A band moves at its slowest member's pace.**
18. ✅ **No enemy is assigned to a depth**; it appears wherever its points fit.

### Deferred

1. **Abilities.** Nothing here casts or uses a special attack yet; the shamans and mages are casters in role only until abilities exist.
2. **Variety in an encounter's size.** Every encounter spends what its floor's budget allows. Whether some should spend less, or more, is untested.
3. **Behaviour beyond a legal target.** Focus fire, guarding casters, fleeing when hurt.
4. **Ambient encounters.** Every fight currently begins with a roamer the party can in principle see coming. Whether a floor should also produce encounters out of nothing, on a step, is unasked in either segment — exploration has no hook for one.
5. **Weighting families.** Every eligible family is drawn alike. Whether a family should grow likelier, or rarer, with depth is unasked.
6. **Notice range as a stat.** Every enemy currently notices at the same distance; whether a roster should vary it is untested.
7. **Standing still.** A party that only turns spends no ticks, so nothing chasing it ever arrives. Exploration has this recorded as an open question; enemies are what finally make it matter.

## References

- `docs/intent/combat/combat-design.md` — the readiness, targeting, and pot these enemies feed.
- `docs/intent/exploration/exploration-design.md` — the tick that moves a roamer, the re-stocking it serves.
