/** Prepares what the ASK CLI uploads: the skill package with its endpoint filled in, and which skill to update. */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { requireSkillId, withEndpoint } from './skill-manifest';

const OUTPUT = 'build/skill-package';
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path: string, value: unknown) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

rmSync(OUTPUT, { recursive: true, force: true });
cpSync('skill-package', OUTPUT, { recursive: true });
writeJson(`${OUTPUT}/skill.json`, withEndpoint(readJson('skill-package/skill.json'), readJson('cdk-outputs.json')));

// Without a skill id here, the ASK CLI would create a second skill instead of updating yours.
mkdirSync('.ask', { recursive: true });
writeJson('.ask/ask-states.json', {
  askcliStatesVersion: '2020-03-31',
  profiles: { default: { skillId: requireSkillId() } },
});
