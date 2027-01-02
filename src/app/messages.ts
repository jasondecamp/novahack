import { creatureKind, describeItem, godIds, gods, isVisible, itemKinds, rankNames, skills, trapKinds } from '../engine';
import type { GameEvent, GameState } from '../engine';

const nameOf = (kind: string) => creatureKind(kind)?.name ?? 'something';
// A creature as a sentence names it: with its article, unless it is a god, who has a name and needs none.
const the = (kind: string) => (godIds.some((id) => gods[id].self === kind) ? nameOf(kind) : `the ${nameOf(kind)}`);
const The = (kind: string) => the(kind).replace(/^t/, 'T');

const nothingHappens = 'Nothing seems to happen.';

const withArticle = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

/**
 * What the message log says about an event, or nothing if it needs no words.
 * The state tells the player's blows from the ones they take, and gives
 * things the names the player knows them by.
 */
/**
 * What of a step's events the player must not miss, whatever else is going
 * on: it is shown over the map as well as in the log. One to `hold` stays
 * until a key is pressed, and that key does nothing else.
 */
export const alertFor = (events: readonly GameEvent[], state: GameState): { text: string; hold: boolean } | undefined => {
  const worse: readonly string[] = ['hungry', 'weak', 'fainting'];
  const told = events.filter((event) =>
    (event.type === 'hunger' && worse.indexOf(event.stage) > worse.indexOf(event.from)) ||
    event.type === 'fainted' || event.type === 'choked' || event.type === 'sickened' ||
    event.type === 'prayed' || event.type === 'joined' || event.type === 'godsAngered' ||
    event.type === 'bargained' || event.type === 'defied');
  const text = told.map((event) => describeEvent(event, state)).filter((line) => line != null).join(' ');
  if (text === '') return undefined;
  const hold = told.some((event) => event.type === 'fainted' || (event.type === 'hunger' && event.stage !== 'hungry'));
  return { text, hold };
};

export const describeEvent = (event: GameEvent, state: GameState): string | undefined => {
  const { playerId, lore } = state;
  switch (event.type) {
    case 'blocked':
      return 'Something solid is in the way.';
    case 'terrainChanged':
      // A search and a kick have words of their own.
      if (event.to === 'doorOpen') return isVisible(state.level, event.x, event.y) ? 'The door opens.' : undefined;
      if (event.to === 'doorClosed') return event.from === 'doorOpen' ? 'The door shuts.' : undefined;
      if (event.to === 'doorway') return event.from === 'doorOpen' ? 'The door is blown from its frame.' : undefined;
      return event.from === 'hiddenPassage' ? undefined : 'The wall crumbles.';
    case 'locked':
      return 'This door is locked. It could be kicked in.';
    case 'kicked':
      return event.broke ? 'The door crashes open.' : 'You kick the door. It holds.';
    case 'found':
      if (event.what === 'trap' && event.trap != null) return `You find ${withArticle(trapKinds[event.trap].name)}.`;
      return event.what === 'door' ? 'You find a hidden door.' : 'You find a hidden passage.';
    case 'searched':
      return 'You search, and find nothing.';
    case 'avoided':
      return `You step over the ${trapKinds[event.trap].name}.`;
    case 'held':
      if (event.actorId !== playerId) return undefined;
      return event.freed ? 'You pull yourself free.' : 'You are held fast.';
    case 'disarmed':
      return event.failed
        ? `You fumble with the ${trapKinds[event.trap].name}.`
        : `You take the ${trapKinds[event.trap].name} apart.`;
    case 'sprung': {
      const { name } = trapKinds[event.trap];
      const hurts = event.damage > 0 ? ` It hurts you for ${event.damage}.` : '';
      if (event.actorId !== playerId) {
        return isVisible(state.level, event.x, event.y) ? `${The(event.kind)} sets off ${withArticle(name)}.` : undefined;
      }
      switch (event.trap) {
        case 'dart':
          return `A dart flies out of the wall.${hurts}`;
        case 'fallingRock':
          return `A rock drops from the ceiling.${hurts}`;
        case 'pit':
          return `You fall into a pit.${hurts}`;
        case 'creakingBoard':
          return 'A board creaks loudly underfoot.';
        case 'snare':
          return 'A snare closes on your leg.';
        case 'trapDoor':
          return 'The floor opens under you.';
        default:
          return 'The room lurches.';
      }
    }
    case 'resisted':
      return 'This wall will not break.';
    case 'attacked':
      if (event.attackerId === playerId && event.defenderId === playerId) return `The blast catches you for ${event.damage}.`;
      if (event.attackerId === playerId) {
        return event.hit
          ? `You hit ${the(event.defenderKind)} for ${event.damage}.`
          : `You miss ${the(event.defenderKind)}.`;
      }
      return event.hit
        ? `${The(event.attackerKind)} hits you for ${event.damage}.`
        : `${The(event.attackerKind)} misses you.`;
    case 'died':
      return event.actorId === playerId ? 'You die.' : `${The(event.kind)} is no more.`;
    case 'ambushed':
      return 'It never saw you coming.';
    case 'thrown':
      return `You throw the ${describeItem(event.item, lore)}.`;
    case 'shattered':
      return isVisible(state.level, event.x, event.y) ? 'The vial shatters, and the ink is lost.' : 'You hear glass break.';
    case 'blasted':
      return 'The charge bursts.';
    case 'gainedLevel':
      return `You feel more experienced. You are level ${event.level}.`;
    case 'skillReady':
      return `You have used ${skills[event.skill].toLowerCase()} enough to advance it.`;
    case 'skillAdvanced':
      return `You are now ${rankNames[event.rank] ?? 'better'} with ${skills[event.skill].toLowerCase()}.`;
    case 'attributeGrew':
      return event.chosen
        ? `Your ${event.attribute} is now ${event.to}.`
        : `Your ${event.attribute} has grown with use, to ${event.to}.`;
    case 'shifted':
      return `${The(event.kind)} pours itself into the shape of a ${nameOf(event.form)}.`;
    case 'glyphTaken':
      return 'The glyph is warm in your hand. Everything in the dark turns toward you.';
    case 'escaped':
      return 'You climb out into the light, the glyph still in your hand.';
    case 'godsAngered':
      return event.gods.length === godIds.length
        ? 'You feel the attention of every god there is, and none of it is kind. They will send for the glyph.'
        : 'You feel the anger of the other gods. They will send for the glyph.';
    case 'godSpoke':
      return event.gift
        ? `${gods[event.god].name} speaks: "You have it. Return it to me, and take this for your trouble."`
        : `${gods[event.god].name} speaks: "You have it. Return it to me." Nothing is offered.`;
    case 'bargained':
      return event.taken
        ? `You give your word. ${gods[event.god].name} makes you whole, lifts every curse you carry, and blesses what you bear.`
        : `You give no word. ${gods[event.god].name} says nothing more.`;
    case 'glyphAsked':
      return `${gods[event.god].name} speaks: "You have brought it. Return it to me."`;
    case 'returned':
      return `You give the glyph to ${gods[event.god].name}.`;
    case 'defied':
      return event.inPerson
        ? `You keep it. ${gods[event.god].name} comes to take it in person, and stands between you and the way out.`
        : `You keep it. ${gods[event.god].name} sends others to take it, and they stand between you and the way out.`;
    case 'arrived':
      if (event.fell === true) return `You land on level ${event.depth}.`;
      return event.from === 'above' ? `You go down to level ${event.depth}.` : `You climb back to level ${event.depth}.`;
    case 'noStairs':
      return `There are no stairs ${event.direction} here.`;
    case 'noWayOut':
      return 'The way out is not for you yet.';
    case 'pickedUp': {
      const picked = `You pick up the ${describeItem(event.item, lore)} (${event.letter}).`;
      // A tool is no use to someone who doesn't know how it is used.
      return itemKinds[event.item.kind].class === 'tool'
        ? `${picked} Hold Shift and a direction to break a wall with it.`
        : picked;
    }
    case 'dropped':
      return `You drop the ${describeItem(event.item, lore)}.`;
    case 'equipped':
      return event.slot === 'weapon'
        ? `You take the ${describeItem(event.item, lore)} in hand.`
        : `You put on the ${describeItem(event.item, lore)}.`;
    case 'unequipped':
      return event.slot === 'weapon'
        ? `You put away the ${describeItem(event.item, lore)}.`
        : `You take off the ${describeItem(event.item, lore)}.`;
    // The line says it is cursed, so the name need not.
    case 'stuck':
      return `The ${describeItem({ ...event.item, judged: false }, lore)} will not come away. It is cursed.`;
    case 'bound':
      return event.slot === 'weapon'
        ? `The ${describeItem({ ...event.item, judged: false }, lore)} fuses to your hand. It is cursed, and will not be put down.`
        : `The ${describeItem({ ...event.item, judged: false }, lore)} fuses to you. It is cursed, and will not come off.`;
    // What a creature does out of sight, the player doesn't hear about.
    case 'taken':
      return isVisible(state.level, event.x, event.y)
        ? `${The(event.kind)} picks up ${withArticle(describeItem(event.item, lore))}.`
        : undefined;
    // What a dying creature leaves lies there to be seen; only the glyph is worth a line.
    case 'left':
      return event.item.kind === 'glyph' && isVisible(state.level, event.x, event.y)
        ? 'It leaves the glyph.'
        : undefined;
    case 'identified':
      return `That was ${/^[aeiou]/.test(itemKinds[event.kind].name) ? 'an' : 'a'} ${itemKinds[event.kind].name}.`;
    case 'whisked':
      return 'You are somewhere else.';
    case 'used':
      switch (event.effect) {
        case 'mend':
          return event.amount > 0 ? `The ink knits you together. You mend ${event.amount}.` : `You drink the ink. ${nothingHappens}`;
        case 'blot':
          return `The ink sours in you. You lose ${event.amount}.`;
        case 'quicken':
          return event.amount > 0 ? 'The world slows down around you.' : 'You feel yourself dragging.';
        case 'vigour':
          return event.amount > 0 ? 'You feel more substantial.' : 'You feel thinner.';
        case 'mapping':
          if (event.amount > 1) return 'The whole level lays itself out before you.';
          return event.amount > 0 ? 'What lies around you lays itself out before you.' : 'You forget where you have been.';
        case 'unbinding':
          return event.amount > 0 ? 'Something you carry has been corrected.' : `You read the page. ${nothingHappens}`;
        case 'passage':
          return 'The page crumbles as you read it.';
        default:
          return 'This page is blank.';
      }
    case 'eating':
      return event.resumed
        ? `You go back to the ${describeItem(event.item, lore)}.`
        : `You start on the ${describeItem({ ...event.item, eaten: undefined }, lore)}.`;
    case 'ate': {
      const finished = `You finish the ${describeItem({ ...event.item, eaten: undefined }, lore)}.`;
      if (event.effect === 'quicken') return `${finished} Something of its quickness is yours for a while.`;
      return event.effect === 'strength' ? `${finished} You feel stronger.` : finished;
    }
    case 'sickened':
      return event.tainted
        ? `The ${describeItem({ ...event.item, eaten: undefined }, lore)} were long gone bad. You spit them out, too late, and lose ${event.damage} health.`
        : `The ${describeItem({ ...event.item, eaten: undefined }, lore)} have gone off. You lose ${event.damage} health, and go on eating.`;
    case 'choked':
      return event.survived
        ? 'You cannot get it down. It all comes back up, and you can breathe again.'
        : 'You cannot get it down, and you cannot breathe.';
    case 'interrupted': {
      const doing = event.what === 'eat' ? 'eating' : 'digging';
      if (event.by === 'full') return 'You are full, and stop eating.';
      return event.by === 'seen' ? `You stop ${doing}: something has come into view.` : `You stop ${doing}: you are under attack.`;
    }
    case 'hunger':
      switch (event.stage) {
        case 'hungry':
          return event.from === 'fed' || event.from === 'satiated' ? 'You are hungry. You should eat.' : 'You are only hungry now.';
        case 'weak':
          return event.from === 'fainting' ? 'You are still weak with hunger.' : 'You are weak with hunger. Eat soon, or you will start to pass out.';
        case 'fainting':
          return 'You are faint with hunger. You will pass out, and starve if you do not eat.';
        case 'satiated':
          return 'You have eaten more than you needed.';
        default:
          return event.from === 'satiated' ? undefined : 'You are no longer hungry.';
      }
    case 'fainted':
      return `You pass out from hunger, and come round ${event.turns} turns later.`;
    case 'rotted':
      return event.carried ? `The ${describeItem(event.item, lore)} you were carrying have rotted away.` : undefined;
    case 'prayed': {
      const god = event.god == null ? undefined : gods[event.god].name;
      if (god == null || event.outcome === 'ignored') return 'You pray. Nobody answers.';
      if (event.outcome === 'laughed') return `You pray. ${god} hears you, and laughs.`;
      if (event.outcome === 'smitten') return `You feel the anger of ${god}. You should not have asked.`;
      if (event.outcome === 'pleased') return `You pray. You feel that ${god} is well pleased.`;
      return event.fixed === 'health'
        ? `You pray. ${god} mends you: you are whole again.`
        : `You pray. ${god} fills you: your hunger is gone.`;
    }
    case 'joined': {
      const god = gods[event.god];
      const terms = [god.gift, ...('price' in god ? [god.price] : [])].join(' ');
      return event.from == null
        ? `${god.name}, god of ${god.genre}, takes you as a worshipper. ${terms}`
        : `You turn from ${gods[event.from].name} to ${god.name}, god of ${god.genre}. ${terms}`;
    }
    case 'judged':
      if (event.item.blessing === 'blessed') return 'An amber light flickers over it: it is blessed.';
      return event.item.blessing === 'cursed' ? 'A black light flickers over it: it is cursed.' : 'Nothing flickers over it: it is neither blessed nor cursed.';
    case 'offered':
      if (event.outcome === 'unheeded') return `${gods[event.god].name} is not your god, and takes no notice.`;
      return event.outcome === 'stale'
        ? 'Nothing happens. The remains are no longer fresh enough to offer.'
        : `The remains are consumed in a flash of light. ${gods[event.god].name} is pleased.`;
    case 'refused':
      switch (event.reason) {
        case 'nothingHere':
          return 'There is nothing here to pick up.';
        case 'handsFull':
          return 'You can carry no more.';
        case 'noTool':
          return 'You have nothing to break it with.';
        case 'notReady':
          return 'You have not used that enough to advance it.';
        case 'noPoints':
          return 'You have no points to spend.';
        case 'notWorn':
          return 'You are not using that.';
        case 'slant':
          return 'A doorway cannot be passed at a slant.';
        case 'noDoor':
          return 'There is no door there for that.';
        case 'doorInUse':
          return 'Something is in the doorway.';
        case 'noTrap':
          return 'You know of no trap there.';
        case 'mustAnswer':
          return 'A god is waiting for your answer.';
        case 'barred':
          return 'The way out is barred while those sent to stop you live.';
        case 'noAltar':
          return 'There is no altar here.';
        case 'cantDisarm':
          return 'There is no taking that apart.';
        default:
          return 'That will not work.';
      }
    default:
      return undefined;
  }
};
