import {
  apparent, canStride, getPlayer, holdsGlyph, hungerStage, isSeen, isVisible, itemKinds, itemLetters, skillIds, terrainAt,
} from '../engine';
import type { CarriedItem, Command, GameState, ItemId, Step } from '../engine';

const steps: readonly Step[] = [-1, 0, 1];

/** How many times it searches beside a stretch of wall before trying elsewhere, and before giving that stretch up. */
const searchLimits = { first: 10, last: 40 } as const;

const stepToward = (from: number, to: number): Step => (to > from ? 1 : to < from ? -1 : 0);

// The first step of the shortest walk from the player to the nearest tile
// that `wanted` accepts, over ground the player has seen. Other actors are
// walked around when they are in sight.
const firstStepTo = (state: GameState, wanted: (x: number, y: number) => boolean) => {
  const { level } = state;
  const player = getPlayer(state);
  const start = player.y * level.width + player.x;
  const cameFrom = new Map<number, number>([[start, start]]);
  const queue = [start];
  const occupied = new Set(
    state.actors
      .filter((actor) => actor !== player && isVisible(level, actor.x, actor.y))
      .map((actor) => actor.y * level.width + actor.x),
  );

  for (let head = 0; head < queue.length; head += 1) {
    const at = queue[head] ?? start;
    const x = at % level.width;
    const y = Math.floor(at / level.width);
    if (at !== start && wanted(x, y)) {
      let step = at;
      for (let previous = cameFrom.get(step); previous != null && previous !== start; previous = cameFrom.get(step)) {
        step = previous;
      }
      return { dx: stepToward(player.x, step % level.width), dy: stepToward(player.y, Math.floor(step / level.width)) };
    }
    for (const dy of steps) {
      for (const dx of steps) {
        const next = (y + dy) * level.width + x + dx;
        if (cameFrom.has(next) || occupied.has(next)) continue;
        // A shut door is walked into like anything else, and opens; doorways are not taken at a slant.
        if (!isSeen(level, x + dx, y + dy) || apparent(terrainAt(level, x + dx, y + dy)) === 'wall') continue;
        if (!canStride(level, x, y, x + dx, y + dy)) continue;
        cameFrom.set(next, at);
        queue.push(next);
      }
    }
  }
  return undefined;
};

/** The turn before which the bot does not pray, and how many turns it leaves between prayers. */
const prayEvery = { first: 300, again: 1000 } as const;

/** How long after a death the bot still counts the remains as fresh, in game time. */
const freshTime = 3000;

/**
 * A scripted player. It knows only what a player would (what is in sight,
 * what has been seen, and what it carries by the names a player would know)
 * and plays plainly. It fights whatever it can see, picks up what it finds,
 * uses the better weapon and armour, drinks and reads to find out what
 * things are, takes the stairs down when it knows where they are, and
 * explores when it doesn't. Once it has the glyph it makes for the stairs up
 * instead. When there is nowhere left to go it searches for what is hidden.
 * It never retreats, rests, or digs, so it marks a floor for how a run goes,
 * not a ceiling.
 *
 * It remembers two things between turns. One is which of its hands and back
 * turned out to be holding something cursed, so that it stops trying to
 * change it. The other is where it last saw a creature it was going after:
 * the way to a creature often passes through a tile it can't be seen from,
 * and a player who forgot it there would turn back and pace for ever. It
 * also remembers which doors it found locked, and kicks those in.
 */
export const createBot = () => {
  const stuck = new Set<'weapon' | 'armour'>();
  let tried: { slot: 'weapon' | 'armour'; item: number } | undefined;
  let lastSeen: { x: number; y: number; depth: number } | undefined;
  // The turn it last prayed on.
  let lastPrayed = -Infinity;
  // The advances it has asked for, so that one that was refused isn't asked for again at that rank.
  const triedSkills = new Set<string>();

  // How many times it has searched beside each stretch of wall.
  const searched = new Map<string, number>();
  // The doors it has walked into and found locked, and the step it last tried.
  const locked = new Set<string>();
  let lastStep: { key: string; time: number } | undefined;

  const choose = (state: GameState): Command => {
    const { level, lore } = state;
    const player = getPlayer(state);

    // If the last swap didn't take, whatever is in that slot is cursed.
    if (tried != null && state.equipped[tried.slot] !== tried.item) stuck.add(tried.slot);
    tried = undefined;

    // It grows however it can, as soon as it can: growing takes no turn.
    const snapshotSkills = state.growth;
    if (snapshotSkills.attributePoints > 0 && snapshotSkills.attributes.strength < 18) {
      return { type: 'raise', attribute: 'strength' };
    }
    const ready = snapshotSkills.skillPoints > 0
      ? skillIds.find((id) => !triedSkills.has(`${id}:${snapshotSkills.skills[id]}`))
      : undefined;
    if (ready != null) {
      triedSkills.add(`${ready}:${snapshotSkills.skills[ready]}`);
      return { type: 'advance', skill: ready };
    }

    const adjacent = state.actors.find((actor) =>
      actor !== player && Math.max(Math.abs(actor.x - player.x), Math.abs(actor.y - player.y)) === 1 &&
      canStride(level, player.x, player.y, actor.x, actor.y));
    const known = (id: ItemId) => lore.known[id] === true;
    const hurt = player.hp <= player.maxHp / 2;

    // Mending when hurt, if it knows which ink that is. Otherwise, when hurt
    // and with nothing better to hope for, an ink it doesn't know.
    const mending = state.inventory.find((item) => item.kind === 'inkOfMending' && known(item.kind));
    const unknownInk = state.inventory.find((item) => itemKinds[item.kind].class === 'ink' && !known(item.kind));
    if (hurt && mending != null) return { type: 'drink', item: mending.id };
    if (hurt && unknownInk != null) return { type: 'drink', item: unknownInk.id };

    if (adjacent != null) {
      return { type: 'move', dx: stepToward(player.x, adjacent.x), dy: stepToward(player.y, adjacent.y) };
    }

    // Anything in sight is fought, wherever it is: a creature left alone in a
    // corridor is a wall the player can't get past.
    const foes = state.actors.filter((actor) => actor !== player && isVisible(level, actor.x, actor.y));
    const toFoe = firstStepTo(state, (x, y) =>
      foes.some((foe) => Math.max(Math.abs(foe.x - x), Math.abs(foe.y - y)) === 1));
    if (foes.length > 0 && toFoe != null) {
      const nearest = foes.reduce((best, foe) => {
        const distance = (actor: { x: number; y: number }) => Math.max(Math.abs(actor.x - player.x), Math.abs(actor.y - player.y));
        return distance(foe) < distance(best) ? foe : best;
      });
      lastSeen = { x: nearest.x, y: nearest.y, depth: state.depth };
      return { type: 'move', ...toFoe };
    }
    // Nothing in sight, but something was a moment ago: go and look where it stood.
    if (lastSeen != null) {
      const { x: seenX, y: seenY } = lastSeen;
      const there = lastSeen.depth === state.depth && (player.x !== seenX || player.y !== seenY);
      const toLastSeen = there ? firstStepTo(state, (x, y) => x === seenX && y === seenY) : undefined;
      if (toLastSeen != null) return { type: 'move', ...toLastSeen };
      lastSeen = undefined;
    }

    // With nothing in sight: the best weapon and armour it carries.
    for (const slot of ['weapon', 'armour'] as const) {
      if (stuck.has(slot)) continue;
      const worth = (item: CarriedItem) => {
        const kind = itemKinds[item.kind];
        if (kind.class === 'weapon') return (kind.damage[0] + kind.damage[1]) / 2 + item.tier;
        return kind.class === 'armour' ? kind.evasion + item.tier : -Infinity;
      };
      const inUse = state.inventory.find((item) => item.id === state.equipped[slot]);
      // Bare hands do about this much, until skill in them says otherwise.
      const bare = slot === 'weapon' ? 2.5 + state.growth.skills.bareHands * 1.5 : 0;
      let best: CarriedItem | undefined;
      state.inventory.forEach((item) => {
        if (itemKinds[item.kind].class === slot && (best == null || worth(item) > worth(best))) best = item;
      });
      if (best != null && best !== inUse && worth(best) > (inUse == null ? bare : worth(inUse))) {
        tried = { slot, item: best.id };
        return { type: slot === 'weapon' ? 'wield' : 'wear', item: best.id };
      }
    }

    // A god that asks is answered: it takes what is offered, and gives up the glyph at the end.
    if (state.faith.bargain === 'offered' || state.faith.standoff === 'asked') return { type: 'answer', yes: true };

    // It prays when it is badly hurt, as a player would who had counted the
    // turns since they last did: not in the first few hundred, and not again
    // for a long while after.
    const turn = state.time / 100;
    if (player.hp * 7 < player.maxHp && turn > prayEvery.first && turn - lastPrayed > prayEvery.again) {
      lastPrayed = turn;
      return { type: 'pray' };
    }

    // It eats when it is hungry and not before, and only what was made to be eaten.
    const stage = hungerStage(state.nutrition);
    const food = stage === 'fed' || stage === 'satiated'
      ? undefined
      : state.inventory.find((item) => itemKinds[item.kind].class === 'food' && item.kind !== 'remains');
    if (food != null) return { type: 'eat', item: food.id };
    // With nothing better, it eats what it has just killed, where it fell: a
    // player knows such remains are fresh, having seen the thing die.
    const fresh = stage === 'fed' || stage === 'satiated' ? undefined : state.items.find((item) =>
      item.kind === 'remains' && item.x === player.x && item.y === player.y &&
      state.time - (item.died ?? 0) < freshTime);
    if (fresh != null) return { type: 'eat', item: fresh.id };

    // Reading is how pages are learned. A known page of contents is always
    // worth reading; the rest of the known ones are kept.
    const page = state.inventory.find((item) =>
      itemKinds[item.kind].class === 'page' && (!known(item.kind) || item.kind === 'pageOfMapping'));
    if (page != null) return { type: 'read', item: page.id };

    if (state.inventory.length < itemLetters.length) {
      if (state.items.some((item) => item.x === player.x && item.y === player.y)) return { type: 'pickUp' };
      const toItem = firstStepTo(state, (x, y) => state.items.some((item) => item.x === x && item.y === y));
      if (toItem != null) return { type: 'move', ...toItem };
    }

    // With the glyph in hand the way is up and out; without it, down.
    const stairs = holdsGlyph(state) ? 'stairsUp' : 'stairsDown';
    if (terrainAt(level, player.x, player.y) === stairs) return { type: stairs === 'stairsUp' ? 'ascend' : 'descend' };

    const toStairs = firstStepTo(state, (x, y) => terrainAt(level, x, y) === stairs);
    if (toStairs != null) return { type: 'move', ...toStairs };

    // The edge of what is known: seen ground beside ground never seen.
    const toFrontier = firstStepTo(state, (x, y) =>
      steps.some((dy) => steps.some((dx) => !isSeen(level, x + dx, y + dy))));
    if (toFrontier != null) return { type: 'move', ...toFrontier };

    // Nowhere left to go: the way on is hidden. It searches the walls it can
    // reach, the ends of corridors first, a few times each and then many.
    const wallsBy = (x: number, y: number, most: number) => {
      const walls: string[] = [];
      for (const dy of steps) {
        for (const dx of steps) {
          const [wx, wy] = [x + dx, y + dy];
          const inside = wx > 0 && wy > 0 && wx < level.width - 1 && wy < level.height - 1;
          const key = `${state.depth}:${wx},${wy}`;
          if (inside && apparent(terrainAt(level, wx, wy)) === 'wall' && (searched.get(key) ?? 0) < most) walls.push(key);
        }
      }
      return walls;
    };
    const deadEnd = (x: number, y: number) =>
      steps.flatMap((dy) => steps.map((dx) => apparent(terrainAt(level, x + dx, y + dy)) !== 'wall')).filter(Boolean).length <= 2;
    for (const most of [searchLimits.first, searchLimits.last]) {
      for (const endsOnly of [true, false]) {
        const worth = (x: number, y: number) => (!endsOnly || deadEnd(x, y)) && wallsBy(x, y, most).length > 0;
        if (worth(player.x, player.y)) {
          wallsBy(player.x, player.y, most).forEach((key) => searched.set(key, (searched.get(key) ?? 0) + 1));
          return { type: 'search' };
        }
        const toWall = firstStepTo(state, worth);
        if (toWall != null) return { type: 'move', ...toWall };
      }
    }

    return { type: 'wait' };
  };

  return (state: GameState): Command => {
    // A step that took no time was into a door that would not open.
    if (lastStep != null && lastStep.time === state.time) locked.add(lastStep.key);
    lastStep = undefined;
    const command = choose(state);
    if (command.type !== 'move') return command;
    const player = getPlayer(state);
    const x = player.x + command.dx;
    const y = player.y + command.dy;
    const key = `${state.depth}:${x},${y}`;
    if (apparent(terrainAt(state.level, x, y)) !== 'doorClosed') return command;
    if (locked.has(key)) return { type: 'kick', dx: command.dx, dy: command.dy };
    lastStep = { key, time: state.time };
    return command;
  };
};

/** One move by a scripted player with no memory of the turns before. */
export const chooseCommand = (state: GameState): Command => createBot()(state);
