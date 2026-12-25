/** Shared Ollama model-management HTTP call. */

import { envStrOr } from '@senars/config/env';

export interface ModelActionResult {
  success: boolean;
  model: string;
  provider: string;
  error?: string;
}

/** Call an Ollama model endpoint and normalize success/failure into a CLI result. */
export async function callOllamaApi(
  endpoint: string,
  method: 'POST' | 'DELETE',
  body: Record<string, unknown>,
  timeoutMs: number,
  model: string
): Promise<ModelActionResult> {
  try {
    const host = envStrOr('http://localhost:11434', 'OLLAMA_HOST');
    const response = await fetch(`${host}${endpoint}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.ok) return { success: true, model, provider: 'ollama' };
    return { success: false, model, provider: 'ollama', error: await response.text() };
  } catch (e) {
    return {
      success: false,
      model,
      provider: 'ollama',
      error: `${String(e)} — is ollama running? Start it (https://ollama.com) or use the embedded path: set LM_LLAMACPP_MODEL or run \`senars setup --fetch\``,
    };
  }
}
