import { UNKNOWN_STARTER } from '../data/dialogue';
import { SPECIES, type SpeciesId } from '../data/species';
import { ask, mom, narrate, oak, PAUSE, rival } from '../reply';
import { freshSide } from '../rules/battle';
import { createPokemon } from '../rules/pokemon';
import type { GameState, SceneHandler } from '../types';
import { isStarter, prompt, type StarterId, starterQuestion } from './prompt';

const RIVAL_STARTERS: Record<StarterId, SpeciesId> = {
  BULBASAUR: 'CHARMANDER',
  CHARMANDER: 'SQUIRTLE',
  SQUIRTLE: 'BULBASAUR',
  PIKACHU: 'EEVEE',
};

const enter = (state: GameState) => ask(state, prompt(state));

export const askGender: SceneHandler<'askGender'> = (state, _scene, input) => {
  if (input.type === 'skip') {
    const next: GameState = {
      ...state,
      player: { name: 'Red', gender: 'boy' },
      rival: { name: 'Blue', gender: 'boy' },
      scene: { kind: 'chooseStarter' },
    };
    return ask(next, [
      oak(
        next,
        'A little impatient, are we? Anyway, Do you choose Bulbasaur, the grass Pokemon, Charmander, the fire Pokemon, or Squirtle, the water Pokemon?',
      ),
    ]);
  }
  if (input.type !== 'gender' || !input.value) return null;
  return enter({ ...state, player: { ...state.player, gender: input.value }, scene: { kind: 'askName' } });
};

export const askName: SceneHandler<'askName'> = (state, _scene, input) => {
  const name = input.type === 'name' && input.value?.trim();
  if (!name) return null;
  const next: GameState = { ...state, player: { ...state.player, name }, scene: { kind: 'askRivalName' } };
  return ask(next, [
    oak(
      next,
      `Right… So your name is ${name}. This is my grandson. He's been your rival since you both were babies. …Erm, what was his name now?`,
    ),
  ]);
};

export const askRivalName: SceneHandler<'askRivalName'> = (state, _scene, input) => {
  const name = input.type === 'name' && input.value?.trim();
  if (!name) return null;
  if (name.toLowerCase() === state.player.name.toLowerCase()) {
    return ask(state, [oak(state, "I don't think you two had the same name...Erm, what was his real name now?")]);
  }
  return enter({ ...state, rival: { ...state.rival, name }, scene: { kind: 'askRivalGender' } });
};

export const askRivalGender: SceneHandler<'askRivalGender'> = (state, _scene, input) => {
  if (input.type !== 'gender' || !input.value) return null;
  const next: GameState = {
    ...state,
    rival: { ...state.rival, gender: input.value },
    scene: { kind: 'story', beat: 0 },
  };
  const { name } = next.rival;
  const girl = input.value === 'girl';
  return ask(
    next,
    [
      oak(
        next,
        `…Er, was it ${name}? Thats right! I remember now! ${girl ? 'her' : 'his'} name is ${name}! ${girl ? 'Oh and yes, I forgot she is a girl! ' : ''}${next.player.name}! Your own very Pokémon legend is about to unfold! A world of dreams and adventures with Pokémon awaits! Lets go!`,
      ),
      PAUSE,
      narrate('You speak with mom and she says:'),
      PAUSE,
      mom(
        `...Right. All ${next.player.gender}s leave home someday. It said so on TV. Professor Oak next door is looking for you.`,
      ),
      narrate('Are you ready to continue to the lab?'),
    ],
    prompt(next),
  );
};

export const story: SceneHandler<'story'> = (state, scene, input) => {
  if (input.type === 'train') {
    return ask(state, [narrate("You don't have any Pokemon to train! Say continue instead.")]);
  }
  if (input.type !== 'yes') return null;

  if (scene.beat === 0) {
    const next: GameState = { ...state, scene: { kind: 'story', beat: 1 } };
    const pronoun = state.rival.gender === 'girl' ? 'she' : 'he';
    return ask(
      next,
      [
        narrate(`You see your rival in the lab and ${pronoun} says:`),
        PAUSE,
        rival(state, `What? It's only ${state.player.name}? Gramps isn't around.`),
        PAUSE,
        narrate('Would you like to continue to the grass to find some pokemon?'),
      ],
      prompt(next),
    );
  }

  const next: GameState = { ...state, scene: { kind: 'chooseStarter' } };
  return ask(
    next,
    [
      oak(
        state,
        "Hey! Wait! Don't go out! It's unsafe! Wild Pokemon live in tall grass! You need your own Pokemon for your protection. I know! Come with me!",
      ),
      PAUSE,
      narrate('You follow Oak to the lab.'),
      PAUSE,
      rival(state, "Gramps! I'm fed up with waiting!"),
      PAUSE,
      oak(
        state,
        `${state.rival.name}? Let me think… Oh, that's right, I told you to come! Here, ${state.player.name}! There are three Pokémon here. Haha! The Pokémon are held inside these Pokéballs. You can have one. Go on, choose!`,
      ),
      PAUSE,
      rival(state, 'Hey! Gramps! No fair! What about me?'),
      PAUSE,
      oak(
        state,
        `Be patient ${state.rival.name}! Do you choose Bulbasaur, the grass Pokemon, Charmander, the fire Pokemon, or Squirtle, the water Pokemon?`,
      ),
    ],
    [oak(state, 'Come on, choose a Pokemon already. Stupid kids...')],
  );
};

export const chooseStarter: SceneHandler<'chooseStarter'> = (state, scene, input, rng) => {
  if (input.type === 'pokemon') {
    if (!isStarter(input.species)) return ask(state, [oak(state, UNKNOWN_STARTER)]);
    return ask({ ...state, scene: { kind: 'chooseStarter', choice: input.species } }, [
      oak(state, starterQuestion(state, input.species)),
    ]);
  }
  if (input.type === 'no') {
    return ask({ ...state, scene: { kind: 'chooseStarter' } }, [
      narrate(scene.choice ? 'Ok, select a different Pokemon' : 'Choose your Pokemon'),
    ]);
  }
  if (input.type !== 'yes') return null;
  if (!isStarter(scene.choice)) return enter(state);

  const theirs = RIVAL_STARTERS[scene.choice];
  const mineName = SPECIES[scene.choice].name;
  const theirName = SPECIES[theirs].name;
  const next: GameState = {
    ...state,
    party: [createPokemon(scene.choice, 5, rng)],
    scene: {
      kind: 'battle',
      menu: 'main',
      battle: {
        kind: 'rival',
        opponentName: state.rival.name,
        foe: { party: [createPokemon(theirs, 5, rng)], ...freshSide() },
        mine: freshSide(),
      },
    },
  };
  const me = state.player.name;
  const them = state.rival.name;
  const question = narrate(
    `What will ${me} do? You can say either let's fight, switch pokemon, open bag, or run away.`,
  );
  return ask(
    next,
    [
      { sound: 'caught' },
      narrate(`${me} received the ${mineName} from Professor Oak! Your rival walks over to the ${theirName}.`),
      PAUSE,
      rival(state, "I'll take this one then!"),
      PAUSE,
      narrate(`${them} received the ${theirName} from Professor Oak!`),
      PAUSE,
      oak(
        state,
        'If a wild Pokemon appears, your pokemon can battle it. With it at your side, you should be able to reach the next town.',
      ),
      PAUSE,
      rival(state, `Wait, ${me}! Let's check out our Pokemon! Come on, I'll take you on!`),
      { sound: 'rivalBattle' },
      narrate(`... Rival ${them} would like to battle! Rival ${them} sent out ${theirName}!`),
      PAUSE,
      rival(state, `Go! ${theirName}!`),
      PAUSE,
      oak(
        state,
        `Oh for Pete's sake...So pushy as always. ${them}. You've never had a Pokemon battle before have you? A Pokemon battle is when Trainers pit their Pokemon against each other. Anyway, you'll learn more from experience.`,
      ),
      PAUSE,
      question,
    ],
    [question],
  );
};
