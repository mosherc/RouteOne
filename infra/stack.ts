import { join } from 'node:path';
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { Distribution, ViewerProtocolPolicy } from 'aws-cdk-lib/aws-cloudfront';
import { S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { AttributeType, Billing, TableV2 } from 'aws-cdk-lib/aws-dynamodb';
import { ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { BlockPublicAccess, Bucket } from 'aws-cdk-lib/aws-s3';
import { BucketDeployment, Source } from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';

const ROOT = join(import.meta.dirname, '..');

export class RouteOneStack extends Stack {
  constructor(scope: Construct, id: string, { skillId, ...props }: StackProps & { skillId: string }) {
    super(scope, id, props);

    const saves = new TableV2(this, 'Saves', {
      partitionKey: { name: 'userId', type: AttributeType.STRING },
      billing: Billing.onDemand(),
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // The clips are in the repo, so the bucket can go when the stack does.
    const audio = new Bucket(this, 'Audio', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });
    const cdn = new Distribution(this, 'AudioCdn', {
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(audio),
        viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
      },
    });
    new BucketDeployment(this, 'AudioFiles', {
      sources: [Source.asset(join(ROOT, 'assets/audio'))],
      destinationBucket: audio,
      distribution: cdn,
    });

    const skill = new NodejsFunction(this, 'Skill', {
      entry: join(ROOT, 'src/alexa/lambda.ts'),
      runtime: Runtime.NODEJS_24_X,
      architecture: Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(7),
      logGroup: new LogGroup(this, 'Logs', {
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: {
        TABLE_NAME: saves.tableName,
        AUDIO_BASE_URL: `https://${cdn.distributionDomainName}`,
        ALEXA_SKILL_ID: skillId,
        NODE_OPTIONS: '--enable-source-maps',
      },
      // Ship the AWS SDK version that was tested, not whichever one Lambda has.
      bundling: { externalModules: [], minify: true, sourceMap: true, sourcesContent: false },
    });
    saves.grant(skill, 'dynamodb:GetItem', 'dynamodb:PutItem');
    skill.addPermission('Alexa', {
      principal: new ServicePrincipal('alexa-appkit.amazon.com'),
      eventSourceToken: skillId,
    });

    new CfnOutput(this, 'FunctionArn', { value: skill.functionArn });
  }
}
