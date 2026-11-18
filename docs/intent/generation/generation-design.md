---
parent: high-level-design
prefix: GEN
---

# Dungeon Generation

## Context and Design Philosophy

Generation turns a seed and an archetype into a floor. It runs once per floor, before
the party ever sets foot on it, and it never runs over that floor again.

Three principles shape the design.

**Structure is authored once and frozen; contents are not.** A floor's walls, doors,
stairs, and chests are laid down at generation and never change for the life of the
campaign — the party's map has to stay true. What lives *in* the floor is a different matter: monsters and the contents
of rooms are refilled when the party returns after a long enough absence. Generation
therefore does two separable jobs, and confusing them would either freeze the dungeon
into a museum or make the player's map a lie.

**The seed is the floor.** Given the same seed and the same archetype, generation
produces a byte-identical floor every time. Nothing reads the clock, the global random
number generator, or anything else outside its arguments. This is what makes a
generator testable at all: a property like "every floor is fully connected" can be
asserted across a thousand seeds in a second.

**Authored data bounds the generator, and code does not.** How large a floor runs, how
many rooms it holds, how often a door is locked — all of it lives
in archetypes as data. The generator is the machinery that satisfies an archetype; it
holds no opinion about what a dungeon should feel like. Changing the feel of the
dungeon should not mean changing the generator.

## What This Segment Owns

| | Owned by generation | Owned elsewhere |
|---|---|---|
| Floor layout | walls, doors, room shapes | nothing — frozen after creation |
| Connectors | where stairs and pits sit, and what they point at | exploration decides what taking one does |
| Chests | where they are laid, once, and which table they roll on | loot decides what a chest holds; exploration records whether it was opened |
| Floor number | each floor's place on the stairway down, which the plan fixes | the enemies segment decides what a floor's number buys |
| Room contents | what refills a room, and when it is worth refilling | the enemies segment owns the bands it answers with, and everything they do once placed |

## Determinism

Generation takes a seed and returns a floor. It uses a small seeded generator passed
explicitly through the call, never a module-level one, so two generations cannot
interfere with each other and a floor built on a Tuesday matches one built on a Friday.

The seeded generator is consumed in a fixed order. Adding a new step that draws from
it changes every floor downstream of that point, which is expected and acceptable
during development; what is not acceptable is a step that draws a *variable* number of
values depending on data, because that makes later steps depend on earlier ones in
ways nobody can reason about. Steps that need a variable number of draws take their own
derived generator, seeded from the parent.

## Floor Generation

A floor is built in passes, each of which leaves the floor valid.

### 1. Solid rock

Every edge on the floor starts as `wall`. Generation carves; it never fills.

### 2. Rooms

The floor is split recursively into regions until the archetype's room count is
reached or the regions grow too small to hold a room, then a room is placed inside each
leaf region with a margin. The room count is a target rather than a guarantee: a small
floor asked for many rooms delivers as many as fit, because a generator that failed
outright on an awkward archetype would be worse than one that delivers a smaller floor.

Splitting rather than scattering rooms and testing for overlap: a split cannot produce
overlapping regions, so no rejection loop is needed, and no seed can spend a thousand
attempts failing to place its last room.

Each room is a rectangle of tiles whose interior edges are opened.

### 3. Corridors

Each room is joined to the next by carving a corridor between them. Because the rooms
form one chain, the result is connected by construction — there is no pass that checks
connectivity and repairs it, because there is no way for the floor to come out
disconnected.

A corridor runs in two straight legs, turning once. Which leg comes first is drawn from
the seed, so corridors do not all elbow the same way.

### 4. Loops

A chain of corridors means exactly one route between any two points, which makes a floor
tedious to navigate and trivial to map. A number of extra connections drawn from the
archetype are carved between rooms chosen from the seed, giving the floor loops and
alternative routes.

### 5. Doors

Where a corridor meets a room's boundary, the opened edge becomes a `door` at the
archetype's door chance, and stays an open archway otherwise. Not every threshold is a
door: a closed door is opaque, so a floor that put one on every room boundary would be
a floor the party can see into nowhere until they are standing in it. A portion of the
doors that do appear become `lockedDoor`.

Locks are bounded by an invariant the generator enforces rather than hopes for:
**every region keeps at least one route in that is not locked.** A door is left unlocked
if locking it would leave the region it serves reachable only through locks. A lock
that is the sole way into somewhere is a wall until a key exists.

### 6. Connectors

Stairs and pits are placed on room tiles away from doorways, on neither side of one, so
a connector is never the tile a party is forced to cross.

**No two ways down share a room.** A floor may hold several descents — that is what
makes the dungeon a graph rather than a stack — but finding one has to be worth
something, and two staircases in the same room turn a choice of route into a choice of
tile. Each descent therefore claims a room of its own, whether it is a staircase or a
pit, and a floor with more descents than rooms places as many as it has rooms to put
them in.

The way back up is not bound by this. It is a fixed point every floor must have for an
arrival to resolve, and a landing that also holds a way onward is a legitimate room
rather than a degenerate one.

### 7. Chests

Chests are laid last, within the archetype's chest budget, on room tiles that no
connector has claimed and that are away from doorways, so a chest never blocks the way
through a room. They are laid once, and nothing ever adds or removes one. Each chest is numbered in the order it was laid. That number and the floor's seed
are what loot seeds the chest's contents from, so generation never rolls what a chest
holds and the floor never stores it.

Laying chests takes a generator derived from the floor's, so a floor that gets more
chests doesn't shift anything generated before them.

## Archetypes

An archetype is the authored data a floor is generated inside. It holds ranges rather
than values, and generation draws from those ranges.

| Field | Meaning |
|---|---|
| `size` | minimum and maximum floor width and height |
| `rooms` | how many rooms to aim for, as a range |
| `roomSize` | minimum and maximum room dimensions |
| `loops` | extra non-tree connections, as a range |
| `doorChance` | how often a room threshold becomes a door rather than an open archway |
| `lockedChance` | how often a door is locked |
| `chests` | how many chests to lay, as a range |
| `chestTable` | the loot table every chest on the floor rolls on |

An archetype names no absolute coordinates and no specific rooms. A generator that
needed hand-placed detail to produce a good floor would have failed at its job.

## The Dungeon Plan

Floors form a graph, so something has to decide the graph before any floor is built.
The plan is generated first: a set of floor descriptors, each with an id, an archetype,
a floor number and the depth label shown for it, the ids of the floors its connectors
lead to, and the floor its stairs up lead back to. The entrance has no floor above it,
so its stairs up name no destination.

**A floor's number is its place on the stairway down from the entrance**: the entrance
is one, the floor its stairs down reach is two, and so on. A pit that skips a floor is
a shortcut and changes no floor's number, because the number says how deep a floor
sits, not how the party happened to arrive. It is what the dungeon's difficulty grows
with, and it is fixed in the plan, so it is known before a floor is built and survives
in the save with the rest of the plan.

The plan is generated from the campaign seed and is small enough to hold entirely.
Floors themselves are built lazily — a floor is generated the first time the party
would arrive on it, not when the campaign begins — so a campaign does not pay to build
levels nobody visits.

Because the plan fixes the graph first, a connector always names a floor that will
exist, and a floor's exits are known before its interior is.

## Arriving on a Floor

A floor is built the first time the party would arrive on it. Exploration asks for a
floor it does not hold through a provider handed to it at campaign setup; generation
answers. Exploration never learns that a generator exists, and the floor it receives is
cached and saved from then on, so a floor is still built exactly once.

**Generation is the floor's first stocking, not a re-stocking.** A floor the party has
never left has no departure recorded against it, so arriving on a newly built floor
re-stocks nothing. The monsters standing in it on the first visit are the ones
generation put there.

**A connector names a rule, not a coordinate.** Floor A's stairs down cannot name a
tile on floor B, because B does not exist when A is built. Instead a connector carries
the destination floor and an *arrival rule*, resolved against the destination once it
exists:

| Rule | Arrives at | Used by |
|---|---|---|
| `STAIRS_UP` | the destination's matching upward staircase | stairs down |
| `STAIRS_DOWN` | the destination's downward staircase to the floor being left | stairs up |
| `RANDOM_ROOM` | a tile drawn from any room on the destination | pits, and later teleports |

Descending a staircase therefore lands the party on the staircase back up, and climbing
it lands them on the staircase they came down, which is what makes a descent
retraceable. Falling down a pit lands them somewhere unknown with no way back, which is
what makes a pit a hazard rather than a shortcut.

Every floor holds at least one upward staircase, so `STAIRS_UP` can always be resolved.

## Re-stocking

Exploration decides *when* a floor is re-stocked and by how much; generation answers
*what* refills it. Given a floor and how long the party was away, generation decides
which rooms are worth refilling, asks the enemies segment which bands go in them, and
returns the contents with their positions. Which bands exist is not generation's
business; where they stand is.

It never touches the layout. Re-stocking is derived from the
floor's own seed combined with a re-stocking counter, so the same floor re-stocked
twice after the same absence gives the same result, and a floor visited repeatedly does
not converge on one arrangement.

Given the re-stocking's strength, in a fixed order: every warband still on the floor
moves to a room, when a number drawn for it falls under the strength; then each warband
the floor is short of — against the three it was stocked with — returns, when a number
drawn for it falls under the strength. Where the moved and returning warbands stand is
drawn after every decision, from the same generator, so the decisions for a given
re-stocking count are the same whatever the strength. A floor never holds more warbands
than it began with.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Two ways down | Each descent claims a room of its own | Any free room tile, several descents per room allowed; one descent per floor | Several ways down is what makes the dungeon a graph, but two of them in one room collapses the choice into a tile the player picks without exploring for it. Restricting to one per floor would throw away the branching instead of protecting it. |
| Randomness | A seeded generator passed explicitly into every call | A module-level generator; `Math.random` | The HLD makes reproducibility a falsification signal. An explicit generator also lets a test assert a property across a thousand seeds, which is the only way a generator can be meaningfully tested. |
| Room placement | Recursive splitting, one room per leaf region | Scattering rooms and rejecting overlaps; cellular automata caves | A split cannot overlap, so there is no rejection loop that can fail or run long on an unlucky seed. Caves suit a different genre; this one wants rooms and corridors. |
| Connectivity | Guaranteed by construction, joining the rooms in one chain | Generating freely, then detecting and repairing disconnection | A repair pass is a second generator with its own failure modes. A floor that cannot come out disconnected needs no check. |
| Loops | Extra connections drawn from the archetype | Leaving the corridor tree as-is | One route between any two points makes a floor tedious and trivially mapped. Loops are what make a map worth drawing. |
| Locked doors | Never the last open route into a region | Anywhere | A lock is a wall until a key exists, so a region reachable only through locks would be sealed. Each lock is tried and undone if it would strand anything. |
| Room count | A target the generator approaches, not a contract | Failing when an archetype cannot be satisfied | An archetype asking for more rooms than a floor can hold should give a smaller floor, not an error. Generation has no good way to refuse. |
| Arrival | A rule carried by the connector, resolved at the destination | Coordinates named by the source connector | A source floor cannot name a tile on a floor that does not exist yet. Descending to the matching upward staircase is also a rule, not a coordinate — it says what the arrival means. |
| Lazy floors | Requested through a provider exploration is handed | Exploration calling generation; generating every floor up front | Exploration already takes its neighbours as injected hooks. A provider keeps the boundary intact and leaves the generated floor cached and saved thereafter. |
| Floor building | Lazily, the first time the party would arrive | Building every floor when the campaign starts | A campaign should not pay to build levels nobody visits, and the plan already guarantees the connector's destination exists. |
| Plan versus floors | The graph is fixed first, floors filled in later | Deciding each floor's exits as it is generated | Deciding exits during generation means a connector can point at a floor whose archetype is not yet chosen, or at nothing at all. |
| Floor number | Place on the stairway down from the entrance, fixed in the plan | Counting the shortest route from the entrance, pits included; reading it from the depth label | A pit is a shortcut past a floor, not a reason for the floor below to be easier. The label is for display, and a number parsed out of display text breaks the first time the label is reworded. |
| Re-stocking seed | The floor seed combined with a re-stocking counter | Re-running generation; drawing fresh randomness each time | Re-running generation would rewrite the layout the party has mapped. A counter keeps each re-stocking reproducible while stopping a floor converging on one arrangement. |

## Open Questions & Future Decisions

### Resolved

1. ✅ **The seed is the floor** — identical seed and archetype give an identical floor, always.
2. ✅ **Layout and chests are frozen** at generation; only room contents are ever refilled, and an opened chest stays opened.
3. ✅ **Connectivity is guaranteed by construction**, not checked and repaired.
4. ✅ **Archetypes are ranges**, and hold no absolute coordinates.
5. ✅ **A floor lays no traps and no secret doors**; every edge is what it looks like.
6. ✅ **The dungeon plan fixes the floor graph first**; floors are generated lazily.
7. ✅ **Re-stocking derives from the floor seed plus a counter**, never from re-running generation.
8. ✅ **Generation is a floor's first stocking.** Arriving on a newly built floor re-stocks nothing.
9. ✅ **Room count is a target**, not a guarantee — a small floor delivers what fits.
10. ✅ **Every region keeps a route in that is not locked.**
11. ✅ **Connectors carry an arrival rule**, resolved against the destination once it exists.
12. ✅ **Every floor holds an upward staircase**, so a descent is always retraceable.
13. ✅ **Chests are laid last**, from a derived generator, numbered by when they were laid; generation never rolls their contents.
14. ✅ **A floor's number is its place on the stairway down**, fixed in the plan; a pit changes no floor's number.

### Deferred

1. **Themed floors.** Archetypes currently bound quantities, not character — no crypts that differ from caverns in anything but numbers.
2. **Set pieces.** A hand-authored room dropped into a generated floor — a boss chamber, a vault — has no mechanism.
3. **Re-stocking density.** A floor refills toward the three warbands it was stocked with. How many a floor is worth is untuned; what each warband is made of follows the floor's number.
4. **Archetype progression.** Nothing decides which archetype a floor of a given number should use, or how a campaign escalates. Different loot on different floors waits on this, since a floor's chest table is its archetype's.
5. **Floor size versus drawn depth.** A long straight corridor beyond the maximum drawn depth is invisible past its limit; whether archetypes should avoid sightlines that long is untested.
6. **Traps and secret doors.** Neither is laid. Returning them would need a reason to look for them (a search action and the skill behind it) and a rule that a secret never seals a region, as locks already have.

## References

- `docs/high-level-design.md` — procedural content within authored guidelines.
- `docs/intent/exploration/exploration-design.md` — the floor model generation fills in, and the re-stocking it serves.
