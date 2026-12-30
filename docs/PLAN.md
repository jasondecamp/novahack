# NovaHack plan

"NovaHack" is a working title; see [Open questions](#open-questions).

## What it is

An original roguelike that runs in a browser tab. It is heavily inspired by the classic terminal roguelikes and keeps what makes them last: a new dungeon on every run, turn-based play from the keyboard, permadeath, items you have to identify by using them, and simple systems that combine into surprises.

It is not a port or a recreation of any existing game. The name, bestiary, items, dungeon structure, text, and lore are original. What it shares with its ancestors is the genre: the mechanics above and the display conventions any roguelike player already reads (`@` is you, `#` is a wall, `.` is floor, `>` is the way down, a letter is a creature).

The project has two purposes, and both count: it is a game worth building for its own sake, and it is a stepping stone toward more ambitious games that need 3D, lighting, and animation.

## Settled decisions

### Architecture

- **Headless engine.** The game is a module with no rendering, DOM, or timers in it. Commands go in; state and events come out.
- **Seeded determinism.** One seeded random source, passed in. The same seed and the same commands always produce the same game. Tests, replays, spectating, shared seeds, and multiplayer all rely on this.
- **Renderer as a view.** A renderer reads engine state and events and nothing else. More than one can exist: a plain 2D text view (for tests and accessibility) alongside the 3D one.

### Display

- **ASCII glyphs are the graphics.** No sprite tiles on the map.
- **MVP renderer: CSS "glyphs in the world".** The level is still a grid, but extruded with CSS 3D transforms: walls are blocks faced with `#`, the floor is tiled with `.`, and a creature is its letter standing on its tile. The glyphs are real DOM text.
- **MVP twist: living typography.** Because the glyphs are text, CSS carries state. Weight, slant, colour, spacing, and motion say what a thing is doing: a wounded creature thins, an enraged one goes bold italic, something invisible flickers.
- **Later renderer: ASCII shader.** A rebuilt visual engine that renders real 3D geometry and converts it to characters in a shader, where the shader is told which symbol belongs to each creature and surface, so a dragon is still drawn predominantly in `D`. This replaces the view, not the engine.

### Project

- Public repository, working title NovaHack.
- Conventions follow react-pong and react-snow (TypeScript strict, pnpm, ESLint flat config, Vitest) unless a decision here says otherwise.

## Open questions

- **Name.** Directions considered: "descent", "the crawl", and names that echo the "-hack" lineage. Candidates so far include Crawlspace, Nethercrawl, Below the Baseline, Glyph Descent, and Greater Than.
- **Multiplayer model.** The goal is live co-op in one dungeon. A ticking world (the dungeon advances on a clock and each action has a cooldown) is the closest fit so far but doesn't feel right yet. Alternatives on the table: simultaneous turns with a timer, and local sync (players act freely while apart and share turns only when on the same level). Asynchronous play (finding the remains of other players' runs, shared daily seeds) is cheaper and could come first. react-pong's two-player server (Cloudflare Workers and Durable Objects, with the room logic in plain TypeScript) is the reference for hosting.
- **Camera.** Tilted top-down keeps the level readable and the controls unchanged. A "look" mode that drops to eye level is a possible addition.
- **CSS 3D limits.** DOM text in 3D will strain at some glyph count. Measure early with a full-size level before building on it.
- **UI framework.** Whether the shell around the map (messages, inventory, status) is React, and how per-turn updates reach the DOM without going through React state.
- **Licence.**
- **Generative content.** Where AI-generated content enters (see [IDEAS.md](IDEAS.md)) and how it stays compatible with seeded determinism.

## Phases

Nothing has started. This is a first cut, to be refined before phase 1 begins.

1. **Scaffold.** Tooling, CI, an empty engine with a seeded random source, and a 2D text view that draws a hard-coded room.
2. **Walking.** One generated level, the player, movement, walls, field of view, stairs.
3. **3D view.** The CSS glyphs-in-the-world renderer on the same engine state, with the CSS 3D limits measured.
4. **A dungeon.** Multiple levels, creatures with simple behaviour, combat, death, and a new run.
5. **Things.** Items, inventory, identification, and the first interactions between systems.
6. **Living typography.** State expressed through type, across creatures, items, and terrain.
7. **Beyond the MVP.** Multiplayer, generative content, and the shader renderer, in an order to be decided.
