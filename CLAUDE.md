# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

NovaHack (a working title) is Jason DeCamp's original browser roguelike: ASCII glyphs placed in a 3D world, with typography that carries game state. It is inspired by the classic terminal roguelikes but is not a port or recreation of any of them; all content is original. The design, every settled decision, the open questions, and phase status live in [`docs/PLAN.md`](docs/PLAN.md); read it before starting work, and update it when a decision changes. Uncommitted ideas live in [`docs/IDEAS.md`](docs/IDEAS.md), and the plan for making the artwork in [`docs/PORTRAITS.md`](docs/PORTRAITS.md).

Conventions are ported from Jason's react-pong (which took them from react-snow, fourfightingfoxes, and moved-react), so style and organization stay consistent across projects. NovaHack is an app, not a package: Vite builds it, and nothing is published.

## Commands

```bash
pnpm install          # Node 24, pnpm 12
pnpm dev              # the game (Vite) at http://localhost:5319; the spike is at /spike/
                      # ?seed=<n> replays a game; ?depth=<n> starts on a deeper, larger level
pnpm build            # the game -> dist/
pnpm lint             # ESLint 10 flat config
pnpm typecheck        # tsc --noEmit
pnpm test             # Vitest
pnpm sim              # the balance harness: scripted games over many seeds (--games, --seed, --goal).
                      # Not for routine use: balance waits until the game is nearly feature complete.
```

## Architecture rules

These are settled, and `eslint.config.js` enforces the first three:

- **The engine is headless.** No rendering, DOM, `window`, or timers. Commands in; state and events out.
- **The engine is deterministic.** It draws from seeded streams held in its own state. The same seed and commands always produce the same game. Never call `Math.random()` or read the clock in the engine.
- **Renderers are views.** They read engine state and events and never change them. They are framework-free.
- **The map never goes through React.** The shell is React; the map is drawn by a renderer that patches the DOM from the engine's events. React hears only when the store's snapshot changes.

### Layers

- **`src/engine/`** is the game. `createGame({ seed })` returns the state, and `step(state, command)` changes it in place and returns the events of that step.
  - State is plain data that survives `JSON.stringify`, random streams included, so saving, replaying, and syncing are one mechanism.
  - `rng.ts` gives independent streams from one seed (`content`, `play`, and `layout:<depth>` for each level), so drawing more randomness for one purpose never shifts another. A level's layout follows from the seed and its depth alone.
  - `generate.ts` builds a level of rooms and corridors after NetHack's way: each room joined to the next, more corridors between rooms at random (some stopping short), and the two flights of stairs in two rooms taken at random. Every open tile is reachable from the start.
  - `sight.ts` is symmetric shadowcasting: between two open tiles, each sees the other or neither does. A level records what is `visible` now and what has been `seen`.
  - `traps.ts` is the table of traps, as data. A level holds its traps (`level.traps`), each hidden until found. Terrain includes doors in every state and hidden doors and passages; `level.ts` has the questions to ask of it (`isSolid`, `isShut`, `blocksWay`, `canStride`), and `apparent` is what a tile looks like to the player, which is what a view draws.
  - `gods.ts` is the table of gods, as data, with what each gives and takes in words; what they do is in `game.ts`, by how devoted the player is (`devotion`). `state.faith` is the player's god, favour, and wait to pray again, and `state.luck` their luck, which tilts a roll through `lucky`. A level holds its altars (`level.altars`), which stand on open floor as traps do. Once the glyph is taken, `faith.bargain` and `faith.standoff` say where the player stands with their god over it; while a god waits for an answer the only command is `answer`. The hunters and the gods in person are rows of the bestiary, named in `gods.ts`.
  - `sound.ts` is noise: how far each kind of action carries, counted in steps along open ground (`stepsFrom`), which is also how a creature finds its way to what it heard. A creature that hears goes to look (`actor.heard`); it is not `aware` until it sees the player.
  - Every action costs game time, scaled by the actor's speed. An action that does nothing costs none. What takes the player several turns (a meal, a wall) is a `Task` in `game.ts`: `step` carries it through a turn at a time and breaks it off if a creature comes into view or strikes, leaving what was done in the state (`item.eaten`, `state.digging`). Hunger is `state.nutrition`, which falls with game time. After the player acts, `step` gives every other actor the turns that fall before the player's next one.
  - `character.ts` is who the player can be, as data: races, roles, attributes, traits, and skills, with the sums that turn them into numbers. `state.character` is who they chose to be and `state.growth` what they have become.
  - `creatures.ts` is the bestiary, as data: the engine has no code for any one creature. `populate.ts` fills a new level from the seed, the depth, and the player's level (which with the depth caps how tough the creatures are), half of them asleep; it also makes the creatures that arrive over time, which `game.ts` rolls for each turn from the `play` stream. A level with `closed` set gets none, and `parseLevel` sets it, so a test's hand-drawn level holds only what the test puts there.
  - The player's level is `state.level` and `state.actors`; levels they have left are kept in `state.floors`, frozen until they return.
  - `items.ts` is the table of things, as data, with the names the player knows them by; `stock.ts` lays them on a new level and deals each run's looks to its inks and pages. A thing is on `state.items`, in `state.inventory`, carried by a creature (`actor.carrying`), or on a kept floor, never in two places. Things that stack share a letter in the pack; each is still an item of its own.
  - `save.ts` turns the whole game into text and back. Bump `saveVersion` whenever the shape of the state changes.
  - Terrain can change. A level marks the tiles a rule has made indestructible (`fixed`): its boundary and its stairs.
- **`src/render/typography.ts`** is living typography's rules: what the state of an actor or a thing does to the type it is set in. Views apply them; they don't decide them.
- **`src/render/`** holds the views. `view.ts` is the interface every one implements: `draw(state)`, `apply(state, events)`, `setCursor(at)`, `destroy()`. `text/` is the plain 2D text view, which shows what the player sees and, marked apart, what they remember. It may import the engine; it never imports React or the shell.
- **`src/app/`** is the React shell. `gameStore.ts` owns one game: `dispatch` steps the engine, passes the events to the attached views, and publishes a snapshot that components read with `useSyncExternalStore`. It also keeps the game as it stood on arriving at the level, which is what cheat mode goes back to. `App` shows character creation until there is a game. `keyMap.ts` holds the commands a key can be bound to (among them the item verbs, which wait to be told which item: `itemVerbs.ts`, whose `Pending` type is every command that takes more than one key; `menus.ts` turns the pack and the floor into the lists a `Menu` shows over the map, which keeps the keyboard throughout), the default and vi-keys presets, and rebinding; `useKeyMap.ts` remembers the player's bindings in `localStorage`. The engine never sees a key.
  - `css3d/` is the 3D view, built from **planes of text**: the floor is one element, the wall tops another, each row's south-facing wall faces a strip, the side faces a strip to each line between columns, and only actors, the things lying about (the topmost on a tile, floating over it), and doors (two leaves that slide apart) are elements of their own. After a step the view checks only the rows and strips within sight of the player. Never give each tile its own transformed element; the phase 1 spike showed that does not scale (docs/PLAN.md). It ships one plain stylesheet, `css3d.css`, with classes prefixed `nh-` and its colours as `--nh-*` custom properties on the stage. The view's inline styles are sizes, transforms, and the player's two colours. The level is laid out once, at one glyph size; zooming and following the player change only the world's transform, so both animate without a rebuild.
- **`src/sim/`** is the balance harness: `bot.ts` is a scripted player that knows only what a player would, and `simulate.ts` plays it over many seeds. It imports the engine alone and runs in Node.
- **`spike/`** is phase 1's throwaway CSS 3D measurement. It is not part of the game and goes when phase 3 has a real renderer.
- **Keyboard rule:** keys are heard only while the map has focus; a key that means a command is consumed with `preventDefault`, and every other key passes through.

### Directory structure

```
src/
  engine/                     # rng, types, level, generate, populate, character, creatures, gods, items, stock, traps, sight, sound, game, save
  render/
    view.ts                   # the View type
    text/                     # renderText (state -> rows of runs), createTextView (rows -> DOM)
    css3d/                    # layers (state -> a surface's rows), createCss3dView, css3d.css
  app/
    main.tsx, gameStore.ts, GameContext.ts, keyMap.ts, useKeyMap.ts, messages.ts
    display.ts, palette.ts    # display settings; role and god colours
    inspect.ts                # what the player learns on looking closely at a thing or a tile
    itemVerbs.ts, menus.ts    # what a verb applies to and what is pending; the lists a menu over the map shows
    savedGame.ts              # the one save, in localStorage
    records.ts                # how past runs ended, in localStorage; players' data never goes in the repository
  sim/                        # bot, simulate, cli: the balance harness
    components/<Name>/        # <Name>.tsx + <Name>.module.scss
    styles/                   # _tokens.scss, global.scss
  test/                       # test helpers (playCommands, withLevel, addCreature, giveItem, placeItem); not shipped
spike/                        # throwaway CSS 3D measurement
docs/                         # PLAN.md, IDEAS.md
.github/workflows/ci.yml
```

## Code style

- TypeScript `strict`. No `any`; use `unknown` and narrow. Use `import type` for type-only imports. Prefer `type` aliases to `interface`, and string-literal unions to `enum`. Avoid non-null assertions (`!`); handle the null.
- Relative imports have no file extension (Vite resolves them).
- The engine's exported types are its documentation: give each field a TSDoc comment where its unit, range, or meaning isn't obvious from its name.
- Single quotes. Arrow functions for components and callbacks. Destructure props.
- **Named exports only.** Config files are exempt.
- One component per file. Name variables in camelCase.
- Semantic HTML. Always provide `alt` text on images and `aria-label` on interactive elements without visible text.
- Plain string `className`s use quotes, never braces: `className='intro'`, not `className={'intro'}`. Use braces only for computed values. Prefer `classNames` over template-literal class interpolation.
- Use `!= null` instead of `!!` for boolean coercion.
- Event handlers: `onClick={() => fn()}` and `onClick={fn}` are not equivalent (React passes the event as the first argument). Check the callee's signature before "simplifying" a wrapper; when in doubt, leave it.
- UI labels are sentence case, never Title Case Per Word.
- Keep edits scoped to the task. No unrelated refactors or "cleanups" in the same change.
- Generated or scripted code reads like hand-written code: no needless wrappers, and indentation exactly one level per nesting.

## Styling

The shell uses Sass with CSS modules, as in fourfightingfoxes:

- Every component imports **only** its co-named `<Name>.module.scss`. Shared styles are explicit Sass partials that modules `@use`/`@forward`.
- camelCase class names in modules (`.pageTitle`).
- Use tokens from the variables-only `_tokens.scss`; avoid one-off values.
- Space and position siblings with flex/grid `gap`, not child margins, wherever a flex or grid container fits.
- New transitions default to `0.2s`, and are disabled under `prefers-reduced-motion`.
- `border-radius: 50%` only on square elements.
- Write CSS animations and transitions as longhands (`animation-duration`, `transition-property`, …) when the name comes from another class. The production minifier rewrites an `animation` shorthand without a name to `animation: none`, silently dropping the duration.
- Do not invent classes that don't exist.

## Testing and validation

- **Vitest** (`pnpm test`): co-locate tests with the code they cover (`name.test.ts` next to `name.ts`).
  - Engine tests, and any test of a pure function, run in the `node` environment (`// @vitest-environment node`). If an engine test needs jsdom, the engine has stopped being headless.
  - A test that needs to know where the walls are swaps in a level drawn as text (`src/test/withLevel.ts`) instead of depending on what a seed generates.
  - Determinism is tested directly: the same seed and commands give equal states and events, and a game saved and loaded partway continues identically.
  - View and component tests run in jsdom. Use Testing Library and `@testing-library/user-event` for interaction. Cover StrictMode (mount, unmount, mount) so no view is drawn twice.
- Validate before shipping: run lint, typecheck, tests, and the build before calling anything done. How the game looks and feels is checked by Jason on his own `pnpm dev`; don't start a second dev server on the same port.
- Skip re-running the test suite for style-only changes.

## Git

- **Never commit or push without Jason's explicit approval.** Pushing a branch, opening a PR, and merging each need his go-ahead too.
- Commit email for this repo is `jason@fourfightingfoxes.com` (repo-local git config).
- Work happens on feature branches off an up-to-date `main` (`git switch -c <descriptive-branch>`) and lands through GitHub pull requests. CI (`.github/workflows/ci.yml`) runs lint, typecheck, test, and build on every PR.
- Approval like "looks good, ship it" means commit and push the feature branch for its PR, not merge.
- **Merging** (only on Jason's explicit go-ahead): squash and merge (`gh pr merge <n> --squash`), so `main` keeps one commit per PR. Then delete the branch locally and on GitHub: a squash merge shares no ancestry with the branch, so confirm `git diff <branch> origin/main` is empty before `git branch -D`. Finally switch to `main` and fast-forward it to `origin/main`.
- Explain and confirm before any destructive git operation.
