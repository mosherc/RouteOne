# To the second gym: implementation plan

**Goal:** the story from the Boulder Badge to the Cascade Badge.

**Architecture:** the reducer stays pure. Named trainers, gyms, guarded roads and closed roads become data that one set of handlers reads.

**Spec:** `docs/superpowers/specs/2026-12-27-second-gym-design.md`

**Constraints:** no new dependencies; every reply at most 8,000 characters and 5 audio tags; a failing test before each rule; all checks pass before each commit.

## Review focus

1. **A saved game from version 1 or 2**, also while the rival waits on Route 22 or in mid-battle, loads and carries on.
2. **Winning against someone in the way with a new move and an evolution waiting** asks those first, then goes on to the next trainer, the fossil or the next area.
3. **Saying no, losing, or quitting on the bridge** never moves the player forward or loses a win.
4. **Both sides fainting at once**, with and without Pokémon left on each side.
5. **Teleport, a Moon Stone or a ball used at an awkward moment.**

## Tasks

- [x] **1. Moves.** Import draining, Recover, Teleport, Self-Destruct, Explosion, Rapid Spin and Water Pulse. `Move` gains `drains`, `heals` (percent), `flees`, `faints`. Rules in `rules/battle.ts`, texts and both-fainted handling in `scenes/turn.ts`. Tests: `battle-rules`, `battle`.
- [x] **2. Taking part.** `Battle.fought: number[]` holds the party places of those sent out against the current opponent. Tests: `battle`.
- [x] **3. Moon Stones.** `Species.stone`, item kind `stone`, `evolve(pokemon, into)`. Tests: `bag`, `mart`, `data`.
- [x] **4. Trainers as data.** `SPECIAL_TRAINERS` holds team, level, badge, prize and texts; places hold `gym` and `greeter`; the scene `rivalChallenge` becomes `challenge` with an `id`. Saves become version 3. Tests: `gym`, `upgrade`.
- [x] **5. The map.** The seven areas, `needs` and `guards` on exits, `up` and `down`, `GameState.heading`. Tests: `data`, `travel`, `cerulean`.
- [x] **6. Fossil, rival, bridge and Misty.** Tests: `cerulean`.
- [x] **7. Voice model.** `FossilIntent`, new places, directions and names. Tests: `model`, `input`.
- [x] **8. The whole way.** The simulated player and random play reach the Cascade Badge; the bundled Lambda loads version 1 and 2 saves; README.

Afterwards: one fresh reviewer, one pass of fixes, then merge into `main`.
