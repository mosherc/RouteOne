import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { beforeAll, expect, test } from 'vitest';
import { RouteOneStack } from '../../infra/stack';

const SKILL_ID = 'amzn1.ask.skill.test';
let template: Template;

beforeAll(() => {
  const app = new App();
  template = Template.fromStack(
    new RouteOneStack(app, 'RouteOne', { skillId: SKILL_ID, env: { region: 'us-east-1', account: '123456789012' } }),
  );
}, 60_000);

test('the function runs on Node 24, gives up before Alexa does, and knows its settings', () => {
  template.hasResourceProperties('AWS::Lambda::Function', {
    Runtime: 'nodejs24.x',
    Timeout: 7,
    Environment: {
      Variables: Match.objectLike({
        ALEXA_SKILL_ID: SKILL_ID,
        TABLE_NAME: Match.anyValue(),
        AUDIO_BASE_URL: Match.anyValue(),
      }),
    },
  });
});

test('only this Alexa skill may invoke it', () => {
  template.hasResourceProperties('AWS::Lambda::Permission', {
    Action: 'lambda:InvokeFunction',
    Principal: 'alexa-appkit.amazon.com',
    EventSourceToken: SKILL_ID,
  });
});

test('saves are keyed by user, billed on demand, and kept if the stack is deleted', () => {
  template.hasResource('AWS::DynamoDB::GlobalTable', {
    DeletionPolicy: 'Retain',
    Properties: {
      KeySchema: [{ AttributeName: 'userId', KeyType: 'HASH' }],
      BillingMode: 'PAY_PER_REQUEST',
    },
  });
});

test('audio is private in S3 and served by CloudFront', () => {
  template.hasResourceProperties('AWS::S3::Bucket', {
    PublicAccessBlockConfiguration: {
      BlockPublicAcls: true,
      BlockPublicPolicy: true,
      IgnorePublicAcls: true,
      RestrictPublicBuckets: true,
    },
  });
  template.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: { DefaultCacheBehavior: { ViewerProtocolPolicy: 'https-only' } },
  });
  template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
});

test('logs are kept for a month', () => {
  template.hasResourceProperties('AWS::Logs::LogGroup', { RetentionInDays: 30 });
});

test('the function address is available to the skill package', () => {
  expect(Object.keys(template.findOutputs('FunctionArn'))).toEqual(['FunctionArn']);
});
