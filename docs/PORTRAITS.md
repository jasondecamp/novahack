# Portraits

A plan for making the game's artwork, written to be picked up in a session of its own. Nothing here has been started.

## What is needed

- **Player portraits.** Six for each combination of race and role: three female, three male. With the first three roles (Vanguard, Breacher, Sneak) and five races that is 90; with all seven roles it is 210.
- **Creature pictures.** One for each kind of creature, shown when it is inspected.
- **Item pictures**, later.

Everything is one consistent style (see [PLAN.md](PLAN.md), "Portraits"): inked like a graphic novel, strong black line with flat colour, and a limited palette for each author. The void's things use the void's palette: paper and ink, off-white, greys, and black.

## The races

| Race | Letter | What to show |
|---|---|---|
| Human | `@` | Unremarkable, adaptable, hard to kill |
| Draconian | `D` | Dragon-blooded and scaled, proud and hot-tempered |
| Xeno | `X` | A stranger and a guest from somewhere nobody here has a word for |
| Revenant | `R` | Someone who died and came back |
| Automaton | `A` | A clockwork person |

## The steps

1. **Write a one-page style guide.** The line, the colour, the palette, and one framing used for every portrait: head and shoulders, three-quarter view, the same proportions and the same plain ground.
2. **Make three anchor images and have Jason approve them** before anything else. Every later image uses them as its style reference.
3. **Fix each race's look** with one reference sheet per race, so that a Draconian is the same creature in every role.
4. **Generate in batches by race,** from one prompt template in which only race, role, sex, and variant change. Keep the template in this file once it works.
5. **Review each batch as a grid** and regenerate the misses. Expect to discard more than is kept.
6. **Export at one size and format** and commit them.

## Files

- Player portraits: `public/portraits/<race>-<role>-<f|m><1-3>.webp`, for example `draconian-vanguard-f2.webp`. The game builds the path from the character, with no lookup table.
- Creatures: `public/creatures/<kind>.webp`, named as the creature table names them.
- One size for all portraits, chosen with the style guide. Around 768 by 960 pixels keeps 90 of them near 5 MB.

## Cautions

- Keep the names of living artists out of the prompts.
- Check that the image tool's terms allow the results to be used in a public, MIT-licensed project.
- Creatures that nod at other games are this game's own: a picture must not copy the look of the thing it nods at.

## Who does the work

Claude Code does not draw. It can run the whole pipeline around a model that does: write and vary the prompts, call an image model through whatever tool or API is connected, look at the results, lay out the review grids, and name, resize, and commit the files. What decides the quality is the image model, and above all whether it accepts reference images, since holding one style and one face across 90 pictures depends on that.

So the session needs an image model with reference-image support connected to it. The anchor images in step 2 are the part most worth doing by hand in a tool with a visual interface, where trying a variation takes seconds; the batches after that are the part worth automating.

## Open questions

- Which image model, and how it is connected.
- The size and proportions of a portrait.
- Whether the six variants per combination differ only in face and hair, or in dress as well.
