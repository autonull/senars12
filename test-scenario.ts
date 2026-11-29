import { createNAR } from '@senars/nar';
import { createLMService } from '@senars/lm';
import { createSeNARSRegistry } from '@senars/lm';

async function main() {
  const registry = await createSeNARSRegistry();
  const lmService = createLMService();

  const nar = createNAR({
    providerRegistry: registry,
    lmService,
    persistState: false,
    maxConcepts: 100,
  });

  await nar.start();

  // Add the contradictory beliefs
  await nar.believe('(sensor_A --> sensor_B). %0.9;0.9%');
  await nar.believe('(sensor_B --> sensor_A). %0.1;0.9%');

  console.log('Beliefs after injection:');
  const beliefs = nar.getBeliefs();
  for (const b of beliefs) {
    console.log(' ', b.term.toString(), 'truth:', b.truth?.f, b.truth?.c);
  }

  // Run a few cycles
  await nar.run(10);

  console.log('\nBeliefs after 10 cycles:');
  const beliefs2 = nar.getBeliefs();
  for (const b of beliefs2) {
    console.log(' ', b.term.toString(), 'truth:', b.truth?.f, b.truth?.c);
  }

  // Check for contradictions
  console.log('\nConcepts:');
  const concepts = nar.memory.listConcepts();
  for (const c of concepts) {
    console.log(' ', c.term.toString(), 'beliefs:', c.beliefBag.size);
  }

  await nar.stop();
}

main().catch(console.error);