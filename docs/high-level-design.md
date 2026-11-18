# High-Level Design: Deepcrawl

## Problem

Party-based dungeon crawlers in the Wizardry lineage — a fixed party, turn-based
combat, a dungeon that punishes overreach — are deep, slow-paced games
that suit short sessions well. Almost none of them are playable in a browser on a
phone. The ones that exist are either ports that assume a controller and an
uninterrupted hour, or shallow idle games wearing the genre's clothes.

Deepcrawl is that genre, built for the way people actually have time: a few
minutes at a stretch, on whatever device is in reach, with no install, no account,
and no lost progress when the tab closes.

## Approach

A turn-based, party-vs-party dungeon crawler delivered as an offline-capable PWA.

Four commitments carry the design.

### Nothing is real-time

No part of the game tests reflexes or timing. Combat, exploration, and every menu
advance only when the player acts. This is a design commitment first — the game is
about decisions — and it carries a large architectural dividend: the simulation is
a deterministic state machine, so it can be tested exhaustively and rendered by any
presentation layer without timing coupling.

### First-person, stepped, with the map in the corner

The dungeon is seen from the party's own eyes, drawn in 2D, in the manner of the
later Wizardry entries. The party occupies one tile facing one of four directions;
it steps forward a whole tile or turns ninety degrees, never between. An automap in
the corner shows the bird's-eye view, filling in as the party explores.

This is what makes the dungeon a place rather than a diagram. The first-person view
supplies the claustrophobia and the disorientation that give mapping its point; the
automap supplies the orientation that keeps disorientation from becoming tedium.
Neither view works without the other.

Stepped movement is the spatial counterpart of turn-based time: position is
discrete, facing is discrete, and the world advances a step at a time. Facing and
the set of tiles the party has seen are therefore simulation state, not rendering
detail — the automap draws what the party has actually observed, so what has been
seen must be recorded where the save can hold it.

### One party, one save, real consequences

A single persistent save file holds one party across a whole campaign. Characters
can die; death is recoverable at a cost, not erasing. The player lives with the
results of their decisions rather than restarting from a clean slate, which is
what makes the decisions weigh anything.

### Procedural content within authored guidelines

Floors, enemy compositions, and loot are generated rather than hand-placed, but
generation runs inside constraints authored as data — floor archetypes, encounter
budgets, loot tables, affix rules. Generation supplies variety; the authored
guidelines supply coherence. Neither pure hand-authoring (an unsustainable content
burden for one developer) nor unconstrained generation (incoherent dungeons) is
acceptable alone.

## Target Users

- **The short-session player.** Has five to fifteen minutes, on a phone, standing
  up. Needs the game to resume exactly where it was and to be fully playable with
  thumbs. Will not tolerate losing progress to a closed tab.
- **The systems player.** Comes for the party-building and the combat maths. Wants
  classes, equipment, and abilities that interact, and wants to understand why an
  encounter went badly. Will read numbers.
- **The developer.** Deepcrawl is built solo under Linked-Intent Development. The
  architecture has to stay legible and testable enough that a session picked up
  weeks later can be understood from the docs and the specs alone.

## Goals

- A complete campaign loop: form a party, descend, fight, loot, return, improve,
  descend deeper.
- An identical play experience by keyboard and by touch — neither is a degraded
  port of the other.
- Fully playable offline after first load; progress survives a closed tab, a
  refresh, and an app update.
- A simulation layer testable without a renderer, so EARS specs assert game
  behavior directly rather than asserting through the UI.

## Play Objectives

What the design should encourage players to *do*. These are not software
requirements: no spec asserts them and no test can prove them. They are the
behaviours the segments exist to produce, and they are the standard a proposed
mechanic is judged against — a mechanic that serves none of them needs another
justification.

- **Early floors stay worth revisiting.** A player who has reached the tenth floor
  should still find reasons to walk the second. Falsified when optimal play is to
  descend and never look back.
- **Who acts, and on whom, decides fights.** A player should be able to explain why
  an encounter went badly and change the outcome by building the party differently or
  spending its turns differently. Falsified when a fight plays out the same whatever
  the player does with it.
- **The dungeon is worth mapping.** A player should want to fill the map in, and
  should navigate by looking at the dungeon rather than by reading the map.
  Falsified when players ignore the map, or when they play entirely from it and
  never look at the view.
- **Dragging out a fight never pays.** Combat stops the clock, so no hunger is
  spent while it lasts. Nothing else may accrue to the party for
  staying in a fight longer either — no regeneration, no re-preparation, no recovery
  on a timer. Falsified the moment stalling an already-won encounter becomes the
  optimal play.

## Non-Goals

- **Real-time or action combat.** No timing windows, no reaction tests, and no
  clock that advances while the player is deciding. Combat orders its turns by a
  readiness that fills in the fight's own time, but that time stops the moment
  anyone needs asking — a turn order, never a test of speed.
- **Roguelike run structure.** No permadeath, no run-scoped meta-progression, no
  wiping the save on a party loss.
- **Positional combat.** There is no battlefield at all: no grid, no rows, no reach.
  Every combatant can act on every other, and a fight is decided by when each one
  acts and on whom they spend it. Rejecting position is what keeps combat readable on
  a phone and keeps enemy AI tractable.
- **Multiplayer or any server component.** The game is a static PWA; there is no
  backend, no account, and no cloud save.
- **3D rendering.** The first-person view is drawn in 2D with PixiJS — layered
  sprites and scaled art, not a 3D scene graph, not raycasting into a texture-mapped
  world.
- **Free-roaming movement.** No analog position, no turning through intermediate
  angles, no strafing off the tile grid. The party is on a tile, facing a direction.
- **Mod support and user-authored content.**

## Tenets

Ordered — when two conflict, the higher one wins.

- **Depth over breadth.** When choosing between another system and more
  interaction between the systems that already exist, deepen what is there. Few
  mechanics that combine richly beat many that each do one thing.
- **Thought over reflex.** When an interaction could reward either a quick
  reaction or a good decision, make it reward the decision. Nothing in Deepcrawl
  is a test of timing.
- **Setbacks, not erasure.** When a failure state could either destroy progress or
  impose a recoverable cost, make it recoverable. The single save file means the
  player lives with consequences; it should never mean they lose everything.

## System Design

The project splits into a **simulation core** — pure data and deterministic
functions, no renderer — and a **presentation shell** that draws simulation state
and translates input into simulation actions. The boundary is one-directional: the
simulation never imports PixiJS and never touches the DOM.

```mermaid
flowchart TB
    subgraph shell["Presentation shell"]
        view["First-person view — 2D corridor drawn from tile and facing"]
        automap["Automap — bird's-eye view of discovered tiles"]
        input["Input — keyboard + touch, one action vocabulary"]
    end

    subgraph sim["Simulation core (no renderer, no DOM)"]
        combat["Combat — party vs party, readiness, targeting"]
        party["Party — characters, stats, death and revival"]
        explore["Exploration — tile and facing, stepping, discovery, encounters"]
        dungeon["Dungeon generation — floors from archetypes"]
        loot["Loot and items — generation, inventory, equipment"]
        enemies["Enemies — families, points, encounters, roaming"]
        magic["Magic — spells, spell slots, casting"]
        camp["Camp — resting, and what it restores"]
        food["Food — hunger, ingredients, the pot"]
    end

    content["Content definitions — authored data: archetypes, tables, rules"]
    save["Persistence — single save file, browser-local"]

    input --> explore
    input --> combat
    explore --> view
    explore --> automap
    combat --> view
    explore --> combat
    combat --> party
    explore --> dungeon
    combat --> loot
    explore --> loot
    content --> dungeon
    content --> combat
    content --> loot
    content --> enemies
    explore --> enemies
    enemies --> combat
    dungeon --> loot
    loot --> party
    combat --> magic
    explore --> magic
    explore --> camp
    camp --> magic
    camp --> food
    explore --> food
    food --> party
    magic --> party
    content --> magic
    sim <--> save
```

**Combat.** Party-vs-party resolution, with no position in it: every combatant may
act on every other, and what a combatant can do is decided by their abilities and
equipment rather than by where they stand. Owns readiness, targeting, ability
effects, and damage. Readiness is how the fight decides who acts next; what the player
reads is the turn order it projects, a queue of who acts in what order, so the
arithmetic of the bars never has to be watched or waited for.

There is no scheduler above combat and exploration. Each owns its own advance of time
— exploration the tick, combat the readiness that fills in the fight's own time — and
input reaches whichever of the two is running.

**Party.** The player's characters: stats, classes, progression, equipment loadout,
the pack and the purse of gold the party shares, and the conscious / unconscious / dead / ashes / lost state machine. A party holds at most
four characters. Also owns total level — the sum of a character's skill ranks — which
is how much of a character there is, in one number, wherever one is needed.

**Exploration.** The party's tile and facing, stepping and turning, the tick counter
every other segment reads, and the record of which tiles have been discovered. Also
encounter triggering, interactables, and the descend/return loop. Discovery state is
owned here rather than by the automap:
the automap is a view of what the party has seen, and what the party has seen has
to survive a save.

**Dungeon generation.** Produces a floor from an archetype plus a seed. Seeded and
reproducible, so a floor can be regenerated identically and tested. Generation also
places a floor's chests, within the archetype's loot budget. Floors form a
graph rather than a stack: a floor's connectors name target floors by id, so one
floor may lead to several. A floor's number is its place on the stairway down from the
entrance, which a shortcut past it does not change, and it is what the dungeon's
difficulty grows with: one floor harder than the last, never in steps.
Floors are generated once and persist for the campaign. The dungeon is not simulated
while the party is away; a floor is re-stocked on return in proportion to the time
elapsed, so a known map stays accurate about its layout and unreliable about what
occupies it.

**Loot and items.** What an item is, and what the party finds. Loot is generated,
never placed by hand: a defeated band and an opened chest each yield items and gold,
drawn from authored loot tables. A table sorts its items into rarity tiers and is
rolled from the top down, legendary first and common last, so the rarest tier is
always the hardest to reach and the odds of every tier are data. Items are equipment,
which is worn, and consumables, which are used up from the pack in a fight or out of
one. Affix rules, which vary an item within its kind, come later, once there are
enemy numbers to balance them against.

**Magic.** What a spell is and what casting one does, in a fight or out of one. Spells
are authored data. A character knows the spells their class may cast in a school they
hold a rank in, and pays for each cast with a spell slot of the spell's rank; slots are
an attrition resource, spent across fights and restored only by camping. What a spell
does is fixed, never rolled, so its preview is its result.

**Camp.** Where the party stops to recover. Camping restores spent spell slots, and is
where food is cooked and eaten: camping clears whatever buffs are still running, so each
camp is a decision to give up what was cooked last. Camping is refused with an enemy in
sight and costs time, so roaming enemies move while the party rests.

**Food.** Hunger, and what feeds it. Every character grows hungrier with every tick
outside a fight: fed for a long while after a meal, then hungry by steps that weaken them,
then starving, which drains hit points but never kills. Food is found as loot, dropped by
enemies, foraged at camp, and carried from the start. It is eaten only at camp, from one
pot whose ingredients decide the meal: what dominates the pot decides the buff it gives,
and the cook's skill decides how strong.

**Enemies.** What the dungeon is made dangerous with, and how it gathers into
encounters. Every enemy belongs to a family and carries a points rating of how much
trouble it is. An encounter is drawn from one family to a points budget that grows
with the floor number, so a deeper floor fields more, or worse, of the same kinds of
thing, and an enemy too costly for a floor's budget simply does not appear there.
What defeating an enemy teaches follows from its points, so a fight's reward grows
with the floor exactly as its danger does.

**Content definitions.** The authored guidelines generation runs inside — floor
archetypes, encounter budgets, loot tables, spells, ability definitions — and the combatants
themselves, each in a file of its own under `src/game-data`. Data, not code, and
separate from the code that reads it: a goblin is edited without opening a module.

**Persistence.** One save file in browser storage, holding the full campaign
state and written automatically, so there is no save button and nothing to remember.
The schema is versioned; an app update must not orphan an existing save.

**Input.** Keyboard and touch both produce the same action vocabulary; the
simulation cannot tell which was used.

**First-person view.** Draws the corridor ahead from the party's tile and facing,
in 2D — layered sprites for walls, doors, and features at each depth step. Consumes
the floor layout and the party's position; owns no game state of its own.

**Automap.** Draws the bird's-eye view of the tiles exploration has marked
discovered, with the party's position and facing on it. A second view of the same
simulation state, not a second model of the dungeon.

Both views are stateless with respect to game logic — the simulation is the single
source of truth, and the two views must never disagree about where the party is.

Each component above is a candidate arrow segment with its own LLD, drafted when
work first reaches it rather than all at once.

## Key Design Decisions

| Decision | Alternatives considered | Rationale |
|---|---|---|
| Turn-based throughout, with combat's order of acting set by a readiness that fills in the fight's own time | A round in which everyone acts once, resolved in initiative order; real-time action on a live clock | The game is about decisions, not execution, and the simulation has to stay a deterministic state machine testable without a renderer. A readiness bar costs neither: the fight's time advances only between actions, never while a decision is pending, so an hour of thought costs exactly what a second of it costs. A round in which everyone acts once would make a quick character and a slow one differ only in who moves first, wasting the attribute that decides speed everywhere else in the game. |
| The order of acting is shown as a queue of upcoming turns, projected from readiness | A readiness bar on every combatant, filling on screen; true rounds with a fixed order, as Baldur's Gate 3 and Divinity: Original Sin run them | A filling bar beside a hit-point bar is two similar bars side by side, which a phone screen makes easy to confuse, and watching bars fill is time spent waiting rather than deciding. A queue answers the only question the bars were asked, who acts next, and lets the fight jump straight to the next turn. Keeping readiness underneath keeps the difference between a quick combatant and a slow one: the quick one simply appears in the queue more often. True rounds would show the same strip but reduce Dexterity to who moves first. |
| No scheduler above combat and exploration; each advances its own time | A turn engine owning one action queue for the whole game, with both segments submitting to it | The two run on clocks that are not the same clock and never run at once: exploration counts ticks that spend food, combat counts a readiness that fills only between actions and stops dead for a decision. An engine over both would arbitrate nothing, and would need a unit of time that fits a corridor and a sword swing equally — which is the coupling the turn-based commitment exists to avoid. Each segment owning its own advance keeps the two clocks from ever having to be reconciled. |
| Single persistent save, campaign-shaped | Roguelike runs with permadeath; multiple save slots | Consequences have to persist for decisions to weigh anything. One slot rather than many keeps the player from save-scumming around the consequence. |
| No positioning: any combatant may act on any other | Front row / back row, where row sets reach and exposure; a free tactical grid (XCOM/FFT) | Rows constrain who may be targeted without asking the player anything: a character's options follow from where they were put long before the fight, so most turns have one legal answer and the back rank often has none. Removing them puts every combatant in reach of every other, which makes each turn a choice of *whom to spend it on* rather than a check of who is allowed to act. Reach, exposure and the protective role a front rank played return as properties of equipment and abilities, which are chosen in the fight's own terms. A grid would cost a phone screen and pathfinding for the same question. |
| No light system: the party sees a fixed distance, and nothing is ever dark | Carried light sources that burn down with the clock, setting how far the party sees and whether it can see enemies; light as an accuracy penalty in combat | Light as a resource asks the player to manage a timer whose only answer is carrying more torches, and as a visibility rule it mostly decides whether the player gets to see the dungeon at all. Neither is a decision worth making repeatedly. A fixed sight distance keeps the map earned by walking and keeps line of sight meaningful, without a meter attached. |
| Party of four | Five; six | Four is one seat per class, so every member is a deliberate pick and adding a second of anything means going without something else. A small party also makes every loss felt and every turn a large share of the party's output, and four portraits sit legibly in a phone-width column beside an enemy group that outnumbers them. |
| A fight's opening order is random | Surprise from awareness, filling the bars of whichever side saw the other first; opening order by Dexterity | An ambush is the largest single swing a fight can contain, and deciding it from proximity and line of sight hands it to circumstances the player mostly cannot read or influence from a first-person view. A random opening keeps encounters from playing out alike without making any of them decided before the first turn. Starting ahead is something a character earns through an item or a skill that grants it, so it becomes a choice of build rather than an accident of the corridor. |
| Characters and enemies are one shape | Enemies carrying their own reduced set of combat stats | A monster that is a different kind of thing from a character needs every rule written twice, and the two copies drift. One shape means combat, the display and the save read a combatant without asking which side it is on, and a goblin can be given anything a character can have. Enemies carry no class, being authored whole rather than grown. |
| Combatants authored as one file each, in a data folder | A table per kind inside the module that reads it | A file per combatant is editable by hand, diffs cleanly, and can be added without touching code. Bundling them into the module that consumes them is what makes content look like a code change and keeps non-code edits inside a programming language. |
| Death recoverable, at a cost | Permadeath; death impossible | Follows the *setbacks, not erasure* tenet. A death the player can undo for free is not a consequence; one they cannot undo at all contradicts the single-save structure. |
| Loot rolled by rarity from the top tier down: a chance at legendary, and on a miss a chance at epic, then rare, then uncommon, with common the floor | One weighted draw across every item in a table; a fixed drop per enemy | A single weighted draw makes the rare items' odds depend on how many common items share the table, so authoring another dagger quietly makes a legendary scarcer. Rolling tier by tier keeps each tier's odds a number someone wrote down, and changing one tier leaves the others where they were. A fixed drop makes every fight's reward known in advance, and a find that can be predicted is not a find. |
| Encounters drawn from one enemy family to a points budget that grows with the floor number | Named band templates; enemies assigned to depth tiers | A named band is the same fight every time it appears, and growing the dungeon means authoring a band per depth. Tiers make difficulty jump at each boundary and make an enemy belong to one stretch of the dungeon. A budget scales a step at a time, lets any enemy appear wherever it is affordable, and makes adding an enemy to a family enough for it to start turning up. |
| Procedural generation constrained by authored data | Fully hand-authored floors; unconstrained generation | Hand-authoring every floor is unsustainable solo; unconstrained generation produces incoherent dungeons. Authored archetypes and tables bound the generator's output space. |
| First-person 2D view plus a corner automap | Top-down view of the whole floor; first-person with no automap; 3D or raycast rendering | The first-person view makes the dungeon a place to be lost in, which is the genre's appeal; the automap keeps being lost from becoming tedious. A top-down view gives orientation for free and loses the tension. 3D is disproportionate for a 2D sprite game and costs mobile performance. |
| Facing and discovered tiles are simulation state | Treating facing as camera state and discovery as automap state | The automap must show what the party actually saw, and that has to survive a save. Putting either in the presentation layer would mean the renderer owns state the save file needs. |
| Simulation/presentation split, one-directional | Game logic living inside Pixi scene objects | Lets specs assert game behavior directly rather than through the UI, and lets the first-person view and the automap draw from one source that cannot disagree with itself. Enforced by the simulation layer importing no renderer. |
| Browser-local save, no backend | Server-side save with accounts | The project deploys as a static PWA to GitHub Pages. A backend would add accounts, hosting cost, and an online requirement, all against the offline-first goal. Cost: the save is device-local and losable, which makes export/import the mitigation. |

## Success Metrics

Falsification signals — conditions under which Deepcrawl would be judged broken:

- A player cannot complete a descend → fight → loot → return → improve cycle
  without touching a keyboard, or cannot complete it without touching a screen.
- The same seed and the same action sequence produce different simulation state on
  two runs.
- Any file in the simulation layer imports PixiJS or references the DOM.
- A deployed app update leaves an existing save file unreadable.
- The game does not resume where it left off after the tab is closed and reopened.
- The automap shows tiles the party has never seen, or omits tiles it has — or it
  and the first-person view disagree about where the party is standing or facing.
- A player cannot navigate the dungeon from the first-person view alone, or cannot
  tell from the automap where they have not yet been.

## References

- Genre prior art: the later Wizardry entries — first-person stepped exploration
  with a corner automap. Etrian Odyssey for mapping as a pleasure in itself; Darkest
  Dungeon for recoverable-loss design; Baldur's Gate 3 and the Divinity: Original Sin
  games for a turn order read off a strip along the top of the screen.
- Development process: Linked-Intent Development — https://linked-intent.dev
- Live deployment: https://mjschleckser.github.io/deepcrawl/
