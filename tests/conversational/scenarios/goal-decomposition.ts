import type { Scenario } from '../framework';

const goalDecomposition: Scenario = {
  name: 'goal-decomposition',
  description: 'Complex goal → subgoals via lm-goal-decomposition rule',
  seedBeliefs: [
    '<(*, build, house)-->complex_goal>. %1.0;0.9%',
    '<(*, gather, materials)-->(*, build, house)>. %1.0;0.8%',
    '<(*, design, plan)-->(*, build, house)>. %1.0;0.8%',
  ],
  probes: [
    {
      input: 'I want to build a house',
      expect: {
        responseContainsAny: ['goal', 'subgoal', 'plan', 'materials', 'design'],
        maxDurationMs: 120_000,
      },
    },
    {
      input: 'What are the steps to build a house?',
      expect: {
        responseContainsAny: ['gather', 'design', 'build', 'step'],
        maxDurationMs: 120_000,
      },
    },
    {
      input: 'Decompose the goal of building a house',
      expect: {
        responseContainsAny: ['subgoal', 'goal', 'step', 'design', 'materials', 'build'],
        maxDurationMs: 120_000,
      },
    },
  ],
};

export default goalDecomposition;
