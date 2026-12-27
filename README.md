# RouteOne

A Pokémon adventure you play by voice on Alexa. Choose a starter, battle your rival, then explore, train, catch Pokémon
and shop. Your game is saved after every turn.

[Watch a demo of the original version.](https://youtu.be/HMtnOSx5vt8)

## The story so far

The first chapter runs from Pallet Town to the Boulder Badge, by way of Route 1, Viridian City, Route 2, Viridian Forest
and Pewter City. Route 22 is a side trip, where your rival waits. The second runs on to the Cascade Badge: Route 3,
Mt. Moon and its lower cave, Route 4 and Cerulean City, with Routes 24 and 25 across Nugget Bridge. The road east of Pewter
City opens once you have beaten Brock.

Each area has the Pokémon it has in FireRed, but their levels follow your party, so training is quicker than in the
original. Pokémon that took part in a battle share in the experience.

Pokémon evolve, some of them with a Moon Stone, and choose between old and new moves. In any Pokémon Center, say "box" to
store Pokémon or get them back. In Pewter City and Cerulean City, say "gym" to take on Brock and Misty.

Get around by naming a place next to yours or its direction, such as "go north", or "go down" in a cave. Ask "where am I?" to hear the ways out.

## How it works

| Folder          | What it does                                                                               |
| --------------- | ------------------------------------------------------------------------------------------ |
| `src/engine`    | The game. `step(state, input, rng)` returns the next state and what to say. No Alexa code. |
| `src/alexa`     | Turns Alexa requests into inputs, replies into speech, and saves games in DynamoDB.        |
| `skill-package` | The skill's manifest and voice model.                                                      |
| `infra`         | AWS CDK: the Lambda function, the table of saved games, and the audio files.               |

## Working on it

You need Node 24 and pnpm.

```bash
pnpm install
pnpm check      # formatting and lint
pnpm typecheck
pnpm test
```

`pnpm fix` corrects formatting. Items, places and trainers are in `src/engine/data`. If you change them, two scripts help:

- `pnpm sync-voice-model` adds the Pokémon, moves and places that the story now uses to the voice model. Synonyms are
  written there by hand, and are kept. A test fails until both match. Items are added by hand.
- `pnpm import-pokedex` writes `src/engine/data/generated` again from [PokeAPI](https://github.com/PokeAPI/pokeapi), with
  FireRed's values. It is only needed to change what is imported, such as when a new kind of move is supported.

## Setting up deployment

Do this once, on your own computer.

1. Sign in to AWS with an account that can create resources, for example with `aws configure sso`.
2. Sign in to Alexa. When it asks to link an AWS account, say no; CDK handles AWS.

   ```bash
   npx --package ask-cli@2.30.7 ask configure
   ```

3. Copy `.env.example` to `.env`, and put in your skill's id. It is under the skill's name in the
   [Alexa developer console](https://developer.amazon.com/alexa/console/ask). If you don't have the skill any more,
   create a new custom one there, in US English, with your own backend.
4. Prepare the AWS account, using its 12-digit number:

   ```bash
   pnpm exec cdk bootstrap aws://ACCOUNT_NUMBER/us-east-1
   ```

5. **Keep a copy of the old voice model.** Deploying replaces the one in the console, and it was never in this repo:

   ```bash
   npx --package ask-cli@2.30.7 ask smapi get-interaction-model -s YOUR_SKILL_ID -g development -l en-US > old-voice-model.json
   ```

## Deploying

```bash
pnpm run deploy
```

This updates AWS, then uploads the manifest and voice model with the new function as the endpoint. The skill stays in
development, so it works on every Echo signed in to the same Amazon account, without being published. Say "Alexa, open
route one".

If it doesn't open, check two things: the skill's **Test** tab in the Alexa developer console must be set to
_Development_, and the Echo's language must be English (US).

Saved games stay in DynamoDB even if you delete the stack. Errors are in the function's CloudWatch log for a month.
