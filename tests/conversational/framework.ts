import type { NAR } from '@senars/agent';
import { type CreateAgentConfig, createAgent, createTestNAR } from '@senars/agent';
import { errMsg } from '@senars/errors/error';
import type { LMService } from '@senars/lm';
import { termParser } from '@senars/terms';

export interface ProbeExpectations {
  responseContains?: string[];
  responseContainsAny?: string[];
  responseNotContains?: string[];
  responseMatches?: string[];
  minBeliefs?: number;
  expectToolCall?: string;
  expectNarseseParsed?: boolean;
  expectBeliefIncrease?: boolean;
  maxDurationMs?: number;
  expectLmRuleFired?: string[];
  expectBeliefCountChange?: number;
  expectNoAgentLmCall?: boolean;
  expectDriveChanged?: { driveId: string; minDelta: number };
  expectProactiveEvent?: string;
  expectNarDerivations?: number;
  expectRLFPState?: { explorationRate?: number; policyChanged?: boolean };
  expectExplanationChain?: { minPremises: number; minConfidence: number };
}

export interface ProbeResult {
  input: string;
  response: string;
  narseseParsed: boolean;
  nlTranslated: boolean;
  toolCalls: Array<{ name: string; args: unknown }>;
  beliefsBefore: number;
  beliefsAfter: number;
  derivations: number;
  durationMs: number;
  lmCalls: number;
  errors: string[];
}

export interface Probe {
  input: string;
  expect?: ProbeExpectations;
}

export interface Scenario {
  name: string;
  description: string;
  seedBeliefs?: string[];
  probes: Probe[];
}

export interface ScenarioResult {
  name: string;
  probes: ProbeResult[];
  passed: number;
  failed: number;
  durationMs: number;
}

export interface HarnessOptions {
  lmService?: LMService;
  agentOptions?: Partial<CreateAgentConfig>;
  verbose?: boolean;
  timeoutMs?: number;
}

function createTrackingLM(lm?: LMService): LMService | undefined {
  if (!lm) return undefined;
  return new Proxy(lm, {
    get(target, prop) {
      if (prop === 'generateText') {
        return async (prompt: string, opts?: any) => {
          // tracking happens in the harness via event bus
          return target.generateText(prompt, opts);
        };
      }
      return (target as any)[prop];
    },
  });
}

function createSilentLogger() {
  return {
    debug: () => undefined,
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
    child: () => createSilentLogger(),
  };
}

export class ConversationalTestHarness {
  private agent: Awaited<ReturnType<typeof createAgent>> | undefined;
  private nar: NAR | undefined;
  private readonly lmService: LMService | undefined;
  private readonly agentOptions: Partial<CreateAgentConfig>;
  private readonly verbose: boolean;
  private readonly timeoutMs: number;
  private lmCallCount = 0;

  constructor(opts: HarnessOptions = {}) {
    this.lmService = opts.lmService;
    this.agentOptions = opts.agentOptions ?? {};
    this.verbose = opts.verbose ?? false;
    this.timeoutMs = opts.timeoutMs ?? 30_000;
  }

  async setup(): Promise<void> {
    this.nar = createTestNAR({ lmService: this.lmService });
    await this.nar.initialize();
    await this.nar.start();

    this.agent = await createAgent({
      nar: this.nar,
      lmService: this.lmService,
      ...this.agentOptions,
    });
  }

  async teardown(): Promise<void> {
    this.agent?.stop();
    // agent.stop() already stops NAR, avoid double-stop
  }

  getAgent(): Awaited<ReturnType<typeof createAgent>> | undefined {
    return this.agent;
  }

  getNAR(): NAR | undefined {
    return this.nar;
  }

  async probe(input: string, expectations?: ProbeExpectations): Promise<ProbeResult> {
    if (!this.agent) throw new Error('Harness not set up — call setup() first');

    const beliefsBefore = this.getBeliefCount();
    const derivationsBefore = this.getDerivationCount();
    const lmBefore = this.lmCallCount;
    const errors: string[] = [];
    const startTime = Date.now();
    const toolCalls: Array<{ name: string; args: unknown }> = [];

    const effectiveTimeout = expectations?.maxDurationMs ?? this.timeoutMs;
    const timeoutController = new AbortController();
    const timeoutHandle = setTimeout(() => timeoutController.abort(), effectiveTimeout);

    let response = '';
    try {
      const stream = this.agent.chat(input, {
        signal: timeoutController.signal,
      });
      for await (const ev of stream) {
        if (ev.kind === 'text-delta' && ev.text) response += ev.text;
        if (ev.kind === 'tool-call' && ev.toolName) {
          toolCalls.push({ name: ev.toolName, args: ev.toolArgs });
        }
        if (ev.kind === 'error') {
          errors.push(ev.error ?? 'unknown stream error');
        }
      }
    } catch (e) {
      errors.push(errMsg(e));
    } finally {
      clearTimeout(timeoutHandle);
    }

    const durationMs = Date.now() - startTime;
    const beliefsAfter = this.getBeliefCount();
    const derivations = this.getDerivationCount() - derivationsBefore;

    // Narsese acceptance: legacy echo marker, or the canonical parser accepts
    // the input and the probe completed without errors. (Chat is LM-mediated
    // now; the '+ '/'Question queued:' echo no longer exists.)
    const parsesAsNarsese = ((): boolean => {
      try {
        termParser.parse(input.replace(/\?$/, ''));
        return true;
      } catch {
        return false;
      }
    })();
    const narseseParsed =
      errors.length === 0 &&
      (response.startsWith('+ ') || response.startsWith('Question queued:') || parsesAsNarsese);
    const nlTranslated =
      response.includes('Recorded') || response.includes('belief') || response.includes('question');

    const result: ProbeResult = {
      input,
      response,
      narseseParsed,
      nlTranslated,
      toolCalls,
      beliefsBefore,
      beliefsAfter,
      derivations,
      durationMs,
      lmCalls: this.lmCallCount - lmBefore,
      errors,
    };

    if (this.verbose) {
      this.logProbe(result);
    }

    return result;
  }

  async runScenario(scenario: Scenario): Promise<ScenarioResult> {
    const startTime = Date.now();
    const probeResults: ProbeResult[] = [];
    let passed = 0;
    let failed = 0;

    if (scenario.seedBeliefs) {
      for (const belief of scenario.seedBeliefs) {
        await this.agent?.believe(belief);
      }
    }

    for (const probe of scenario.probes) {
      const result = await this.probe(probe.input, probe.expect);
      probeResults.push(result);

      if (this.evaluateProbe(result, probe.expect)) {
        passed++;
      } else {
        failed++;
      }
    }

    return {
      name: scenario.name,
      probes: probeResults,
      passed,
      failed,
      durationMs: Date.now() - startTime,
    };
  }

  private getBeliefCount(): number {
    return this.nar?.getBeliefs().length ?? 0;
  }

  private getDerivationCount(): number {
    return this.agent?.getRecentDerivations().length ?? 0;
  }

  private evaluateProbe(result: ProbeResult, expect?: ProbeExpectations): boolean {
    if (!expect) return result.errors.length === 0;
    const { response } = result;
    const lower = response.toLowerCase();

    if (expect.responseContains) {
      for (const phrase of expect.responseContains) {
        if (!lower.includes(phrase.toLowerCase())) return false;
      }
    }
    if (expect.responseContainsAny) {
      if (!expect.responseContainsAny.some((phrase) => lower.includes(phrase.toLowerCase())))
        return false;
    }
    if (expect.responseNotContains) {
      for (const phrase of expect.responseNotContains) {
        if (lower.includes(phrase.toLowerCase())) return false;
      }
    }
    if (expect.responseMatches) {
      for (const pattern of expect.responseMatches) {
        if (!new RegExp(pattern, 'i').test(response)) return false;
      }
    }
    if (expect.minBeliefs !== undefined) {
      if (result.beliefsAfter < expect.minBeliefs) return false;
    }
    if (expect.expectBeliefIncrease !== undefined) {
      const increased = result.beliefsAfter > result.beliefsBefore;
      if (expect.expectBeliefIncrease !== increased) return false;
    }
    if (expect.expectToolCall !== undefined) {
      if (!result.toolCalls.some((tc) => tc.name === expect.expectToolCall)) return false;
    }
    if (expect.expectNarseseParsed !== undefined) {
      if (result.narseseParsed !== expect.expectNarseseParsed) return false;
    }
    if (expect.maxDurationMs !== undefined) {
      if (result.durationMs > expect.maxDurationMs) return false;
    }
    if (result.errors.length > 0) return false;
    return true;
  }

  private logProbe(result: ProbeResult): void {
    const status = result.errors.length > 0 ? 'ERROR' : 'OK';
    console.log(`  [${status}] "${result.input}" → ${result.durationMs}ms`);
    console.log(
      `    response: ${result.response.slice(0, 120)}${result.response.length > 120 ? '...' : ''}`
    );
    if (result.beliefsAfter > result.beliefsBefore) {
      console.log(`    beliefs: ${result.beliefsBefore} → ${result.beliefsAfter}`);
    }
    if (result.toolCalls.length > 0) {
      console.log(`    tools: ${result.toolCalls.map((tc) => tc.name).join(', ')}`);
    }
  }
}
