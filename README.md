# RouteOne

A Pokémon adventure you play by voice on Alexa. Choose a starter, battle your rival, then explore, train, catch Pokémon
and shop. Your game is saved after every turn.

[Watch a demo of the original version.](https://youtu.be/HMtnOSx5vt8)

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

`pnpm fix` corrects formatting. New Pokémon, moves, items and places go in `src/engine/data`. If you add one, add it to
the voice model too: a test fails until both match.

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
