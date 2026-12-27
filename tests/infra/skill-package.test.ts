import { expect, test } from 'vitest';
import { withEndpoint } from '../../scripts/skill-manifest';
import skill from '../../skill-package/skill.json';

const ARN = 'arn:aws:lambda:us-east-1:123456789012:function:RouteOne';

test('the manifest is given the deployed function as its endpoint', () => {
  const { manifest } = withEndpoint(skill, { RouteOne: { FunctionArn: ARN } });
  expect(manifest.apis.custom).toEqual({ endpoint: { uri: ARN } });
  expect(manifest.publishingInformation).toEqual(skill.manifest.publishingInformation);
});

test('a deploy without outputs stops instead of uploading a skill with no endpoint', () => {
  expect(() => withEndpoint(skill, {})).toThrow('FunctionArn');
});
