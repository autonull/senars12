import { stopwatch } from '@senars/util/async';
import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { runProcess } from '../proc';
import {
  calculateScenarioReward,
  generateScenarioSpec,
  runScenario,
  validators,
} from '../scenario-execute';
import { SCENARIO_PROFILES } from '../scenario-profiles';
import { parseVitestJson } from '../vitest-json';
import { type SelfToolsContext, toToolResult, unavailable, withShadowWorktree } from './context';

export const runTestsShadowTool = (ctx: SelfToolsContext): Tool =>
  tool({
    description: 'Run tests in a shadow worktree for validation without affecting main branch.',
    inputSchema: z.strictObject({
      testPath: z.string().optional().describe('Specific test file or directory'),
      worktreeId: z.string().optional().describe('Existing worktree ID to use'),
    }),
    execute: async ({ testPath, worktreeId: existingId }) =>
      toToolResult(
        await withShadowWorktree(ctx, 'test', existingId, async ({ path }) => {
          const args = ['vitest', 'run', '--reporter=json'];
          if (testPath) args.push(testPath);

          const elapsed = stopwatch();
          const { code, stdout } = await runProcess('pnpm', args, { cwd: path });
          const parsed = parseVitestJson(stdout);
          return {
            success: parsed ? Boolean(parsed.success) : code === 0,
            passed: parsed?.numPassedTests ?? 0,
            failed: parsed?.numFailedTests ?? 0,
            total: parsed?.numTotalTests ?? 0,
            duration: elapsed(),
          };
        })
      ),
  });

export const runScenarioShadowTool = ({ deps }: SelfToolsContext): Tool =>
  tool({
    description:
      'Generate a seeded/profiled cognitive scenario and run it against the NAR; reports validator criteria and reward.',
    inputSchema: z.strictObject({
      seed: z.string().describe('Scenario seed/intent'),
      profile: z.enum(SCENARIO_PROFILES).optional().default('auto'),
      worktreeId: z.string().optional().describe('Existing worktree ID to use'),
    }),
    execute: async ({ seed, profile }) => {
      if (!deps.nar) return unavailable('NAR');
      // Real execution path (same runner as the generate_scenarios tool):
      // template spec from seed+profile — `auto` resolves in
      // getProfileDefinition — injected into the live NAR, criteria scored.
      const spec = await generateScenarioSpec(seed, profile);
      const result = await runScenario(deps.nar, spec);
      result.criteria_results = validators.reduce(
        (acc, v) => {
          acc[v.name] = v.validate(result, spec).passed;
          return acc;
        },
        {} as Record<string, boolean>
      );
      const reward = calculateScenarioReward(result, spec);
      deps.rlfpLearner?.reward(reward, `scenario:${spec.name}`);
      return { ...result, reward };
    },
  });
