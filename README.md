# NovaHack

*Working title.*

An original roguelike for the browser, in the tradition of the classic terminal dungeon crawlers: procedurally generated levels, turn-based keyboard play, permadeath, unidentified items, and systems that interact in ways nobody planned. The map is ASCII, but the glyphs live in a 3D world and their typography carries meaning.

It can be won. Make a character (one of five races and, so far, three roles), go down eight levels, take the glyph from what guards it, and climb back out. The design, the settled decisions, and the open questions are in [`docs/PLAN.md`](docs/PLAN.md); ideas that aren't committed to are in [`docs/IDEAS.md`](docs/IDEAS.md).

## Running it

```bash
pnpm install   # Node 24, pnpm 12
pnpm dev       # http://localhost:5319
```

Click the map, then move with the arrow keys or the number pad. Hold Shift with a direction to dig, press the period to wait, and press `>` or `<` on the stairs to go down or up. Walk into a creature to attack it. Pick things up with the comma, which asks what to take when there is more than one kind of thing underfoot; `w` wields, `W` wears, `T` takes off, `e` eats, `q` drinks, `r` reads, `a` uses a tool, `t` throws, `o` offers remains on an altar and `d` drops, each asking which thing in a menu over the map. `i` looks through the pack, and `p` prays. `;` looks around the level with a cursor. Your run is kept when you close the page and carried on when you come back. Every key can be rebound under "Key bindings", which also offers the vi keys. Add `?seed=<number>` to the address to replay a game.

`pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` check and build it. `pnpm sim` plays many games with a scripted player and reports how they went.

## Licence

[MIT](LICENSE)
