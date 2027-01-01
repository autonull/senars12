import { html, type TemplateResult } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { SLASH_SUGGESTIONS } from '../../core/slash-commands';
export const SLASH_COMMANDS = SLASH_SUGGESTIONS;
export interface Suggestion {
  id: string;
  label: string;
  type: 'slash' | 'mention';
}
interface NodeLabel {
  readonly label?: string;
  readonly term?: string;
}
export const suggestionsFor = (
  text: string,
  cursor: number,
  nodes: ReadonlyMap<string, NodeLabel | undefined>
): Suggestion[] => {
  const before = text.slice(0, cursor);
  const slashPrefix = before.match(/(^|\s)(\/\w*)$/)?.[2];
  if (slashPrefix) {
    const query = slashPrefix.toLowerCase();
    return SLASH_COMMANDS.filter((command) => command.id.startsWith(query)).map((command) => ({
      id: command.id,
      label: command.label,
      type: 'slash' as const,
    }));
  }
  const atPrefix = before.match(/(^|\s)(@\w*)$/)?.[2];
  if (!atPrefix) return [];
  const query = atPrefix.slice(1).toLowerCase();
  return [...nodes.entries()]
    .filter(
      ([, node]) =>
        !!node &&
        (node.label?.toLowerCase().includes(query) || node.term?.toLowerCase().includes(query))
    )
    .slice(0, 10)
    .map(([id, node]) => ({
      id,
      label: node?.term ?? node?.label ?? id,
      type: 'mention' as const,
    }));
};
export const applySuggestionToText = (
  text: string,
  cursor: number,
  suggestion: Suggestion
): string => {
  const before = text.slice(0, cursor);
  const prefix =
    suggestion.type === 'slash'
      ? before.replace(/\/\w*$/, suggestion.id)
      : before.replace(/@\w*$/, `@${suggestion.label} `);
  return prefix + text.slice(cursor);
};
export interface SuggestionListOptions {
  readonly suggestions: readonly Suggestion[];
  readonly suggestionIndex: number;
  readonly onApply: (suggestion: Suggestion) => void;
  readonly onHover: (index: number) => void;
}
export const renderSuggestionList = ({
  suggestions,
  suggestionIndex,
  onApply,
  onHover,
}: SuggestionListOptions): TemplateResult => html`
  <div class="suggestions">
    ${suggestions.map(
      (suggestion, index) => html`
        <div
          class="suggestion ${classMap({ selected: index === suggestionIndex })}"
          @mousedown=${() => onApply(suggestion)}
          @mouseenter=${() => onHover(index)}
        >
          <span class="suggestion-type">${suggestion.type}</span>
          <span>${suggestion.label}</span>
        </div>
      `
    )}
  </div>
`;
