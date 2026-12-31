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

### Theme

- **A written world.** The dungeon is made of text and the fiction knows it: creatures are letters because something wrote them. The overlap between the story and the way the game is drawn is the point.
- **The gods are authors, and hacks.** They are prolific, vain, and careless, which is why the world is full of clichés and loose ends. The artifact is a long-lost glyph of great power that all of them covet.
- **The glyph is the asterisk.** `*` is the remnant of a star that collapsed and went supernova, and "nova" also means a new star: a new author appearing among the old. It is the wildcard, the character that stands for anything, and what it confers isn't clear until the player unearths it. The game never prints `*` on a level until the player holds the real one; the logo's animated asterisk is the one place it shows.
- **The first author.** The star that collapsed was the original writer of the world, who burned out. They have no name: their work is credited only with `*`, and nobody remembers there was one. The asterisk is what is left of them, and the five hacks are squatters in the margins of a better writer's book. The final branch is where the star fell.
- **The void.** The trunk of the dungeon belongs to none of the five. It is the first author's work, fading: unfinished pages, erased passages, and blank space. It was the first author's kingdom, and going down into it is like approaching and entering a ghostly castle: what remains is an empty, colourless, soulless domain. The kingdom will have a name that nods at a famous one without using it. Its creatures are the dead and the emptied: spectres, voidbugs, and hollow things, which are other creatures left soulless by the void (a hollow rat, a hollow wolf, a hollow giant, a hollow dragon). Deep in it stands the hollow knight, an empty suit of armour that is among the hardest things in the void. They are tied to none of the genres, so no author is favoured, and the living kinds they were made from can turn up in the branches. Its levels are visibly unfinished: a room missing a wall, a corridor that stops, placeholder text where a room should be. It is drawn in the plain monospace face the genre is known for, in paper and ink (off-white, greys, and black) with no colour of its own, and it blurs and fades toward its edges. Colour arrives only inside an author's branch, and the asterisk is the one thing of the void's that glows.
- **Each author writes in a genre.** The five are fantasy, science fiction, horror, noir, and steampunk. Each branch off the void belongs to one author and one genre, and each author has a typeface, so the letters show whose territory this is. A worshipper is written in their god's style: the powers a god confers are the conventions of its genre.
- **The theme is kept quiet.** Nothing early in the game says outright that the world is written. The void is made of ink and paper, but its creatures and things carry ordinary names, not the terms of printing and publishing; those are saved for when the truth surfaces. The materials are the hint, and the player is left to notice.
- **Nods, not names.** Easter eggs are welcome, and plentiful. A nod at another game is made by how a thing behaves or by a turn of phrase, never by using that game's name or likeness for it.
- **The characters don't know.** The player sees letters from the first turn; the characters see a world, and the portraits are what they see. The truth surfaces through play as the dungeon deepens, not through exposition.
- **The climb is a betrayal.** On grasping what the glyph is, the player's character sees that escaping the dungeon with it would make them an author instead of a character in someone else's fiction. Their own god is betrayed and turns on them, and that conflict is the ascent. A player with no god is opposed by all of them, which is the challenge mode.
- **Endings.** The player chooses. Keeping the glyph and escaping is one ending; handing it to their god is another, the obedient one.
- **Tone.** Irreverent and funny, with as many easter eggs as it will hold.
- **Score and achievements** exist, but as plain game features. The world doesn't know it is being scored or watched.

#### The five authors

A working draft. Each author has two names, both made up for this world and not taken from any mythology. The god name is how the characters know them, and is what altars and prayers use early on. The pen name leaks in as the truth surfaces, and by the climb the betrayed god is addressed by it. The god name is the pen name misread: characters have been running a byline together for generations, so the player can work the truth out from a title page. Only fantasy's stacks its initials, as a joke on fantasy authors. The gifts and prices are still a draft.

| Genre | God name | Pen name |
|---|---|---|
| Fantasy | Aelthara | A. E. L. Thara |
| Science fiction | Zenaris | Zena Rhys |
| Horror | Morrowgast | M. Orrow Gast |
| Noir | Corvane | Cory Vane |
| Steampunk | Harkwright | H. Arkwright |

| Genre | Typeface | Palette | Gift | Price |
|---|---|---|---|---|
| Fantasy | Blackletter | Forest green and gold | Enchanting and spellcasting | Technology-based gear |
| Science fiction | A machine-readable face | Cyan and orange | Technology-based gear and ranged weapons | Melee weapons |
| Horror | A worn, uneven serif | Shades of red, with black backdrops and accents | Drop rates and quality; a permanent aura of fear | Healing items and healing magic |
| Noir | Typewriter | Black and white with one amber accent | Stealth and searching | Spellcasting |
| Steampunk | Engraved Victorian display | Brass and teal | Explosives and armour | Stealth and dexterity |

- **Technology** means science fiction's items only. Every item is tagged with the author who wrote it, and steampunk machinery doesn't count.
- **Fear** reaches only creatures weaker than the worshipper and grows with favour. It spares nobody, so shopkeepers and pets are uneasy too.
- **An angry god** draws on a pool of punishments taken from its habits as a writer: for horror, something that follows you; for science fiction, gear that fails; for noir, allies who turn.

### Game

- **Attributes.** Characters have NetHack's six attribute scores: strength, dexterity, constitution, intelligence, wisdom, charisma. Race and role give the starting values, and the player has six more points to place: a roll places them at random, and they can then be moved by hand. Attributes grow during play both by use, slowly and by themselves, and by the player's choice at certain levels.
- **Traits.** There is one pool of standing effects (quick mending, a thick hide, far sight), and anything can confer one: a race, an ink, a piece of equipment, a god. A race starts with a mild benefit and a mild drawback from it. Which race has which is provisional.
- **Experience and skills.** Experience levels run from 1 to 30. Skills grow the way NetHack's do: using a skill trains it, and once it is trained far enough the player may choose to advance it, at the cost of a point earned from experience levels. A role sets how far each skill can go. So a build is partly how the player plays and partly what they choose.
- **Scope matches the genre's biggest.** The finished game is as deep and as varied as NetHack, with original content throughout. It is reached in two milestones: a first playable that can be won, then 1.0 at full breadth.
- **Dungeon shape.** About 50 levels: 8 in the void, 7 in each of the five branches, and 5 in the final branch. The first two levels are simple and linear, an introduction with no branch, and the fantasy branch opens on level 3 or 4. The player starts in the void, a trunk that is shallow next to its branches, and most of the depth is in the branches, which have to be entered early and often. The branches leave the void at depths staggered at random by the seed, so their entrances aren't found in the same order every run. The one fixed point is that fantasy is always the first, because it is the familiar one. A branch is not meant to be finished in one visit: the player dips in, retreats when it outgrows them, and returns. Each of the five branches holds a required item, so every author carries equal weight in the journey, and the five together unlock the entrance to the final branch, which holds the glyph.
- **Difficulty.** Three things set it. Distance from the entrance: each branch gets harder the further in it goes, and one that leaves the void deeper starts a little harder. The number of the five items the player holds: each one taken makes what remains harder. And, least of the three, the player's level, so that growing stronger still feels like growing stronger.
- **Items belong to the written world.** Potions are inks, drunk or thrown: an unknown one is "a vial of sepia ink". Scrolls are pages: an unread one is known only by its heading. Wands, when they come, are pens. The mechanics are the genre's; the names are this world's.
- **Identification.** What each colour of ink and each heading means is shuffled by the seed. A type is learned when its effect is plain on use, and from then on every item of that type is known. Other ways of learning come later.
- **Blessed and cursed.** Every item is blessed, uncursed, or cursed. Blessed ones work better, cursed ones worse, and cursed equipment can't be taken off. Which an item is stays unknown to the player until a way of revealing it is added.
- **Quality tiers.** Equipment has a tier and no number. Above common: uncommon, rare, epic, legendary. Below it: worn, ragged, broken, disintegrating. Typography will show the tier.
- **Carrying.** 52 lettered slots, `a` to `z` then `A` to `Z`. Weight is wanted eventually and ignored for now.
- **Using items.** The common actions each have their own key, as in NetHack: pick up, drop, drink, read, wield, wear, take off. An inventory panel is always in view, and choosing an item there offers the same actions.
- **Looking closely.** Anything the player carries can be inspected, and so can any tile of the level, by moving a cursor over it as NetHack does. A tile in sight is described as it is, one out of sight as it is remembered, and one never seen not at all. Neither takes a turn. Stepping onto a tile where things lie says what they are.
- **Digging** takes a tool and several turns. A player polymorphed into a creature that digs by nature needs neither.
- **How death looks.** The player's letter spins where it stands, shrinks as it spins, and is gone in a burst of short strokes, while the ring of light fades. Meanwhile a change spreads across the level outward from where they fell: the ink drains from what was in sight, and what was never found is written in, faint, until the whole level is laid bare. As soon as the letter and its burst are gone, a dagger, †, drops from above and strikes the dot at the middle of that tile's floor. The same mark will stand for the remains of earlier runs.
- **Frozen levels.** Nothing moves on a level while the player is away from it, and nobody there is given the turns that passed.
- **Balance.** Difficulty may vary between combinations of race, role, and god, but none may be overpowered and none impossible: there should be many ways to play that all feel fun and workable. This is checked, not assumed, by playtesting and by simulation. Because the engine is headless and seeded, scripted players can run thousands of games across every combination and report how far each gets and what kills it.
- **A god's home ground.** A worshipper finds their god's branch easier and the rivals' harder, but nothing is coded to make it so. It follows from the content: the strengths a god confers happen to exploit the weaknesses of the creatures there. Hand-designed set-piece levels sit at fixed points among the generated ones.
- **Levels grow with distance from the entrance.** The first level is 80 by 20 and levels widen the further in they are, so each branch starts small. This is a working choice, open to change. The largest is 160 by 40, the biggest that shows whole on common desktop screens with glyphs still comfortable to read. The player can zoom in and out, far enough out to take in the whole level. The view is always centred on the player, at every zoom, and the perspective stays rooted in what is on screen. Zooming scales the world that is already built and never lays it out again, so it glides from one size to the next.
- **The guardian.** The glyph is held by the Atrament, a vast shapeshifter of ink that was drawn to its power and has nothing to do with the authors. It changes form as it is hurt, taking the letters and habits of other creatures.
- **Winning.** Take the glyph from the Atrament at the bottom of the final branch, then survive the climb back to the dungeon entrance.
- **Character creation.** Before a run the player picks a race, a role, and a portrait, places their attribute points, and may name the character; a name is offered if they don't. Every race can take every role.
- **Roles.** There are 7 to begin with and more can follow. Each name is one plain word that works in any genre.
  - **Vanguard:** a front-line fighter, good with weapons and armour.
  - **Marksman:** fights at range, reads trails, and is hard to surprise.
  - **Sage:** a spellcaster whose spellbooks are ancient tomes; fragile, and strongest late.
  - **Cleric:** heals, cures, and understands afflictions; weak in a straight fight. Devout by nature: starts with no god like everyone else, but gains favour faster with whichever they choose, so both the gift and the price grow quicker.
  - **Sneak:** steals, picks locks, goes unseen, and talks prices down.
  - **Breacher:** gets through whatever is in the way, by hand or by blast. Fights barehanded, improving with experience, and excels with explosives; the hands stay free to carry and set charges, and the fighting is up close because that is where the charges go.
  - **Wrangler:** their companions do the fighting, animal or machine, and they command more than one.
- **Role colours.** Each role has two colours, and each colour has a variant for the void's paper and one for a branch's dark ground, alike in feel but tuned so the contrast holds on both. The gods' ring colours have the same two variants. The values in `src/app/palette.ts` are provisional and expected to be tuned.
- **Portraits.** The player's portrait is made inside the game and shown with their description on the details screen, the inventory, and other menus. Every creature has a picture too, shown when it is inspected, and later every item. All of it is modern artwork in one consistent style: inked like a graphic novel, strong black line with flat colour, and a limited palette for each author, so the colours show whose creature this is the way the typeface does on the map. The player chooses from a prepared set: six portraits for each race and role, three female and three male. The map itself stays ASCII.
- **Deities.** There are 5 to begin with, and nobody starts with one: the player aligns with a deity during the run. Each deity specialises in the strengths and weaknesses it gives its worshippers, and both grow with the player's favour. Changing deity is highly dangerous: the one being left inflicts an effect drawn at random from its pool of powers. The new one confers effects of its own and may or may not soften what the old one did.
- **Everything can be destroyed.** This holds everywhere in the dungeon, the void and every branch alike, except for what a rule designates indestructible. Floors, walls, and objects can all be broken, so a generated layout is where a level starts, not what it stays. A destroyed floor is a hole: whatever stood on it falls to the level below, and creatures can follow. A designated few things can't be destroyed: the outer boundary of every level, the stairs, and the walls of set-piece levels that mark them so.
- **Systems.** Hunger, religion, pets, shops, blessed and cursed items, polymorph, and wishes all have an equivalent.
- **Death.** Permadeath: one save per character, deleted when it is loaded. A dead character's level can turn up in a later run with their remains.
- **A record of runs.** Every finished run is recorded: who, how deep, how it ended, and whether cheat mode was used. Records are players' data and never live in the repository. They are kept in the browser to begin with, in a form ready to be sent to a shared record that everyone can see. The shared record is a plain list of how runs ended, taken on trust, and will later hold the remains of dead characters for others to find. It checks that what it is sent is well formed, which matters most for remains, since those put things into other players' games. It does not replay runs to prove them; that could be added if forged entries ever become a nuisance.
- **Cheat mode.** An option to restart the level, offered only at the moment of death. The level returns to how it was when the player arrived. The player is warned first: a save that has used it is permanently marked as a cheat and can't earn certain achievements.

### Display

- **ASCII glyphs are the graphics.** No sprite tiles on the map.
- **MVP renderer: CSS "glyphs in the world".** The level is still a grid, but extruded with CSS 3D transforms: walls are blocks faced with `#`, the floor is tiled with `.`, and a creature is its letter standing on its tile. The glyphs are real DOM text.
- **Planes of text, not a tile per glyph.** Everything coplanar is one block of text with one 3D transform: the floor is one element, the wall tops another, each row's south-facing wall faces a strip, and the side faces a strip to each line between columns, shown only where the player knows of a face. Only things that stand up or move on their own (creatures, the player, later items) are separate elements. The phase 1 spike showed that giving each glyph its own transformed element does not scale; see [The CSS 3D spike](#the-css-3d-spike).
- **MVP twist: living typography.** Because the glyphs are text, CSS carries state. Weight, slant, colour, spacing, and motion say what a thing is doing: a wounded creature thins, an enraged one goes bold italic, something invisible flickers.
- **Later renderer: ASCII shader.** A rebuilt visual engine that renders real 3D geometry and converts it to characters in a shader, where the shader is told which symbol belongs to each creature and surface, so a dragon is still drawn predominantly in `D`. This replaces the view, not the engine.

### Project

- Public repository, working title NovaHack. MIT licence.
- Conventions follow react-pong and react-snow (TypeScript strict, pnpm, ESLint flat config, Vitest) unless a decision here says otherwise.
- NovaHack is an app, not a package: Vite builds it and there is no published `dist/`.

## Open questions

- **Name.** The front-runner is Nova*Hack, with an animated asterisk in the logo. Other directions considered: "descent", "the crawl", and names that echo the "-hack" lineage. Candidates so far include Crawlspace, Nethercrawl, Below the Baseline, Glyph Descent, and Greater Than.
- **Multiplayer model.** The goal is live co-op in one dungeon. A ticking world (the dungeon advances on a clock and each action has a cooldown) is the closest fit so far but doesn't feel right yet. Alternatives on the table: simultaneous turns with a timer, and local sync (players act freely while apart and share turns only when on the same level). Asynchronous play (finding the remains of other players' runs, shared daily seeds) is cheaper and could come first. react-pong's two-player server (Cloudflare Workers and Durable Objects, with the room logic in plain TypeScript) is the reference for hosting.
- **Camera.** The view is tilted 35 degrees back from straight down, which playtesting found acceptable though not what was first pictured (a top-down three-quarter view). The angle is still open. A "look" mode that drops to eye level is a possible addition.
- **Typography inside a plane.** Terrain that carries state (a scorched floor, a cracked wall) has to be styled inside a block of text. The phase 3 view already does this for what is in sight and what is remembered, and holds the full frame rate at 160 by 40 while the player walks and digs, but only with a small part of the level explored (about 200 styled stretches). A fully explored level with per-tile state is still unmeasured.
- **Races.** Which traits each one starts with; the first assignment is a placeholder.
- **The lists of things.** What exists in each category of item. Phase 5's weapons, armour, inks, and pages are a first handful to prove the systems; each category needs a session of its own to decide its full list.
- **Hosting.** Where the game itself is deployed. The shared record of runs will live on Cloudflare, built once the game is winnable.
- **The kingdom's name.** What the first author's kingdom was called.
- **Generative content.** Where AI-generated content enters (see [IDEAS.md](IDEAS.md)) and how it stays compatible with seeded determinism.

## Phases

Phases 1 to 5 are merged. Phase 6 is built and awaiting review. Nothing else has started.

### To the first playable

A short dungeon that can be won, with every core system present in thin form.

1. **Scaffold and spike.** Tooling, CI, and the engine's skeleton: seeded random source, serialisable state, terrain that can change, commands in, events out. A 2D text view draws a hard-coded room inside an empty React shell. Alongside it, a throwaway spike measures CSS 3D at the largest level size and settles that size.
2. **Walking.** One generated level, the player, movement, walls, field of view, stairs. The scheduler with time costs. The default key map and rebinding. As built, stairs lead only down and each new level replaces the last; going back up waits for phase 4, when levels are kept. Digging was free until phase 5 gave it a tool.
3. **3D view.** The CSS glyphs-in-the-world renderer on the same engine state, including the view that follows the player when the map is larger than the screen. The outline and the ring are compared as the player's marker, and the role colours are tested. The comparison was made by playtesting: the answer is both, with the outline in the role's second colour and the ring in the god's. As built, the display controls under the map stand in for what the game doesn't have yet: the role, the god, an invisible player, the ground, lookalikes standing near the player, and three kinds of colour-blindness. The lookalikes are drawn by the view alone and go when phase 4 brings creatures.
4. **A dungeon.** Several levels that grow with depth and stay as they were left. Creatures from a data table with simple behaviour, combat, death, a new run, and the one-save rule. The first scripted player, and a harness that runs it over many seeds and reports the results; every later phase that adds a race, role, god, or system runs its combinations through it. As built: six creatures of the void (typo, orphan, placeholder, widow, blot, erasure), three ways of behaving, and combat with nothing but the player's hands. The harness (`pnpm sim`) is ready but its numbers mean nothing for balance yet, since there are no items, armour, magic, or healing to balance; until phase 5 it is a check that thousands of games play through without a crash or a stuck player. The one save is written when the page is put away, not after every step.
5. **Things.** Items from a data table, inventory, identification, blessed and cursed, and the first interactions between systems. As built: five weapons and four pieces of armour with tiers, four inks, four pages, and the eraser that digging now needs. Not yet: throwing, pens, more than two equipment slots, and anything that reveals a blessing or a curse other than a cursed thing refusing to come off.
6. **Winnable.** Character creation (race, role, and portrait), the first three roles (Vanguard, Breacher, Sneak), attributes, traits, experience and skills, the Atrament, the glyph, and the climb out, in a straight descent of eight levels. Cheat mode, the mark it leaves, and the record of runs. Portraits are a framed placeholder until the artwork is made ([PORTRAITS.md](PORTRAITS.md)). The void's creatures and things lose their printing terms. As built: once the glyph is taken, every creature knows where the player is and each level they climb through has filled up again; the gods turning on them waits for phase 8. Attribute growth by use covers strength, dexterity, and constitution, the three that do anything yet. Not yet: the shared record on Cloudflare, achievements, and any of the other four roles.
7. **Living typography.** State expressed through type, across creatures, items, and terrain.

### To 1.0

8. **Systems.** Hunger, religion, pets, shops, polymorph, and wishes, one at a time.
9. **The whole dungeon.** All 50 or so levels: the branches, the set-piece levels, and remains left by earlier runs.
10. **Breadth.** All 7 roles, every race, and creatures and items at NetHack's scale, each creature with its picture.

### Beyond

11. Multiplayer, generative content, and the shader renderer, in an order to be decided.

## The CSS 3D spike

Phase 1's throwaway measurement, in `spike/` (open `/spike/?w=160&h=40&mode=planes` under `pnpm dev`). It draws a generated level with 80 creatures and times three kinds of frame: idle, a turn (a dozen creatures move and change weight, slant, and colour), and a camera pan. It is kept until phase 3 has a real renderer to measure instead.

Measured on 30 December 2026 in Chrome on a 120 Hz display (8.3 ms a frame is the best possible), in a 1512 by 828 viewport. Times are the average frame.

| Structure | Level | Elements | Turn | Pan |
|---|---|---|---|---|
| A tile per glyph | 80 by 20 | 656 | 12.3 ms | 10.0 ms |
| A tile per glyph | 160 by 40 | 3,887 | 111.9 ms | 109.3 ms |
| A tile per glyph | 200 by 50 | 6,395 | 263.5 ms | 231.9 ms |
| Planes of text | 80 by 20 | 90 | 8.4 ms | 8.3 ms |
| Planes of text | 160 by 40 | 107 | 8.3 ms | 8.3 ms |
| Planes of text | 200 by 50 | 117 | 8.3 ms | 8.3 ms |

What it settled:

- **A tile per glyph fails.** It is smooth only at the smallest level and falls to about 9 frames a second at 160 by 40. The cost grows with the number of transformed elements, each of which the browser composites separately.
- **Planes of text hold the full frame rate at every size**, because a level is then about a hundred elements however large it is.
- **Speed no longer limits the level size; legibility does.** With the level fitted to the viewport's width, a glyph is 13.5 px at 160 by 40 and 10.8 px at 200 by 50. Scaled to other widths, 160 by 40 gives about 17 px on a 1920-wide screen and 13 px on a 1440-wide one, and 200 by 50 gives about 14 px and 10 px. 160 by 40 stays readable on a laptop; 200 by 50 does not.

Not yet checked: a real 1920 by 1080 screen (the glyph sizes above are scaled from the 1512-wide measurement), other browsers, and slower machines.
