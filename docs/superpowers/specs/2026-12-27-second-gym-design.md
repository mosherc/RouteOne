# To the second gym: design

## Intent

Carry the story on from the Boulder Badge to the Cascade Badge: Route 3, Mt. Moon, Route 4, Cerulean City, Nugget Bridge and Misty. As before, each area has the Pokémon it has in FireRed, and opponents adjust to the party so that training stays quick. Adding a place or a named trainer should now mean adding data only.

**Non-goals:** Bill and the S.S. Anne, reviving fossils, TMs, selling items, stones other than the Moon Stone, the roads south and east of Cerulean City.

**Anti-goals:** long menus; walking past an area that isn't next to yours; a caught Pokémon that can never grow.

## Approaches

| Approach                                            | Trade-off                                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------------------- |
| Code for each event, as for Brock                   | Quick now, but every chapter adds more special cases                          |
| **Trainers and roads as data (chosen)**             | Some rebuilding of chapter 1's trainers first; later chapters are mostly data |
| Follow the original floor by floor and tile by tile | Exact, but tiring to steer by voice                                           |

## Map

| Area           | Ways out                                | Wild Pokémon                                                                    | Lowest level |
| -------------- | --------------------------------------- | ------------------------------------------------------------------------------- | ------------ |
| Route 3        | west Pewter City, north Mt. Moon        | Spearow 35, Pidgey 30, Nidoran boy 14, Mankey 10, Jigglypuff 10, Nidoran girl 1 | 3            |
| Mt. Moon       | south Route 3, down the lower cave      | Zubat 69, Geodude 25, Paras 5, Clefairy 1                                       | 7            |
| The lower cave | up Mt. Moon, east Route 4               | Zubat 49, Geodude 30, Paras 15, Clefairy 6                                      | 8            |
| Route 4        | west the lower cave, east Cerulean City | Spearow 35, Rattata 35, Ekans 25, Mankey 5                                      | 6            |
| Cerulean City  | west Route 4, north Route 24            | none                                                                            |              |
| Route 24       | south Cerulean City, east Route 25      | Oddish 25, Weedle 20, Caterpie 20, Pidgey 15, Abra 15, Kakuna 4, Metapod 1      | 7            |
| Route 25       | west Route 24                           | the same as Route 24                                                            | 8            |

- The road east of Pewter City opens with the Boulder Badge. Until then it isn't offered, and asking for it says why.
- Mt. Moon has a Pokémon Center at its entrance. Cerulean City has a Mart, a Center and a gym.

## Trainers

Named trainers have their original team and levels as a minimum. In a gym they all rise with the player's strongest Pokémon; elsewhere they rise to four fifths of the middle of the party, and then evolve when their level allows. Matching the party level for level made them no easier after training: the simulated player lost to the recruiter dozens of times in a row.

Some of them stand in the way. The game asks whether to battle. "No" leaves the player where they are. After a win, the next one steps up at once, and after the last the player walks on.

| Where                     | Who, in order                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Lower cave to Route 4     | a Rocket grunt (Rattata 13, Zubat 13), Super Nerd Miguel (Grimer, Voltorb, Koffing 12)                                |
| Cerulean City to Route 24 | the rival (Pidgeotto 17, Abra 16, Rattata 15, starter 18), then Nugget Bridge                                         |
| Nugget Bridge             | Bug Catcher Cale, Lass Ali, Youngster Timmy, Lass Reli, Camper Ethan, then a Rocket who recruits (Ekans 15, Zubat 15) |
| Cerulean gym              | Swimmer Luis (Horsea 16, Shellder 16), Picnicker Diana (Goldeen 19), Misty (Staryu 18, Starmie 21)                    |

- After Miguel, the player takes the Dome or the Helix Fossil. It is remembered for a later chapter.
- The recruiter's prize is 5,000 PokieDollars, in place of the Nugget.
- Misty gives the Cascade Badge and 2,100 PokieDollars. She and her Pokémon use their original moves.

## Battle rules

- **Draining moves** give the user half the damage back. **Recover** restores half of its hit points.
- **Teleport** ends a wild battle, whoever uses it, and fails against trainers.
- **Self-Destruct and Explosion** make the user faint, and halve the target's defense. If both sides faint, nobody who fainted gains experience, and the player needs another Pokémon to go on. With none left, the player loses. Wild Pokémon don't know these moves: levels here can pass the original's, and an explosion would cost a lone Pokémon the battle.
- **Taking part:** a Pokémon that was sent out against an opponent and is still standing gains half the experience of the one that finishes it. Without this Abra, which only knows Teleport, could never grow. The finisher still gets all of its own, so training doesn't slow down.

## Moon Stones

They turn up in Mt. Moon, and the grunt in the lower cave drops one, so that every player gets one. "Use the moon stone on clefairy" evolves it, outside battle only. One that has no attack yet learns those of its new form, as some learn nothing more afterwards. They can't be bought.

## Calls made while writing this

- **Mt. Moon has two levels.** The middle floor of the original is a passage with only Paras.
- **Rapid Spin** only does damage, as nothing here can trap a Pokémon.
- **The voice model** only lists Pokémon the player can own, not those that only trainers have, because Alexa hears a shorter list better.
- **Saved games** become version 3. Versions 1 and 2 still load.

## Checking it

Every rule gets a test. The simulated player goes on to the Cascade Badge with each starter. Random play reaches every scene. How well Alexa hears the new names still needs an Echo.
