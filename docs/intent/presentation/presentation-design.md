---
parent: high-level-design
prefix: PRESENT
---

# Presentation

## Context and Design Philosophy

Presentation draws simulation state and turns input into simulation actions. It holds
no game state of its own: every pixel on screen is a function of what the simulation
currently says, and the only way anything changes is that an action was performed.

Three principles shape the design.

**Presentation remembers only what it was told once.** Every drawing is a function of
what the simulation currently says. The single exception is a record of events already
reported: a resolved action returns what happened once and never again, and since
nothing animates, a fight would otherwise be perceived only as the state that came out
the other side. Keeping that record is not holding game state — the simulation stays
the only authority on what is true — but it is the one place the renderer remembers
rather than reads.

**Two views, one truth.** The first-person view and the automap show the same party
standing on the same tile facing the same way. They are separate drawings of one
state, never two models that must be kept in step, so they cannot drift apart.

**Nothing is real-time, so nothing redraws on a clock.** The world advances only when
the player acts. A renderer looping at sixty frames a second would burn a phone
battery redrawing an unchanged corridor. Presentation redraws when an action changes
the state, and otherwise does nothing at all, the one exception being a fight playing
out a pause or a judder.

**The simulation cannot tell who is playing.** Keyboard and touch resolve to the same
action vocabulary before anything reaches the simulation. No code below this layer
ever branches on the input device.

## What This Segment Owns

The boundary with exploration is worth stating plainly, because it is the one most
likely to blur.

| | Owned by exploration | Owned by presentation |
|---|---|---|
| Automap | which tiles, edges, and enemies may be shown | how they are drawn, where the widget sits, how it expands |
| First-person view | what stands ahead, and to what depth | the perspective, the geometry, the colours |
| Input | the action vocabulary and both of its paths | reading the keyboard, hit-testing taps, drawing the controls |

Exploration answers *what may be seen*. Presentation answers *what it looks like*.
Anything that would survive a change of renderer belongs on the left.

## Scene Structure

One PixiJS application, five layers, drawn in order:

```
stage
├── viewLayer    the first-person corridor, filling the screen
├── mapLayer     the automap widget, a corner overlay, expandable
├── fightLayer   the fight panel and the turn strip, while an encounter runs
├── partyLayer   the party screen, while it is open
└── hudLayer     prompts, touch controls, the build stamp and the save note
```

Each layer is rebuilt from state by its own draw function. No layer keeps a retained
model of what it drew last; a redraw clears and re-emits.

**Every drawing names every layer.** A layer with nothing to show is given an empty
drawing rather than left out, because a layer that is merely omitted is a layer nobody
clears — and what it drew last stays on the screen. Leaving a layer out of a drawing is
the one way this design can leak, so it is not a thing a drawing is allowed to do. At the sizes involved — a
few dozen polygons for the corridor, a few hundred cells for a map — rebuilding is
cheaper to reason about than diffing, and it removes an entire class of bug where the
screen disagrees with the state because an update was missed.

## The First-Person View

The corridor is drawn as a series of **depth frames**: nested rectangles receding
toward a vanishing point at the centre of the screen. Frame 0 is the screen edge;
each subsequent frame is the previous one scaled toward the centre by a fixed ratio.
The band between two consecutive frames is where one tile's worth of wall, floor, and
ceiling is drawn.

```
┌─────────────────────────────┐  frame 0  — the tile the party stands on
│ ╔═════════════════════════╗ │
│ ║  ┌───────────────────┐  ║ │  frame 1
│ ║  │  ╔═════════════╗  │  ║ │  frame 2
│ ║  │  ║             ║  │  ║ │  frame 3 — a wall blocks here
│ ║  │  ║             ║  │  ║ │
│ ║  │  ╚═════════════╝  │  ║ │
│ ║  └───────────────────┘  ║ │
│ ╚═════════════════════════╝ │
└─────────────────────────────┘
```

For each depth the simulation reports, the view draws the floor and ceiling bands,
then a left wall panel where the tile is walled to the left, a right panel where it is
walled to the right, and — where the way ahead is blocked — a flat panel closing off
the corridor at that frame.

**Drawn far to near.** The deepest frame is emitted first, so nearer geometry paints
over it. Painting in this order removes the need for any depth test: a wall two tiles
away simply cannot obscure one that is adjacent.

**Distance is drawn as shade.** Each depth is drawn a fixed step darker than the one
nearer to it, by distance alone, so the corridor recedes rather than standing flat.
Nothing in the dungeon is dark; the shading is perspective, and it is the same on every
tile at the same depth.

Stairs and pits are markings on the floor within the band for the depth they occupy.
A chest is drawn standing on the floor at its depth, a box with a lid, scaled to that
depth's frame like a figure. An opened chest is drawn with its lid thrown back, so a
room already looted looks it.

**An enemy in the passage is drawn standing in it**, a figure on the floor of the
depth the simulation reports it at and scaled to that depth's frame like everything
else. It carries the horned head the automap marks it with, so the thing on the map and
the thing down the corridor are recognisably one thing.

**A door is drawn on the frame, not on the floor**, because it is a thing in the way
rather than a thing underfoot. A closed door is a panel of timber across the frame the
corridor stops at, lighter than the stone around it and carrying a handle, so a way on
is never taken for the end of a passage. An open door is drawn as its frame alone, the
corridor visible through it — the doorway the party has already been through, which is
what tells one stretch of passage from another.

## The Automap

An overlay on the first-person view, drawn from what exploration says may be shown and
nothing else.

- Discovered tiles are cells; discovered edges are strokes along the cell boundary.
- Walls and doors are distinguished by stroke, and
  a door shows whether it stands open: closed, it bars the edge; open, it leaves the
  gap the party walked through between its two posts.
- Stairs carry a square and pits a ring.
- A chest carries a small filled box while unopened and an outlined one once opened,
  so the map shows which rooms still hold something.
- The party is a triangle pointing the way it faces.
- Enemies appear only where exploration reports them, which is only where the party
  can presently see them, and are drawn as a creature mark rather than a dot, so one is
  not read as the party. Every enemy shares that mark; telling a goblin
  from a mage on the map is authoring nobody has done.

The Map control sits in the top-right corner. It is a short button, about as tall as it
is wide on a phone, so it covers little of the corridor's ceiling.

**The map has three states, and the control steps through them.** *Expanded*, it is drawn
large over the middle of the view, translucent enough that the corridor still reads
behind it. As a *minimap*, it is a small square in the top-left corner, opposite the
control. *Hidden*, nothing is drawn and the corridor has the screen to itself. Each press
of the control or the map key moves one step smaller — expanded to minimap, minimap to
hidden — and from hidden it comes back expanded, so the full map is never more than one
press away. Every state is the same drawing at a different scale, never a different map
with different rules.

**It opens expanded**, because the map is what a player is building and the reason to
keep walking.

**The map never lies under a control.** Expanded, it is fitted, at the largest scale that
keeps the whole floor in view, into the free space of the centred column: below the Map
control and above the action bar. A map sized to the window alone grows, on a large or
square screen, until it runs under the buttons along the bottom, and a map drawn beneath a
button is a map half read. The minimap is held small enough to stay clear of both too.

## Input

A single handler resolves every event to an action before anything else happens:

```
keydown ──▶ actionForKey(key) ──┐
                                ├──▶ perform(state, action) ──▶ redraw
pointerdown ─▶ hit-test ────────┘
              actionForTouch(region)
```

Tap regions overlay the first-person view and are defined in fractions of the
viewport, not pixels, so they hold their proportions on any screen:

```
┌─────────────────────────────────┐
│┌─┐                         [Map]│ ← automap widget, and its control
││▓│ ┌───────────────┐            │
│└─┘ │               │            │
│ ◀  │  step forward │  ▶         │
│turn│               │ turn       │
│left│               │ right      │
│    └───────────────┘            │
│  ┌──────┬──────┬──────┬──────┐  │
│  │party │items │spells│ camp │  │ ← party action bar
│  └──────┴──────┴──────┴──────┘  │
└─────────────────────────────────┘
```

An unrecognised key or a tap outside every region resolves to nothing and is
discarded, rather than being guessed at.

### Controls are drawn, not implied

Every region that can be tapped is visibly drawn. A player on a phone cannot discover
an invisible control, and the project's first target user is holding one — a region
that exists only in the hit-test is a region only a keyboard player benefits from.

Each control is a bordered panel with a label, and no control is smaller than a
thumb: there is a floor on how small a tap target may be drawn, in real pixels rather
than a fraction, because a thumb does not shrink with the viewport.

**A label names the thing, not the key.** `Descend` with a small `Enter` beside it,
never `[Enter] Descend` — the second tells a phone player to press a key they do not
have. Keyboard hints are secondary text on the same control, so one drawing serves
both players and neither is told to use the other's device.

Every hit region is computed in the plan alongside the drawing it belongs to, so the
thing drawn and the thing tapped cannot drift apart. The renderer hit-tests the plan;
it never registers handlers of its own.

Controls come in two kinds, and the difference is how much of the view they cover.

A **navigation zone** — step forward, turn either way — is a large area of the screen,
and a panel that size is a panel large enough to hide the corridor. The corridor is the
game, so a zone draws only its name; its outline appears under the finger and goes when
the finger lifts. The player learns where the zones are by using them, and then gets
their dungeon back.

A **button** — the map, the Items screen, a spell, an option in a fight — is small and
discrete, and covers almost nothing. Buttons keep their panel and their frame, because
a button that is only a word is hard to read as something you may press, and hiding
almost nothing buys almost nothing.

Which kind a control is belongs in the plan rather than being worked out while drawing,
so the rule lives in one place and can be checked.

## Combat

A fight is drawn over the corridor rather than in place of it. The party is still
standing where it was standing, and seeing the passage they were caught in is part of
knowing how badly this is going. The first-person view stays; the combat layer sits on
top of it.

### What is drawn

```
┌───────────────────────────────────────────────────────────────────┐
│  [[B]] [T] [G] [I] [B] [G] [T] [W]                                │ ← the turn order
│                  ╔═════════════════════╗                          │ ← the corridor,
│                  ║                     ║                          │   still there
├───────────────────────────────────────────────────────────────────┤
│  ┌──┐ Goblin      Lv 6     ┌──┐ Bram         Lv 41                │
│  └──┘ ████████ 9/9         └──┘ █████░░░ 14/20                    │
│  ┌──┐ Goblin      Lv 6     ┌──┐ Tam          Lv 38                │
│  └──┘ ████░░░░ 4/9         └──┘ ████████ 20/20                    │
│  ┌──┐ Goblin      down     ┌──┐ Isolde       Lv 33                │
│  └──┘ ░░░░░░░░ 0/9         └──┘ ████████ 20/20                    │
│         ↑ enemies, left            ↑ the party, right             │
├───────────────────────────────────────────────────────────────────┤
│ Wren hits Goblin for 3.                                           │
│ Goblin hits Bram for 6.                                           │ ← the log
│ Tam hits Goblin for 6. Goblin falls.                              │
├───────────────────────────────────────────────────────────────────┤
│ Bram is ready to act!                                             │ ← who is up
│  [1] Attack   [2] Magic   [3] Items       [4] Flee                │ ← the controls
└───────────────────────────────────────────────────────────────────┘
```

**The turn order runs along the top of the screen**, above the corridor and clear of
the fight panel. A combatant is one tile in it, and the tiles run left to right in the
order the simulation reports, so the leftmost is whoever acts now. That tile is drawn
larger and highlighted. The strip always shows the same number of turns, cut off at that
number rather than shrinking to fit more, and a quick combatant simply holds more of its
tiles. It is read and never pressed. The automap is not drawn during a fight, so the top
of the screen is free.

**A tile says who, and whose side, without being read.** It carries the combatant's
portrait inside a frame coloured by side, and a mark in the same small format on both
sides: a character's initial, and an enemy's place in its column, counted from the top
from 1. If the portrait is missing, the frame and the mark still say whose turn it is.

**Enemies of one name are told apart by position.** Every enemy is called by its own name
alone. A column lists a side in a fixed order and the fallen keep their places, and a menu
of targets lists whoever is standing in that same order, so the first entry is always the
highest standing card. The strip says which by number — the third goblin down its column
is 3, and keeps that number when the goblins above it fall — so the order of the coming
turns can be read against the cards. The log does not say which; when one acts, the
highlight on its card does.

**Enemies on the left, the party on the right**, each side a single column of
combatants however many there are. There are no ranks to draw, because there are none
in the fight: a column is the honest shape of a side whose members are all equally
reachable, and it reads the same whether a side holds two or twelve.

**Each column is centred vertically in the region, on its own count.** Two goblins
facing four characters sit level with the middle of the party rather than stacked
against the ceiling with a drop of empty panel beneath them. The two sides are facing
one another, and a formation pinned to the top edge reads as a list that ran out rather
than as a side that is outnumbered.

The centring is settled when the encounter begins and never moves again: a side keeps
its count all fight, because the fallen keep their places. So a column cannot creep
upward as the fight thins it, which is the same promise every other region makes.

**A side too big for the region starts at its top edge rather than above it.** Centring
a column taller than the room it has would push its first combatants off the top of the
panel, so the centring gives way and the column is squeezed to fit, exactly as a crowded
side is handled now.

**A combatant is an icon and two stacked bars.** The icon is a portrait, at the left of
their own side's column and the same size for everybody. The bars sit to its right, one
above the other, each answering one question:

| Bar | Holds | Answers |
|---|---|---|
| Top | Name, total level, and condition when it is not `OK` | *who is this* |
| Bottom | Hit points, and any other resource the fight spends | *how are they doing* |

A combatant carries exactly one filled bar, so on a phone there is never a second bar
beside it to mistake it for. *When do they act* is answered by the turn order, in one
place for everybody, rather than on every card.

### Nothing moves that the player is not moving

**The panel is one fixed frame of fixed regions.** From the top: the two columns of
combatants, then the log, then the line that names who is up, then the controls along
the bottom. Every region keeps its place and its size for the whole encounter, and the
panel keeps its height whatever is in it. The turn order keeps its own place above the
panel in the same way.

This is the whole point of the arrangement. A prompt that appears when somebody comes
ready would otherwise push the columns up by the height of a line of text, exactly when
the player is looking at them to decide; a log that grew would push them again. A fight
is read under time pressure, and a screen that rearranges itself as it is read is a
screen that has to be re-read from scratch. So the regions are laid out once, from a size
the encounter fixes when it begins, and what changes inside them changes within its own
bounds.

**The line that names who is up is always there**, empty when nobody is waiting. It
costs one line of height and buys a formation that never jumps.

**The controls are one row of four**, and that is all the room they take. A further
choice opens over the panel rather than inside the row, so nothing needs reserving for
it and nothing under the thumb moves.

### The log is a window, and it keeps its place

The log is a box of its own with a fixed height, below the combatants and above the
controls, holding the last few lines of the fight and no more.

**It can be scrolled back.** The fight moves quickly and a player who looks away for a
turn should be able to find what they missed. A scrollbar along its right edge says how
much there is and where in it they are; the wheel moves it, and pressing the track above
or below the thumb pages back and forward.

**It follows the fight until the player takes it back.** New lines keep the view at the
bottom, so a player who is not scrolling always sees the newest line; once they scroll
up, the same lines stay in view until they return to the bottom, because a log that
moved under them mid-read would be unreadable exactly when it was wanted.

Somebody who is down keeps their place in the column, drawn spent and dimmed. The shape
of a side that has lost its middle is information, and a column that closed its gaps
would keep moving under the player's eye as the fight went on.

Where every part of every combatant sits is decided in the plan, like everything else,
rather than worked out while drawing.

### The bars, and the fight that plays

**The bottom bar is hit points**, filled to the share of their maximum a combatant has
left and coloured by how much that is: healthy above half, wounded above a quarter,
critical at or below it. The numbers stay on it. A resource that decides what a
combatant can do belongs here beside them, so slots will join them when something
spends slots.

**The top bar is who they are**: name, total level, and — when it is anything but `OK`
— their condition, which is the whole of what a status is until status effects exist.
Both sides carry both numbers, because both sides are the same kind of thing.

**The fight's time is never played out on screen.** When one turn ends, the fight runs
straight on to the next combatant to act, however many of its beats that takes. Every
second a fight spends on screen is either the player deciding or an enemy's blow landing,
and none is spent waiting for arithmetic to finish.

**The combatant acting is highlighted while they act**, on both sides alike, on their
card and at the head of the turn order. Something has to say *this one, now*, or a fight
resolved one combatant at a time reads as a log that writes itself.

**An enemy's turn waits one short pause before it lands.** That pause is the only wait in
a fight and one number sets it. It is what stops a run of enemy turns resolving between
two frames and arriving as a wall of text nobody watched happen. It is as short as a
blow can be followed at, because it is paid on every enemy turn of every fight.

**A character's turn does not wait.** The moment a turn comes to a character, the player
is asked, because the player's own reading time is the pause. Three characters in a row
are three presses as fast as the player cares to make them.

**An attack shakes its attacker**, a quick vertical judder of their icon and bars
together that decays over a moment. Nothing else in the fight moves, so a blow that
lands is otherwise a number changing somewhere on a panel of numbers — easy to miss
entirely, and easier still to miss *whose* it was. What moves is whoever swung.

That pause and the judder are the things in this segment that need a clock. **The ticker
is stopped except while a fight is playing** — a pause to wait out, a card still shaking
— and stops the moment the fight is waiting on the player with nothing left in motion. A
stopped ticker is a rule about not redrawing an unchanged screen, not a vow of poverty; a
screen that is changing on its own is precisely the case it was never meant to cover.

Two clocks are in play and they are not the same one. The **fight's time** is the
simulation's, counts beats, and never moves while a decision is pending or while
anybody stands ready. The player's clock, measured in seconds, sets only the pause before
an enemy's turn and how long a judder lasts. Neither changes what the simulation
resolves; a fight played at any pace comes out the same.

### Being told whose turn it is

While a character is waiting to be told what to do, the panel says so in as many words:
**"Bram is ready to act!"**. It names the character rather than asking a question,
because the question is answered by the buttons underneath it and the thing the player
actually needs to know is which of four characters the next press belongs to.

**While nothing is waiting on the player, that line is not there at all.** Enemies
swinging are not a prompt, and a prompt left standing over them would be inviting a press
that nothing is listening for.

### The log carries the fight

An action resolves in a single frame, and the only motion it leaves is its attacker's
judder, so without a record the player would see only the state that came out the other
side and never learn what happened in between.

The log is therefore not decoration. It is the fight, as perceived: one line per
resolved action, naming who acted, whom they struck, what it cost, and
what it killed. It is built from the event log a resolved action already returns, so the
renderer invents nothing and reports only what the simulation actually did.

### Choosing actions

**One character is asked at a time, and only when their turn comes.** There is no round
to compose. The fight stops at whoever came ready, that character acts, the log takes a
line, and the fight resumes. Nobody is asked in advance and nothing is held pending, so
the panel is only ever offering one combatant's options.

**Every character is offered the same four things, in the same order, every turn:**

| Option | What it does | Unavailable when |
|---|---|---|
| **Attack** | swing what this combatant carries | they carry no attack, or nothing is standing to swing at |
| **Magic** | cast from what this character knows | they know no spell that may be cast in a fight, or have no slot left to pay for one and cannot Overchannel it |
| **Items** | open the Items screen's consumables, to drink something from the pack | the pack holds nothing this character can use |
| **Flee** | take the whole party out of the encounter | escape is certain to fail — something present forbids it, or the party cannot outrun what is chasing it |

**An option that cannot be taken is drawn anyway, greyed and inert.** It keeps its
place, keeps its number, and does nothing at all when pressed — no message, no line in
the log, no sound.

**A greyed option says why, on the button, in small text under its name.** *No spells*
under a greyed Magic; *Too slow to escape* under a greyed Flee. Grey alone says only
*not now*, which leaves the player to guess whether they have misunderstood the rule,
missed a step, or found a bug — and a fight is the worst place to be guessing. The
reason is the shortest sentence that ends the question.

It goes on the button rather than on the prompt line because the button is where the
player is already looking, and because a line that appeared only when something was
unavailable would be one more thing moving on a panel whose whole discipline is that
nothing moves. On the button the text is simply there, the same size and in the same
place every turn, changing only its words.

The reason takes the slot the key hint occupies on an available control. A greyed
control's key does nothing, so the number is worth less there than the sentence is.

**Magic is greyed for everyone who casts nothing in a fight** — *No spells* for a fighter
or thief, *No slots* for a caster who has spent them all — and Items is greyed whenever the
pack holds nothing the character may wield. Both are drawn regardless, because the row's
shape is not a function of who happens to be acting.

This is the whole reason for a fixed four. The alternative — offering only what is
legal — gives a menu that is a different shape on every turn: *Flee* moves under the
thumb when a goblin that forbids escape falls, and the key that attacked last turn casts
this one. A player in a fight is reaching for a position they have learned, and a menu
that rearranges itself is a menu that has to be re-read every time it is used. Four
fixed slots cost some grey and buy a row that can be pressed without being read.

It also makes the menu say what the game contains. A greyed *Magic* tells a player that
casting is a thing characters do and that this one cannot do it now, which is a rule
learned by looking; an absent *Magic* tells them nothing at all, and an absent option
that reappears later reads as a bug.

**The rule is uniform across all four.** Attack greys for an unarmed character exactly
as Magic greys for a mage out of slots. A menu that is fixed except sometimes is not
fixed, and the exception is what the player would have to learn instead.

**A character with nothing at all to do is given one thing: Pass turn.** When all four
options are unavailable, a single control is drawn across the row, over the four greyed
buttons rather than in place of them, and it is the only thing that can be pressed.
Taking it spends the turn and resolves nothing.

The four stay visible underneath because they are the explanation: the player can read
that Attack, Magic, Items and Flee were each considered and each refused, and why.
A row replaced by one button would say only that something had gone wrong. The overlay
says *here is everything you could have done, and here is the only thing left*.

It is a press like every other turn, which is the point of drawing it at all. The fight
could pass this character automatically and save the player a tap, but that tap is the
one moment the rule *no turn is taken unattended* would have an exception, and the
exception would land on the rarest and most confusing turn in the game — the one where
the player is already wondering what happened.

**Numbers are fixed to slots, not to what is available.** Attack is always `1` and Flee
is always `4`, whether or not the two between them can be pressed, so a number key means
the same thing in every fight.

**An option that needs an answer always asks for one.** Attack opens a menu of the legal
targets on every turn, however many are standing, so an illegal choice cannot be
expressed rather than being refused after the fact. With one enemy left the menu holds
one entry, and the turn takes the same two presses in the same two places as every other
turn. A fight is played from a rhythm the thumb has learned, and that rhythm must not
change at the moment the second-last enemy falls. Flee asks nothing at all and resolves
on the press.

**A further choice opens as a menu off the button that asked it.**

```
│  ┌──────────────────────┐                                         │
│  │ Goblin      7 ⚔  9/9 │                                         │
│  │ Goblin      7 ⚔  4/9 │                                         │
│  └──┬───────────────────┘                                         │
│  [[Attack]]  [Magic]   [Items]       [Flee]                       │
```

The controls sit at the foot of the screen, so the menu rises from the button's top edge
instead of falling from its bottom one. It is drawn over whatever is behind it, and it
moves nothing: the row of four stays where it was, with the pressed option marked as the
one open, so the player can see what they are answering. The question stays attached to
the press that raised it, rather than the row turning into a different row.

**A menu entry for a combatant carries their hit points**, because a tall menu covers the
cards the player would otherwise read to decide.

**A target's entry says what the attack will deal.** The figure is the one the
simulation reports for an attack on that target, armour taken off, and an attack deals
exactly that, so a choice of whom to strike can be made from the numbers: a blow worth
at least the hit points beside it finishes the job.

**A multiplied blow says so.** When Backstab multiplies an attack on a target, the entry
writes the multiplier beside the damage — *×2.0* — in a colour of its own, so a number
larger than the last swing is explained where it is read rather than left to be
puzzled over. An attack nothing multiplies carries no mark.

**An entry reads as a blow against a body:** the name, then the damage, then a symbol of
the weapon striking it, then the target's hit points. The symbol sits between the two
numbers so that neither needs a label: one side is what is being dealt and the other what
it is being dealt to. It follows the weapon the character is actually using, so a sword,
a mace, a spear and a bow each have their own, one for each weapon skill. Symbols are
drawn in code, as the map's marks are.

**A menu is one column until it runs out of height.** It starts at the left edge of the
button that opened it, moved inward as far as it must to stay within the panel, and its
entries are no smaller than a thumb. It may rise past the top of the panel as far as the
foot of the turn strip. If one column would rise further, it wraps into as many columns
as it needs, which is how twenty enemies stay on a phone screen. The number keys take the
first nine entries in the order they are listed, and an entry does not print its number:
it would be a third figure on a line whose two figures are the point of it, and a phone
player has no use for it.

**Magic opens its menu the same way, off its own button.** It lists the spells the
character knows that may be cast in a fight, each with the slots left at its rank;
a spell with no slot left is drawn greyed and inert, as a greyed option is — unless a
mage can Overchannel it, in which case it is offered with its price in hit points,
*Costs 6 HP*, in place of its slots, and greyed only when that price would knock the mage
out. Choosing a
spell replaces the menu's entries with the next question, *whom*, asked the way Attack
asks it: the legal targets of that spell — the enemies standing for Magic Missile, the
conscious party for Heal — each with what the cast will do to them and their hit points.
A Heal entry for someone already whole is greyed, saying *Unhurt*. Backing out of the
second question returns to the list of spells. Items does not open a menu: it opens
the Items screen, the same one exploration opens, showing only its consumables, because
the pack is one subject whether or not a fight is on, and two drawings of the same pack
would drift apart.

**Backing out closes the menu**, which is as far back as there is to go. A turn resolves
the instant it is taken, so there is no earlier decision left standing to reconsider.
`Escape` closes it; so does pressing the same button again, or pressing anywhere outside
the menu and the row. Pressing a different available option acts just as it would have
with no menu open, closing this one on the way. A greyed option stays inert and the menu
stays open. With no menu open, backing out does nothing.

A press outside the menu does nothing but close it, so a tap on the log's scrollbar does
not also scroll. The wheel is not a press, and scrolls the log with a menu open.

### Input in a fight

The exploration vocabulary does not apply while a fight is on: there is nowhere to walk.
Combat has its own, and like the other it resolves keyboard and touch to one set of
actions that carry no trace of where they came from.

| Action | Keyboard | Touch |
|---|---|---|
| Pick the nth option, or the nth entry of an open menu | `1`–`9` | tap the option or the entry |
| Confirm | `Enter` | tap the confirm control |
| Close an open menu | `Escape` | tap its button again, or tap outside it |

While a menu is open the number keys address its entries rather than the row, counting
down from the top.

Every option and menu entry on offer is a drawn control with its own hit region, sized
like any other. A fight a player can watch but not act in is worse than no fight at all,
and that is what an option with no tap target amounts to on a phone.

### Ending

A victory or a defeat is drawn as a banner over the fight: what happened, and what it was
worth. A victory's worth includes what the band left: the gold, then each item by name
in its rarity's colour. A fight that yielded no item says so in one line rather than
leaving the list out, so an empty find reads as a result and not as a missing panel. The player dismisses it, and combat gives way to the corridor again — or, on a
defeat, to a new campaign. An escape has nothing to report and nothing to dismiss, so the
corridor comes back the moment it succeeds.

## The Party Screen

The party screen is where the player reads their characters: who they are, how hurt,
what they are good at, how close they are to getting better, and what they are
wearing. It is the systems player's screen — the place to find out why a fight went
the way it did — and the place to change what a character wears: each equipment slot on
the page is pressable, and opens the pack's items for that slot. Nothing else on it
changes a character. The other controls that do anything are about the campaign rather
than the characters; see *Beginning Again*.

### Opening and closing

`PARTY` opens it — the `P` key, or the Party button on the action bar. The same action
closes it, and so do `Escape` and a drawn Close control. Opening it is not a thing that
happens in the dungeon: like expanding the map, it changes how the game is drawn and
nothing about what is true, so the controller holds whether it is open and the
simulation is never asked.

What the simulation is told is that a menu is open, because exploration owns the rule
that **the clock does not run while a menu is up**. The screen raises that flag when it
opens and lowers it when it closes. Reading a character sheet never costs a tick.

It is an exploration screen. It cannot be opened during a fight, when combat owns the
input and the fight's own cards already show the party, and it cannot be opened over a
prompt, which owns the input until it is answered.

While it is open, it owns the input. Movement verbs and every party action other than
`PARTY` are discarded rather than queued, and the walking zones and the action bar are
not drawn — a control nobody can use is a control that should not be on the screen.

### One character a page

The screen shows **one character at a time**, on a page that fills the centred column
over the corridor. Four characters' worth of attributes, skills and equipment does not
fit a phone held upright at a size anyone can read, and a page per character gives each
sheet the whole screen rather than a quarter of it.

```
┌──────────── Bram  1 / 4 ─────────────┐
│ ▣  Fighter · Total level 9           │
│    Hit points ████████░░ 31 / 33     │
│                                      │
│ Main hand  Shortsword                │
│            Blade · damage 9          │
│ Off hand   Round shield              │
│ Body       Chainmail                 │
│                                      │
│ Might 12    Constitution 13          │
│ Dexterity 13  Intellect 9  ...       │
│                                      │
│ Class    Ironclad 1 █░░░             │
│ Weapon   Blade 2 ███░  Blunt 1 █░░░  │
│ Survival Cartography 1 ░░░░  ...     │
│                      [New campaign]  │
│ [ ◀ ]         [Close]         [ ▶ ]  │
└──────────────────────────────────────┘
```

**It opens on the first character**, in the party's own order, every time. Which page
was open last is not worth remembering: the screen is a place to look something up, and
starting in the same place is what makes it quick to use without reading.

**Paging moves one character either way and wraps around**, so every character is
always one or two presses from any other in a party of four. The page turns by drawn
arrows at the foot of the page, by the left and right arrow keys, and by `A` and `D` —
the turn keys, free while the screen holds the input, and where a keyboard player's hand
already is. The number keys `1` to `4` go straight to that character.

**The controls sit along the foot of the page, the name at its head.** Previous at the
left, Close in the middle, next at the right, in one row at the bottom. A phone is held
from the bottom, and the top of a tall screen is the one place a thumb cannot reach
without shifting the grip; paging and closing are what a player does most on these
screens, so they go where the thumb already is. The name and the place in the party stay
at the top, across the full width, where the eye starts reading the page.

### What a page shows

Everything on the page is read from the party segment at the moment of drawing. The
screen holds no copy of a character.

| Part | Shows |
|---|---|
| Heading | portrait, name, class, total level, and where this page sits among the party |
| Hit points | current and maximum, with a bar; the condition named when it is anything but conscious |
| Equipment | every slot the items segment defines, with what is in it and its numbers, or a mark that it is empty |
| Attributes | all five, named in full, with their scores |
| Skills | every skill held at rank 1 or above, in the party segment's six groups and their order |

**Equipment comes first, under the hit points.** It is the part of the page a player
comes to change, and the part that changes most often, so it sits where the eye lands
and the thumb reaches without scrolling past the attributes and skills.

**A page longer than the screen scrolls.** The name and place stay across the head and
the paging controls along the foot; everything between scrolls in a window, by drag and
by wheel, clipped at its edges with a thin bar down its right side, as the Items
screen's list does. Because a drag starts with a finger on something, what scrolls — a
slot, the campaign's controls — is pressed when a still finger lifts, never when it lands.

**A skill shows its rank and how far it is toward the next.** The rank is a number; the
progress is a thin bar under it, filling as experience is earned toward the next rank.
A skill at the rank cap shows a full bar and says it is at the cap. How far along a
skill is belongs to the party segment, which owns what a rank costs; the screen draws
the share it is given and works nothing out for itself.

This is the number the systems player came for. Progression is a record of use, spread
across skills by a pot split equally, and a rank alone hides how near the next one is —
so a player cannot tell which skills a fight is about to pay off and which it is
starving.

**The class skill leads the page.** It is the Class group, first of the party segment's
groups, so the one skill that says what this character's class is sits above everything
they have merely practised. A cleric's Intercession shows the charges left beside its
rank, as a spell shows its slots, because how many falls the cleric can still catch is
what a player checks before pressing deeper.

**The condition is named whenever it is anything but conscious** — Unconscious, Dead,
Ashes, Lost — in words and in place of nothing, because a hit-point bar at zero cannot
tell an unconscious character from a dead one, and that difference is the whole of what
the player needs to know about them.

### Changing what a character wears

**Each slot on the page is pressed to change it.** Pressing a slot — or moving the
highlight onto it with `W` and `S` or the up and down arrows and pressing `Enter` —
opens a list over the page, headed with the character's name and the slot:

```
┌────────── Bram · Main hand ──────────┐
│ Take off Shortsword                  │
│ Longsword                            │
│   Uncommon · Martial Blade · 11      │
│ Wand                       (greyed)  │
│   Uncommon · Wand · Mage only        │
│                                      │
│               [Back]                 │
└──────────────────────────────────────┘
```

**It lists what the pack holds for that slot**, in the pack's order: a row for each item
that fits the slot, with its numbers, and first, when something is worn there, a row to
take it off. An item the character may not wield is drawn greyed with the classes that
may, as the Items screen's detail does, and pressing it does nothing. With nothing worn
and nothing in the pack that fits, the list says so.

**Pressing an item puts it on**, and whatever was worn goes into the pack; **pressing
Take off** puts the worn item in the pack. Either is committed as an `ITEMS` action and
costs one tick, as any change of equipment does, and the list closes back to the page,
which shows the result. `Escape` and the Back control close the list having changed
nothing. The list scrolls by the keyboard's highlight, by drag and by wheel, as the
Items screen's list does.

## The Items Screen

The Items screen is the pack: everything the party carries and does not wear, sorted
into sections, with every item's whole story a press away and the choice of who gets it
made there. What a character already wears is changed from their page on the party
screen. Its name is the same everywhere it is reached from — the Items button on the
action bar, the Items option in a fight, and the `ITEMS` action behind both.

### Opening and closing

Out of a fight, `ITEMS` opens it — the `I` key, or the Items button. The same action
closes it, and so do `Escape` and a drawn Close control. Like the party screen it holds
the input while it is open, draws no walking zones and no action bar, cannot be opened
over a prompt, and tells the simulation only that a menu is up. Browsing it costs
nothing.

In a fight, the Items option opens it for the character whose turn it is. `I`,
`Escape` and Close return to the fight with the turn still waiting.

### Sections

The pack is shown **a section at a time**: **Equipment**, **Consumables** and
**Food**. Equipment is what can be worn — weapons, shields and armour. Consumables are
what is used up from the pack — potions and tomes. Food is what goes in the pot at camp.
There is no section holding the whole pack: every item belongs to exactly one section. A pack that has grown long is easier to read a kind at a time, and
the question a player brings to it is usually about one kind: *what can I put on*, *what
can I drink*.

```
┌────────────────── Items ─────────────────┐
│  Equipment  Consumables  Food            │
│ Equipment                     564 gold   │
│ Elder Staff                              │
│   Epic · Main hand · Light Weapon · 11   │
│ Longsword                                │
│   Uncommon · Main hand · Martial Blade   │
│ ...                                      │
│ [ ◀ ]           [Close]           [ ▶ ]  │
└──────────────────────────────────────────┘
```

**The sections run across the head of the page as tabs**, the open one marked, and a
press on a tab opens it. **Previous and next at the foot step through them**, wrapping
round, as do the left and right arrow keys and `A` and `D`; the number keys `1` to `3`
open the section in that place. The screen opens on Equipment every time.

Each section lists its items in the pack's order, with the party's gold on the section's
heading, or says that it holds nothing. **Identical consumables and food share one
row**, with a count — *Healing Potion ×3*, *Ration ×6* — listed where the first of them
stands in the pack. Equipment is never grouped, since two of the same sword can be worn
by two characters and each is something to choose. Every row shows the item's name in
its rarity's colour and beneath it the numbers it carries — its slot, its category and
what it adds, what a potion heals, what a tome teaches, what food adds to the pot — so
two items can be compared without opening either.

**Nothing in the list is greyed.** No character is chosen while the list is read, so
there is nobody for an item to be wrong for; who can take it is answered on the item.

**In a fight the screen shows Consumables alone**, with no tabs and no paging: equipment
is changed between fights, from the party screen, and food is eaten at camp.

### An item, close up

**Pressing a row opens the item**: a page of everything there is to say about it.

```
┌────────────── Elder Staff ───────────────┐
│ Epic weapon                              │
│ Slot         Main hand                   │
│ Category     Light Weapon                │
│ Trains       Polearm                     │
│ Damage       11, with Might              │
│ Wielded by   Fighter, Thief, Mage, Cleric│
│                                          │
│ Black wood that some old hand carved...  │
│                                          │
│ Equip to                                 │
│ Bram        replaces Shortsword          │
│ Tam         main hand empty              │
│ Isolde      replaces Wand                │
│ Wren        Fighter, Cleric only (grey)  │
│                                          │
│               [Back]                     │
└──────────────────────────────────────────┘
```

It shows the name in its rarity's colour and the tier and kind beneath it; then every
number the item carries, each on a line of its own and named in full: the slot, the
category, the skill a weapon trains, its damage and the attribute that drives it, the
armour it turns, the classes that may wield it; what a potion heals; the spell a tome
teaches, its school and the rank it needs; what food adds to the pot, its fullness, its
healing and every trait. How many the pack holds is said where there is more than one.
Any enchantments the item carries are listed beneath its numbers, and nothing is drawn
for an item that carries none. Last comes its description, the item's flavour, in the
items segment's words.

**Beneath it, who gets it.** Under a heading that says what pressing does — **Equip to**
for equipment, **Use on** for a potion, **Read** for a tome — every character in the
party is a row. A character who can take it says what will happen: what it replaces in
their slot, or that the slot is empty; what a potion will heal them by. A character who
cannot is greyed with the reason — the classes that may wield it, *At full health*,
*Unconscious*, *Already known*, *Needs Evocation 1* — and pressing them does nothing. Food
has no rows: it says it is eaten at camp, from the pot.

**Pressing a character makes the change**: the item is put on them, and whatever they
wore goes into the pack; or they drink the potion, or read the tome. Out of a fight the
change is committed as an `ITEMS` action and costs one tick, and the screen returns to
the list it came from, which shows the result. `Escape` and the Back control return to
the list having changed nothing.

**In a fight the only row is the character whose turn it is**, since it is their turn
being spent. Using a potion takes the turn: the screen closes and the fight goes on. A
tome is greyed, *Not in a fight*.

### The keyboard

A highlighted row moves with `W` and `S` or the up and down arrows, through the section's
items or an item's characters, and `Enter` or `Space` presses it. The number keys open a
section rather than addressing pack items: the pack is not a short fixed list, and a key
that meant a different item each time the pack changed would be a key nobody could press
from memory. A list longer than the page keeps the highlighted row in view by scrolling.

### Scrolling by touch

A finger drags the list up and down, and the mouse wheel scrolls it the same way. Because
a drag starts with a finger on a row, a row is pressed when the finger lifts, not when it
lands, and only if the finger has not moved far enough to count as a drag — so a scroll
never puts something on by accident. The page's buttons still act the moment they are
touched; they do not scroll. A row cut by the edge of the list is drawn clipped rather
than left out, so the list moves smoothly under the finger, and a thin bar down the
list's right edge shows how much more there is and where the view sits in it. The
highlight does not chase a drag: the view stays where the finger left it until the
keyboard moves the highlight again.

## The Spells Screen

`SPELLS` opens it out of a fight — the `C` key, or the Spells button. It is drawn and
paged as the party screen is: one character a page, the name across the head,
previous, Close and next along the foot, the arrow keys and `A` and `D`, `Escape` and
`C` to close. It holds the input and tells the simulation a menu is up, so browsing it
costs nothing. It opens on the first character in the party's order who knows a spell
that may be cast out of a fight, and on the first character if nobody does.

A page lists every spell the character knows, each with what it does — *Heals 10*,
*7 damage, ignores armour* — and the slots left at its rank. A spell that may not be cast
here is drawn greyed with the reason in place of its effect: *In a fight only* for Magic
Missile, *No slots left* when the rank is spent. A character who knows no spell says so.

Pressing a spell that can be cast asks *whom*: the page's rows become the party, each
with their hit points and what the cast will do to them, a target the spell cannot help
greyed with the reason — *Unhurt*, *Unconscious*. Choosing one casts it, for a tick and a
slot, and the page returns to the list of spells with the slot spent. Close, `Escape` or
`C` while choosing a target goes back to the list rather than closing the screen.

## Camping

The action bar carries **Camp**, after Spells, and `R` does the same. Pressing
it camps at once: the rest is a commitment, not a question.

**A camp refused is reported over the view**, the way a chest's find is: *An enemy is in
sight. The party cannot camp here.* It holds the input until it is dismissed by `Enter`,
`Escape`, `R` or a press anywhere. A camp broken by an enemy needs no report of its own:
the fight that begins is the report.

**A camp that rests opens the camp screen**, in the centred column like the Items screen.
Its head says what the rest did — *The party rests. Spell slots are restored.* — and what
was foraged, by name. Below it is the pot: every kind of food the pack holds, a row each
with how many are carried and how many are in the pot. Pressing a row puts one more in,
and from all of them back to none; `D` and `→` add one to the highlighted row, `A` and `←`
take one out, and `W`, `S` and the arrows move the highlight. Beneath the rows the screen
says what the pot would make — *Each eats: +1155 food, heals 11. Hearty: +7% damage until
the next camp.* — worked out by the food segment, so the preview is the meal.

Along the foot are **Cook** (`Enter`) and **Leave** (`Escape`). Cooking makes the meal,
closes the screen and reports who ate and what it did. Leaving closes it without eating;
the rest is not undone. The screen holds the input while it is open.

## Hunger

**A character growing hungrier is announced** in a short notice across the top of the
view: *Isolde is hungry*, *Isolde is very hungry*, *Bram is starving*. It names everyone
who stepped down on the same tick, and it stays until the player next acts, so a notice
that arrived mid-walk is still there to read. It holds no input and covers no control.

**The party page shows each character's hunger and meal**, beneath their hit points: the
stage — *Fed*, *Hungry*, *Very hungry*, *Famished*, *Ravenous*, *Starving* — and the buff
they carry, if any, with what it does.

## Opening a Chest

Stepping onto an unopened chest opens it. Opening it costs a tick and draws a report over
the view:
*The chest held*, then the gold and each item by name in its rarity's colour. The find
is already in the pack and purse by the time the report shows. The report holds the
input until it is dismissed by `Enter`, `Escape` or a press anywhere, and dismissing
it changes nothing, because there is nothing left to decide.

## Rarity

An item's name is drawn in its rarity's colour wherever an item is named: on the Items
screen, on the victory banner and in a chest's report. The colours follow the
convention most players already read: common in the ordinary text colour, uncommon
green, rare blue, epic purple, legendary orange. A colour is never the only signal.
The Items screen also names the tier beneath an item above common, so a player who
can't tell green from orange still can tell an uncommon from a legendary.

## Prompts

Some actions ask before they resolve — taking a staircase, for one. When the
simulation returns a pending confirmation, the HUD layer draws a prompt and suspends
the normal input mapping until it is answered; the answer goes back to the simulation,
and the normal mapping resumes.

A prompt is drawn from the pending confirmation the simulation is holding, so a prompt
can never be shown for a confirmation that is not actually pending. A staircase's prompt
says which way it leads: *Descend* on the way down, *Climb* on the way up.

## Beginning Again

The party screen carries a **New campaign** control, at the end of the character page
after everything about the character, because it is about the campaign rather than about
anybody on it. Pressing it does nothing
yet: it turns into a question, *Abandon this campaign?*, with the answer on two controls
of its own. A single save has no undo, so the one press that ends a campaign is never the
first press. Declining, closing the screen, or `Escape` leave everything as it was. The
question is view state like the screen itself, and the simulation is told only the answer.

Beside it is the **Testing** control, saying whether testing mode is on: *Testing: on*.
Switching mode begins a new campaign, so pressing it asks first, the same way — *Turn
testing mode off? This begins a new campaign.* — and only a confirmation switches.

A defeat has nothing left to carry on with, so its banner says **Begin again** where the
others say *Onward*. The banner is itself the confirmation: a wiped party has no other
course, and the question would only ask the player to agree with what has happened.

## The Save Note

A note on the build stamp's own line, after the number, says when the campaign is not
being kept, and is not there otherwise: *Testing mode* while testing mode is on, *Not
saving* while writes are failing, and *Old save set aside* when the game opened on a save it could not read.
It shares the stamp's line, and the stamp clears the corner at the width of both, so the
note never lands on a control. It is small because play carries on, and it is
there at all because a player who is losing progress should find out while they can do
something about it.

## The Build Stamp

The version of the build being played is drawn small and dim in the bottom-left
corner, over everything else.

It exists to answer one question that cannot otherwise be answered from inside the
game: *is what I am looking at the build I think it is?* A player reporting that a fix
did not work and a player looking at a cached copy of yesterday's build write the same
sentence, and with nothing on the screen to compare there is no way to tell the two
apart. This is a progressive web app, and an installed one goes on serving what it
already has until it decides otherwise, so the second case is common rather than
exotic.

The stamp reads `Build 64`. **The build number is the number of commits on the branch**,
so every commit ships a number that is higher than the last without anyone remembering to
raise it. One rising number is what makes the question quick to answer: the player
compares it with the last one they saw, and a higher number is a newer build. It is fixed
when the app is built and read from a constant — nothing works out a version while
drawing.

The stamp never sits on top of a control. Where the controls reach that corner it moves
above them, because it is information for the player who goes looking for it and
furniture for everyone else. The party screen, which would otherwise fill the screen,
stops short of the foot of it to leave the stamp its corner.

### A newer build

The stamp tells a player which build they are running. It cannot tell them whether that
build is the latest one, and an installed app left open, or resumed from the background,
never finds out by itself. So the game asks: when it starts, every few minutes while it
runs, and whenever it comes back to the foreground. The check uses the service worker,
which fetches a newer build in the background and installs it.

Once a newer build is installed, the stamp reads **`Build 64  NEW BUILD AVAILABLE`**,
with the notice in a colour of its own. The notice waits for that moment rather than
for a newer build to exist on the server, because only an installed build is what a
refresh will load. A notice that a refresh does not honour teaches the player to ignore
it.

**The game never reloads itself.** It saves continuously, but a page that changes under
the player is a surprise, and the player knows better than the game whether now is a
good time. The notice stays until the player refreshes.

A page that has just come under its first service worker is not running an old build.
It was simply not under one before, and gets no notice for it.

The notice is part of the stamp, so the stamp is placed clear of the controls at its
full width, notice included.

## Redraw Discipline

The Pixi ticker is stopped outside a fight that is playing. Presentation renders once at
startup and thereafter only when something has changed:

- an action was performed
- a prompt was answered
- the map changed state
- the window was resized

Resizing recomputes the depth frames and the tap regions from the new viewport, then
redraws. Nothing else in the segment is size-dependent.

### One layout, two screens

The layout is designed against a phone held upright, and every position is a fraction
of the viewport — so the same arrangement holds on any screen. Fractions alone are not
enough, though, and the two ways they fail pull in opposite directions.

**Things that must not shrink** — a control under a thumb, a line of text — are held to
a floor in real pixels. That is what `MIN_TAP_PX` is for.

**Things that must not stretch** — a row of buttons, a column of text, a combatant's
bars — are held to a ceiling. A button spanning a third of a desktop window
is not a bigger button, it is a worse one, and a line of text the full width of a
monitor is not easier to read. Content therefore lays out inside a **centred column**
of bounded width, with the corridor showing either side of it.

Between the floor and the ceiling everything is drawn at a **scale** derived from the
viewport:

```
scale = clamp(min(width / 390, height / 780), 1, 2)
```

A phone gets 1 and the layout it was designed for. A desktop window gets up to 2, so
cards, controls and text grow to suit the screen instead of huddling at phone size in
the middle of it. It is capped at 2 because past that the game stops looking like a
bigger version of itself and starts looking like a zoomed screenshot.

The scale belongs to the **plan**, not to the drawing. Every position and size is
decided before anything is emitted, which is the same rule the combatants already
follow — an adapter that recomputed scale would be a second place where layout lived.

### The viewport is what can be seen

The drawing surface is sized to the **visible** viewport, not the layout one. On a
phone browser these differ: the layout viewport is the height the page would have with
the address bar hidden, so a surface sized to it puts its bottom edge permanently
behind the chrome. Installed as an app there is no chrome and the two agree, which is
exactly why the fault hides from anyone testing only the installed version.

The visible height is read from the browser's own report of it and followed as it
changes, because the chrome slides in and out as the player scrolls or taps. Device
safe areas — a notch, a home indicator — are excluded on the same principle: they are
screen the player can see but the game cannot have.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Wide screens | A centred column of bounded width, at a scale that grows to twice the phone layout | Pure fractions of the viewport; a fixed pixel layout centred with letterboxing | Pure fractions stretch a button across a third of a monitor and a text column across all of it, neither of which is more readable for being larger. A fixed layout leaves a desktop player with a phone-sized game marooned in the middle of the screen. Bounding the column and scaling within it gives both screens a layout built for them. |
| Where the scale lives | On the plan | Computed in the Pixi adapter as it draws | Layout lives in one place. An adapter that worked out its own scale would be a second place to look when something is the wrong size, and the plans already own every other position. |
| Redraw trigger | On state change only; the ticker is stopped | A conventional per-frame render loop | The world advances only when the player acts, so a render loop would redraw an unchanged corridor sixty times a second. On the phone this game is built for, that is battery spent on nothing. |
| Absent layers | Every drawing names every layer, empty where there is nothing to show | Listing only the layers with something in them | A layer merely left out of a drawing is a layer nobody clears, so what it drew last stays on screen. That is the one way this design leaks, so it is made impossible rather than remembered. |
| Layer updates | Clear and rebuild the changed layer | Diffing against a retained scene model | A corridor is a few dozen polygons and a map a few hundred cells. Rebuilding removes the class of bug where the screen and the state disagree because an update was missed. |
| Corridor geometry | Nested depth frames scaled toward a vanishing point | Raycasting into a texture-mapped wall; pre-rendered art per configuration | Frames are a handful of polygons per depth, need no art pipeline, and keep the view honestly 2D. Raycasting would contradict the project's non-goal and cost mobile performance for a view that only ever faces four directions. |
| Draw order | Far to near | Near to far with depth testing | Painting far first makes occlusion automatic; there is no depth buffer to manage and no way for distant geometry to overwrite near geometry. |
| Shading in the view | A fixed step darker per depth, by distance alone | Every depth at full colour; fog that hides depths entirely | Flat colour at every depth makes nested frames read as a pattern rather than a passage. Shading by distance gives the corridor depth without implying anything is hidden. |
| Surface size | The visible viewport, chrome and safe areas excluded | The layout viewport; `100vh` | On a phone browser the layout viewport is the height the page would have with the address bar hidden, so sizing to it puts the bottom of the game behind the chrome. Installed as an app the two agree, which is how the fault hides. |
| Tap regions | Fractions of the viewport, with a pixel floor on size | Fractions alone; fixed pixel rectangles | The same layout has to work on a phone and a desktop window, so fractions hold the proportions — but a thumb does not shrink with the viewport, so the floor is in real pixels. |
| Drawing the controls | Every tappable region is drawn | Leaving the view uncluttered and the regions invisible | A control nobody can see is a control only a keyboard player has, and the first target user is holding a phone. |
| Navigation zones | The label alone, outlined only while pressed | Always framed | A panel the size of a movement zone is a panel big enough to hide the corridor, and the corridor is the game. The outline under the finger teaches where the zones are without keeping the dungeon covered. |
| Stepping back | No control: the `S` and `↓` keys, and by touch turning about, stepping, and turning about again | A zone of its own under the forward zone | Backing away is rare beside walking on, and a zone for it took the lower centre of the view — the room nearest the thumb on a phone, just above the action bar. Giving that room to the forward zone serves the step taken almost every time; the occasional withdrawal costs a few taps of controls already under the thumb. |
| A door in the view | Drawn on the frame the corridor stops at, with an open one drawn as its frame alone | Drawn as a floor marking, like stairs and pits | A door is in the way rather than underfoot, and drawn on the floor it would say nothing about whether the corridor goes on. Drawing the open ones too costs a frame and buys the landmark a player navigates by. |
| Enemies in the corridor | A figure at the depth the report puts it, sharing the map mark's horned head | Drawing none, leaving the map to show them; a card or banner announcing one | A monster the map shows and the corridor does not makes the player watch the corner of the screen instead of the dungeon. Sharing the head is what makes the mark and the figure read as the same creature. |
| The enemy mark | One creature mark for every enemy | A dot; a different mark per roster entry | A dot beside the party triangle and the stair marks reads as one more marking rather than a creature. Per-enemy marks are authoring that the roster does not yet justify, and they would leak what the party has not fought. |
| Buttons | Keep their panel and frame | Bare labels, like the zones | A button covers almost nothing, so hiding it buys almost nothing — and a button that is only a word is hard to read as something you may press. |
| Which kind a control is | Carried in the plan | Inferred from its name while drawing | The rule then lives in one place and can be checked, rather than being re-derived by whatever happens to be drawing. |
| Turning about | A key, but no control of its own | A movement zone of its own, beside the step and turn zones | Two taps of a turn the player already uses reach it. A control earns its place by being the only way to do something or by being worth the room; this is neither. |
| Labels | Name the action, with any key hint as secondary text | Naming the key that triggers it | "[Enter] Descend" instructs a phone player to press a key they do not have. One drawing has to serve both without telling either to use the other's device. |
| Hit regions | Computed in the plan, beside the drawing they belong to | Registered as handlers on the drawn objects | Keeping them together means what is drawn and what is tapped cannot drift apart, and it keeps hit-testing in the pure layer where it can be tested. |
| Combat over the corridor | Drawn on top of the first-person view, which stays visible | Replacing the view with a combat screen | The party is still standing in the passage they were caught in, and seeing it is part of knowing how bad this is. A separate screen would also throw away the place. |
| How a side is arranged | Enemies in one column on the left, the party in one on the right | Two ranks a side, as the rows once were; one combined list ordered by readiness | A column is the honest shape of a side with no positions in it, and it holds two combatants or twelve without changing shape. Facing columns keep *us* and *them* answerable without reading a single name. A list ordered by readiness would reorder itself under the player's eye on every beat, which is the one thing a display being read under pressure must not do. |
| What a combatant is drawn as | A portrait, then two stacked bars: identity, hit points | Three bars with readiness on top; a single card whose fill is readiness | Two filled bars side by side on one card are easy to mistake for one another on a phone, and hit points are the one that must never be misread. With the order of acting drawn once at the top, a card has only two questions left to answer. |
| How the order of acting is drawn | A strip of the next turns along the top of the screen, one tile per turn | A readiness bar on each card; a list inside the fight panel | A strip answers *who is next* in one look, in one place, instead of asking the player to compare a bar on every card. The top of the screen is free during a fight, so the strip costs the panel nothing. Fixing its length keeps it the same shape all fight. |
| Telling enemies of one name apart | By position: a menu lists targets in column order, and the strip numbers each enemy's tile by its place in the column | A letter after the name, wherever the fight names them; no mark on an enemy's tile | Fights are small enough that order settles which is which, and a letter is one more thing on every card and log line for the player to read past. The strip is the one place order alone cannot settle it, since it lists turns rather than cards, so a tile carries the number of the card it belongs to, in the same small mark a character's initial uses. The log still cannot say which goblin it means. |
| How an entry is laid out | Name, damage, weapon symbol, hit points, with no key number | Labelling the figures (`6 dmg`, `9/9 HP`); hit points before damage; printing each entry's key | A symbol between two figures says which is which without a word of label, which keeps a phone-width line short and quick to scan. A printed key is a third figure competing with the two that decide the choice, and it serves only the keyboard, where counting down a short list is easy. |
| Weapon symbols | Drawn in code, one per weapon skill | Emoji or font glyphs; an image file per weapon | Glyphs for weapons vary by device or are missing from a monospace font, so the same entry would read differently from phone to phone. Four small shapes need no art pipeline, and the map's marks already work this way. |
| What a target's entry shows | The damage the attack will deal, armour taken off | No prediction; a range or an average | One number is what a phone-width entry can carry and what a player can compare at a glance, and since an attack deals exactly what it previews, the number is the result rather than a guess at it. |
| The panel's regions | Fixed: combatants, log, prompt line, controls, each keeping its place and size all encounter | Sizing each region to its content, so the panel grows and shrinks as the fight goes | A fight is read under time pressure. A prompt that pushed the formation up as it appeared would move what the player is reading at the moment they are reading it. Fixed regions cost some empty space in a small fight and buy a screen that can be read at a glance every time. |
| Where a further choice appears | A menu opening off the pressed button, rising as far as the turn strip | Replacing the four options with the choices; a separate screen; tapping the target's card | Replacing the row changes what is under the thumb and loses sight of what was asked. A menu keeps the question attached to the press that raised it, and needs no room reserved in the row. It rises rather than falls because the row sits at the foot of the screen. |
| One legal target | The menu opens anyway, holding one entry | The first press strikes it | Skipping the question saves one press but changes what a press on Attack does partway through a fight, so a thumb already reaching for the menu lands on something else. One rhythm on every turn is worth more than a press saved at the end of a fight. |
| The log's size | A fixed window of the last few lines, scrollable back through the rest | Growing to fit what has happened; clearing between turns; a full-height transcript | A fixed window keeps the panel still, and scrolling keeps what scrolled off reachable — which matters because a fight plays on while the player looks away. A growing log would move everything below it on every action. |
| Hit points | A bar under each combatant, coloured by the share left, with the numbers on it | The number alone | A column of fractions has to be read one at a time; a column of bars shows how hurt the whole party is in one look, and the colour carries the urgency before the length is even judged. |
| Portraits | An image file per class and per enemy kind, drawn at one size | Shapes drawn in code, as the map's marks are; no portrait at all | A picture is recognised faster than a name is read, which is what makes a column of six scannable. Files mean real art arrives by replacing them rather than by rewriting a draw routine, and one size keeps a column aligned whatever it holds. |
| The fight's own time | Run straight through to the next turn, never shown | Playing beats out on screen so bars can be watched filling | Watching time pass is waiting, not deciding, and a fight played a few minutes at a stretch on a phone cannot afford it. The turn order already shows what the race would have. |
| The pause before an enemy's turn | One short pause, with the enemy highlighted, and none before a character's turn | Resolving everything down to the next decision at once; a pause before every turn; animating each action properly | Without a pause the enemies' turns land between two frames and are read afterwards as text, which is the thing the log exists to rescue rather than the thing to build on. A pause before a character's turn would only delay a player who is ready. Real animation is a larger project and would need the ticker running throughout rather than between actions. |
| The ticker | Stopped, except while a fight is playing rather than waiting on the player | Stopped always, with actions resolved instantly; a conventional render loop | The rule was never about the ticker; it was about not redrawing an unchanged screen sixty times a second. A screen that is changing on its own is the one case it was not written for, and the exception is bounded to a fight that is not waiting on anybody. |
| The prompt | Naming who is ready, and absent while nothing waits | Asking what the character will do; a prompt that stays up throughout | The buttons already say what may be done; what the player needs is which of four cards the next press belongs to. A prompt standing over a fight that is playing invites a press nothing is listening for. |
| Showing an attack | A vertical judder on the attacker, decaying over a moment | Moving the attacker toward its target; flashing the one that was hit; a larger animation | Nothing else in the fight moves, so the smallest honest motion is enough, and putting it on the attacker answers *whose blow was that* rather than only *that something happened*. Moving toward a target is a real animation and wants a real animation system. |
| Showing an action | A text log built from the action's own event log | Animating each action; showing only the resulting state | Nothing animates, so an action lands in one frame. Without a record the player sees the aftermath and never learns what happened. The log is the fight as perceived. |
| Unavailable options | Drawn in place, greyed and inert, from a fixed four, each carrying its reason | Offered only when legal, so the row changes shape each turn; offered and refused when chosen; greyed with no reason given | A row that is a different shape every turn cannot be pressed from memory: Flee moves under the thumb when the goblin forbidding escape falls, and the key that attacked last turn casts this one. Fixed slots cost some grey and buy a row a player can reach for without reading. Grey alone says only *not now*, leaving the player to guess between a rule they misunderstood and a bug; the reason under the name ends that question in four words, and sits on the button because a line that appeared only sometimes would move the panel. Offering an option and then refusing it teaches the rule by failure, which in a fight is expensive. |
| A turn with no legal action | A Pass turn control drawn over the four greyed options, which must be pressed | Passing the character automatically; replacing the row with one button; leaving the turn pending | Passing automatically would be the only turn in the game taken unattended, and it would land on the rarest and most confusing turn there is. Keeping the four visible underneath makes the overlay an explanation rather than an error: the player reads that each was considered and refused, and why. Replacing the row would say only that something had gone wrong. |
| When Flee greys | Whenever escape is certain to fail, by the rule that resolves an attempt | Only when an enemy forbids escape, leaving a hopeless run to cost a turn; never greying, so every attempt is paid for | A menu that warns about one impossibility and charges a turn to discover the other teaches that greying cannot be trusted. Reading the same rule that resolves the attempt keeps one source of truth, so the button and the outcome can never disagree. The cost is that the party learns something about enemy speed from the button; the reason text says so plainly rather than leaving it to be inferred. |
| Backing out | Closes the open menu | Stepping back to the previous character's turn; a Back button drawn in the row | A turn resolves the instant it is taken, so there is no earlier decision still standing to return to. What is undone is a menu left open. Pressing the same button or outside the menu is where a thumb already is, so a Back button would be a control spent on something free. |
| What a turn offers | A fixed four: Attack, Magic, Items, Flee | A row built from whatever is legal this turn; a nested menu under one Act button | Four slots in a fixed order can be learned once and pressed thereafter without reading, and they fix the number keys too — Attack is always 1. A menu assembled per turn makes every press a fresh reading. Nesting everything under one button would cost a press on every turn. |
| Where a column sits vertically | Centred in the formation region, each side on its own count | Pinned to the top edge; both sides aligned on a shared top | Two goblins facing four characters read as a side that is outnumbered when they sit level with the middle of the party, and as a list that ran out when they hang from the top edge with empty panel beneath. Centring is fixed at the start of the encounter and cannot creep, because the fallen keep their places and a side's count never changes. |
| The fallen | Drawn in place, spent and dimmed | Removing them from the column | The shape of a side that has lost its middle is information, and a column that closed its gaps would move everything below the gap while the player was looking at it. |
| Where the party screen's open state lives | The controller, as view state, with the simulation told only that a menu is open | A flag in exploration state; a party action that commits and costs a tick | Opening a character sheet changes nothing that is true, which is the test the expanded map already passes. Exploration still owns the clock rule, so it is told a menu is up and nothing more. Charging a tick to read a sheet would make looking cost something, which pushes the systems player to look less. |
| How the map is shown | Three states stepped through by one control — expanded, minimap, hidden — and back to expanded | Two states, expanded and collapsed; a separate control for each state | A minimap is worth keeping in view while walking, and a corridor with nothing over it is worth having too, so two states force a choice that three do not. One control stepping smaller and then back to full keeps every state one or two presses away without spending room on more buttons. |
| Casting out of a fight | A Spells screen paged like the party screen, asking *whom* on its own rows | A menu off the Spells button; casting from the party screen | A screen paged by character reads the same as the two screens beside it and shows slots without a separate view. Asking *whom* on the same rows keeps the choice where the thumb already is. |
| Where Camp lives | A button of its own on the action bar | Inside the party screen; inside the Spells screen | Camp is about the whole party and about more than spells once food arrives, so it belongs beside the other party actions rather than inside a screen about one of them. |
| How the pot is filled | A row per kind of food, pressed to add one and cycling back to none | Dragging items into a pot; a separate screen per ingredient | One press per portion is the fewest that can say *how many*, and cycling back means a mistake is undone by pressing on. Keys add and remove one at a time for a keyboard. |
| Where hunger is announced | A notice across the top of the view until the next action | A report that holds the input; a line in a log | A report that stops the walk for every step of hunger would be a nag, and exploration has no log. A notice that waits for the next action is read without being in the way. |
| Party screen layout | One character a page, paged with wrap-around, opening on the first | Four compact rows with the selected character's sheet beneath; all four sheets in one scrolling column | Four sheets do not fit a phone held upright at a readable size, and a roster-and-detail split spends a third of the screen repeating what the sheet already says. A scrolling column moves under the thumb. A page each gives every sheet the whole column, and with four characters wrap-around paging puts any one within two presses. |
| Where a page's controls sit | Previous, Close and next in one row along the foot, the name across the head | Arrows either side of the name with Close at the top right | The top of a phone is out of a thumb's reach, and paging and closing are the most frequent presses on these screens. The name stays at the head, where reading starts and where it has the full width. |
| Paging keys | The arrow keys, `A` and `D`, and `1` to `4` | Arrow keys alone; a dedicated pair of keys | `A` and `D` are the turn keys and free while the screen holds the input, so a keyboard player pages without moving their hand. The number keys match how fights already address a slot by number. |
| Where equipment changes | From the pack, on an item's page, choosing who; and from a character's page, choosing what for a slot | A page per character on the Items screen, its pack items pressed to put on; the party screen read-only | A page per character makes a long pack a list to read four times, and makes the player find the right character before they can find the item. Starting from the item answers *who should have this*; starting from the slot answers *what should Bram hold*. Both questions come up, and each screen answers the one that starts there. |
| How the pack is sorted | Sections — Equipment, Consumables, Food — as tabs paged by the foot's arrows | One long list; a filter menu; sorting by kind within one list; an All section beside the others | One list grows unreadable as loot accumulates. Sections a press apart keep each kind short, and keep the paging the foot's arrows already did. An All section is that one long list again, a tab away. |
| Items in a fight | Consumables only, for the acting character | The whole pack, with equipping taking the turn | Changing kit mid-fight was a turn spent for a small gain, and a sectioned pack in a fight is more to read while the fight waits. Drinking is what a fight needs from the pack. |
| The screen's name | Items, everywhere it is reached | Inventory in a fight and Pack on the action bar | One thing under two names reads as two things. *Items* is short enough for a button on a phone and names what is on the screen rather than a container. |
| What a press on an item does | Acts at once: equips from the pack, or takes off | Selecting first and confirming with a second press | Every change is reversible by the same screen, so a confirmation would make the common case cost twice to guard the rare one. A fight's target menu already acts on a single press. |
| Keyboard on the Items screen | A highlighted row moved by `W`/`S` and the arrows, pressed by `Enter`; number keys for sections | Number keys for the nth entry, as a fight menu has | A fight menu's entries are few and fixed for the turn; a pack is neither. A highlight reaches any row however long the pack grows. |
| Skill progress | A bar of experience toward the next rank under every rank | The rank alone | Progression is spread across skills by a pot split equally, and a bare rank hides which skills a fight is about to pay off. The share is the party segment's to compute, so the screen cannot drift from the rule it shows. |
| Skills a class cannot train | Drawn, marked as no longer advancing | Hidden; drawn like any other | Hiding them understates a character who changed class, and drawing them plainly promises progress that will never come. |
| The build stamp | Drawn in the corner of the running game, as a build number taken from the commit count | A version on an about screen; no version at all; a build date; a version and commit hash, `MAJOR.MINOR.PATCH+SHA` | "It does not work" and "you are looking at a cached build" are the same report without it, and a service worker makes the second common. Taking the number from the commit count means nobody has to remember to raise it, and it orders correctly by construction. A hash names the exact source but cannot be read as newer or older, and it buries the one digit that changes. |
| Learning that a newer build is out | Check through the service worker on start, on an interval and on return to the foreground; mark the stamp once the new build is installed; the player refreshes | Reload automatically when a new build arrives; ask the server for its latest build number and compare | A reload the player did not ask for changes the screen under them, possibly mid-decision. Comparing against the server says a newer build exists before the cache has it, so a refresh can still load the old one and the notice looks wrong. Waiting for the install makes the notice true the moment it appears. |
| Receiving a find | Straight to the pack, then a report: on the victory banner after a fight, over the view after a chest | A screen to choose what to take; a line in a log | With no pack limit there is nothing to choose. Exploration keeps no log, and a find is worth a moment of the player's attention rather than a line that scrolls away. |
| Rarity on screen | A colour per tier on the name, with the tier also written beneath it on the Items screen | Colour alone; a symbol per tier | The colour convention is one most players already read at a glance. Colour alone fails a player who can't tell the colours apart, so the tier is also written out. |
| Identical potions in the pack | One row with a count | A row each | A row each makes a pack full of potions a list to scroll through, with every row doing the same thing. Equipment stays a row each, since each copy is a separate decision. |

## Open Questions & Future Decisions

### Resolved

1. ✅ **Presentation holds no copy of game state**, deriving every drawing from the simulation — except a record of events already reported, which is never reported twice.
2. ✅ **The ticker is stopped outside a fight**; redraws are triggered by change, not by time.
3. ✅ **Layers are cleared and rebuilt** rather than diffed, and every drawing names every layer.
4. ✅ **The corridor is nested depth frames**, drawn far to near, in 2D polygons.
5. ✅ **Each depth is shaded a fixed step darker** than the one nearer, by distance alone.
6. ✅ **A door is drawn on the frame the corridor stops at**, closed as a panel with a handle and open as its frame alone.
7. ✅ **An enemy the corridor report names is drawn standing at that depth**, with the same horned head the automap uses.
8. ✅ **Tap regions are viewport fractions**, recomputed on resize, with a pixel floor on how small one may be drawn.
9. ✅ **Every tappable region is drawn**, and every drawn control carries its own hit region in the plan.
10. ✅ **A navigation zone is its label alone**, outlined only while pressed; a button keeps its panel and frame.
11. ✅ **Stepping back has no control of its own**: it is keyed on `S` and `↓`, and the forward zone takes the whole centre of the view.
12. ✅ **Turning about has a key but no control**, being two taps of one the player already uses.
13. ✅ **Labels name the action**, with any keyboard hint as secondary text.
14. ✅ **Enemies are a column on the left and the party a column on the right**, each centred vertically on its own count, every position decided in the plan.
15. ✅ **A combatant is a portrait and two stacked bars** — identity, hit points — and the one acting is highlighted.
16. ✅ **The order of acting is a strip of the next turns along the top of the screen**, its first tile whoever acts now, and enemies of one name are told apart by position.
17. ✅ **The fight's own time is never played out on screen**: a fight runs straight on to the next turn.
18. ✅ **The bottom bar is hit points**, coloured by the share left; other resources join them when they exist.
19. ✅ **A portrait is an image file**, one per class and per enemy kind.
20. ✅ **The panel's regions are fixed**, so nothing moves that the player is not moving.
21. ✅ **The log is a fixed window with a scrollbar**, following the fight until the player scrolls back.
22. ✅ **An enemy's turn waits one short pause and a character's turn waits for nothing**, and the ticker runs only while a fight is playing rather than waiting.
23. ✅ **An attack shakes its attacker's card**, which is the only motion in a fight.
24. ✅ **One character is asked at a time**, when their turn comes; a further choice opens as a menu off the pressed button, and backing out closes it rather than stepping back to anybody.
25. ✅ **Every action is taken by a press**, and nothing in a fight is ever taken unattended.
26. ✅ **A turn offers a fixed four — Attack, Magic, Items, Flee — with whatever cannot be taken drawn greyed and inert** in its own place, keeping its number.
27. ✅ **The prompt names who is ready to act**, and is absent while nothing waits on the player.
28. ✅ **Prompts are drawn from the simulation's pending confirmation**, never from the renderer's own flag.
29. ✅ **The build number is drawn in the bottom-left corner**, taken from the commit count and fixed at build time.
30. ✅ **The party screen is one character a page**, opened and closed by `PARTY`, holding the input and stopping the clock while open; its equipment slots open the pack's items for that slot.
31. ✅ **A skill on the party screen shows its rank and its progress toward the next**, the share computed by the party segment.
32. ✅ **One Items screen, in a fight and out of one**, the pack in sections, where a press on an item opens it and a press on a character there equips, drinks or reads it.
33. ✅ **A newer build is announced beside the stamp, never applied**: `NEW BUILD AVAILABLE` appears once the new build is installed, and the player refreshes when they choose.
34. ✅ **A find is reported, not chosen**: on the victory banner, or over the view after a chest is opened, with every item named in its rarity's colour.
35. ✅ **A consumable is used from its page on the Items screen**, by the character pressed there, each character greyed with the reason where they can't drink it.
36. ✅ **Identical consumables share a row with a count**; equipment never does.

### Deferred

1. **Animation in a fight.** An action lands in one frame, and the only motion is the attacker's judder. Real animation — a blow that travels, a spell that reads as a spell — is unbuilt, and would want the ticker running throughout a fight rather than only between actions. The pause, the shake, and the ticker's bounds are settled; everything past them is not.
2. **Art.** Everything is flat-shaded polygons. Textures, sprites for doors and stairs, and any sense of material are unaddressed.
3. **Animation between steps.** A step currently cuts from one position to the next. Whether it should slide, and how that squares with a stopped ticker, is open — an animation is the one thing in this segment that would need time.
5. **Expanded-map interaction.** Panning and zooming an expanded map, and whether tapping a tile does anything, are unspecified. Auto-travel is already deferred in exploration.
6. **Wide-screen framing.** On a very wide desktop window the corridor frames may want letterboxing rather than stretching; untested.
7. **Accessibility.** Keyboard focus, screen-reader description of the map, and colour-blind-safe stroke distinctions are unaddressed.
8. **Pacing controls.** The pause before an enemy's turn is a fixed length. Whether a player may speed it up or slow it down is unanswered.

## References

- `docs/high-level-design.md` — the simulation/presentation split and the two-view rule.
- `docs/intent/exploration/exploration-design.md` — the state this segment draws and the action vocabulary it feeds.
