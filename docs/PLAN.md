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
- **Carrying.** 52 lettered slots, `a` to `z` then `A` to `Z`. The pack is listed by kind of thing (weapons, armour, food, inks, pages, tools, charges), so the letters need not run in order down it. Weight is wanted eventually and ignored for now. Inks, pages, charges, and whole food that are alike in every way share a letter and are shown with a count, as NetHack stacks them. Alike includes the gods' favour, which the player can't see, so two that look the same and won't stack differ in it; NetHack gives the same hint. Weapons and armour never stack. The panel beside the map lists only what is in hand and worn.
- **Using items.** The common actions each have their own key, as in NetHack: pick up, drop, drink, read, wield, wear, take off. What is in hand and worn is always in view beside the map, and choosing a thing there offers the same actions; the rest of the pack is counted there and listed in its menu.
- **Hunger.** The figures are NetHack's throughout, from memory, and placeholders until the balance pass.
  - *Being told.* Getting hungrier is said over the map as well as in the log, where a fight would bury it, and the character's panel sets it in amber and then red. Going weak or faint, and passing out, stay on the map until a key is pressed, and that key does nothing else, as NetHack's `--More--` does. Going off food, and choking, are said over the map too.
  - *The clock.* The player starts with 900 of nutrition and loses one a turn, by game time, so someone quickened is no hungrier for it. Below 150 they are hungry, which is only a warning; below 50 weak, and one point of strength down; below nothing they are fainting, and pass out now and then for ten turns and more, likelier and longer the emptier they are. They starve at 200 below nothing and 20 more for each point of constitution. Over 1,000 they are satiated. The character's panel says which.
  - *Food* is found lying about, and every role starts with a ration: a ration (800, five turns), a hard biscuit (600, three), an apple (50, one). Plain names, as the void's things have; the list is a first handful.
  - *Eating* is `e`, and takes a thing carried or one lying underfoot, which is eaten where it lies. A meal feeds a little with each turn. At 1,500 the player is full and stops; eating on past 2,000 chokes them, and one in twenty lives, by bringing it all up.
  - *Remains.* A hollow rat, a husk, a hollow wolf, and a hollow giant leave remains about one death in two (one in three for a rat); a voidbug, a spectre, a hollow knight, and the Atrament leave none, having no body to leave. Remains feed as NetHack's nearest corpse does and take three turns and one more for every 64 of their mass, so a rat is three turns and a giant thirty-eight. They are gone after 250 turns, wherever they are.
  - *Going off.* At the first mouthful the age of the remains in turns is divided by a number from ten to twenty-nine: over three and they have gone off, costing 1 to 8 health; over five and they are tainted, costing 6 to 15, and are spat out. So nothing under 40 turns old is ever wrong, and everything over 174 always is. NetHack's tainted meat is fatal unless cured; ours only wounds until there is prayer to cure it. The player is not told how old remains are, until they are 175 turns old and bad beyond doubt: from then they are called faded, as in "faded hollow wolf remains", and 75 turns later they are gone.
  - *What remains do*, eaten to the end: a hollow wolf's quicken for twenty turns, and a hollow giant's add a point of strength, as NetHack's giants do. The rest only feed.
- **Taking more than a turn.** Eating and breaking a wall take several turns, and the rest of the level has its turns between. Either is broken off if a creature comes into view that was not in view when it began, or if anything strikes at the player, whether it was in view or not. What was done stays done: a meal is left partly eaten and a wall part broken, and going back to the same one takes only the turns that were left. NetHack interrupts the same way. Anything later that takes more than a turn is to work like this.
- **Health bars.** In the 3D view a creature that has been hurt carries a very small bar over its head, filled as far as it has health left and coloured green, amber, or red by how much that is: no numbers, and no bar at all on one that is unhurt. The player has none; their health is in the status line. A boss (the Atrament, and any later one marked `boss` in the bestiary) has its name and a long bar laid over the top of the view, not in the world: it comes up when the player first sees the boss, stays as they last saw it while the boss is out of sight, and goes when the boss dies or the level is left. The plain text view shows neither. Both are drawn lo-fi: plain sharp-cornered rectangles of flat colour, with no border or rounding. They are still a first pass, to be redesigned to sit with the rest of the game's look.
- **A page of mapping** shows the level within ten tiles of its reader. A blessed one shows the whole level, and a cursed one takes away all that was remembered of it, leaving what is in sight. NetHack's magic mapping shows the whole level whatever its blessing, and a cursed (or confused) reading fails or forgets.
- **The screen.** The map; under it the log, then the display controls and, with them, the seed, which is for replaying a run and not for playing it; beside it the character's panel, which holds their health, the states they are in, what they fight by, and the depth, kills, and turn, then what is in use, then what is being inspected. A state pulses for a moment when it comes on. Time is shown in turns: the engine counts 100 to a turn.
- **Menus.** A question with a list of answers is put as a menu laid over the map, which keeps the keyboard; the pointer can choose whatever a key can. A menu lists things under a heading for each kind, as the pack does. Escape leaves it, and a key that means nothing to it is let go by.
  - *Which thing* a verb is for: the menu opens at once with the things the verb suits, each chosen by its letter. `*` shows everything carried, and the game refuses what doesn't suit. Wielding offers bare hands first, on `-`, to someone with a weapon in hand, as NetHack's `w` then `-` does. NetHack asks in one line and lists only on `?` or `*`.
  - *What lies underfoot* is offered too, under "On the floor" and chosen by a number, to the verbs that can take it: drink, read, wield, and wear. The thing is picked up and used in the one turn, so it needs a free letter. NetHack offers the floor only to a few commands, eating among them. Only the player's own tile counts: nothing is used at a distance.
  - *A pile.* `,` takes one thing, or several alike, at once. With different things underfoot it opens the pile: a letter ticks a thing or unticks it, `,` ticks everything, `-` nothing, and Enter takes what is ticked, all in one turn and for as long as there are letters free. This is NetHack's way.
  - *The pack.* `i` opens everything carried, with what lies underfoot below it. Choosing a thing shows what is known of it and what can be done with it, each by its verb's own key; Escape goes back to the pack. Page Up and Page Down move a menu too long to see whole.
- **Looking closely.** Anything the player carries can be inspected, from the pack's menu or the panel, and so can any tile of the level, by moving a cursor over it as NetHack does. A tile in sight is described as it is, one out of sight as it is remembered, and one never seen not at all. Neither takes a turn. Stepping onto a tile where things lie says what they are.
- **Noise.** What the player does makes a sound, and every creature the sound reaches goes to where it came from. A step carries 6 tiles, handling a thing 3, a blow 10, breaking a wall 14, and a charge bursting 30, counted along open ground: sound goes round walls, not through them. Hearing is not noticing. A creature that has come to look can still be ambushed until it sees the player, which depends on distance as before. A creature that loses sight of the player goes to where it last saw them. This is the base of stealth, which has two halves: how far the player is heard, and how near they must be to be seen. The stealth skill shortens both (a tile off a step's reach for each rank, two off the distance at which they are noticed). Later, what is worn, what is carried, light, and the ground underfoot can each add to or take from either half. A charge thrown away from the player draws creatures to where it burst. A creature dying carries 8, and is one of the two sounds that wake a sleeper.
- **Company.** Some kinds of creature turn up several together. Voidbugs come in swarms of three to five.
- **How creatures come to a level.** This follows NetHack, whose numbers have had decades of play.
  - *When the level is made* it is given a creature five times on the first level, rising by three every two levels to sixteen. NetHack starts far emptier (about one room in three holds a sleeper); this is kept higher because the levels grow to four times the size.
  - *Over time* a new one arrives, awake and out of the player's sight, one turn in 70; one in 50 on the last two levels; one in 25 once the glyph is taken. Those are NetHack's odds.
  - *Which kinds* depends on toughness. Each kind has a number, and what turns up lies between a sixth of the level's depth and halfway between the depth and the player's level. This replaces a first depth for each kind, and it means a level's creatures no longer follow from the seed and depth alone: its layout still does.
  - *Not taken from NetHack:* a kind dying out after 120 have been made, and smaller groups for a new character.
- **Sleep.** Half of the creatures a level is made with are asleep, a pack all together. A sleeper sees and hears nothing. A blast within earshot wakes it, and so does something dying within 8 steps of it, and so does being struck, which lands as a blow unseen. Those that arrive later are awake. A sleeper is drawn grey.
- **Mending.** A creature mends a point of health every twenty turns, as NetHack's do.
- **What a creature leaves.** As in NetHack, one kill in six leaves a thing such as the level itself might have held, and a creature too small to have carried much (a voidbug, a hollow rat) leaves only an ink or a page, where NetHack limits small monsters to light objects. Whatever a creature had picked up it leaves too. There is no gold yet: it comes in with shops, which are what it is for; NetHack's random drop never includes gold either (its monsters carry gold from the start and drop that).
- **Creatures take things.** Some kinds pick up what they come across, as NetHack's collectors do: a hollow giant and a hollow knight take weapons and armour, a spectre inks and pages. One that has nothing to fight and nothing to go and look at walks to a thing it likes within five steps and takes it, up to three things. It fights with the best weapon and armour it carries, and leaves it all where it dies. None takes the glyph. Some start out with gear that suits their kind, as NetHack's weapon-users do (there, about 36% of them): a hollow knight has a sword, mace, or greatsword one time in two and mail or plate one in four; a hollow giant a club or mace one in three; a husk a dagger or club one in four and a padded jacket one in eight. Not yet: creatures that drink or read what they hold.
- **A curse makes itself known.** A cursed thing taken in hand or put on fuses to the player and the game says so at once, where before it was found out only on trying to take it off. A page of unbinding lifts it.
- **How a creature dies.** One that dies in sight shrinks where it stood and is gone in a burst of short strokes, in about half a second; the spin is kept for the player's death. Wanted, not built: the burst is red for a living, warm-blooded creature, and stays as it is for one that has no blood (the hollow, the undead, the mechanical). Every creature so far is of the second sort.
- **Things float, in colour.** A thing is not drawn on the floor. It hangs over its tile at the size of a creature, bobbing gently about the height a creature stands at, and is hidden entirely while anyone stands on that tile. It does not turn: a turning glyph vanished edge-on. Each is drawn in a colour, as NetHack draws its objects: an ink in the colour its vial is described as (so a vial of violet ink is violet, known or not), and everything else in the colour of what it is made of: iron, wood, leather, cloth, paper, powder, gold. The shades are custom properties in `css3d.css`, one set for each ground.
- **Digging** takes a tool and several turns. A player polymorphed into a creature that digs by nature needs neither.
- **How death looks.** The player's letter spins where it stands, shrinks as it spins, and is gone in a burst of short strokes, while the ring of light fades. Meanwhile a change spreads across the level outward from where they fell: the ink drains from what was in sight, and what was never found is written in, faint, until the whole level is laid bare. As soon as the letter and its burst are gone, a dagger, †, drops from above and strikes the dot at the middle of that tile's floor. The same mark will stand for the remains of earlier runs.
- **Levels left behind.** Nothing happens on a level while the player is away, but on their return its creatures are given something for the time: they have mended, and those up and about have wandered up to forty steps from where they were and lost the player's trail. Sleepers are where they were.
- **Balance.** Difficulty may vary between combinations of race, role, and god, but none may be overpowered and none impossible: there should be many ways to play that all feel fun and workable. This is checked, not assumed, by playtesting and by simulation. Because the engine is headless and seeded, scripted players can run thousands of games across every combination and report how far each gets and what kills it.
- **A god's home ground.** A worshipper finds their god's branch easier and the rivals' harder, but nothing is coded to make it so. It follows from the content: the strengths a god confers happen to exploit the weaknesses of the creatures there. Hand-designed set-piece levels sit at fixed points among the generated ones.
- **Levels grow with distance from the entrance.** The first level is 80 by 20 and levels widen the further in they are, so each branch starts small. This is a working choice, open to change. The largest is 160 by 40, the biggest that shows whole on common desktop screens with glyphs still comfortable to read. The player can zoom in and out, far enough out to take in the whole level. The view is always centred on the player, at every zoom, and the perspective stays rooted in what is on screen. Zooming scales the world that is already built and never lays it out again, so it glides from one size to the next.
- **How a level is laid out.** After NetHack's way of doing it. Rooms are scattered and each is joined to the next one along, which makes everything reachable. More corridors are then dug between rooms taken at random, so there is often more than one way between two places, and about a third of those stop short as dead ends. A corridor runs between a tile of one room and a tile of the other, each taken at random, and turns once. The stairs up and the stairs down are in two different rooms, each taken at random, so where one flight is says nothing about where the other will be.
- **Doors.** A door stands where a corridor meets a room. NetHack's proportions: two doorways in three are empty, and of the doors one in five stands open and one in six of the rest is locked.
  - In the 3D view a door is two leaves of wood that meet in the middle of its doorway and slide apart into the walls, as a lift's do. Each leaf is a block as tall as the wall, so it shows from any side. Open, the leaves are drawn wholly into the walls and only a sill shows, across the floor through the middle of the tile, as thick as the door. The sill is drawn as part of the floor, so whoever stands in the doorway stands over it. A door's tile has no dot: a dot means an empty tile. An empty or broken doorway shows as plain corridor. The text view keeps `+` and `'`.
  - Walking into a shut door opens it, and `c` shuts an open one. A shut door blocks sight and takes five steps off how far a sound carries.
  - Nothing passes a doorway at a slant: not a step and not a blow.
  - A locked door looks like any other until it is tried. It is kicked in with `k` (`f` under the vi keys, where `k` is north), as loudly as a fight, with a 30% chance a kick and 3% more or less for each point of strength over or under ten. A pickaxe or a charge breaks any door out of its frame. There are no keys yet.
  - Husks, spectres, hollow giants, hollow knights, and the Atrament open doors. Hollow rats, hollow wolves, and voidbugs are stopped by one. Giants and the Atrament break down a locked one.
- **What is hidden.** From the third level down, one doorway in eight is a hidden door and one corridor tile in a hundred a hidden passage, both of which are wall to everything until found. As in NetHack, the only way on may be a hidden one, to be searched for at the dead ends and along the walls.
- **Searching**, on `s`, looks over the eight tiles around the player. Each hidden door or passage there is found one time in seven and each trap one time in eight (NetHack's figures), for a wisdom of ten; each point of wisdom over or under is a tenth more or less, between half and double. Luck will count too, once there is luck.
- **Traps.** A room gets a trap one time in eight, and then another on the same odds, until a roll fails: about one room in eight has one. A trap is hidden until it is sprung in sight or searched out, and then shows as `^`. Creatures spring them as the player does.

  | Trap | What it does |
  |---|---|
  | Dart trap | 1 to 3 damage |
  | Falling rock trap | 2 to 12 damage, once |
  | Pit | 1 to 6 damage, and 2 to 7 turns to climb out |
  | Creaking board | a noise that carries 20 steps and wakes sleepers |
  | Snare | holds for 4 to 7 turns; from the second level |
  | Trap door | drops whoever springs it to a random spot on the level below; a creature that falls is there when the player next is, with what it carried |
  | Displacement trap | puts whoever springs it somewhere else on the level; from the second level |

  Someone held can fight but not move. The player steps over a trap they know of one time in five (NetHack's figure). A dart trap, a creaking board, or a snare that has been found can be taken apart with `x`: 40% a try, 4% more or less for each point of dexterity over or under ten, and a failed try sets it off one time in three. These two chances are placeholders.
- **Closets.** About one room in three has one: a single tile beyond its top or bottom wall. Six in seven have a door, and from the third level down four of those five doors are hidden (NetHack's figures). A closet holds a thing, and one time in three a second; one closet in four holds a trap door instead.
- **Wanted in the interface, not built.** NetHack's way of each is from memory here, and is to be checked when the thing is built.
  - *A settings menu* for how the game behaves, with picking things up on walking over them (NetHack's `autopickup`, with `pickup_types` to say which classes) among its options. NetHack's full list of options is to be gone through for what applies.
  - *Help inside the game*, on `?`: every command and what it does, to be browsed. NetHack has `?` for a help menu, `/` to ask what a symbol is, and `&` to ask what a key does.
  - *Explanations of the interface itself*, by tooltip or some other means: what accuracy is and how it is used, and the same for every other number and label.
  - *Character creation, redone* to fit the rest of the game: text first, driven from the keyboard, and one question at a time in a flow of several steps.
  - *An ending worth the climb.* Getting out with the glyph now ends in a line or two in the log. It should be a celebration, with some fanfare.
  - *A pile, by kind.* NetHack's pile menu can tick everything of one class at once. Ours ticks one thing or all.
  - *A log that keeps up.* The log shows five lines, so taking more than five things at once loses the first of them.
- **Throwing.** `t` throws anything carried, in one of the eight directions. It flies in a line until it strikes a creature, comes up against a wall or a shut door, or has gone as far as it can.
  - *How far* is NetHack's sum: half the thrower's strength, less one tile for every 40 of the thing's mass, and never less than one. Each kind of thing has a mass in NetHack's units: a dagger 10, an ink 20, a pickaxe 100, a plated coat 450. So at a strength of 10 a dagger goes five tiles and a plated coat one.
  - *A blasting charge* bursts where it stops: the walls around it break, and everything within a tile of it is hurt, whoever threw it included, as in NetHack. The 3D view shows a cloud of smoke over everything the burst reaches, drawn in characters as the genre draws one: each tile goes through `*`, `#`, `%`, `~`, `:`, and `.`, from gold through orange and red to thinning grey, the outer tiles a frame behind the middle. The same cloud is for anything else that bursts.
  - *A weapon* that strikes a creature rolls to hit as a blow does and does its own damage. Anything else does 1 to 2 (a placeholder).
  - *An ink's* vial breaks and the ink is lost. Wanted, not built: its vapours doing something to whoever is near, as NetHack's potions do.
  - Everything else lies where its flight ended. A cursed thing in hand will not be thrown.
  - Wanted, not built: things made to be thrown or shot, stacks of them, skill in throwing, and a bow.
- **Pocket portals.** Wanted, not built: this game's answer to NetHack's bag of holding and its nemesis, the bag of tricks. An *interdimensional portal* holds things, as the bag of holding does, and is found only somewhere in the sci-fi realm. A *portal to the nether* is the bag of tricks. Unidentified, either is just a "pocket portal".
- **Luck.** Wanted, not built: a luck score as NetHack has, which tilts searching and other rolls. When it is built it takes wisdom's place in searching and in anything to do with traps: wisdom stops counting there, as in NetHack, where search odds go by luck and wisdom is for magic (how much energy a character has and regains, and the casting of the divine roles).
- **Wanted in levels, not built.** Each of these is NetHack's, to be given an equivalent.
  - *A treasure room* now and then, cut off from the rest of the level, to be dug or blasted into.
  - *Gems.*
  - *Fountains*, and *thrones* or something like them.
  - *Sounds in the distance* now and then, as NetHack's levels murmur about what they hold.
  - *A set-piece level for an oracle*, or something like one.
  - *Gold*, which comes in with shops.
- **The guardian's level.** Wanted, not built: the Atrament's level is not a generated one. It is a crumbled, faded castle: a long hallway lined with statues leads to a chamber unlike any other room, where the Atrament always is, with two hollow knights as its guard. Nothing else arrives in that chamber.
- **The guardian.** The glyph is held by the Atrament, a vast shapeshifter of ink that was drawn to its power and has nothing to do with the authors. It changes form as it is hurt, taking the letters and habits of other creatures. Its letter changes with it: `&` becomes the letter of the creature it has become, still set in heavy ink. In the 3D view a change of shape has one animation, meant for every polymorph to come: the letter sinks flat into the floor and the new one rises from the same spot, in half a second.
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
- **Creatures with nothing to do.** A waking creature that has heard and seen nothing drifts at random. Whether such creatures should patrol or keep to a room is undecided.
- **Typography inside a plane.** Terrain that carries state (a scorched floor, a cracked wall) has to be styled inside a block of text. The phase 3 view already does this for what is in sight and what is remembered, and holds the full frame rate at 160 by 40 while the player walks and digs, but only with a small part of the level explored (about 200 styled stretches). A fully explored level with per-tile state is still unmeasured.
- **Races.** Which traits each one starts with; the first assignment is a placeholder.
- **The lists of things.** What exists in each category of item. Phase 5's weapons, armour, inks, and pages are a first handful to prove the systems; each category needs a session of its own to decide its full list.
- **Hosting.** Where the game itself is deployed. The shared record of runs will live on Cloudflare, built once the game is winnable.
- **The kingdom's name.** What the first author's kingdom was called.
- **Generative content.** Where AI-generated content enters (see [IDEAS.md](IDEAS.md)) and how it stays compatible with seeded determinism.

## Phases

Phases 1 to 7 are merged, and so are doors, traps, searching, and throwing. Menus over the map, picking from a pile, using what lies underfoot, and hunger, the first of phase 8's systems, are built and awaiting review.

### To the first playable

A short dungeon that can be won, with every core system present in thin form.

1. **Scaffold and spike.** Tooling, CI, and the engine's skeleton: seeded random source, serialisable state, terrain that can change, commands in, events out. A 2D text view draws a hard-coded room inside an empty React shell. Alongside it, a throwaway spike measures CSS 3D at the largest level size and settles that size.
2. **Walking.** One generated level, the player, movement, walls, field of view, stairs. The scheduler with time costs. The default key map and rebinding. As built, stairs lead only down and each new level replaces the last; going back up waits for phase 4, when levels are kept. Digging was free until phase 5 gave it a tool.
3. **3D view.** The CSS glyphs-in-the-world renderer on the same engine state, including the view that follows the player when the map is larger than the screen. The outline and the ring are compared as the player's marker, and the role colours are tested. The comparison was made by playtesting: the answer is both, with the outline in the role's second colour and the ring in the god's. As built, the display controls under the map stand in for what the game doesn't have yet: the role, the god, an invisible player, the ground, lookalikes standing near the player, and three kinds of colour-blindness. The lookalikes are drawn by the view alone and go when phase 4 brings creatures.
4. **A dungeon.** Several levels that grow with depth and stay as they were left. Creatures from a data table with simple behaviour, combat, death, a new run, and the one-save rule. The first scripted player, and a harness that runs it over many seeds and reports the results; every later phase that adds a race, role, god, or system runs its combinations through it. As built: six creatures of the void (typo, orphan, placeholder, widow, blot, erasure), three ways of behaving, and combat with nothing but the player's hands. The harness (`pnpm sim`) is ready but its numbers mean nothing for balance yet, since there are no items, armour, magic, or healing to balance; until phase 5 it is a check that thousands of games play through without a crash or a stuck player. The one save is written when the page is put away, not after every step.
5. **Things.** Items from a data table, inventory, identification, blessed and cursed, and the first interactions between systems. As built: five weapons and four pieces of armour with tiers, four inks, four pages, and the eraser that digging now needs. Not yet: throwing, pens, more than two equipment slots, and anything that reveals a blessing or a curse other than a cursed thing fusing to whoever uses it.
6. **Winnable.** Character creation (race, role, and portrait), the first three roles (Vanguard, Breacher, Sneak), attributes, traits, experience and skills, the Atrament, the glyph, and the climb out, in a straight descent of eight levels. Cheat mode, the mark it leaves, and the record of runs. Portraits are a framed placeholder until the artwork is made ([PORTRAITS.md](PORTRAITS.md)). The void's creatures and things lose their printing terms. As built: once the glyph is taken, every creature knows where the player is and each level they climb through has filled up again; the gods turning on them waits for phase 8. Attribute growth by use covers strength, dexterity, and constitution, the three that do anything yet. Not yet: the shared record on Cloudflare, achievements, and any of the other four roles.
7. **Living typography.** State expressed through type, across creatures, items, and terrain. As built, the rules are in one place (`src/render/typography.ts`) and say this:
   - **Weight is worth.** A thing is heavier the better its quality, on the map and in the pack.
   - **An outline is emptiness.** The hollow are drawn with nothing inside.
   - **Grey is asleep.** A sleeping creature is drained of colour, by a filter that will do the same to a letter of any colour once creatures have colours.
   - **The rest.** The spectral come and go; a thing of ink is as heavy as type gets and spreads past its edges; the glyph glows; and a blow that lands shakes whoever it landed on.

   Tried and taken out after playing it: a creature thinning as it was hurt, and a slant for a creature that had noticed the player, for an unnamed ink or page, and for a quickened player. Neither read as information. Nothing is set in italic.

   Alongside it, because playing it showed that creatures rarely found a player who kept still: noise and hearing, sleep, creatures that arrive over time and are chosen by toughness, mending, time credited to levels left behind, and voidbugs in swarms.

   The map is set in JetBrains Mono, a variable font, so that weight changes smoothly. A short legend under the map spells the rules out for whoever wants them. Walls are all set alike: an unbreakable wall was first set heavier, and in play the mix of weights read as a rendering fault. Not yet: type that shows terrain's own state, such as a cracked wall, since the game has no such states.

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
