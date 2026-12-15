import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

const ICONS: Record<string, string> = {
  // Navigation
  chevronLeft:
    '<path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  chevronRight:
    '<path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  chevronUp:
    '<path d="M18 15l-6-6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  chevronDown:
    '<path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  arrowLeft:
    '<path d="M18 12H6M6 12l6-6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  arrowRight:
    '<path d="M6 12h12M18 12l-6 6-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  arrowUp:
    '<path d="M12 18V6M12 6l-6 6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  arrowDown:
    '<path d="M12 6v12M12 18l-6-6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',

  // Actions
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  minus:
    '<path d="M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  close:
    '<path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  check:
    '<path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  x: '<path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',

  // UI
  search:
    '<circle cx="11" cy="11" r="8" stroke="currentColor" stroke-width="2" fill="none"/><path d="M21 21l-4.35-4.35" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  settings:
    '<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2" fill="none"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 1 4.6 9a1.65 1.65 0 0 1 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 1-.33 1.82V9a1.65 1.65 0 0 1 1.51-1H9a1.65 1.65 0 0 1 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 1 1 1.51 1.65 1.65 0 0 1 1.82.33l.06.06a2 2 0 0 0 2.83 0 2 2 0 0 0 0-2.83l-.06-.06a1.65 1.65 0 0 1-.33-1.82 1.65 1.65 0 0 1 1.51-1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 1-1.51 1z" stroke="currentColor" stroke-width="2" fill="none"/>',
  menu: '<path d="M3 12h18M3 6h18M3 18h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  moreHorizontal:
    '<circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/><circle cx="5" cy="12" r="1" fill="currentColor"/>',
  moreVertical:
    '<circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="19" r="1" fill="currentColor"/><circle cx="12" cy="5" r="1" fill="currentColor"/>',

  // Status
  info: '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 16v-4M12 8h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  success:
    '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 4L12 14.01l-3-3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  warning:
    '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 9v4M12 17h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  error:
    '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><path d="M15 9l-6 6M9 9l6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',

  // Content
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M14 2v6h6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  folder:
    '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" stroke="currentColor" stroke-width="2" fill="none"/>',
  code: '<polyline points="16 18 22 12 16 6" stroke="currentColor" stroke-width="2" fill="none"/><polyline points="8 6 2 12 8 18" stroke="currentColor" stroke-width="2" fill="none"/>',
  terminal:
    '<polyline points="4 17 10 11 4 5" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 19h10" stroke="currentColor" stroke-width="2" fill="none"/>',

  // Data
  database:
    '<ellipse cx="12" cy="5" rx="9" ry="3" stroke="currentColor" stroke-width="2" fill="none"/><path d="M3 5v14a9 3 0 0 0 18 0V5" stroke="currentColor" stroke-width="2" fill="none"/>',
  server:
    '<rect x="2" y="2" width="20" height="8" rx="2" stroke="currentColor" stroke-width="2" fill="none"/><rect x="2" y="14" width="20" height="8" rx="2" stroke="currentColor" stroke-width="2" fill="none"/><line x1="6" y1="6" x2="6.01" y2="6" stroke="currentColor" stroke-width="2"/><line x1="6" y1="18" x2="6.01" y2="18" stroke="currentColor" stroke-width="2"/>',

  // Media
  image:
    '<rect x="3" y="3" width="18" height="18" rx="2" ry="2" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/><path d="M21 15l-5-5L5 21" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  video:
    '<polygon points="23 7 16 12 23 17 23 7" stroke="currentColor" stroke-width="2" fill="none"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2" stroke="currentColor" stroke-width="2" fill="none"/>',

  // Text
  type: '<polyline points="4 7 4 4 20 4 20 7" stroke="currentColor" stroke-width="2" fill="none"/><line x1="9" y1="20" x2="15" y2="20" stroke="currentColor" stroke-width="2"/><line x1="12" y1="4" x2="12" y2="20" stroke="currentColor" stroke-width="2"/>',
  alignLeft:
    '<line x1="3" y1="6" x2="21" y2="6" stroke="currentColor" stroke-width="2"/><line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="2"/><line x1="3" y1="18" x2="15" y2="18" stroke="currentColor" stroke-width="2"/>',
  alignCenter:
    '<line x1="3" y1="6" x2="21" y2="6" stroke="currentColor" stroke-width="2"/><line x1="6" y1="12" x2="18" y2="12" stroke="currentColor" stroke-width="2"/><line x1="6" y1="18" x2="18" y2="18" stroke="currentColor" stroke-width="2"/>',
  alignRight:
    '<line x1="3" y1="6" x2="21" y2="6" stroke="currentColor" stroke-width="2"/><line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="2"/><line x1="9" y1="18" x2="21" y2="18" stroke="currentColor" stroke-width="2"/>',

  // Graph/Network
  gitBranch:
    '<path d="M6 3v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V5" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="9" cy="15" r="2" fill="currentColor"/><path d="M22 9l-3 3 3 3" stroke="currentColor" stroke-width="2" fill="none"/>',
  gitMerge:
    '<path d="M18 19c0 1.1-.9 2-2 2H8c-1.1 0-2-.9-2-2" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="6" cy="19" r="2" fill="currentColor"/><circle cx="18" cy="5" r="2" fill="currentColor"/><path d="M12 7v10" stroke="currentColor" stroke-width="2" fill="none"/>',
  network:
    '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  share:
    '<circle cx="18" cy="5" r="3" fill="currentColor"/><circle cx="6" cy="12" r="3" fill="currentColor"/><circle cx="18" cy="19" r="3" fill="currentColor"/><path d="M8.59 13.51l5.88-5.88M15.47 6.53l5.88 5.88" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};

@customElement('sg-icon')
export class Icon extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    svg {
      @apply block;
    }
    .spin {
      @apply animate-spin;
    }
    .pulse {
      @apply animate-pulse;
    }
  `;

  @property({ type: String }) name = '';
  @property({ type: String }) size: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number = 'md';
  @property({ type: String }) color = 'currentColor';
  @property({ type: Boolean }) spin = false;
  @property({ type: Boolean }) pulse = false;
  @property({ type: String }) customSvg = '';

  private getSize(): string {
    const sizes: Record<string, string> = {
      xs: '12px',
      sm: '16px',
      md: '20px',
      lg: '24px',
      xl: '32px',
    };
    return typeof this.size === 'number' ? `${this.size}px` : (sizes[this.size] ?? '20px');
  }

  override render() {
    const size = this.getSize();
    const classes = {
      spin: this.spin,
      pulse: this.pulse,
    };

    let svgContent = '';
    if (this.customSvg) {
      svgContent = this.customSvg;
    } else if (this.name) {
      const icon = ICONS[this.name as keyof typeof ICONS];
      if (icon) {
        svgContent = icon;
      } else {
        console.warn(`Icon "${this.name}" not found`);
      }
    }

    if (!svgContent) {
      return html``;
    }

    return html`
      <svg
        width=${size}
        height=${size}
        viewBox="0 0 24 24"
        fill="none"
        stroke=${this.color}
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        class=${classMap(classes)}
        aria-hidden="true"
        role="img"
      >
        ${svgContent}
      </svg>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-icon': Icon;
  }
}

export { ICONS };
