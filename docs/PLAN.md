# NovaHack plan

"NovaHack" is a working title; see [Open questions](#open-questions).

## What it is

An original roguelike that runs in a browser tab. It is heavily inspired by the classic terminal roguelikes and keeps what makes them last: a new dungeon on every run, turn-based play from the keyboard, permadeath, items you have to identify by using them, and simple systems that combine into surprises.

It is not a port or a recreation of any existing game. The name, bestiary, items, dungeon structure, text, and lore are original. What it shares with its ancestors is the genre: the mechanics above and the display conventions any roguelike player already reads (`@` is a human, `#` is a wall, `.` is floor, `>` is the way down, a letter is a creature).

The project has two purposes, and both count: it is a game worth building for its own sake, and it is a stepping stone toward more ambitious games that need 3D, lighting, and animation.

## Settled decisions

### Architecture

- **Headless engine.** The game is a module with no rendering, DOM, or timers in it. Commands go in; state and events come out.
- **Seeded determinism.** One seeded random source, passed in. The same seed and the same commands always produce the same game. Tests, replays, spectating, shared seeds, and multiplayer all rely on this.
- **Renderer as a view.** A renderer reads engine state and events and nothing else. More than one can exist: a plain 2D text view (for tests and accessibility) alongside the 3D one.
- **Actions cost time.** Every action has a time cost and every actor a speed; the engine's scheduler decides who acts next. Plain turn-based play is the case where the world waits for the player, so a ticking world or simultaneous turns can be added later without changing the engine.
- **State is plain data.** Engine state is serialisable and holds the random source's state, so saving, replaying, restarting a level, and syncing are one mechanism.
- **Content is data.** Creatures, items, roles, and set-piece levels are tables the engine reads, not code paths. Breadth is added by adding rows.
- **React for the shell, not the map.** The shell (messages, inventory, status, menus) is React. The map is drawn by a framework-free renderer that patches the DOM from the engine's events; React subscribes only to coarse state, as in react-pong.
- **Commands, not keys.** The engine takes commands. Key bindings live in the shell: the default mapping is the arrow keys and number pad, vi keys are a preset, and the player can rebind every command.

### Game

- **Scope matches the genre's biggest.** The finished game is as deep and as varied as NetHack, with original content throughout. It is reached in two milestones: a first playable that can be won, then 1.0 at full breadth.
- **Dungeon shape.** About 50 levels: a main trunk, optional side branches, and hand-designed set-piece levels at fixed points among the generated ones.
- **Levels grow with depth.** The first level is 80 by 20 and levels widen as the dungeon descends. The largest is the biggest that shows whole on common desktop screens, provisionally 160 by 40 until the phase 1 spike confirms it. On a smaller screen the map runs off the edge and the view follows the player.
- **Winning.** Take a specific artifact from the boss at the bottom of the main dungeon, then survive the climb back to the dungeon entrance.
- **Character creation.** Before a run the player picks a race, a role, and a portrait. Every race can take every role.
- **Roles.** There are 7 to begin with and more can follow: a front-line fighter, a hunter who fights at range, a spellcaster, a healer, a thief, a keeper whose strength is their animals, and a brawler who fights barehanded, gets better at it with experience, and excels with explosives.
- **A role shapes the dungeon.** The seed alone fixes the layout of every level. The role weights what fills it: creatures, items, and which set pieces appear. Two players on one seed with different roles walk the same halls and meet different things.
- **Races.** They are this world's own. The working list, not final: human, reptilian, draconian, dark elf, high elf.
- **Race and role on the map.** The player wears their race's letter, the same one creatures of that race use, in a colour set by their role. A subtle ring of light pulses around the player's marker to tell them apart, and it stays when the player is invisible so they can still find themselves.
- **Portraits.** The player's portrait is made inside the game and shown with their description on the details screen, the inventory, and other menus. Every creature has a picture too, shown when it is inspected, and later every item. All of it is full modern artwork in one consistent style. The player chooses from a prepared set: six portraits for each race and role, three female and three male. The map itself stays ASCII.
- **Deities.** There are 5 to begin with, and nobody starts with one: the player aligns with a deity during the run. Each deity specialises in the strengths and weaknesses it gives its worshippers, and both grow with the player's favour. Changing deity is highly dangerous: the one being left inflicts an effect drawn at random from its pool of powers. The new one confers effects of its own and may or may not soften what the old one did.
- **Everything can be destroyed.** Floors, walls, and objects can all be broken, so a generated layout is where a level starts, not what it stays. A destroyed floor is a hole: whatever stood on it falls to the level below, and creatures can follow. A designated few things can't be destroyed: the outer boundary of every level, the stairs, and the walls of set-piece levels that mark them so.
- **Systems.** Hunger, religion, pets, shops, blessed and cursed items, polymorph, and wishes all have an equivalent.
- **Death.** Permadeath: one save per character, deleted when it is loaded. A dead character's level can turn up in a later run with their remains.
- **Cheat mode.** An option to restart the level, offered only at the moment of death. The level returns to how it was when the player arrived. The player is warned first: a save that has used it is permanently marked as a cheat and can't earn certain achievements.

### Display

- **ASCII glyphs are the graphics.** No sprite tiles on the map.
- **MVP renderer: CSS "glyphs in the world".** The level is still a grid, but extruded with CSS 3D transforms: walls are blocks faced with `#`, the floor is tiled with `.`, and a creature is its letter standing on its tile. The glyphs are real DOM text.
- **MVP twist: living typography.** Because the glyphs are text, CSS carries state. Weight, slant, colour, spacing, and motion say what a thing is doing: a wounded creature thins, an enraged one goes bold italic, something invisible flickers.
- **Later renderer: ASCII shader.** A rebuilt visual engine that renders real 3D geometry and converts it to characters in a shader, where the shader is told which symbol belongs to each creature and surface, so a dragon is still drawn predominantly in `D`. This replaces the view, not the engine.

### Project

- Public repository, working title NovaHack. MIT licence.
- Conventions follow react-pong and react-snow (TypeScript strict, pnpm, ESLint flat config, Vitest) unless a decision here says otherwise.
- NovaHack is an app, not a package: Vite builds it and there is no published `dist/`.

## Open questions

- **Name.** Directions considered: "descent", "the crawl", and names that echo the "-hack" lineage. Candidates so far include Crawlspace, Nethercrawl, Below the Baseline, Glyph Descent, and Greater Than.
- **Multiplayer model.** The goal is live co-op in one dungeon. A ticking world (the dungeon advances on a clock and each action has a cooldown) is the closest fit so far but doesn't feel right yet. Alternatives on the table: simultaneous turns with a timer, and local sync (players act freely while apart and share turns only when on the same level). Asynchronous play (finding the remains of other players' runs, shared daily seeds) is cheaper and could come first. react-pong's two-player server (Cloudflare Workers and Durable Objects, with the room logic in plain TypeScript) is the reference for hosting.
- **Camera.** Tilted top-down keeps the level readable and the controls unchanged. A "look" mode that drops to eye level is a possible addition.
- **CSS 3D limits.** DOM text in 3D will strain at some glyph count. A throwaway spike in phase 1 measures frame time and glyph legibility at the largest level size, on 1920 by 1080 and 1440 by 900, before anything is built on it.
- **Races.** The final list, each one's letter, and what each changes in play.
- **Theme and style.** What world this is and how it looks and reads. The artwork's style, the races, the deities, and the name all follow from it.
- **Hosting.** Where the game is deployed.
- **Generative content.** Where AI-generated content enters (see [IDEAS.md](IDEAS.md)) and how it stays compatible with seeded determinism.

## Phases

Nothing has started.

### To the first playable

A short dungeon that can be won, with every core system present in thin form.

1. **Scaffold and spike.** Tooling, CI, and the engine's skeleton: seeded random source, serialisable state, terrain that can change, commands in, events out. A 2D text view draws a hard-coded room inside an empty React shell. Alongside it, a throwaway spike measures CSS 3D at the largest level size and settles that size.
2. **Walking.** One generated level, the player, movement, walls, field of view, stairs. The scheduler with time costs. The default key map and rebinding.
3. **3D view.** The CSS glyphs-in-the-world renderer on the same engine state, including the view that follows the player when the map is larger than the screen.
4. **A dungeon.** Several levels that grow with depth and stay as they were left. Creatures from a data table with simple behaviour, combat, death, a new run, and the one-save rule.
5. **Things.** Items from a data table, inventory, identification, blessed and cursed, and the first interactions between systems.
6. **Winnable.** Character creation (race, role, and portrait), the first two or three roles, the boss, the artifact, and the climb out. Cheat mode and the mark it leaves.
7. **Living typography.** State expressed through type, across creatures, items, and terrain.

### To 1.0

8. **Systems.** Hunger, religion, pets, shops, polymorph, and wishes, one at a time.
9. **The whole dungeon.** All 50 or so levels: the branches, the set-piece levels, and remains left by earlier runs.
10. **Breadth.** All 7 roles, every race, and creatures and items at NetHack's scale, each creature with its picture.

### Beyond

11. Multiplayer, generative content, and the shader renderer, in an order to be decided.
