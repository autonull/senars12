import { html, nothing, type TemplateResult } from 'lit';
import type { InputSegment } from '../../core/index';
import { renderSuggestionList, type Suggestion } from './suggestions';

export interface InputContextChip {
  readonly id: string;
  readonly title: string;
}

export interface InputEditorOptions {
  readonly textareaValue: string;
  readonly placeholder: string;
  readonly showSuggestions: boolean;
  readonly suggestions: readonly Suggestion[];
  readonly suggestionIndex: number;
  readonly contexts: readonly InputContextChip[];
  readonly decomposition: readonly InputSegment[];
  readonly onInput: (event: Event) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
  readonly onApplySuggestion: (suggestion: Suggestion) => void;
  readonly onHoverSuggestion: (index: number) => void;
  readonly onRemoveContext: (id: string) => void;
}

const renderDecomposition = (
  decomposition: readonly InputSegment[]
): TemplateResult | typeof nothing => {
  const show =
    decomposition.length > 1 ||
    (decomposition[0] !== undefined && decomposition[0].kind !== 'claim');
  if (!show) return nothing;
  return html`
    <div class="decomposition" aria-label="Extracted input structure">
      ${decomposition.map(
        (segment) => html`
          <span class="segment" data-kind=${segment.kind}>
            <span class="segment-kind">${segment.kind}</span>${segment.text}
          </span>
        `
      )}
    </div>
  `;
};

export const renderInputEditor = ({
  textareaValue,
  placeholder,
  showSuggestions,
  suggestions,
  suggestionIndex,
  contexts,
  decomposition,
  onInput,
  onKeyDown,
  onFocus,
  onBlur,
  onApplySuggestion,
  onHoverSuggestion,
  onRemoveContext,
}: InputEditorOptions): TemplateResult => html`
  <div class="input-wrapper">
    ${
      showSuggestions
        ? renderSuggestionList({
            suggestions,
            suggestionIndex,
            onApply: onApplySuggestion,
            onHover: onHoverSuggestion,
          })
        : nothing
    }
    ${
      contexts.length
        ? html`
            <div class="contexts">
              <span class="context-label">↳ Context</span>
              ${contexts.map(
                ({ id, title }) => html`
                  <span class="context">
                    <span class="context-title">${title}</span>
                    <button
                      class="context-clear"
                      title="Remove context"
                      @click=${() => onRemoveContext(id)}
                    >
                      ×
                    </button>
                  </span>
                `
              )}
            </div>
          `
        : nothing
    }
    <textarea
      class="chat-input"
      placeholder=${placeholder}
      .value=${textareaValue}
      @keydown=${onKeyDown}
      @focus=${onFocus}
      @blur=${onBlur}
      @input=${onInput}
    ></textarea>
    ${renderDecomposition(decomposition)}
  </div>
`;
