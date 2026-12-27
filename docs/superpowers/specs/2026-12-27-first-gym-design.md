# To the first gym: design

## Intent

Turn the opening into a complete first chapter: from Pallet Town to the Boulder Badge, with the right Pokémon in the right places. Later chapters will add the rest of the Kanto story, so adding a place or a trainer should mean adding data, not code.

**Goals**

- Each area has the wild Pokémon it has in FireRed, in the same proportions.
- Training stays quick: opponents keep adjusting to the party.
- Pokémon evolve, replace old moves, and can be fetched from the PC box.
- Brock can be challenged and beaten.
- All 151 Pokémon are in the game's data, though most can't be met yet.

**Non-goals:** anywhere past Pewter City, technical machines (TMs), evolution stones, trading, abilities, breeding, Echo Show screens, AI banter.

**Anti-goals:** grinding; a menu so long that it is tiring to listen to; meeting a Pokémon where it doesn't belong.

## Approaches

**Opponents' levels**

| Approach                             | Trade-off                                                              |
| ------------------------------------ | ---------------------------------------------------------------------- |
| The original fixed levels            | Faithful, but takes about twice as many battles to level up             |
| **Adjust to the party (chosen)**     | Quick training and close fights; training never gets you far ahead     |

**Pokémon and move data**

| Approach                             | Trade-off                                                              |
| ------------------------------------ | ---------------------------------------------------------------------- |
| Write it by hand                     | No tooling, but 151 entries is a lot of room for mistakes              |
| **Import once from PokeAPI (chosen)**| A small script to keep; accurate, and the result is checked in         |
| Call PokeAPI while playing           | No data in the repo, but slower and breaks when their service does     |

## Design

### Map

Pallet Town – Route 1 – Viridian City – Route 2 – Viridian Forest – Pewter City. Route 22 is a side trip from Viridian City. Route 2 is one place, although the original splits it around the forest. Pewter City has a Mart, a Center and the gym.

| Area            | Wild Pokémon                                                       | Lowest level |
| --------------- | ------------------------------------------------------------------ | ------------ |
| Route 1         | Pidgey 50, Rattata 50                                              | 2            |
| Route 22        | Mankey 45, Rattata 45, Spearow 10                                  | 2            |
| Route 2         | Pidgey 45, Rattata 45, Caterpie 5, Weedle 5                        | 2            |
| Viridian Forest | Caterpie 40, Weedle 40, Kakuna 10, Metapod 5, Pikachu 5            | 3            |

### Levels

- Wild Pokémon and trainers adjust to the party as they do today, but never go below the area's lowest level.
- Experience is unchanged.
- Brock and his gym trainer have their original levels as a minimum. If the player's strongest Pokémon is above level 14, Brock's Onix matches it, and the others keep their distance below Onix.

### Trainers

Trainers use only Pokémon found in their area, evolved when their level allows. The forest has bug catchers. Joey always has a Rattata. The rival waits on Route 22 for one optional battle, with a Pidgey and his starter.

### Brock's gym

Saying "gym" in Pewter City starts it. Camper Liam comes first (Geodude 10, Sandshrew 11), then Brock (Geodude 12, Onix 14). The player may leave to heal between them, and a beaten trainer stays beaten. Winning gives the Boulder Badge and 1,400 PokieDollars. Losing is an ordinary blackout. After the badge, the game says that the road ahead isn't open yet, and the player can keep training and catching.

### Evolution

When a Pokémon reaches its level, the game asks after the battle whether to let it evolve. "No" keeps it as it is, and it asks again at the next level. Pokémon that need a stone or a trade stay as they are for now.

### Learning moves

With a free slot, a new move is learned as today. With four moves already, the game names them and asks which to forget. The player says one of them, or "no" to skip the new move.

### PC box

Offered in any Pokémon Center: "box" says what is stored, "withdraw pidgey" and "deposit pidgey" move them. The list is read six at a time. With several of a kind, the highest level is taken. The party must keep at least one Pokémon that can battle. The box holds 100; when it and the party are full, the game says so before a ball is wasted.

### Data

A script imports species, types, base stats, experience, catch rates, learnsets, moves and evolutions from a fixed version of PokeAPI's data, using FireRed's values. It writes TypeScript files that are checked in, so neither the game nor the tests need the network.

Moves work when they do damage, change stats, cause a status, or combine these by chance. Paralysis, burn, freezing and confusion are added to the poison and sleep that exist. Moves that need rules of their own, such as Mirror Move, are left out of learnsets until a chapter needs them; the import lists what it left out.

The voice model lists only the Pokémon and moves that can turn up in this chapter, because a shorter list is easier for Alexa to get right.

## Calls made while writing this

- **FireRed over LeafGreen:** they differ here only in how common Metapod and Kakuna are.
- **Starters' moves** change to FireRed's, so Charmander learns Ember and Squirtle learns Bubble, both at level 7.
- **Random trainers stay** on Routes 1, 2 and 22, although the originals have none, because they speed up training.
- **Oak's parcel errand** is left out. It is a lot of walking back and forth by voice.
- **Eevee** no longer turns up with random trainers, as it doesn't live in these areas. The rival still has one if the player chose Pikachu.
- **Metapod and Kakuna** only know Harden when met in the wild, as in the originals.

## Checking it

Every rule gets a test. Another checks each area's Pokémon against the table above, and random play must reach Brock and beat him. How well Alexa hears the new names and commands still needs an Echo.

## Left to the builder

Wording of new prompts in the existing tone, voices for Brock and Liam, file layout, and how the import script reads its data.
