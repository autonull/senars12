import type { Scenario } from '../framework';

const driveModulation: Scenario = {
  name: 'drive-modulation',
  description: 'Seeded drive-goal beliefs ground responses to curious/urgent inputs',
  seedBeliefs: [
    '<(*, curious, topic)-->learning_goal>. %1.0;0.8%',
    '<(*, urgent, task)-->priority_goal>. %1.0;0.9%',
  ],
  probes: [
    {
      input: 'I am curious about quantum mechanics',
      expect: {
        responseContainsAny: ['curious', 'learn', 'explore', 'quantum'],
        maxDurationMs: 120_000,
      },
    },
    {
      input: 'This is urgent! I need help now!',
      expect: {
        responseContainsAny: ['urgent', 'priority', 'help', 'immediate'],
        maxDurationMs: 120_000,
      },
    },
  ],
};

export default driveModulation;
