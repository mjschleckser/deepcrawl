# CLAUDE.md

## Overview

Deepcrawl is a 2D dungeon-crawling RPG, built as a progressive web app.

- **Stack:** Vite + PixiJS + vite-plugin-pwa
- **Live app:** https://mjschleckser.github.io/deepcrawl/
- **Deploy:** every push to `main` triggers `.github/workflows/deploy.yml`, which builds and publishes to GitHub Pages automatically (usually live within about a minute)
- **Status:** a party of four explores generated floors, fights roaming bands of goblins and undead drawn to a budget that grows with each floor, advances skills by use at one rate for every class, gives each class one skill of its own (Ironclad, Backstab, Overchannel, Intercession) and reads every class from its own file, finds gold and gear rolled by rarity from won fights and chests, drinks healing potions, grows hungry and cooks foraged and looted food in a pot at camp for buffs, casts spells (Heal, Magic Missile, and Fire Bolt from a tome) paid for with slots that camping restores, changes equipment through a shared pack on the Items screen, and finds floors it left re-stocked on return (warbands moved and refilled, doors shut) in proportion to how long it was away; testing mode (on by default, switched from the party screen) saves nothing and starts the party with one of everything, otherwise the campaign saves itself; affixes, traps, secret doors and the town are unbuilt

## Repo structure

_To be filled in as the project grows. Current layout:_

```
src/
  main.js            # bootstrap: wires the simulation to the renderer
  sim/               # simulation core - no renderer, no DOM
  render/            # draw plans (pure, tested) + a thin PixiJS adapter
  content/           # composition root: wires a campaign, reads authored data, saves
  game-data/         # authored JSON: classes, players, enemies, items, spells, loot tables, portraits
  style.css
docs/                # the arrow of intent: HLD, design tree, EARS specs
public/              # static assets, PWA icons
.github/workflows/   # CI/deploy
```

The `src/sim` / `src/render` split is load-bearing: the simulation imports no
renderer and touches no DOM, which is what lets specs assert game behaviour
directly rather than through the UI.

## Programming conventions

_To be filled in as conventions get established. Nothing formal yet beyond
what the Vite/PixiJS defaults imply._

## Commit and push

**Always commit and push to `main` at the end of every round of changes**, without
waiting to be asked. A push deploys, and during early development that is the point:
the live build is how changes get tried. Only commit once tests pass and the build
succeeds, and say in the report that it was pushed.

## LID
- Mode: Full
- Version: 1.3.0

## Linked-Intent Development (MANDATORY)

**Consult the `linked-intent-dev` skill for ALL code changes.** All changes flow through the arrow of intent in one direction:

```
HLD → LLDs → EARS → Tests → Code
```

- **New features and refactors**: full six-phase workflow (HLD check → LLD check/draft → EARS → intent-narrowing edge audit → tests-first → code).
- **Bug fixes**: walk the arrow like any other change — find where behavior diverged from intent and cascade from there. No short-circuit.
- **If unsure**: use the full workflow.

Stop after each phase for user review. **Docs carry current intent, written to be read cold** — write each doc as if authored fresh today, from current intent alone: no narration of how it changed, no meaning that needs the conversation that produced it, no rebuttals to questions only a past discussion raised. Rationale, considered alternatives, and constraints a fresh author would independently write stay; record rejected alternatives and why in the LLD's Decisions & Alternatives table, not as asides in body prose.

**Memory vs. intent.** Before saving durable project knowledge to agent or tool memory, test whether it is project *intent* — would a fresh agent, in any tool, next session, need it to build this system correctly? If yes, record it in the arrow (HLD / LLD / EARS / decision doc), which travels and cascades — not in private, per-tool memory, where intent escapes the arrow. Knowledge about the user or how they like to work stays in memory.

### Navigation

| What you need | Where to look |
|---|---|
| High-level design | `docs/high-level-design.md` |
| Design tree (sub-HLDs, LLDs, their specs) | `docs/intent/` — one folder per node |
| EARS specs | beside each design doc as `{node}-specs.md` in the node's folder under `docs/intent/` |
| Decision docs | `docs/decisions/` (project-level) and `docs/intent/<segment>/decisions/` |

### Terminology

- **HLD**: High-Level Design — single project-level doc at `docs/high-level-design.md`.
- **LLD**: Low-Level Design — detailed component design doc in `docs/intent/`. The design layer is a recursive tree: the root is the HLD, leaf LLDs own EARS, and a component deep enough to outgrow one doc becomes a sub-HLD (HLD-shaped, owns no EARS) with children beneath it. "HLD" and "LLD" are roles by position; depth-2 (one HLD over flat leaf LLDs) is the default.
- **EARS**: Easy Approach to Requirements Syntax — structured one-line requirements beside each design doc as `{node}-specs.md` in the node's folder under `docs/intent/`. IDs are path-concatenated — the root-to-leaf path of the owning segment plus a number — so a prefix grep gathers a subtree. Markers: `[x]` implemented, `[ ]` active gap, `[D]` deferred.
- **Arrow**: the unidirectional chain from vision to code (HLD → LLDs → EARS → Tests → Code). Strictly a DAG of intent.
- **Arrow segment**: the territory owned by one leaf LLD — the LLD itself plus the specs, tests, and code that cite its EARS IDs. The boundary is the leaf prefix. Within-segment cascade is free; across-segment cascade pauses.
- **Cascade**: propagating a change downstream through the arrow so adjacent levels stay coherent.

### Code annotations

Annotate code and tests with `@spec` comments citing EARS IDs:

```
// @spec DUNGEON-GEN-001, DUNGEON-GEN-002
```

Place the annotation at the *entry point of the behavior's implementation graph* — the topmost function or module owning the specified behavior, not every helper. When a behavior spans multiple subsystems, annotate at the entry point in each subsystem. Tests follow the same rule: annotate the test that directly exercises the spec, not every inner assertion.

### Project notes

- Plugins that drive this workflow in Claude Code:
  ```
  /plugin marketplace add jszmajda/lid
  /plugin install linked-intent-dev@jszmajda-lid
  /plugin install arrow-maintenance@jszmajda-lid
  ```
- Other agentic tools (Cursor, Windsurf, Copilot, Aider) follow the same workflow via their LID rule-file adapters — see https://linked-intent.dev.
- Small hotfixes may skip the workflow to ship urgently, but must be walked back through the design afterward so specs/tests/code catch up. This is LID's own stated allowance, not a general exception.
