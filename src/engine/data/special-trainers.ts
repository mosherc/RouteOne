import type { BadgeId, SpecialTrainerId } from '../types';
import type { ItemId } from './items';
import type { MoveId } from './moves';
import type { SpeciesId } from './species';
import type { VoiceName } from './trainers';

export interface TeamMember {
  /** The rival's first Pokémon depends on the player's. */
  species: SpeciesId | 'RIVAL_STARTER';
  level: number;
  /** Only when they aren't the ones it would know anyway. */
  moves?: MoveId[];
}

export interface SpecialTrainer {
  /** The rival goes by the name the player gave him, and has a voice of his own. */
  name?: string;
  voice?: VoiceName;
  /** Their original Pokémon. Levels only ever go up from here. */
  team: TeamMember[];
  /** In a gym, the leader's highest level. All of the gym rises with the player's strongest Pokémon. */
  gymLevel?: number;
  /** Said on meeting, when the challenge comes only after a yes. */
  greeting?: string;
  challenge: string;
  refused?: string;
  defeat: string;
  /** PokieDollars, when it isn't worked out from the levels. */
  prize?: number;
  drops?: ItemId;
  badge?: BadgeId;
  /** Told once they are beaten. */
  after?: string;
}

export const BADGES: Record<BadgeId, string> = { BOULDER: 'Boulder Badge', CASCADE: 'Cascade Badge' };

const BROCK_LEVEL = 14;
const MISTY_LEVEL = 21;

export const SPECIAL_TRAINERS: Record<SpecialTrainerId, SpecialTrainer> = {
  RIVAL_22: {
    team: [
      { species: 'PIDGEY', level: 9 },
      { species: 'RIVAL_STARTER', level: 9 },
    ],
    greeting: "Hey, {player}! Off to the Pokemon League? Forget it! They won't let you in without badges!",
    challenge: "Let's see if your Pokemon got any stronger since the lab!",
    refused: "Scared? I'll be right here when you grow a spine. Smell ya later!",
    defeat: 'Aww! You just lucked out!',
  },
  LIAM: {
    name: 'Camper Liam',
    voice: 'Joey',
    gymLevel: BROCK_LEVEL,
    team: [
      { species: 'GEODUDE', level: 10 },
      { species: 'SANDSHREW', level: 11 },
    ],
    challenge: "Stop right there, kid! You're still light years from facing Brock!",
    defeat: "Darn! Light years isn't time. It measures distance!",
  },
  BROCK: {
    name: 'Brock',
    voice: 'Brian',
    gymLevel: BROCK_LEVEL,
    team: [
      { species: 'GEODUDE', level: 12, moves: ['TACKLE', 'DEFENSE_CURL'] },
      { species: 'ONIX', level: 14, moves: ['TACKLE', 'SCREECH', 'ROCK_TOMB'] },
    ],
    challenge:
      "So, you're here. I'm Brock, Pewter's gym leader. My rock hard willpower is evident even in my Pokemon! Show me your best!",
    defeat: 'I took you for granted, and so I lost. As proof of your victory, I present you with the Boulder Badge!',
    prize: 1400,
    badge: 'BOULDER',
    after: 'The road east to route 3 is open now!',
  },
  MOON_ROCKET: {
    name: 'the Team Rocket grunt',
    voice: 'Russell',
    team: [
      { species: 'RATTATA', level: 13 },
      { species: 'ZUBAT', level: 13 },
    ],
    challenge: "Hey! We're Team Rocket, and the fossils down here are ours! Little kids should leave grown-ups alone!",
    refused: 'Smart kid. Now scram!',
    defeat: "So, you're good. Fine! But my associates won't forget this!",
    drops: 'MOON_STONE',
  },
  MIGUEL: {
    name: 'Super Nerd Miguel',
    voice: 'Justin',
    team: [
      { species: 'GRIMER', level: 12 },
      { species: 'VOLTORB', level: 12 },
      { species: 'KOFFING', level: 12 },
    ],
    challenge: 'Hey, stop! I found these fossils! They are both mine!',
    refused: "Then keep away! They're mine!",
    defeat: "Ok! I'll share! We'll each take one. No being greedy!",
  },
  RIVAL_CERULEAN: {
    team: [
      { species: 'PIDGEOTTO', level: 17 },
      { species: 'ABRA', level: 16 },
      { species: 'RATTATA', level: 15 },
      { species: 'RIVAL_STARTER', level: 18 },
    ],
    greeting: "Yo, {player}! You're still struggling along back here? I caught a bunch of strong and smart Pokemon!",
    challenge: 'Let me see what you caught!',
    refused: 'Fine, go and hide behind Nurse Joy! Smell ya later!',
    defeat: "Hey! Take it easy! You won already! I'm off to see Bill. Smell ya later!",
  },
  CALE: {
    name: 'Bug Catcher Cale',
    voice: 'Justin',
    team: (['CATERPIE', 'WEEDLE', 'METAPOD', 'KAKUNA'] as const).map((species) => ({ species, level: 10 })),
    challenge: 'This is Nugget Bridge! Beat us five trainers and win a fabulous prize! Think you got what it takes?',
    refused: "Come back when you're ready!",
    defeat: 'Whoo! Good stuff!',
  },
  ALI: {
    name: 'Lass Ali',
    voice: 'Ivy',
    team: (['PIDGEY', 'ODDISH', 'BELLSPROUT'] as const).map((species) => ({ species, level: 12 })),
    challenge: "I'm second! Now it's serious!",
    defeat: 'How could I lose?',
  },
  TIMMY: {
    name: 'Youngster Timmy',
    voice: 'Justin',
    team: (['SANDSHREW', 'EKANS'] as const).map((species) => ({ species, level: 14 })),
    challenge: "Here's number three! I won't be easy!",
    defeat: 'Ow! Stomped flat!',
  },
  RELI: {
    name: 'Lass Reli',
    voice: 'Kimberly',
    team: (['NIDORAN_M', 'NIDORAN_F'] as const).map((species) => ({ species, level: 16 })),
    challenge: "I'm number four! Getting tired?",
    defeat: 'I lost too!',
  },
  ETHAN: {
    name: 'Camper Ethan',
    voice: 'Joey',
    team: [{ species: 'MANKEY', level: 18 }],
    challenge: "Ok! I'm number five! I'll stomp you!",
    defeat: 'Whoa! Too much!',
  },
  BRIDGE_ROCKET: {
    name: 'the Team Rocket recruiter',
    voice: 'Brian',
    team: (['EKANS', 'ZUBAT'] as const).map((species) => ({ species, level: 15 })),
    challenge:
      "Congratulations, you beat all five! The prize is yours. But first, Team Rocket needs people like you. You won't join? Then I'll make you an offer you can't refuse!",
    refused: 'Think it over, kid. No battle, no prize!',
    defeat: "Arrgh! With your talent, you'd be a top leader in Team Rocket! Take your prize.",
    prize: 5000,
  },
  DIANA: {
    name: 'Picnicker Diana',
    voice: 'Salli',
    gymLevel: MISTY_LEVEL,
    team: [{ species: 'GOLDEEN', level: 19 }],
    challenge: "I'm more than good enough for you! Misty can wait!",
    defeat: 'You overwhelmed me!',
  },
  LUIS: {
    name: 'Swimmer Luis',
    voice: 'Russell',
    gymLevel: MISTY_LEVEL,
    team: (['HORSEA', 'SHELLDER'] as const).map((species) => ({ species, level: 16 })),
    challenge: "Splash! You'll have to get past me first!",
    defeat: "That can't be!",
  },
  MISTY: {
    name: 'Misty',
    voice: 'Joanna',
    gymLevel: MISTY_LEVEL,
    team: [
      { species: 'STARYU', level: 18, moves: ['TACKLE', 'HARDEN', 'RECOVER', 'WATER_PULSE'] },
      { species: 'STARMIE', level: 21, moves: ['SWIFT', 'RECOVER', 'RAPID_SPIN', 'WATER_PULSE'] },
    ],
    challenge:
      "Hi, you're a new face! I'm Misty, Cerulean's gym leader. My policy is an all-out offensive with water Pokemon! Let's go!",
    defeat: "Wow! You're too much! All right, you can have the Cascade Badge to show that you beat me!",
    prize: 2100,
    badge: 'CASCADE',
    after: "The roads past Cerulean City aren't open yet, but you can keep training and catching Pokemon.",
  },
};
