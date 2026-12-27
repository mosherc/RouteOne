# RouteOne Modernization Implementation Plan

**Goal:** Rebuild RouteOne as a tested game engine behind a thin ASK SDK v2 layer, with saved games and repo-driven deployment.

**Architecture:** `src/engine` is a pure reducer, `step(state, input, rng)`. `src/alexa` maps requests, SSML and storage. `infra` (CDK) and `skill-package` describe everything deployed.

**Tech Stack:** Node 24, TypeScript 7, pnpm, Vitest 5, Biome 2, ask-sdk-core 2.14, AWS SDK v3, AWS CDK 2, ASK CLI 2.

**Spec:** `docs/superpowers/specs/2026-12-27-modernize-routeone-design.md`

## Global Constraints

- Lambda runtime `nodejs24.x`, region `us-east-1`, locale `en-US`.
- `src/engine` imports nothing from `ask-sdk*`, `@aws-sdk/*` or `src/alexa`, and never calls `Math.random` or `Date`.
- TypeScript `strict`, `noUncheckedIndexedAccess`; no `any`, no `@ts-ignore`.
- Never use `SkillBuilders...lambda()`, `alexa-sdk`, or `aws-sdk` v2.
- Existing dialogue and voice assignments move over verbatim unless the spec changes them.
- Responses: at most 8000 characters of speech; reply within 8 seconds.
- Look up current docs before first use of a CDK, ASK, Vitest or Biome API.
- Commit after every task.

## Review Focus

1. Names or text containing `&`, `<` or quotes: speech must still be valid SSML. (Task 8)
2. "Start over" said by accident: a saved game survives unless confirmed. (Task 7)
3. A spoken Pokémon, move, item or place that isn't recognised: re-prompt for it, change nothing. (Tasks 5-7)
4. Quantities of zero, negative, fractional or missing at the Mart: ask again, take no money. (Task 6)
5. Storage failing or holding an unreadable save: apologise and never overwrite the save. (Task 9)

## File Structure

| Path                                        | Responsibility                                                       |
| ------------------------------------------- | -------------------------------------------------------------------- |
| `src/engine/rng.ts`                         | Seeded and scripted randomness                                       |
| `src/engine/types.ts`                       | `GameState`, `Scene`, `GameInput`, `Reply`                           |
| `src/engine/data/*.ts`                      | Species, moves, type chart, items, locations, trainers, dialogue     |
| `src/engine/rules/*.ts`                     | Stats, damage, status, capture, experience, encounters               |
| `src/engine/scenes/*.ts`                    | One handler per area: intro, travel, battle, bag, mart, center, meta |
| `src/engine/step.ts`                        | Dispatch to scenes, plus inputs valid everywhere                     |
| `src/alexa/{input,render,store,handler}.ts` | Request mapping, SSML, DynamoDB, Lambda entry                        |
| `skill-package/`                            | Manifest and voice model                                             |
| `infra/{app,stack}.ts`                      | CDK                                                                  |
| `assets/audio/`                             | The four sound clips                                                 |

---

### Task 1: Capture the old story, then replace the toolchain

**Files:** Create `tests/fixtures/legacy-story.json`, `biome.json`, `vitest.config.ts`, `.nvmrc`, `.github/workflows/ci.yml`, `assets/audio/*.mp3`. Modify `package.json`, `tsconfig.json`, `.gitignore`. Move `src/` to `legacy/`. Delete `yarn.lock`, `.eslintcache`, `.eslintrc.js`, `.prettierrc.js`, root `*.mp3`.

**Produces:** scripts `check` (Biome), `typecheck`, `test`, `synth`; the fixture as `{ step: string; speech: string }[]`.

- [ ] **Step 1:** With the old dependencies installed, drive the compiled old handler through: launch, "boy", name "Red", rival "Blue", yes, yes, choose bulbasaur, yes. Stub `Math.random` to return `0.5`. Save each response's SSML to the fixture. Expect 8 entries, the last containing `Rival Blue would like to battle!`.
- [ ] **Step 2:** Download `pokecenter`, `pokemon-caught-48`, `rival-appears-48` and `pokeball-shake-48` (`.mp3`) from `https://s3.amazonaws.com/colinmosher/` into `assets/audio/`. `file` must report 48 kbps, 16 kHz for each.
- [ ] **Step 3:** Move old source to `legacy/`, excluded from build, lint and tests. It is reference material until Task 10 deletes it.
- [ ] **Step 4:** Set up pnpm, `"type": "module"`, `engines.node: ">=24"`, and the tools above. CI runs `check`, `typecheck` and `test` on Node 24 for pushes and pull requests. Add `synth` in Task 10.
- [ ] **Step 5:** Run `pnpm check && pnpm typecheck && pnpm test --passWithNoTests`. Expect exit 0. Commit.

### Task 2: Game data and randomness

**Files:** Create `src/engine/rng.ts`, `src/engine/data/{species,moves,type-chart,items,locations,trainers,dialogue}.ts`. Test `tests/engine/{rng,data}.test.ts`.

**Produces:**

- `interface Rng { next(): number; int(min: number, max: number): number; pick<T>(items: readonly T[]): T }`; `seededRng(seed: number): Rng`; `scriptedRng(values: number[]): Rng`, which throws when exhausted.
- `SPECIES`, `MOVES`, `ITEMS`, `LOCATIONS` as `as const satisfies Record<...>`, with id types `SpeciesId`, `MoveId`, `ItemId`, `LocationId` using the old upper-case keys.
- `ITEMS` has no `count`. `learnSet` is `{ level: number; move: MoveId }[]`. Locations have `exits: LocationId[]`.
- `effectiveness(move: MoveId, target: SpeciesId): number`; `minLevel(species: SpeciesId): number`.

- [ ] **Step 1: Write failing tests**
```ts
expect(seededRng(7).next()).toBe(seededRng(7).next());
for (const [id, loc] of Object.entries(LOCATIONS))
  for (const exit of loc.exits) expect(LOCATIONS[exit].exits).toContain(id);
expect(LOCATIONS.VIRIDIAN_CITY.exits).toEqual(['ROUTE_1', 'VIRIDIAN_FOREST']);
expect(MOVES.GROWL.stages).toEqual({ target: 'opponent', atk: -1 });
expect(MOVES.RAZOR_LEAF.category).toBe('PHYSICAL');
expect(minLevel('IVYSAUR')).toBe(16);
expect(minLevel('CHARIZARD')).toBe(36);
expect(effectiveness('THUNDER_SHOCK', 'SQUIRTLE')).toBe(2);
```

- [ ] **Step 2:** Run `pnpm test`; expect module-not-found failures.
- [ ] **Step 3:** Port the data. `stages` lists only stats that change, valued -6..6. Leech Seed becomes `{ seeds: true }`. Item spoken names gain spaces ("super potion", "full heal"). If the ported evolution data disagrees with 16 or 36, correct the data to those values.
- [ ] **Step 4:** Run tests; expect PASS. Commit.

### Task 3: Pokémon, stats and experience

**Files:** Create `src/engine/rules/{pokemon,experience,encounter}.ts`. Test `tests/engine/{pokemon,experience,encounter}.test.ts`.

**Produces:**

```ts
type Stat = 'hp' | 'atk' | 'def' | 'spatk' | 'spdef' | 'speed';
type Status = 'SLEEP' | 'POISON' | 'PARALYZE' | 'BURN' | 'FREEZE';
interface Pokemon {
  species: SpeciesId;
  level: number;
  experience: number;
  hp: number;
  ivs: Record<Stat, number>;
  evs: Record<Stat, number>;
  moves: { id: MoveId; pp: number }[];
  status: { kind: Status; turns?: number } | null;
}
```

- `createPokemon(species, level, rng): Pokemon`; `stat(p, s: Stat): number`; `maxHp(p): number`; `heal(p): Pokemon`
- `gainExperience(winner, loser, trainerOwned: boolean, rng): { pokemon: Pokemon; gained: number; levels: number; learned: MoveId[] }`
- `wildEncounter(location, party, rng): Pokemon`; `trainerParty(party, rng): Pokemon[]`; `travelEvent(location, rng): 'trainer' | 'wild' | 'item' | null`

- [ ] **Step 1: Write failing tests**, named and asserting:
  - `max hp uses the standard formula`: level 5 Bulbasaur with IV 0 and EV 0 has 19 HP.
  - `experience is a*b*L/7 floored`: beating a trainer's level 5 Eevee uses 1.5 as `a`; a wild one uses 1.
  - `one win can grant several levels`: level 5 (125 exp) gaining at least 218 exp reaches level 7.
  - `levelling raises current hp by the max hp increase`.
  - `new moves are learned only with a free slot`: with one free slot the move is in `learned`; with four moves `learned` is empty.
  - `inputs are not mutated`: deep-frozen arguments do not throw.
  - `trainers never use a species below its minLevel`: 500 seeded parties from a level 5 player.
  - `wild levels are at least 2`: 500 seeded encounters from a level 2 party.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement. Port formulas from `legacy/helper.ts` (`calcStat`, `addExperience`, `generateLevelFromPlayerParty`, `randomAction`). Level is the largest `n` where `n**3 <= experience`, computed with integers, capped at 100. EVs gain 1-3 points in random stats.
- [ ] **Step 4:** Run; expect PASS. Commit.

### Task 4: Battle rules

**Files:** Create `src/engine/rules/{battle,capture}.ts`. Test `tests/engine/{battle-rules,capture}.test.ts`.

**Produces:**

```ts
type Stages = Record<'atk' | 'def' | 'spatk' | 'spdef' | 'speed' | 'acc', number>;
interface Side {
  party: Pokemon[];
  stages: Stages;
  seeded: boolean;
} // party[0] is active
interface Battle {
  kind: 'rival' | 'trainer' | 'wild';
  opponentName: string;
  voice?: VoiceName;
  foe: Side;
  mine: Omit<Side, 'party'>;
}
type BattleEvent =
  | { type: 'used'; by: 'mine' | 'foe'; move: MoveId }
  | { type: 'missed'; by: 'mine' | 'foe' }
  | { type: 'damage'; to: 'mine' | 'foe'; amount: number; critical: boolean; effectiveness: number; hpLeft: number }
  | { type: 'stage'; on: 'mine' | 'foe'; stat: keyof Stages; change: number } // change 0 means it was at its limit
  | { type: 'status'; on: 'mine' | 'foe'; status: Status | 'SEED' }
  | { type: 'asleep' | 'woke'; who: 'mine' | 'foe' }
  | { type: 'residual'; on: 'mine' | 'foe'; cause: 'POISON' | 'SEED'; amount: number }
  | { type: 'fainted'; who: 'mine' | 'foe' };
```

- `playTurn(battle: Battle, party: Pokemon[], mine: MoveId | null, rng: Rng): { battle: Battle; party: Pokemon[]; events: BattleEvent[] }`. `null` means the player spent the turn on an item or switch.
- `attemptCatch(target: Pokemon, ball: ItemId, rng: Rng): { caught: boolean; shakes: 0 | 1 | 2 | 3 | 4 }`

- [ ] **Step 1: Write failing tests:**
  - `six growls leave attack at stage -6 and every stat finite`; a seventh emits `change: 0`.
  - `the faster side goes first`, and `a fainted side does not attack`.
  - `pp drops by one for the move used` on both sides; `with no pp left the move used is STRUGGLE`.
  - `sleep skips 1 to 3 turns then wakes`; `poison and Leech Seed each take floor(maxHp / 8), minimum 1`; Leech Seed heals the other side by that amount.
  - `hp never goes below zero`.
  - `weakened targets are easier to catch`: over 5,000 seeded tries on catch rate 45, 1 HP beats full HP by at least 2x.
  - `a master ball always catches` with `shakes: 4`; `a miss reports 0 to 3 shakes`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement from `legacy/helper.ts` (`calcDamage`, `calcCritMultiplier`) and `legacy/modes/bag.ts` for `a` and `b`. A shake succeeds when `rng.int(0, 65535) < b`; `a >= 255` catches outright. Add `STRUGGLE` to `MOVES`: Normal, physical, power 50, accuracy 100, in no learnset. Speed ties are decided by `rng`. Freeze and paralysis are typed but no current move causes them.
- [ ] **Step 4:** Run; expect PASS. Commit.

### Task 5: Scenes, replies and the opening story

**Files:** Create `src/engine/{types,reply,step}.ts`, `src/engine/scenes/{intro,meta}.ts`. Test `tests/engine/story.test.ts`.

**Produces:**

```ts
type Gender = 'boy' | 'girl';
type Voice =
  'narrator' | 'oak' | 'mom' | 'nurse' | 'mart' | { as: 'player' | 'rival'; gender: Gender } | { trainer: VoiceName };
type Sound = 'heal' | 'caught' | 'rivalBattle' | 'ballShake';
type Line = { say: string; voice: Voice } | { sound: Sound } | { pause: true };
interface Reply {
  lines: Line[];
  reprompt: Line[];
  end: boolean;
}

type Scene =
  | { kind: 'askGender' | 'askName' | 'askRivalName' | 'askRivalGender' }
  | { kind: 'story'; beat: 0 | 1 }
  | { kind: 'chooseStarter'; choice?: SpeciesId }
  | { kind: 'travel' }
  | { kind: 'center' }
  | { kind: 'battle'; battle: Battle; menu: 'main' | 'moves' | 'switch' | 'mustSwitch' }
  | { kind: 'mart'; item?: ItemId; quantity?: number }
  | { kind: 'bag'; from: Scene }
  | { kind: 'blackout'; free: boolean }
  | { kind: 'resume' | 'confirmReset'; next: Scene };

interface GameState {
  version: 1;
  scene: Scene;
  player: { name: string; gender: Gender };
  rival: { name: string; gender: Gender };
  oakVoice: 'Matthew' | 'Takumi';
  money: number;
  bag: Partial<Record<ItemId, number>>;
  party: Pokemon[];
  box: Pokemon[];
  location: LocationId;
  lastCity: LocationId;
}

type GameInput =
  | {
      type:
        | 'launch'
        | 'yes'
        | 'no'
        | 'help'
        | 'stop'
        | 'startOver'
        | 'skip'
        | 'fight'
        | 'openBag'
        | 'run'
        | 'goBack'
        | 'train'
        | 'leave'
        | 'visitCenter'
        | 'visitMart'
        | 'heal'
        | 'askMoney'
        | 'askStock'
        | 'checkPokemon'
        | 'bicycle'
        | 'unknown';
    }
  | { type: 'gender'; value?: Gender }
  | { type: 'name'; value?: string }
  | { type: 'pokemon' | 'switch'; species?: SpeciesId }
  | { type: 'move'; move?: MoveId }
  | { type: 'useItem'; item?: ItemId; species?: SpeciesId }
  | { type: 'goTo'; location?: LocationId }
  | { type: 'buy'; item?: ItemId; quantity?: number }
  | { type: 'quantity'; value?: number };
```

- `newGame(rng): GameState`; `step(state: GameState, input: GameInput, rng: Rng): { state: GameState; reply: Reply }`; `prompt(state: GameState): Line[]`, the question the current scene is asking.

- [ ] **Step 1: Write failing tests:**
  - `the story matches the original`: play the fixture's path and compare text, with SSML tags stripped and whitespace collapsed. The one difference is the rival step: his or her gender is asked after the name, and the old text follows that answer.
  - `the rival cannot share the player's name`, ignoring case; the scene stays `askRivalName`.
  - `an unrecognised starter re-prompts`: `{ type: 'pokemon' }` leaves state deep-equal.
  - `skip starts as Red against Blue at the starter choice`.
  - `every scene answers unknown and help` with non-empty `lines` and `reprompt`, state unchanged.
  - `stop ends with the original goodbye`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement. `step` handles `stop`, `help`, `bicycle`, `checkPokemon`, `startOver`, `launch` and `unknown` itself, then dispatches by `scene.kind`. Any input a scene doesn't handle is treated as `unknown`. `checkPokemon` before the player has Pokémon says so.
- [ ] **Step 4:** Run; expect PASS. Commit.

### Task 6: Travel, Mart and Center

**Files:** Create `src/engine/scenes/{travel,mart,center}.ts`. Test `tests/engine/{travel,mart,center}.test.ts`. Modify `step.ts`.

- [ ] **Step 1: Write failing tests:**
  - `every location can be reached and left`: walk Pallet Town to Viridian Forest and back.
  - `an unknown or distant place changes nothing` and lists the exits.
  - `training finds each event type` for scripted trainer, wild, item and nothing rolls; an item raises its bag count by one.
  - `training in a city is refused`.
  - `the gym is never mentioned` in Viridian City's options.
  - `buying with exact money works`: 1000 money, five potions, yes, leaves 0 money and 5 potions.
  - `buy with a quantity skips the quantity question`.
  - `bad quantities take no money`: `0`, `-1`, `1.5` and `undefined` each re-ask.
  - `too little money` keeps money and bag unchanged.
  - `the Center restores hp, pp and status, and sets lastCity`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement, using dialogue from `legacy/modes/{movement,city,pokemart,pokecenter}.ts` and `legacy/handlers/{train,chooseLocation}Handler.ts`. Accept quantities 1-99.
- [ ] **Step 4:** Run; expect PASS. Commit.

### Task 7: Battle, bag, blackout and saved-game scenes

**Files:** Create `src/engine/scenes/{battle,bag,blackout}.ts`. Modify `scenes/meta.ts`, `step.ts`. Test `tests/engine/{battle,bag,blackout,resume,playthrough}.test.ts`.

- [ ] **Step 1: Write failing tests:**
  - `a caught Pokémon joins the party and the battle ends`; `with six in the party it goes to the box`.
  - `a potion heals, uses one, and gives the foe a turn`; outside battle there is no foe turn.
  - `invalid item uses consume nothing`: ball outside battle, ball on a trainer's Pokémon, potion at full HP, item with count 0, unrecognised item.
  - `running works only from wild battles` and returns to `travel`.
  - `switching names real Pokémon`: speech never contains `[object Object]` or `undefined`.
  - `switching to a fainted, active or unrecognised Pokémon is refused without a foe turn`.
  - `fainting with others left forces a switch`, and that switch gives no free foe turn.
  - `beating a trainer pays between 30 and 55 per foe level`.
  - `beating the rival heals the party and gives 5 Pokéballs and 5 potions`, once.
  - `losing the first battle costs nothing`; `a later blackout costs floor(money / 3)`, heals, and moves to `lastCity`.
  - `launch with a save offers to continue`; yes restores the scene and repeats its prompt; no goes to `confirmReset`.
  - `start over needs a yes`; no returns to the same state.
  - `random play never breaks`: 200 seeds of 300 random inputs. Every number in state is finite, HP is within 0..max, money and counts are at least 0, party size is at most 6, and every reply has lines free of `undefined`, `NaN` and `[object`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement. Narrate `BattleEvent`s with the old phrasing. Launching during `resume` or `confirmReset` must not nest them. Before the player has a name, launch starts fresh.
- [ ] **Step 4:** Run; expect PASS. Commit.

### Task 8: Voice model, input mapping and SSML

**Files:** Create `skill-package/skill.json`, `skill-package/interactionModels/custom/en-US.json`, `src/alexa/{input,render}.ts`. Test `tests/alexa/{input,render,model}.test.ts`.

**Produces:** `toInput(request: Request): GameInput`; `render(lines: Line[], audioBaseUrl: string): string`, returning SSML without the `<speak>` wrapper.

- [ ] **Step 1: Write failing tests:**
  - `slot values resolve by id`: an `ER_SUCCESS_MATCH` for "super potion" gives `SUPER_POTION`; `ER_SUCCESS_NO_MATCH` gives `undefined`.
  - `every custom slot id exists in the engine data`, and every species, move (except `STRUGGLE`), item and location has a slot value.
  - `every intent in the model maps to an input other than unknown`, except `AMAZON.FallbackIntent`.
  - `no sample phrase appears in two intents`.
  - `names are escaped`: `A&B <x>` renders as `A&amp;B &lt;x&gt;`.
  - `voices match the original`: Oak renders `<voice name="Matthew">`. (The original also lowered his pitch, but Alexa no longer allows pitch together with a voice.)
  - `the longest story reply renders under 8000 characters`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Write the model with invocation name `route one`, reusing the intent names in `legacy/constants/intents.ts` and adding `AMAZON.FallbackIntent` and `AMAZON.NavigateHomeIntent`. Names use `AMAZON.FirstName`, quantities `AMAZON.NUMBER`. Give each custom intent at least five natural samples, including phrases the prompts tell players to say. If the owner supplies the old export, merge its samples.
- [ ] **Step 4:** Run; expect PASS. Commit.

### Task 9: Saves and the Lambda handler

**Files:** Create `src/alexa/{store,handler}.ts`. Test `tests/alexa/{store,handler}.test.ts`.

**Produces:**

- `interface GameStore { load(userId: string): Promise<GameState | null>; save(userId: string, state: GameState): Promise<void> }`; `dynamoStore(client: DynamoDBDocumentClient, table: string): GameStore`
- `createHandler(deps: { store: GameStore; rng: Rng; audioBaseUrl: string; skillId?: string }): (event: RequestEnvelope, context: unknown) => Promise<ResponseEnvelope>`
- `handler`, the Lambda export, reading `TABLE_NAME`, `AUDIO_BASE_URL`, `ALEXA_SKILL_ID`.

- [ ] **Step 1: Write failing tests** with an in-memory store:
  - `a session can end and resume`: play to the rival battle, relaunch, say yes, and be back in it.
  - `the handler takes two arguments`: `expect(handler.length).toBeLessThanOrEqual(2)`.
  - `a load failure apologises and does not save`; likewise for a save whose `version` is not 1.
  - `a save failure apologises` rather than reporting progress that was lost.
  - `responses carry no game state in session attributes`.
  - `SessionEndedRequest returns no speech`.
  - `a request for another skill id is rejected`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement with `SkillBuilders.custom()...create()` and `skill.invoke(event, context)`. Key the table on `userId`. Log errors with the request id, never player names.
- [ ] **Step 4:** Run; expect PASS. Commit.

### Task 10: Infrastructure, deployment and cleanup

**Files:** Create `infra/{app,stack}.ts`, `cdk.json`, `ask-resources.json`, `scripts/build-skill-package.ts`. Test `tests/infra/stack.test.ts`. Modify `README.md`, `ci.yml`, `package.json`. Delete `legacy/`.

- [ ] **Step 1: Write failing template assertions:** runtime `nodejs24.x`; timeout 7 seconds; an invoke permission for `alexa-appkit.amazon.com` whose event source token is the skill id; the table keyed on `userId`, on-demand billing, retained on stack deletion; the audio bucket blocks public access and is served through CloudFront.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement the stack, bundling with esbuild and requiring `ALEXA_SKILL_ID`. Log retention is one month. Output the function ARN.
- [ ] **Step 4:** `build-skill-package.ts` copies `skill-package/` to `build/skill-package/` with the ARN from `cdk-outputs.json` as the endpoint. `pnpm run deploy` runs the CDK deploy, that script, then `ask deploy --target skill-metadata`.
- [ ] **Step 5:** Delete `legacy/`. Rewrite the README: what it is, commands, first-time setup (AWS login, `ask configure`, finding the skill id, `cdk bootstrap`), deploying, and how to export the old voice model first with `ask smapi get-interaction-model`. State that deploying replaces the live voice model.
- [ ] **Step 6:** Run `pnpm check && pnpm typecheck && pnpm test && ALEXA_SKILL_ID=amzn1.ask.skill.test pnpm synth`. Expect exit 0. Confirm `grep -rE "alexa-sdk|gender-detection|lodash" src package.json` finds nothing. Commit and push.
- [ ] **Step 7 (owner):** Deploy from a computer with the logins, then test on an Echo: launch, reach the rival battle, stop, relaunch, continue.
