# Ideas

Ideas that aren't committed to. When one is adopted it moves to [PLAN.md](PLAN.md).

## Display and customization

- **Depth layers.** Stack dungeon levels as parallax layers so you can see faintly down the stairs to the level below. The desktop-vr (`parallax-display`) library could drive the view from head tracking.
- **Generated fonts.** Each run gets its own AI-generated glyph set, so `@` and every creature look different each crawl.
- **Lit glyphs.** Lighting chooses denser characters or heavier weights: a torch-lit wall reads `#` and a dim one reads `:`.
- **Look mode.** Drop the camera from the tilted map view to eye level to look down a corridor.
- **Panels the player arranges.** This is a browser game, so the shell can be overlay panels and modals that the player shows, hides, and arranges, with a HUD if they want one.
- **Minimap.** An overview of the whole level for screens too small to show it all.

(Living typography and pictures shown on inspection started on this list and are now in PLAN.md.)

## Player

- **Generated portraits.** The player edits a short description, which starts with some random variation, and an image generator built into the game turns it into a portrait unique to that run.

## Systems

- **Item quality.** Items come in tiers (common, uncommon, rare, epic, legendary), which typography could show without a colour code.
- **Writing on the floor.** The player writes words into the dungeon floor and creatures react to what they read. The words are real text in the world.
- **Mixing.** Combine potions and other items to make new ones, with results that have to be discovered.
- **Light.** Carried light decides how far off you are seen, alongside the noise you make (which is in PLAN.md), so sneaking is a way to play.
- **Spreading terrain.** Fire, water, and gas move across a level and react with each other and with items.
- **Factions.** Groups of creatures hold grudges and loyalties toward each other and toward the player.

## Generative content

- Once the game stands on its own, lean on AI-generated content (creatures, items, level themes, stories) so that each run is one of a kind.

## Multiplayer

- **Asynchronous shared world.** When a player dies, their level is kept, and another player can later wander into it and find what was left.
- **Shared seeds.** Everyone plays the same daily dungeon and compares results, with replays and live spectating.
- **Asymmetric.** One player crawls while another plays the dungeon, placing creatures and traps.
