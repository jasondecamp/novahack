# NovaHack

*Working title.*

An original roguelike for the browser, in the tradition of the classic terminal dungeon crawlers: procedurally generated levels, turn-based keyboard play, permadeath, unidentified items, and systems that interact in ways nobody planned. The map is ASCII, but the glyphs live in a 3D world and their typography carries meaning.

So far you can walk generated levels in the 3D view or as plain text, see only what is in view, and take the stairs down. The design, the settled decisions, and the open questions are in [`docs/PLAN.md`](docs/PLAN.md); ideas that aren't committed to are in [`docs/IDEAS.md`](docs/IDEAS.md).

## Running it

```bash
pnpm install   # Node 24, pnpm 12
pnpm dev       # http://localhost:5319
```

Click the map, then move with the arrow keys or the number pad. Hold Shift with a direction to dig, press the period to wait, and press `>` on the stairs to go down. Every key can be rebound under "Key bindings", which also offers the vi keys. Add `?seed=<number>` to the address to replay a game.

`pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` check and build it.

## Licence

[MIT](LICENSE)
