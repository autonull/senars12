import type { Scenario } from '../framework';

const beliefFormation: Scenario = {
  name: 'belief-formation',
  description: 'Narsese belief ingested into NAR, then queried in Narsese',
  probes: [
    {
      input: '<cat-->animal>. %1.0;0.9%',
      expect: {
        expectBeliefPresent: '<cat-->animal>. %1.0;0.9%',
        maxDurationMs: 120_000,
      },
    },
    {
      input: '(cat-->?)?',
      expect: {
        expectNarseseParsed: true,
        maxDurationMs: 120_000,
      },
    },
    {
      input: '(cat-->animal)?',
      expect: {
        responseContainsAny: ['cat', 'animal', 'yes'],
        maxDurationMs: 120_000,
      },
    },
  ],
};

export default beliefFormation;
