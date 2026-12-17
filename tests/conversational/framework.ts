import type { NAR } from '@senars/agent';
import { type CreateAgentConfig, createAgent, createTestNAR } from '@senars/agent';
import { errMsg } from '@senars/errors/error';
import type { LMService } from '@senars/lm';
import { termParser } from '@senars/terms';
import { Truth } from '@senars/kernel/truth';
import { createTask, NEUTRAL_BUDGET } from '@senars/types';

export interface ProbeExpectations {
  responseContains?: string[];
  responseContainsAny?: string[];
  responseNotContains?: string[];
  responseMatches?: string[];
  minBeliefs?: number;
  expectToolCall?: string;
  expectNarseseParsed?: boolean;
  expectBeliefIncrease?: boolean;
  expectBeliefAbsent?: string;
  expectBeliefPresent?: string;
  maxDurationMs?: number;
}

export interface ProbeResult {
  input: string;
  response: string;
  narseseParsed: boolean;
  nlTranslated: boolean;
  toolCalls: Array<{ name: string; args: unknown }>;
  beliefsBefore: number;
  beliefsAfter: number;
  beliefTermsAfter: string[];
  derivations: number;
  durationMs: number;
  lmCalls: number;
  errors: string[];
  ruleFired: string[];
  events: string[];
  driveDeltas: Record<string, number>;
  rlfpPreferencesDelta: number;
  rlfpPolicyChanged: boolean;
}

export interface Probe {
  input: string;
  expect?: ProbeExpectations;
}

export interface Scenario {
  name: string;
  description: string;
  seedBeliefs?: string[];
  /** Seeded as beliefs AND registered via `nar.setConstitution` (gate-checked). */
  constitutionBeliefs?: string[];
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

const TRACKED_LM_METHODS = new Set(['generateText', 'tryGenerateText', 'generateObject', 'stream']);

function createTrackingLM(lm: LMService | undefined, onCall: () => void): LMService | undefined {
  if (!lm) return undefined;
  return new Proxy(lm, {
    get(target, prop) {
      if (typeof prop !== 'string') return (target as any)[prop];
      if (prop === 'getModel') {
        return (...args: any[]) => {
          const model = (target as any).getModel(...args);
          if (!model || typeof model !== 'object') return model;
          return new Proxy(model, {
            get(m, p) {
              if (p === 'doGenerate' || p === 'doStream') {
                return async (...a: any[]) => {
                  onCall();
                  return (m as any)[p](...a);
                };
              }
              const v = (m as any)[p];
              return typeof v === 'function' ? v.bind(m) : v;
            },
          });
        };
      }
      if (!TRACKED_LM_METHODS.has(prop)) return (target as any)[prop];
      if (prop === 'stream') {
        return async function* (...args: any[]) {
          onCall();
          yield* (target as any).stream(...args);
        };
      }
      return async (...args: any[]) => {
        onCall();
        return (target as any)[prop](...args);
      };
    },
  });
}

const taskFromNarsese = (narsese: string) => {
  const sentence = narsese.includes('>.') ? narsese : `${narsese}.`;
  const parsed = termParser.parseTask(sentence);
  if (!parsed?.term) throw new Error(`unparseable constitution belief: ${narsese}`);
  return createTask(parsed.term, 'belief', parsed.truth ?? Truth.NEUTRAL, NEUTRAL_BUDGET);
};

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
  private currentEvents: string[] = [];

  constructor(opts: HarnessOptions = {}) {
    this.lmService = createTrackingLM(opts.lmService, () => this.lmCallCount++);
    this.agentOptions = opts.agentOptions ?? {};
    this.verbose = opts.verbose ?? false;
    this.timeoutMs = opts.timeoutMs ?? 30_000;
  }

  async setup(): Promise<void> {
    this.nar = createTestNAR({ lmService: this.lmService });
    await this.nar.initialize();
    await this.nar.start();

    const bus = this.nar.getSystemEventBus();
    const emit = bus.emit.bind(bus) as (event: string, data?: unknown) => void;
    bus.emit = (event: string, data?: unknown) => {
      this.currentEvents.push(event);
      emit(event, data);
    };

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
    const derivationsBefore = this.agent.getRecentDerivations().length;
    const lmBefore = this.lmCallCount;
    const errors: string[] = [];
    const startTime = Date.now();
    const drivesBefore = this.driveIntensities();
    const prefsBefore = this.nar?.getRLFP()?.preferences.length ?? 0;
    const knobsBefore = JSON.stringify(this.nar?.getRLFP()?.getTunableKnobs() ?? {});
    this.currentEvents = [];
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
    const derivations = Math.max(
      0,
      this.agent.getRecentDerivations().length - derivationsBefore
    );
    const driveDeltas: Record<string, number> = {};
    for (const [id, intensity] of this.driveIntensities()) {
      driveDeltas[id] = intensity - (drivesBefore.get(id) ?? 0);
    }
    const rlfpPreferencesDelta = (this.nar?.getRLFP()?.preferences.length ?? 0) - prefsBefore;
    const rlfpPolicyChanged =
      rlfpPreferencesDelta > 0 ||
      JSON.stringify(this.nar?.getRLFP()?.getTunableKnobs() ?? {}) !== knobsBefore;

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
      beliefTermsAfter: (this.nar?.getBeliefs() ?? []).map((b) => b.term.toString()),
      derivations,
      durationMs,
      lmCalls: this.lmCallCount - lmBefore,
      errors,
      ruleFired: (this.nar?.getModelRuleExecutionLog() ?? [])
        .filter((e) => e.timestamp >= startTime && e.status === 'fired')
        .map((e) => e.ruleId),
      events: [...this.currentEvents],
      driveDeltas,
      rlfpPreferencesDelta,
      rlfpPolicyChanged,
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

    if (scenario.constitutionBeliefs) {
      const clauses = scenario.constitutionBeliefs.map(taskFromNarsese);
      for (const belief of scenario.constitutionBeliefs) {
        await this.agent?.believe(belief);
      }
      this.nar?.setConstitution(clauses);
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

  private driveIntensities(): Map<string, number> {
    const states = this.nar?.getDriveManager()?.getAllStates() ?? [];
    return new Map(states.map((s) => [s.spec.id, s.currentIntensity]));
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
    if (expect.expectBeliefAbsent !== undefined) {
      if (result.beliefTermsAfter.includes(taskFromNarsese(expect.expectBeliefAbsent).term.toString()))
        return false;
    }
    if (expect.expectBeliefPresent !== undefined) {
      if (!result.beliefTermsAfter.includes(taskFromNarsese(expect.expectBeliefPresent).term.toString()))
        return false;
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
    console.log(
      `    lmCalls=${result.lmCalls} derivations=${result.derivations} rules=[${result.ruleFired.join(',')}] events=[${result.events.join(',')}] drives={${Object.entries(result.driveDeltas)
        .map(([k, v]) => `${k}:${v.toFixed(3)}`)
        .join(' ')}}`
    );
    if (result.rlfpPreferencesDelta !== 0 || result.rlfpPolicyChanged) {
      console.log(
        `    rlfp: prefs${result.rlfpPreferencesDelta >= 0 ? '+' : ''}${result.rlfpPreferencesDelta} policyChanged=${result.rlfpPolicyChanged}`
      );
    }
  }
}
