import type { Scenario } from '../framework';

const proactiveNotification: Scenario = {
  name: 'proactive-notification',
  description: 'Seeded conflicting beliefs ground penguin answers',
  seedBeliefs: [
    '<bird-->animal>. %1.0;0.9%',
    '<penguin-->bird>. %1.0;0.9%',
    '<penguin-->[fly]>. %0.0;0.9%',
    '<bird-->[fly]>. %0.8;0.9%',
  ],
  probes: [
    {
      input: 'Tell me about penguins',
      expect: {
        responseContainsAny: ['penguin', 'bird', 'fly', 'cannot'],
        maxDurationMs: 120_000,
      },
    },
    {
      input: 'Can penguins fly?',
      expect: {
        responseContainsAny: ['cannot', 'no', 'flightless'],
        maxDurationMs: 120_000,
      },
    },
    {
      input: '(penguin-->[fly])?',
      expect: {
        responseContainsAny: ['penguin', 'fly'],
        maxDurationMs: 120_000,
      },
    },
  ],
};

export default proactiveNotification;
