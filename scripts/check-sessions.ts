#!/usr/bin/env tsx

import { promises as fs } from 'node:fs';

async function main() {
  const content = await fs.readFile('.cache/episodes/2026-12-16.jsonl', 'utf-8');
  const lines = content.trim().split('\n');
  const sessions = new Set();
  let dialogueCount = 0;
  
  for (const line of lines) {
    if (line.includes('dialogue')) {
      dialogueCount++;
      try {
        const ep = JSON.parse(line);
        const content = JSON.parse(ep.content);
        sessions.add(content.sessionId);
      } catch {}
    }
  }
  
  console.log('Total dialogue episodes:', dialogueCount);
  console.log('Unique sessions:', sessions.size);
  
  if (sessions.size >= 20) {
    console.log('✅ Sufficient for Stage B!');
  } else {
    console.log('⚠️  Need more sessions');
  }
}

main().catch(console.error);