#!/usr/bin/env tsx

/**
 * Run automated dialogue sessions to generate EC-1 data for Stage B.
 * Uses the device profile (no LM) for speed.
 */

import { NARBuilder } from '@senars/agent';
import { readDialogueConfig } from '@senars/bin/lib/env-config';
import { EpisodicMemory } from '@senars/memory/episodic';
import { createRuntimeInstance } from '@senars/facade/runtime-instance';
import { cachePath } from '@senars/config';
import { JsonlSessionManager } from '@senars/memory';
import { createSeNARSRegistry } from '@senars/lm';
import { createGateRegistry } from '@senars/governance/gates/GateRegistry';

async function main() {
  const sessions = parseInt(process.env.SESSIONS ?? '25', 10);
  
  const dialogueCfg = readDialogueConfig();
  console.log('DialogueConfig:', JSON.stringify(dialogueCfg, null, 2));

  const registry = createSeNARSRegistry();
  const instance = createRuntimeInstance();
  
  const episodicMemory = new EpisodicMemory({
    enabled: true,
    basePath: cachePath('episodes'),
    retentionDays: 30,
  });

  const builder = NARBuilder.fromProfile('device')
    .withMemory(episodicMemory)
    .withSessionManager(new JsonlSessionManager({ basePath: cachePath('sessions') }))
    .withDialogueCapture(dialogueCfg)
    .withGates(createGateRegistry())
    .withThreadScope(instance.threadScope);

  const { agent } = await builder.build();
  await agent.start();

  const messages = [
    'Hello',
    'How are you',
    'What can you do',
    'Tell me a joke',
    'What is 2+2',
    'Explain AI',
    'How does learning work',
    'What is NLP',
    'Define machine learning',
    'What are neural networks',
    'How do transformers work',
    'What is backpropagation',
    'Explain gradient descent',
    'What is overfitting',
    'What is a loss function',
    'How do embeddings work',
    'What is fine-tuning',
    'Explain RAG',
    'What is few-shot learning',
    'How does in-context learning work',
    'What is reinforcement learning',
    'Explain Q-learning',
    'What is a policy',
    'What is a value function',
    'How does exploration work',
  ];

  console.log(`Running ${sessions} dialogue sessions...\n`);

  for (let i = 0; i < sessions; i++) {
    const msg = messages[i % messages.length]!;
    console.log(`Session ${i + 1}/${sessions} - User: ${msg}`);
    
    let fullResponse = '';
    for await (const chunk of agent.chat(msg)) {
      fullResponse += chunk.text ?? '';
    }
    console.log(`  Bot: ${fullResponse.substring(0, 60)}...`);
  }

  console.log('\n=== Episodes ===');
  const episodes = await episodicMemory.getEpisodes({ type: 'dialogue', limit: 1000 });
  console.log(`Dialogue episodes: ${episodes.length}`);
  
  // Count unique sessions
  const sessionIds = new Set(episodes.map((e: { content: string }) => {
    try {
      const content = JSON.parse(e.content);
      return content.sessionId;
    } catch {
      return null;
    }
  }));
  console.log(`Unique sessions: ${sessionIds.size}`);

  await agent.stop();
  
  if (sessionIds.size >= 20) {
    console.log('\n✅ Sufficient sessions generated for Stage B!');
  } else {
    console.log('\n⚠️  Need more sessions. Run again with SESSIONS=25');
    process.exit(1);
  }
}

main().catch(console.error);