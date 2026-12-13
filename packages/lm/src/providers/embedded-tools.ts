/**
 * Text tool-calling protocol for the embedded llama.cpp provider
 * (TODO21 Batch 9) — the embedded wrapper generates plain text through a
 * chat session and cannot emit native AI SDK tool calls, so when the
 * caller passes tools the wrapper:
 *
 *   1. renders a compact catalogue (name, description, argument names)
 *      into the system prompt with a strict reply protocol — a tool call
 *      is exactly one JSON object `{"tool":"<name>","args":{…}}`;
 *   2. parses that object back out of the reply and returns it as a native
 *      `tool-call` part, so the AI SDK executes the caller's ToolSet and
 *      feeds the result back as a `tool` message;
 *   3. renders the whole conversation (user turns, prior tool calls,
 *      tool results) into the next step's prompt.
 *
 * Without this, tools were structurally unreachable on the embedded
 * default path: every historical search firing came through the external
 * llama-server, and the S97 battery caught zero tool calls on an explicit
 * "use web search" request. The parse is deliberately strict — unknown
 * tool names, non-object args, and malformed JSON are plain answers, never
 * guessed calls.
 */
import type {
  LanguageModelV3FunctionTool,
  LanguageModelV3Prompt,
  LanguageModelV3ToolCall,
} from '@ai-sdk/provider';

/** One function tool as the AI SDK hands it to the model (`options.tools`). */
export type EmbeddedToolSpec = LanguageModelV3FunctionTool;

/** A parsed tool call: validated name + JSON-object arguments. */
export interface EmbeddedToolCall {
  readonly toolName: string;
  readonly args: Record<string, unknown>;
}

const argTypeLabel = (prop: unknown): string => {
  if (!prop || typeof prop !== 'object') return 'value';
  const { type, items } = prop as { type?: unknown; items?: { type?: unknown } };
  if (type === 'array') return `${typeof items?.type === 'string' ? items.type : 'value'}[]`;
  return typeof type === 'string' ? type : 'value';
};

const toolArgNames = (tool: EmbeddedToolSpec): string => {
  const schema = tool.inputSchema as { properties?: Record<string, unknown> } | undefined;
  const entries = Object.entries(schema?.properties ?? {});
  if (entries.length === 0) return '';
  // The motor builtin tools all share one positional schema,
  // {"args": string[]}: the nested shape must be spelled out, or the
  // model sends named fields the handlers read as missing (live evidence
  // S102: search fired, handler returned "requires a query", egress fell
  // back despite correct narration).
  if (entries.length === 1 && entries[0]![0] === 'args' && argTypeLabel(entries[0]![1]).endsWith('[]'))
    return ' (args: positional array — send {"args":["…"]})';
  return ` (args: ${entries.map(([name, prop]) => `${name}: ${argTypeLabel(prop)}`).join(', ')})`;
};

/**
 * The system-prompt catalogue: one line per function tool (provider tools
 * have no client-side schema and are skipped), then the reply protocol.
 * Argument *names* only — full JSON schemas for dozens of tools would
 * swamp a small model's context.
 */
export function embeddedToolCatalog(tools: readonly EmbeddedToolSpec[]): string {
  const lines = tools
    .filter((t) => t.type === 'function')
    .map((t) => `- ${t.name}${t.description ? `: ${t.description}` : ''}${toolArgNames(t)}`);
  if (lines.length === 0) return '';
  return [
    'You can call these tools:',
    ...lines,
    'To call a tool, reply with EXACTLY one JSON object and nothing else:',
    '{"tool":"<name>","args":{…}}   — args is a JSON object using the argument names listed above.',
    'If no tool is needed, answer the user normally in plain text.',
  ].join('\n');
}

/** Every `{…}` substring (fenced or inline) worth a JSON.parse attempt, outermost first. */
const jsonCandidates = (text: string): string[] => {
  const candidates: string[] = [];
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  const start = text.indexOf('{');
  if (start >= 0) {
    let depth = 0;
    for (let i = start; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}' && --depth === 0) {
        candidates.push(text.slice(start, i + 1));
        break;
      }
    }
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) candidates.push(trimmed);
  return candidates;
};

/**
 * Parse one strict tool call out of a model reply, or `null` when the reply
 * is a plain answer. Only names the caller offered (`toolNames`) validate —
 * a hallucinated tool is treated as text, never executed.
 */
export function parseEmbeddedToolCall(
  text: string,
  toolNames: ReadonlySet<string>
): EmbeddedToolCall | null {
  for (const candidate of jsonCandidates(text)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(candidate);
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
    const { tool, args } = parsed as { tool?: unknown; args?: unknown };
    if (typeof tool !== 'string' || !toolNames.has(tool)) continue;
    if (args === undefined) return { toolName: tool, args: {} };
    // Positional tools (motor builtins) are often called with a bare
    // string array instead of {"args":[…]} — normalize at this seam
    // rather than hoping the model nests exactly as catalogued (S102
    // live evidence: {"args":["capital of Norway"]}).
    if (Array.isArray(args)) {
      if (args.every((item) => typeof item === 'string'))
        return { toolName: tool, args: { args } };
      continue;
    }
    if (!args || typeof args !== 'object') continue;
    return { toolName: tool, args: args as Record<string, unknown> };
  }
  return null;
}

/** The native AI SDK tool-call part for a parsed call. */
export function embeddedToolCallPart(
  call: EmbeddedToolCall,
  toolCallId: string
): LanguageModelV3ToolCall {
  return {
    type: 'tool-call',
    toolCallId,
    toolName: call.toolName,
    input: JSON.stringify(call.args),
  };
}

const messageText = (content: unknown): string => {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part: { type?: string; text?: string }) => (part.type === 'text' ? part.text : ''))
    .join('');
};

/**
 * Render a tool-mode conversation into the single user turn the chat
 * session receives: user text verbatim, assistant tool calls as
 * `tool <name>(<input>)`, tool results as labelled JSON. System messages
 * are excluded (they ride the session system prompt, catalogue appended).
 */
export function renderEmbeddedToolPrompt(prompt: LanguageModelV3Prompt): string {
  const lines: string[] = [];
  for (const message of prompt) {
    if (message.role === 'system') continue;
    if (message.role === 'user') {
      const text = messageText(message.content).trim();
      if (text) lines.push(text);
    } else if (message.role === 'assistant') {
      for (const part of message.content) {
        if (part.type === 'tool-call') lines.push(`tool ${part.toolName}(${part.input})`);
        else if (part.type === 'text' && part.text.trim()) lines.push(part.text.trim());
      }
    } else if (message.role === 'tool') {
      for (const part of message.content) {
        if (part.type === 'tool-result') {
          const output = part.output as { type?: string; value?: unknown } | undefined;
          const value = output?.value ?? output;
          const rendered =
            typeof value === 'string' ? value : JSON.stringify(value ?? null);
          lines.push(
            `Tool result for ${part.toolName}: ${rendered}${output?.type?.startsWith('error') ? ' (error)' : ''}`
          );
        }
      }
    }
  }
  return lines.join('\n');
}
