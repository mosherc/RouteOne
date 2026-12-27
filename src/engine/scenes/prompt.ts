import { BOY_OR_GIRL, HELP_BATTLE, WELCOME_CENTER, WELCOME_MART } from '../data/dialogue';
import { ITEM_IDS, ITEMS } from '../data/items';
import { type Building, LOCATIONS, type Location } from '../data/locations';
import { MOVES } from '../data/moves';
import { SPECIAL_TRAINERS } from '../data/special-trainers';
import { isStarter, type StarterId } from '../data/starters';
import { clerk, count, list, narrate, nurse, oak, rival } from '../reply';
import { nameOf, type Pokemon } from '../rules/pokemon';
import type { GameState, Line, SceneOf, SpecialTrainerId } from '../types';

export function starterQuestion(state: GameState, choice: StarterId): string {
  const { name } = state.player;
  switch (choice) {
    case 'BULBASAUR':
      return `I see! Bulbasaur is your choice. It's very easy to raise. So, ${name}, you want to go with the grass Pokemon Bulbasaur?`;
    case 'CHARMANDER':
      return `Ah! Charmander is your choice. You should raise it patiently. So, ${name}, you're claiming the fire Pokemon Charmander?`;
    case 'SQUIRTLE':
      return `Hm! Squirtle is your choice. It's one worth raising. So, ${name}, you've decided on the water Pokemon Squirtle?`;
    case 'PIKACHU':
      return `Oh! It's name is Pikachu. It's also known as the electric Mouse. It's usually shy, but can sometimes have an electrifying personality. Shocking isn't it? So, Ash, erm...I mean...${name}, do you want to be the very best, like no one ever was?`;
  }
}

/** Every way out of here, such as "go north to route 2, towards the forest". */
const waysOut = ({ location, beaten, badges }: GameState): string[] =>
  LOCATIONS[location].exits.flatMap(({ direction, to, landmark, until, needs }) => {
    if (needs && !badges.includes(needs.badge)) return [];
    const shown = landmark && !(until && beaten.includes(until)) ? `, ${landmark}` : '';
    return [`go ${direction.toLowerCase()} to ${LOCATIONS[to].name}${shown}`];
  });

export function whereNext(state: GameState): Line {
  const here = LOCATIONS[state.location];
  // Nothing else tells of a door on a route, where the question between battles is a short one.
  const doors = here.kind === 'route' ? doorsOf(here) : [];
  return narrate(`Where would you like to go next? You can ${list([...doors, ...waysOut(state)], 'or')}.`);
}

export function bagContents(state: GameState): string {
  const held = ITEM_IDS.flatMap((id) => {
    const amount = state.bag[id] ?? 0;
    return amount > 0 ? [count(amount, ITEMS[id].name)] : [];
  });
  return list(held, 'and');
}

const DOORS: Record<Building, string> = {
  POKEMART: 'go to the PokieMart',
  POKECENTER: 'go to the PokieCenter',
};

const doorsOf = ({ buildings = [] }: Location): string[] => buildings.map((building) => DOORS[building]);

export const trainerName = (state: GameState, id: SpecialTrainerId): string =>
  SPECIAL_TRAINERS[id].name ?? state.rival.name;

/** Who is still to be beaten in a gym. */
export const nextInGym = ({ beaten }: GameState, gym: readonly SpecialTrainerId[]): SpecialTrainerId | undefined =>
  gym.find((id) => !beaten.includes(id));

const BOX_PAGE = 6;
export const boxPages = ({ box }: GameState): number => Math.max(1, Math.ceil(box.length / BOX_PAGE));

function boxPrompt(state: GameState, page: number): Line[] {
  const { box } = state;
  if (box.length === 0) {
    return [narrate("Your box is empty. Say deposit and then a Pokemon's name to store one, or say go back.")];
  }
  const shown = box.slice(page * BOX_PAGE, (page + 1) * BOX_PAGE).map((p) => `level ${p.level} ${nameOf(p)}`);
  const more = page + 1 < boxPages(state) ? ' Say next to hear more.' : '';
  return [
    narrate(
      `${page === 0 ? `You have ${box.length} Pokemon in your box` : 'You also have'}: ${list(shown, 'and')}.${more} You can say withdraw or deposit, and then a Pokemon's name. Or say go back.`,
    ),
  ];
}

function travelPrompt(state: GameState, { training }: SceneOf<'travel'>): Line[] {
  const here = LOCATIONS[state.location];
  if (training) return [narrate('Keep training, or move on?')];
  const doors = doorsOf(here);
  if (here.gym && nextInGym(state, here.gym)) doors.push('go to the gym');
  const train = here.kind === 'route' ? ' Or say train to keep training.' : '';
  return [narrate(`You can ${list([...doors, ...waysOut(state)], 'or')}.${train}`)];
}

function battlePrompt(state: GameState, menu: SceneOf<'battle'>['menu']): Line[] {
  const [active, ...bench] = state.party;
  if (menu === 'moves' && active) {
    const moves = active.moves.map((move) => MOVES[move.id].name);
    return [narrate(`Your ${nameOf(active)} knows ${list(moves, 'and')}. Say one of these moves!`)];
  }
  if (menu === 'switch' || menu === 'mustSwitch') {
    const healthy = bench.filter((p) => p.hp > 0).map(nameOf);
    const back = menu === 'switch' ? ' Or say go back.' : '';
    return [
      narrate(
        `You have the following Pokemon left: ${list(healthy, 'and')}. Please say 'switch' and then the Pokemon's name in order to switch them.${back}`,
      ),
    ];
  }
  return [narrate(HELP_BATTLE)];
}

function martPrompt({ item, quantity }: SceneOf<'mart'>): Line[] {
  if (!item) return [clerk(WELCOME_MART)];
  const { name, price = 0 } = ITEMS[item];
  if (quantity === undefined) {
    return [clerk(`You selected ${name}, which costs ${price} each. How many would you like to buy?`)];
  }
  return [
    clerk(`${count(quantity, name)} will cost you ${price * quantity} PokieDollars. Say yes to confirm your order!`),
  ];
}

/** The Pokémon a question is about. */
export function member({ party }: GameState, index: number): Pokemon {
  const pokemon = party[index];
  if (!pokemon) throw new Error(`No Pokémon at ${index}`);
  return pokemon;
}

function learnMoveQuestion(state: GameState, { index, move }: SceneOf<'learnMove'>): Line {
  const pokemon = member(state, index);
  const known = list(
    pokemon.moves.map(({ id }) => MOVES[id].name),
    'and',
  );
  const { name } = MOVES[move];
  return narrate(
    `Your ${nameOf(pokemon)} wants to learn ${name}, but it already knows ${known}. Which one should it forget? Or say no to skip ${name}.`,
  );
}

/** The question the current scene is waiting on. */
export function prompt(state: GameState): Line[] {
  const { scene } = state;
  switch (scene.kind) {
    case 'askGender':
      return [oak(state, BOY_OR_GIRL)];
    case 'askName':
      return [oak(state, "Let's begin with your name. What is it?")];
    case 'askRivalName':
      return [oak(state, 'Erm, what was his name now?')];
    case 'askRivalGender':
      return [oak(state, `Erm... ${state.rival.name} is a boy, isn't he? Or a girl? Say boy or girl.`)];
    case 'story':
      return scene.beat === 0
        ? [narrate('Are you ready to continue to the lab?')]
        : [rival(state, 'Would you like to go to the grass or are you just gonna stand there, ya dummy?')];
    case 'chooseStarter':
      return [
        oak(
          state,
          isStarter(scene.choice)
            ? starterQuestion(state, scene.choice)
            : 'Choose either Bulbasaur, Squirtle, or Charmander.',
        ),
      ];
    case 'travel':
      return travelPrompt(state, scene);
    case 'challenge':
      return [narrate(`Will you battle ${trainerName(state, scene.id)}? Say yes, or say no to step back.`)];
    case 'fossil':
      return [
        narrate(
          'There are two fossils here. Which one will you take, the dome fossil or the helix fossil? Or say no to leave them.',
        ),
      ];
    case 'center':
      return [nurse(WELCOME_CENTER)];
    case 'box':
      return boxPrompt(state, scene.page);
    case 'battle':
      return battlePrompt(state, scene.menu);
    case 'mart':
      return martPrompt(scene);
    case 'bag': {
      const contents = bagContents(state);
      return [
        narrate(
          contents
            ? `You have the following items: ${contents}. What item would you like to use on which pokemon? Or say go back.`
            : 'Your bag is empty! Say go back.',
        ),
      ];
    }
    case 'learnMove':
      return [learnMoveQuestion(state, scene)];
    case 'evolve':
      return [narrate(`What? Your ${nameOf(member(state, scene.index))} is trying to evolve! Should it evolve?`)];
    case 'blackout':
      return [narrate('Do you still want to continue?')];
    case 'resume':
      return [narrate('Would you like to continue your adventure?')];
    case 'confirmReset':
      return [
        narrate('Do you really want to start over? You will lose your Pokemon and everything else. Say yes or no.'),
      ];
  }
}
