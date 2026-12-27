# RouteOne modernization: design

## Intent

Bring a 2017-era Alexa skill onto current, supported APIs and make the game actually playable. It is a traditional custom skill that runs its own code, used on the owner's own Echo devices. It stays Pokémon.

**Goals**

- Runs on supported versions of everything we can choose, on AWS Lambda Node.js 24.
- The existing story, dialogue and character voices survive.
- The known gameplay bugs are gone, each pinned by a test.
- Progress survives between sessions.
- Everything needed to rebuild the skill (code, voice model, infrastructure, audio) is in the repo.

**Non-goals:** Alexa+ add-ons, Skill Store publication, account linking, locales other than en-US.

**Anti-goals:** the same tangled logic on newer packages; a skill that only its original developer console can reproduce.

## Order of work

1. **Modernization (this spec):** safety net, engine, Alexa layer, saves, tooling and deployment.
2. **Content (own spec later):** all 151 Pokémon, evolution, PC box access, first gym.
3. **Extras (own spec later):** Echo Show battle screens, AI trainer banter.

## Approaches

| Approach                                             | Trade-off                                                           |
| ---------------------------------------------------- | ------------------------------------------------------------------- |
| Upgrade in place                                     | Quickest, but keeps the tangled logic and most bugs                 |
| **Standalone engine plus thin Alexa layer (chosen)** | More work; testable without Alexa, and SDK churn touches one folder |
| Alexa+ add-on                                        | Limited to select partners, and not the kind of skill wanted        |

## Design

**Engine (`src/engine`)** is pure TypeScript: `step(state, input, rng)` returns the next state and a reply. It imports nothing from Alexa or AWS. Randomness is always passed in, so tests are repeatable. The current mode is an explicit `Scene` union. Pokémon are saved as ids, current HP, PP and training values; stats are calculated, never stored.

**Alexa layer (`src/alexa`)** turns requests into engine inputs, replies into SSML, and loads and saves state. Spoken values are matched through slot ids in the voice model, not raw text.

**Saves:** one DynamoDB item per Alexa user, read and written on every turn. It is the only copy of game state, so nothing travels in session attributes. Launching with a save offers to continue. Starting over asks for confirmation.

**Deployment:** AWS CDK creates the Lambda, table, and audio hosting. ASK CLI uploads the skill manifest and voice model. The owner runs the deploy, because it needs their Amazon and AWS logins.

### Forced technical choices

- ASK SDK v2's `.lambda()` returns a callback-style handler, which Node 24 on Lambda rejects. Export an async handler that calls `skill.invoke`.
- `ask-sdk-dynamodb-persistence-adapter` depends on the retired AWS SDK v2. Use a small store built on AWS SDK v3.

### Game rules being fixed

- **Catching:** each of four shake checks succeeds when `rand(0..65535) < b`. A caught Pokémon joins the party, or the box when the party has six, and the battle ends.
- **Bag:** counts live in the save. Using an item consumes exactly one; an invalid use consumes none.
- **Mart:** buying works, including with exactly enough money.
- **Stat stages:** clamped to -6..+6, and only the listed stats change.
- **Map:** every link is two-way.
- **Blackout:** costs a third of current money, never below zero. The first rival battle is free.
- **Levelling:** one win can grant several levels.
- **Battle end:** always clears the battle, including after running away.

### Calls made while writing this

- **Map order** becomes Pallet Town, Route 1, Viridian City, Viridian Forest, as in the games. Today the forest comes first.
- **Growl** lowers the opponent's attack, and **Razor Leaf** does damage, as in the games.
- **Poison, sleep and Leech Seed** take effect. Those moves exist today but do nothing useful.
- **New moves** are learned on level-up only when there is a free slot. Replacing moves belongs with the content work.
- **Trainers** only use evolved Pokémon at levels where they could have evolved.
- **The gym** is not offered until it exists.
- **The rival's gender** is asked, not guessed.
- **The old voice model** is not in the repo, so a new one is written. If the owner can export the old one, its phrases get merged in.

## Left to the builder

Internal helpers, exact wording of new short prompts (in the existing tone), and test layout beyond what the plan names.
