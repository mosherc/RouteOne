import { afterEach, expect, test, vi } from 'vitest';
import { requireSkillId, withEndpoint } from '../../scripts/skill-manifest';
import skill from '../../skill-package/skill.json';

afterEach(() => vi.unstubAllEnvs());

const ARN = 'arn:aws:lambda:us-east-1:123456789012:function:RouteOne';

test('the manifest is given the deployed function as its endpoint', () => {
  const { manifest } = withEndpoint(skill, { RouteOne: { FunctionArn: ARN } });
  expect(manifest.apis.custom).toEqual({ endpoint: { uri: ARN } });
  expect(manifest.publishingInformation).toEqual(skill.manifest.publishingInformation);
});

test('a deploy without outputs stops instead of uploading a skill with no endpoint', () => {
  expect(() => withEndpoint(skill, {})).toThrow('FunctionArn');
});

test.each([undefined, 'amzn1.ask.skill.your-skill-id', 'something-else'])('the skill id %s is refused', (id) => {
  vi.stubEnv('ALEXA_SKILL_ID', id);
  expect(requireSkillId).toThrow('ALEXA_SKILL_ID');
});

test.each(['amzn1.ask.skill', 'amzn1.echo-sdk-ams.app'])('a real %s id is accepted', (prefix) => {
  const id = `${prefix}.01234567-89ab-cdef-0123-456789abcdef`;
  vi.stubEnv('ALEXA_SKILL_ID', id);
  expect(requireSkillId()).toBe(id);
});
