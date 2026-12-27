import { App } from 'aws-cdk-lib';
import { requireSkillId } from '../scripts/skill-manifest';
import { RouteOneStack } from './stack';

// The Alexa endpoint for US English is served from us-east-1.
new RouteOneStack(new App(), 'RouteOne', {
  skillId: requireSkillId(),
  env: { region: 'us-east-1', account: process.env.CDK_DEFAULT_ACCOUNT },
});
