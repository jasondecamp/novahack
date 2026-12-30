# Ideas

Ideas that aren't committed to. When one is adopted it moves to [PLAN.md](PLAN.md).

## Display and customization

- **Depth layers.** Stack dungeon levels as parallax layers so you can see faintly down the stairs to the level below. The desktop-vr (`parallax-display`) library could drive the view from head tracking.
- **Generated fonts.** Each run gets its own AI-generated glyph set, so `@` and every creature look different each crawl.
- **Portrait reveal.** The map stays ASCII, but examining a glyph shows an AI-generated picture of what it "really" is.
- **Lit glyphs.** Lighting chooses denser characters or heavier weights: a torch-lit wall reads `#` and a dim one reads `:`.
- **Look mode.** Drop the camera from the tilted map view to eye level to look down a corridor.

(Living typography started on this list and is now the MVP's twist; see PLAN.md.)

## Player

- **Avatar at the start of a crawl.** Use the avatar creator ([jasondecamp/avatar](https://github.com/jasondecamp/avatar)) to make the player's character before each run.

## Generative content

- Once the game stands on its own, lean on AI-generated content (creatures, items, level themes, stories) so that each run is one of a kind.

## Multiplayer

- **Asynchronous shared world.** When a player dies, their level is kept, and another player can later wander into it and find what was left.
- **Shared seeds.** Everyone plays the same daily dungeon and compares results, with replays and live spectating.
- **Asymmetric.** One player crawls while another plays the dungeon, placing creatures and traps.
