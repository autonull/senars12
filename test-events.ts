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

  // Listen to ALL events on the system event bus
  const eventBus = nar.getSystemEventBus();
  let eventCount = 0;
  const eventTypes = new Map<string, number>();
  
  eventBus.on('*', (wrapped: any) => {
    eventCount++;
    const eventName = wrapped?.event || wrapped?.type || 'unknown';
    eventTypes.set(eventName, (eventTypes.get(eventName) || 0) + 1);
    if (eventCount <= 20) {
      console.log(`Event ${eventCount}: ${eventName}`);
    }
  });

  // Add beliefs
  await nar.believe('(sensor_A --> sensor_B). %0.9;0.9%');
  await nar.believe('(sensor_B --> sensor_A). %0.1;0.9%');

  console.log('--- Running 5 cycles ---');
  await nar.run(5);

  console.log(`\nTotal events captured: ${eventCount}`);
  console.log('\nEvent type counts:');
  for (const [type, count] of eventTypes) {
    console.log(`  ${type}: ${count}`);
  }

  await nar.stop();
}

main().catch(console.error);