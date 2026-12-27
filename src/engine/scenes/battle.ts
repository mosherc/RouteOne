import { SPECIES, type SpeciesId } from '../data/species';
import { ask, narrate } from '../reply';
import type { Rng } from '../rng';
import { freshSide, hasNoPp } from '../rules/battle';
import { nameOf } from '../rules/pokemon';
import type { GameState, SceneHandler, SceneOf, StepResult } from '../types';
import { openBag, useItem } from './bag';
import { carryOn } from './growth';
import { sayThenPrompt } from './meta';
import { prompt } from './prompt';
import { sendOut, takeTurn } from './turn';

function switchTo(state: GameState, scene: SceneOf<'battle'>, species: SpeciesId | undefined, rng: Rng): StepResult {
  const forced = scene.menu === 'mustSwitch';
  const benched = (accept: (id: SpeciesId) => boolean) =>
    state.party.findIndex((pokemon, i) => i > 0 && pokemon.hp > 0 && accept(pokemon.species));

  if (benched(() => true) < 0) {
    return sayThenPrompt(state, narrate("You don't have any other healthy Pokemon!"));
  }
  const asking: GameState = { ...state, scene: { ...scene, menu: forced ? 'mustSwitch' : 'switch' } };
  if (!species) return ask(asking, prompt(asking));

  const index = benched((id) => id === species);
  if (index < 0) {
    return sayThenPrompt(asking, narrate(`You don't have another healthy ${SPECIES[species].name}!`));
  }
  const party = sendOut(state.party, index);
  const [incoming, outgoing] = [party[0], state.party[0]];
  if (!incoming || !outgoing) throw new Error('A battle needs a Pokémon on both sides');
  const said = narrate(`${state.player.name} took out ${nameOf(outgoing)}, and put in ${nameOf(incoming)}.`);
  // Whoever steps back takes this place in the party, whether or not it fought before.
  const fought = [...new Set([...(scene.battle.fought ?? []), index])];
  const battle = { ...scene.battle, mine: freshSide(), fought };
  if (forced) return sayThenPrompt({ ...state, party, scene: { kind: 'battle', menu: 'main', battle } }, said);
  return takeTurn({ ...state, party }, battle, null, [said], rng);
}

export const battle: SceneHandler<'battle'> = (state, scene, input, rng) => {
  if (input.type === 'switch' || input.type === 'pokemon') return switchTo(state, scene, input.species, rng);
  // A fainted Pokémon can do nothing but be replaced.
  if (scene.menu === 'mustSwitch') return null;

  const choosing: GameState = { ...state, scene: { ...scene, menu: 'moves' } };
  switch (input.type) {
    case 'fight':
      return ask(choosing, prompt(choosing));
    case 'move': {
      const [mine] = state.party;
      const known = mine?.moves.find((move) => move.id === input.move);
      if (!mine || !known) {
        return sayThenPrompt(choosing, narrate('That is not an available move. Select a different move.'));
      }
      if (known.pp <= 0 && !hasNoPp(mine)) {
        return sayThenPrompt(choosing, narrate('That move is out of PP. Select a different move.'));
      }
      return takeTurn(state, scene.battle, known.id, [], rng);
    }
    case 'useItem':
      return useItem(state, scene, input, rng);
    case 'buy':
      // Alexa hears an item's name on its own as shopping.
      return useItem(state, scene, { ...input, type: 'useItem' }, rng);
    case 'openBag':
      return openBag(state);
    case 'run':
      if (scene.battle.kind !== 'wild') return sayThenPrompt(state, narrate("Can't run away from enemy battle!"));
      return carryOn(state, [narrate('Ran away safely!')]);
    case 'goBack': {
      const main: GameState = { ...state, scene: { ...scene, menu: 'main' } };
      return ask(main, prompt(main));
    }
    default:
      return null;
  }
};
