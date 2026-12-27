import type { Line, Sound, Voice } from '../engine/types';

const SOUND_FILES: Record<Sound, string> = {
  heal: 'pokecenter.mp3',
  caught: 'pokemon-caught-48.mp3',
  rivalBattle: 'rival-appears-48.mp3',
  ballShake: 'pokeball-shake-48.mp3',
};

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const escapeText = (text: string) => text.replace(/[&<>]/g, (character) => ENTITIES[character] ?? '');

/**
 * The Amazon Polly voice for a speaker, and how it talks.
 * Prosody may set rate or volume, but not pitch: Alexa does not allow pitch together with a voice.
 */
function cast(voice: Exclude<Voice, 'narrator'>): { name: string; prosody?: string } {
  const quick = 'rate="fast"';
  if (voice === 'mom') return { name: 'Joanna' };
  if (voice === 'nurse') return { name: 'Mizuki' };
  if (voice === 'mart') return { name: 'Russell', prosody: quick };
  if ('trainer' in voice) return { name: voice.trainer };
  if (voice.as === 'oak') return { name: voice.name };
  if (voice.as === 'rival') return { name: voice.gender === 'boy' ? 'Geraint' : 'Amy', prosody: quick };
  return { name: voice.gender === 'boy' ? 'Justin' : 'Salli' };
}

function renderLine(line: Line, audioBaseUrl: string): string {
  if ('pause' in line) return '<break/>';
  if ('sound' in line) {
    const audio = `<audio src="${audioBaseUrl}/${SOUND_FILES[line.sound]}"/>`;
    return line.sound === 'ballShake' ? `${audio}<break time="1s"/>` : audio;
  }
  const text = escapeText(line.say);
  if (line.voice === 'narrator') return text;
  const { name, prosody } = cast(line.voice);
  const spoken = `<voice name="${name}">${text}</voice>`;
  return prosody ? `<prosody ${prosody}>${spoken}</prosody>` : spoken;
}

/** SSML for the lines, without the surrounding speak tag. */
export const render = (lines: Line[], audioBaseUrl: string): string =>
  lines.map((line) => renderLine(line, audioBaseUrl)).join(' ');
