import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import { generateId } from './schema.js';

const logger = getLogger('SourceReputation');

export interface SourceReputationEntry {
  entryId: string;
  sourceId: string;
  sourceType: 'sensor' | 'lm' | 'metta' | 'nar' | 'human' | 'self-repair';
  timestamp: number;
  claim: string;
  verified: boolean;
  verificationMethod:
    | 'cross-check'
    | 'consensus'
    | 'ground-truth'
    | 'self-consistency'
    | 'meta-game';
  confidence: number;
  weight: number;
}

export interface SourceReputation {
  sourceId: string;
  sourceType: SourceReputationEntry['sourceType'];
  totalClaims: number;
  verifiedClaims: number;
  failedClaims: number;
  averageConfidence: number;
  trustScore: number;
  lastUpdated: number;
  reliabilityTier: 'high' | 'medium' | 'low' | 'unreliable';
}

export interface MetaGameResult {
  sourceId: string;
  action: 'trust' | 'verify' | 'distrust';
  payoff: number;
  opponentPayoff: number;
  round: number;
}

const REPUTATION_PATH = '.cache/observe/source-reputation.json';

export async function loadReputations(): Promise<SourceReputation[]> {
  try {
    const content = await fs.readFile(REPUTATION_PATH, 'utf-8');
    return JSON.parse(content) as SourceReputation[];
  } catch {
    return [];
  }
}

export async function saveReputations(reputations: SourceReputation[]): Promise<void> {
  await fs.mkdir(join(REPUTATION_PATH, '..'), { recursive: true });
  await fs.writeFile(REPUTATION_PATH, JSON.stringify(reputations, null, 2));
}

export async function recordSourceClaim(
  sourceId: string,
  sourceType: SourceReputationEntry['sourceType'],
  claim: string,
  verified: boolean,
  verificationMethod: SourceReputationEntry['verificationMethod'],
  confidence: number
): Promise<SourceReputationEntry> {
  const entry: SourceReputationEntry = {
    entryId: generateId(),
    sourceId,
    sourceType,
    timestamp: Date.now(),
    claim,
    verified,
    verificationMethod,
    confidence,
    weight: confidence * (verified ? 1 : -0.5),
  };

  const reputations = await loadReputations();
  let reputation = reputations.find((r) => r.sourceId === sourceId);

  if (!reputation) {
    reputation = {
      sourceId,
      sourceType,
      totalClaims: 0,
      verifiedClaims: 0,
      failedClaims: 0,
      averageConfidence: 0,
      trustScore: 0.5,
      lastUpdated: Date.now(),
      reliabilityTier: 'medium',
    };
    reputations.push(reputation);
  }

  reputation.totalClaims++;
  if (verified) reputation.verifiedClaims++;
  else reputation.failedClaims++;

  reputation.averageConfidence =
    (reputation.averageConfidence * (reputation.totalClaims - 1) + confidence) /
    reputation.totalClaims;
  reputation.trustScore = computeTrustScore(reputation);
  reputation.reliabilityTier = computeReliabilityTier(reputation.trustScore);
  reputation.lastUpdated = Date.now();

  await saveReputations(reputations);
  logger.debug('Recorded source claim', { sourceId, verified, trustScore: reputation.trustScore });

  return entry;
}

function computeTrustScore(reputation: SourceReputation): number {
  if (reputation.totalClaims === 0) return 0.5;

  const verificationRate = reputation.verifiedClaims / reputation.totalClaims;
  const confidenceWeight = reputation.averageConfidence;
  const sampleWeight = Math.min(1, reputation.totalClaims / 100);

  return verificationRate * 0.6 + confidenceWeight * 0.3 + sampleWeight * 0.1;
}

function computeReliabilityTier(trustScore: number): SourceReputation['reliabilityTier'] {
  if (trustScore >= 0.8) return 'high';
  if (trustScore >= 0.5) return 'medium';
  if (trustScore >= 0.2) return 'low';
  return 'unreliable';
}

export async function getSourceReputation(sourceId: string): Promise<SourceReputation | null> {
  const reputations = await loadReputations();
  return reputations.find((r) => r.sourceId === sourceId) ?? null;
}

export async function getAllReputations(): Promise<SourceReputation[]> {
  return loadReputations();
}

export async function getTrustWeight(sourceId: string): Promise<number> {
  const reputation = await getSourceReputation(sourceId);
  return reputation?.trustScore ?? 0.5;
}

export async function getReliabilityTier(
  sourceId: string
): Promise<SourceReputation['reliabilityTier']> {
  const reputation = await getSourceReputation(sourceId);
  return reputation?.reliabilityTier ?? 'medium';
}

export async function downweightUnreliableSources(threshold: number = 0.3): Promise<string[]> {
  const reputations = await loadReputations();
  const downweighted: string[] = [];

  for (const rep of reputations) {
    if (rep.trustScore < threshold && rep.reliabilityTier !== 'unreliable') {
      rep.reliabilityTier = 'unreliable';
      downweighted.push(rep.sourceId);
    }
  }

  if (downweighted.length > 0) {
    await saveReputations(reputations);
    logger.warn('Downweighted unreliable sources', { sources: downweighted });
  }

  return downweighted;
}

/**
 * Self-Meta-Game: The system plays a game against itself to learn
 * which sources to trust by simulating verification outcomes.
 */
export class SelfMetaGame {
  #rounds = 0;
  #payoffMatrix = {
    trust: { trust: 1, verify: 2, distrust: -1 },
    verify: { trust: 0, verify: 0, distrust: -0.5 },
    distrust: { trust: -2, verify: 1, distrust: 0 },
  };

  async playRound(
    sourceId: string,
    actualOutcome: 'trustworthy' | 'untrustworthy'
  ): Promise<MetaGameResult> {
    this.#rounds++;
    const reputation = await getSourceReputation(sourceId);
    const trustScore = reputation?.trustScore ?? 0.5;

    let action: MetaGameResult['action'];
    if (trustScore > 0.7) action = 'trust';
    else if (trustScore > 0.3) action = 'verify';
    else action = 'distrust';

    const opponentAction = actualOutcome === 'trustworthy' ? 'trust' : 'distrust';
    const payoff = this.#payoffMatrix[action][opponentAction];
    const opponentPayoff = this.#payoffMatrix[opponentAction][action];

    const result: MetaGameResult = {
      sourceId,
      action,
      payoff,
      opponentPayoff,
      round: this.#rounds,
    };

    if (payoff > 0) {
      await recordSourceClaim(
        sourceId,
        'self-repair',
        `meta-game round ${this.#rounds}`,
        true,
        'meta-game',
        0.8
      );
    } else {
      await recordSourceClaim(
        sourceId,
        'self-repair',
        `meta-game round ${this.#rounds}`,
        false,
        'meta-game',
        0.3
      );
    }

    return result;
  }

  async simulateVerification(sourceId: string): Promise<boolean> {
    const reputation = await getSourceReputation(sourceId);
    const trustScore = reputation?.trustScore ?? 0.5;
    return Math.random() < trustScore;
  }

  getRoundsPlayed(): number {
    return this.#rounds;
  }

  reset(): void {
    this.#rounds = 0;
  }
}

export const selfMetaGame = new SelfMetaGame();
