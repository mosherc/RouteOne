const SKILL_ID = /^amzn1\.(ask\.skill|echo-sdk-ams\.app)\.[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function requireSkillId(): string {
  const id = process.env.ALEXA_SKILL_ID;
  if (!id || !SKILL_ID.test(id)) {
    throw new Error('Set ALEXA_SKILL_ID in .env to the skill id from the Alexa developer console.');
  }
  return id;
}

/** The manifest pointing at the function in the CDK outputs. */
export function withEndpoint<M extends { apis: object }>(
  skill: { manifest: M },
  outputs: Record<string, Record<string, string> | undefined>,
) {
  const uri = outputs.RouteOne?.FunctionArn;
  if (!uri) throw new Error('cdk-outputs.json has no FunctionArn. Run the CDK deploy first.');
  return { manifest: { ...skill.manifest, apis: { custom: { endpoint: { uri } } } } };
}
