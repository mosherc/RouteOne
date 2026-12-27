import type { SpecialTrainerId } from '../types';
import type { VoiceName } from './trainers';

/** What named trainers say. The rival goes by the name the player gave him, and has a voice of his own. */
export const SPECIAL_TRAINERS: Record<
  SpecialTrainerId,
  { name?: string; voice?: VoiceName; challenge: string; defeat: string }
> = {
  RIVAL_22: {
    challenge: "Let's see if your Pokemon got any stronger since the lab!",
    defeat: 'Aww! You just lucked out!',
  },
  LIAM: {
    name: 'Camper Liam',
    voice: 'Joey',
    challenge: "Stop right there, kid! You're still light years from facing Brock!",
    defeat: "Darn! Light years isn't time. It measures distance!",
  },
  BROCK: {
    name: 'Brock',
    voice: 'Brian',
    challenge:
      "So, you're here. I'm Brock, Pewter's gym leader. My rock hard willpower is evident even in my Pokemon! Show me your best!",
    defeat: 'I took you for granted, and so I lost. As proof of your victory, I present you with the Boulder Badge!',
  },
};

export const BROCK_PRIZE = 1400;
export const LIAM_BEATEN = 'Brock is next! Say gym when you are ready to challenge him.';
export const END_OF_THE_ROAD =
  "The road past Pewter City isn't open yet, but you can keep training and catching Pokemon.";
export const GYM_FINISHED = 'Brock has nothing left to teach you. He wishes you luck on your journey!';
