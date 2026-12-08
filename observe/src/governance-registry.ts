/**
 * Observe-local governance artifact registry.
 *
 * Observe registers its own governance artifacts (self-improvement tasks,
 * regression fixtures) to verify bundles against. The senars-side
 * `GovernanceArtifactRegistry` singleton was deleted in the TODO15 S2d
 * absorption (governance kinds became protected repertoire rows); observe's
 * kinds are observe-domain records, so the registry lives here with the
 * same register/getByKind surface its callers use.
 */
export interface GovernanceArtifactRecord {
  artifactId: string;
  kind: string;
  content: unknown;
  version: number;
  createdAt: number;
  createdBy: string;
  immutableByAgent: boolean;
  contentHash: string;
  derivationChain?: string[];
}

class ObserveGovernanceRegistry {
  private readonly byId = new Map<string, GovernanceArtifactRecord>();

  register(artifact: GovernanceArtifactRecord): void {
    this.byId.set(artifact.artifactId, artifact);
  }

  getByKind(kind: string): GovernanceArtifactRecord[] {
    return [...this.byId.values()].filter((a) => a.kind === kind);
  }

  get(artifactId: string): GovernanceArtifactRecord | undefined {
    return this.byId.get(artifactId);
  }
}

export const governanceArtifactRegistry = new ObserveGovernanceRegistry();
