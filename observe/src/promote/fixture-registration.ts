import { governanceArtifactRegistry } from '@senars/governance/artifacts';
import { hashContent } from '../bundle.js';
import { getLogger } from '../logger.js';

const logger = getLogger('FixtureRegistration');
const REGRESSION_FIXTURE_KIND = 'regression-fixture' as const;

export async function registerRegressionFixture(
  profileName: string,
  fixtureManifest: any
): Promise<void> {
  const artifact = {
    artifactId: `regression-fixture-${profileName}`,
    kind: REGRESSION_FIXTURE_KIND,
    content: { profileName, fixtureManifest, registeredAt: new Date().toISOString() },
    version: 1,
    createdAt: Date.now(),
    createdBy: 'observe-promote' as const,
    immutableByAgent: true,
    contentHash: '',
    derivationChain: [],
  };

  artifact.contentHash = hashContent(JSON.stringify(artifact.content));
  governanceArtifactRegistry.register(artifact as any);
  logger.info('Regression fixture registered', { profileName });
}
