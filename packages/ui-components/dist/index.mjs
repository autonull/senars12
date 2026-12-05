import { createIdRegistry, createIdRegistry as createIdRegistry$1 } from "@senars/ui-contract/core";
import { defineCatalog } from "@senars/ui-contract/framework";
import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { signal } from "@preact/signals";
import DOMPurify from "isomorphic-dompurify";
import { marked } from "marked";
export * from "@senars/ui-contract/framework";
// \0@oxc-project+runtime@0.160.0/helpers/esm/decorate.js
function __decorate(decorators, target, key, desc) {
	var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
	if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
	else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
	return c > 3 && r && Object.defineProperty(target, key, r), r;
}
// src/framework/aspect-panel.ts
let AspectPanel = class AspectPanel extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.aspects = [];
		this.activeId = "";
		this.title = "Aspects";
		this.orientation = "vertical";
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .aspect-panel {
      @apply flex flex-col h-full;
    }
    .header {
      @apply px-4 py-3 border-b border-gray-200 dark:border-gray-700;
    }
    .title {
      @apply text-lg font-semibold text-gray-900 dark:text-white;
    }
    .aspects {
      @apply flex-1 overflow-auto divide-y divide-gray-200 dark:divide-gray-700;
    }
    .aspect {
      @apply flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors
             hover:bg-gray-50 dark:hover:bg-gray-800;
    }
    .aspect.active {
      @apply bg-blue-50 dark:bg-blue-900/20;
    }
    .aspect-icon {
      @apply w-10 h-10 flex items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800;
    }
    .aspect-icon.active {
      @apply bg-blue-100 dark:bg-blue-900/30;
    }
    .aspect-content {
      @apply flex-1 min-w-0;
    }
    .aspect-name {
      @apply font-medium text-gray-900 dark:text-white truncate;
    }
    .aspect-badge {
      @apply flex-shrink-0 px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300;
    }
  `;
	}
	handleClick(aspect) {
		this.activeId = aspect.id;
		this.dispatchEvent(new CustomEvent("sg-change", {
			detail: aspect,
			composed: true
		}));
	}
	render() {
		return html`
      <div class="aspect-panel">
        <div class="header">
          <h2 class="title">${this.title}</h2>
        </div>
        <div class="aspects" role="tablist" aria-orientation=${this.orientation}>
          ${this.aspects.map((aspect) => html`
              <button
                class="aspect ${classMap({ active: this.activeId === aspect.id })}"
                role="tab"
                aria-selected=${this.activeId === aspect.id}
                @click=${() => this.handleClick(aspect)}
              >
                <div class="aspect-icon ${classMap({ active: this.activeId === aspect.id })}">
                  ${aspect.icon ? html`<sg-icon name=${aspect.icon} size="md" style="color: ${this.activeId === aspect.id ? "var(--color-primary)" : "var(--color-text-secondary)"}"></sg-icon>` : ""}
                </div>
                <div class="aspect-content">
                  <div class="aspect-name">${aspect.name}</div>
                </div>
                ${aspect.badge !== void 0 ? html`<span class="aspect-badge">${aspect.badge}</span>` : ""}
              </button>
            `)}
        </div>
      </div>
    `;
	}
};
__decorate([property({ type: Array })], AspectPanel.prototype, "aspects", void 0);
__decorate([property({ type: String })], AspectPanel.prototype, "activeId", void 0);
__decorate([property({ type: String })], AspectPanel.prototype, "title", void 0);
__decorate([property({ type: String })], AspectPanel.prototype, "orientation", void 0);
AspectPanel = __decorate([customElement("sg-aspect-panel")], AspectPanel);
// src/framework/composer-focus.ts
let ComposerFocus = class ComposerFocus extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.items = [];
		this.selectedId = "";
		this.title = "Focus";
		this._filter = "";
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .composer-focus {
      @apply flex flex-col h-full;
    }
    .header {
      @apply flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700;
    }
    .title {
      @apply text-lg font-semibold text-gray-900 dark:text-white;
    }
    .count {
      @apply text-sm text-gray-500 dark:text-gray-400;
    }
    .list {
      @apply flex-1 overflow-auto divide-y divide-gray-200 dark:divide-gray-700;
    }
    .item {
      @apply px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors;
    }
    .item.selected {
      @apply bg-blue-50 dark:bg-blue-900/20;
    }
    .item-header {
      @apply flex items-start gap-3;
    }
    .item-icon {
      @apply flex-shrink-0 mt-0.5;
    }
    .item-content {
      @apply flex-1 min-w-0;
    }
    .item-title {
      @apply font-medium text-gray-900 dark:text-white truncate;
    }
    .item-description {
      @apply text-sm text-gray-500 dark:text-gray-400 mt-1 truncate;
    }
    .item-type {
      @apply text-xs px-2 py-0.5 rounded-full;
    }
    .type-task {
      @apply bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300;
    }
    .type-file {
      @apply bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300;
    }
    .type-concept {
      @apply bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300;
    }
    .type-note {
      @apply bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300;
    }
    .empty {
      @apply flex flex-col items-center justify-center h-full text-gray-500 dark:text-gray-400 p-8;
    }
  `;
	}
	handleSelect(item) {
		this.selectedId = item.id;
		this.dispatchEvent(new CustomEvent("sg-select", {
			detail: item,
			composed: true
		}));
	}
	get filteredItems() {
		if (!this._filter) return this.items;
		return this.items.filter((i) => i.title.toLowerCase().includes(this._filter.toLowerCase()) || i.description?.toLowerCase().includes(this._filter.toLowerCase()));
	}
	getTypeIcon(type) {
		switch (type) {
			case "task": return "check";
			case "file": return "code";
			case "concept": return "network";
			case "note": return "type";
			default: return "file";
		}
	}
	render() {
		const typeClasses = {
			"type-task": "type-task",
			"type-file": "type-file",
			"type-concept": "type-concept",
			"type-note": "type-note"
		};
		return html`
      <div class="composer-focus">
        <div class="header">
          <h2 class="title">${this.title}</h2>
          <span class="count">${this.filteredItems.length} items</span>
        </div>
        ${this.items.length > 0 ? html`
              <div class="list">
                ${this.filteredItems.map((item) => html`
                    <div
                      class="item ${classMap({ selected: this.selectedId === item.id })}"
                      @click=${() => this.handleSelect(item)}
                    >
                      <div class="item-header">
                        <div class="item-icon">
                          <sg-icon name=${this.getTypeIcon(item.type)} size="sm" style="color: var(--icon-color)"></sg-icon>
                        </div>
                        <div class="item-content">
                          <div class="item-title">${item.title}</div>
                          ${item.description ? html`<div class="item-description">${item.description}</div>` : ""}
                          <span class="item-type ${typeClasses[item.type] || ""}">${item.type}</span>
                        </div>
                      </div>
                    </div>
                  `)}
              </div>
            ` : html`
              <div class="empty">
                <sg-icon name="search" size="xl"></sg-icon>
                <p class="mt-2">No focus items</p>
              </div>
            `}
      </div>
    `;
	}
};
__decorate([property({ type: Array })], ComposerFocus.prototype, "items", void 0);
__decorate([property({ type: String })], ComposerFocus.prototype, "selectedId", void 0);
__decorate([property({ type: String })], ComposerFocus.prototype, "title", void 0);
__decorate([state()], ComposerFocus.prototype, "_filter", void 0);
ComposerFocus = __decorate([customElement("sg-composer-focus")], ComposerFocus);
// src/framework/facet.ts
/** Type guard for lens facets. */
function isLensFacet(facet) {
	return facet.kind === "lens";
}
/** Type guard for layer facets. */
function isLayerFacet(facet) {
	return facet.kind === "layer";
}
/** Type guard for mode facets. */
function isModeFacet(facet) {
	return facet.kind === "mode";
}
/** Type guard for filter facets. */
function isFilterFacet(facet) {
	return facet.kind === "filter";
}
/** Compile a facet catalog definition. */
function defineFacetCatalog(def) {
	return defineCatalog(def);
}
/** Filter facet keys by kind. */
function facetKeysByKind(catalog, kind) {
	return catalog.where((entry) => entry.kind === kind);
}
/** Filter facet keys by gate type. */
function facetKeysByGate(catalog, gateType) {
	return catalog.where((entry) => entry.gate.type === gateType);
}
/** Get facets that are available under the given capability set. */
function availableFacets(catalog, capabilities) {
	return catalog.entries.filter((entry) => {
		if (entry.gate.type === "capability") return capabilities.has(entry.gate.capability);
		return true;
	});
}
/** Create a lens facet descriptor. */
function createLensFacet(id, label, data) {
	const requires = data.requires ?? [];
	const firstCapability = requires[0];
	return {
		id,
		label,
		kind: "lens",
		gate: requires.length > 0 && firstCapability ? {
			type: "capability",
			capability: firstCapability
		} : { type: "none" },
		data,
		facets: data
	};
}
/** Create a layer facet descriptor. */
function createLayerFacet(id, label, data) {
	return {
		id,
		label,
		kind: "layer",
		gate: { type: "none" },
		data,
		facets: data
	};
}
/** Create a mode facet descriptor. */
function createModeFacet(id, label, data) {
	return {
		id,
		label,
		kind: "mode",
		gate: {
			type: "capability",
			capability: data.capability
		},
		data,
		facets: data
	};
}
/** Create a filter facet descriptor. */
function createFilterFacet(id, label, data) {
	return {
		id,
		label,
		kind: "filter",
		gate: { type: "none" },
		data,
		facets: data
	};
}
/** Registry of facets. */
const facetRegistry = /* @__PURE__ */ new Map();
/** Register a facet. */
function registerFacet(facet) {
	if (facetRegistry.has(facet.id)) throw new Error(`Facet with id "${facet.id}" already registered`);
	facetRegistry.set(facet.id, facet);
}
/** Get a facet by id. */
function facetFor(id) {
	return facetRegistry.get(id);
}
/** All registered facets. */
function getFacets() {
	return [...facetRegistry.values()];
}
/** All facet ids. */
function facetIds() {
	return [...facetRegistry.keys()];
}
/** Reset facet registry (for testing). */
function resetFacets() {
	facetRegistry.clear();
}
// src/framework/surface.ts
/**
* Surface — the one mountable concept.
*
* A surface is a custom element with placement and presentation metadata.
* Placement and presentation are parameters, so overlay/panel/renderer/viewport
* collapse into one concept with one registry and one mount path.
*
* This replaces SurfaceDescriptor, OverlayDescriptor, PanelDef, RendererDef.
*/
/** The generic surface registry — one registry for all placements. */
const surfaceRegistry = createIdRegistry$1();
/** Register a surface descriptor. */
const registerSurface = (descriptor) => {
	surfaceRegistry.register(descriptor);
};
/** Clear the registry (test-only). */
const resetSurfaces = () => surfaceRegistry.reset();
/** Get a surface descriptor by id. */
const surfaceFor = (id) => surfaceRegistry.get(id);
/** All registered surfaces, in registration order. */
const getSurfaces = () => surfaceRegistry.all();
/** Filter surfaces by a predicate on the descriptor. */
const surfacesWhere = (predicate) => surfaceRegistry.all().filter(predicate);
/** Filter surface ids by a predicate on the descriptor. */
const surfaceIdsWhere = (predicate) => surfaceRegistry.all().filter(predicate).map((d) => d.id);
/** Get surfaces by placement. */
const surfacesByPlacement = (placement) => surfacesWhere((d) => d.placement === placement);
/** Get surface ids by placement. */
const surfaceIdsByPlacement = (placement) => surfaceIdsWhere((d) => d.placement === placement);
/** Compute the custom-element tag for a surface. */
const surfaceTag = (descriptor) => descriptor.tag ?? `s-${descriptor.id}`;
/** Default presentation for a placement. */
const defaultPresentation = (placement) => {
	switch (placement) {
		case "panel": return {
			dock: "right",
			size: 320,
			order: 0
		};
		case "overlay": return {
			modal: false,
			autoFocus: true
		};
		case "viewport": return {};
		case "inline": return {};
		default: return {
			modal: false,
			autoFocus: true
		};
	}
};
/** Merge a descriptor's presentation with placement defaults. */
const resolvedPresentation = (descriptor) => ({
	...defaultPresentation(descriptor.placement),
	...descriptor.presentation
});
// src/framework/validator.ts
/** Default validator — checks id, label, and uniqueness. */
function createDefaultValidator(catalogName) {
	return {
		validateRequired(contribution) {
			const errors = [];
			if (!contribution.id || contribution.id.trim() === "") errors.push({
				catalog: catalogName,
				id: contribution.id ?? "",
				message: "ID is required"
			});
			if (!contribution.label || contribution.label.trim() === "") errors.push({
				catalog: catalogName,
				id: contribution.id,
				message: "Label is required"
			});
			return errors;
		},
		validateCatalog(_contribution) {
			return [];
		},
		validateUnique(_catalog, id, existingCatalogs) {
			for (const [catName, cat] of existingCatalogs) if (cat.has(id)) return {
				catalog: catName,
				id,
				message: `Duplicate ID "${id}" already registered in ${catName}`
			};
			return null;
		}
	};
}
/** Validate a single contribution against its catalog. */
function validateContribution(catalogName, contribution, validator, catalogs) {
	const errors = [];
	errors.push(...validator.validateRequired(contribution));
	errors.push(...validator.validateCatalog(contribution));
	const uniqueError = validator.validateUnique(catalogName, contribution.id, catalogs);
	if (uniqueError) errors.push(uniqueError);
	return errors;
}
/** Validate all contributions in all catalogs. */
function validateAllCatalogs(catalogs) {
	const errors = [];
	for (const [catalogName, catalog] of catalogs) for (const entry of catalog.entries) {
		if ("label" in entry && (!entry.label || entry.label.trim() === "")) errors.push({
			catalog: catalogName,
			id: String(entry.id ?? ""),
			message: "Label is required"
		});
		for (const [otherName, otherCatalog] of catalogs) if (otherName !== catalogName && otherCatalog.has(String(entry.id))) errors.push({
			catalog: catalogName,
			id: String(entry.id),
			message: `Duplicate ID "${entry.id}" already registered in ${otherName}`
		});
	}
	return {
		valid: errors.length === 0,
		errors
	};
}
/** Throw on validation failure. */
function assertValid(errors, context) {
	if (errors.length > 0) {
		const messages = errors.map((e) => `${e.catalog}:${e.id} - ${e.message}`).join("\n");
		throw new Error(`Validation failed${context ? ` (${context})` : ""}\n${messages}`);
	}
}
// src/framework/workspace-hud.ts
let WorkspaceHUD = class WorkspaceHUD extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.metrics = [];
		this.actions = [];
		this.statusItems = [];
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .hud {
      @apply flex flex-col h-full;
    }
    .metrics {
      @apply grid grid-cols-2 gap-3 p-4;
    }
    .metric {
      @apply rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4;
    }
    .metric.warning {
      @apply border-yellow-300 dark:border-yellow-700;
    }
    .metric.critical {
      @apply border-red-300 dark:border-red-700;
    }
    .metric-label {
      @apply text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide;
    }
    .metric-value {
      @apply text-2xl font-mono font-bold text-gray-900 dark:text-white mt-1;
    }
    .metric-trend {
      @apply flex items-center gap-1 mt-1 text-sm;
    }
    .trend-up {
      @apply text-green-600 dark:text-green-400;
    }
    .trend-down {
      @apply text-red-600 dark:text-red-400;
    }
    .actions {
      @apply flex flex-wrap gap-2 p-4 border-t border-gray-200 dark:border-gray-700;
    }
    .status-bar {
      @apply flex items-center justify-between px-4 py-2 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm text-gray-500 dark:text-gray-400;
    }
    .status-item {
      @apply flex items-center gap-2;
    }
    .status-dot {
      @apply w-2 h-2 rounded-full;
    }
    .status-dot.normal {
      @apply bg-green-500;
    }
    .status-dot.warning {
      @apply bg-yellow-500;
    }
    .status-dot.critical {
      @apply bg-red-500;
    }
  `;
	}
	handleAction(action) {
		if (action.disabled) return;
		this.dispatchEvent(new CustomEvent("sg-action", {
			detail: action,
			composed: true
		}));
	}
	render() {
		return html`
      <div class="hud">
        <div class="metrics">
          ${this.metrics.map((metric) => html`
              <div class="metric ${classMap({
			warning: metric.status === "warning",
			critical: metric.status === "critical"
		})}">
                <div class="metric-label">${metric.label}</div>
                <div class="metric-value">${metric.value}${metric.unit ? html`<span class="text-sm font-normal text-gray-500 dark:text-gray-400 ml-1">${metric.unit}</span>` : ""}</div>
                ${metric.trend !== void 0 ? html`
                      <div class="metric-trend ${metric.trend > 0 ? "trend-up" : metric.trend < 0 ? "trend-down" : ""}">
                        <sg-icon name=${metric.trend > 0 ? "chevronUp" : metric.trend < 0 ? "chevronDown" : "minus"} size="xs"></sg-icon>
                        <span>${metric.trend > 0 ? "+" : ""}${metric.trend.toFixed(1)}%</span>
                      </div>
                    ` : ""}
              </div>
            `)}
        </div>
        ${this.actions.length > 0 ? html`
              <div class="actions">
                ${this.actions.map((action) => html`
                    <sg-button
                      variant=${action.variant || "secondary"}
                      size="sm"
                      ?disabled=${action.disabled}
                      @sg-click=${() => this.handleAction(action)}
                    >
                      ${action.icon ? html`<sg-icon name=${action.icon} size="xs"></sg-icon>` : ""}
                      ${action.label}
                    </sg-button>
                  `)}
              </div>
            ` : ""}
        ${this.statusItems.length > 0 ? html`
              <div class="status-bar">
                <div class="flex items-center gap-4">
                  ${this.statusItems.map((item) => html`
                      <div class="status-item">
                        <span class="status-dot ${item.status}"></span>
                        <span>${item.label}</span>
                      </div>
                    `)}
                </div>
              </div>
            ` : ""}
      </div>
    `;
	}
};
__decorate([property({ type: Array })], WorkspaceHUD.prototype, "metrics", void 0);
__decorate([property({ type: Array })], WorkspaceHUD.prototype, "actions", void 0);
__decorate([property({ type: Array })], WorkspaceHUD.prototype, "statusItems", void 0);
WorkspaceHUD = __decorate([customElement("sg-workspace-hud")], WorkspaceHUD);
// src/overlays/artifact.ts
let Artifact = class Artifact extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.showActions = true;
		this._copied = false;
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .artifact {
      @apply rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden;
    }
    .header {
      @apply flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800;
    }
    .title {
      @apply font-medium text-gray-900 dark:text-white truncate;
    }
    .badge {
      @apply text-xs px-2 py-0.5 rounded bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300;
    }
    .content {
      @apply p-4 overflow-auto;
    }
    .code-content {
      @apply font-mono text-sm bg-gray-900 dark:bg-gray-950 rounded-lg p-4 overflow-auto;
    }
    .markdown-content {
      @apply prose prose-sm dark:prose-invert max-w-none;
    }
    .actions {
      @apply flex items-center gap-2 px-4 py-3 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800;
    }
  `;
	}
	copyContent() {
		navigator.clipboard.writeText(this.artifact.content);
		this._copied = true;
		setTimeout(() => this._copied = false, 2e3);
		this.dispatchEvent(new CustomEvent("sg-copy", {
			detail: this.artifact.content,
			composed: true
		}));
	}
	downloadContent() {
		const blob = new Blob([this.artifact.content], { type: "text/plain" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${this.artifact.title}.${this.getExtension()}`;
		a.click();
		URL.revokeObjectURL(url);
		this.dispatchEvent(new CustomEvent("sg-download", {
			detail: this.artifact,
			composed: true
		}));
	}
	getExtension() {
		switch (this.artifact.type) {
			case "code": return this.artifact.language || "txt";
			case "markdown": return "md";
			case "json": return "json";
			default: return "txt";
		}
	}
	render() {
		const contentClasses = {
			"code-content": this.artifact.type === "code",
			"markdown-content": this.artifact.type === "markdown",
			content: true
		};
		return html`
      <div class="artifact">
        <div class="header">
          <div class="flex items-center gap-3">
            <sg-icon name=${this.getIcon()} size="sm"></sg-icon>
            <span class="title">${this.artifact.title}</span>
            <span class="badge">${this.artifact.type}</span>
          </div>
          ${this.showActions ? html`
                <div class="actions">
                  <sg-button variant="ghost" size="sm" @sg-click=${this.copyContent}>
                    <sg-icon name="code" size="xs"></sg-icon>
                    ${this._copied ? "Copied!" : "Copy"}
                  </sg-button>
                  <sg-button variant="ghost" size="sm" @sg-click=${this.downloadContent}>
                    <sg-icon name="download" size="xs"></sg-icon>
                    Download
                  </sg-button>
                </div>
              ` : ""}
        </div>
        <div class=${classMap(contentClasses)}>
          ${this.artifact.type === "code" ? html`<pre><code class="language-${this.artifact.language || ""}">${this.artifact.content}</code></pre>` : this.artifact.type === "markdown" ? html`<div .innerHTML=${this.artifact.content}></div>` : this.artifact.type === "json" ? html`<pre>${JSON.stringify(JSON.parse(this.artifact.content), null, 2)}</pre>` : html`<pre>${this.artifact.content}</pre>`}
        </div>
      </div>
    `;
	}
	getIcon() {
		switch (this.artifact.type) {
			case "code": return "code";
			case "markdown": return "file";
			case "json": return "database";
			case "image": return "image";
			default: return "file";
		}
	}
};
__decorate([property({ type: Object })], Artifact.prototype, "artifact", void 0);
__decorate([property({ type: Boolean })], Artifact.prototype, "showActions", void 0);
__decorate([state()], Artifact.prototype, "_copied", void 0);
Artifact = __decorate([customElement("sg-artifact")], Artifact);
// src/overlays/tool-approval.ts
let ToolApproval = class ToolApproval extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.showParameters = true;
		this._expanded = false;
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .approval {
      @apply rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden;
    }
    .approval.high-risk {
      @apply border-red-300 dark:border-red-700;
    }
    .header {
      @apply flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-700;
    }
    .high-risk .header {
      @apply bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-700;
    }
    .icon {
      @apply flex-shrink-0;
    }
    .info {
      @apply flex-1 min-w-0;
    }
    .name {
      @apply font-medium text-gray-900 dark:text-white;
    }
    .description {
      @apply text-sm text-gray-500 dark:text-gray-400 truncate;
    }
    .risk-badge {
      @apply px-2 py-0.5 rounded-full text-xs font-medium;
    }
    .risk-low {
      @apply bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300;
    }
    .risk-medium {
      @apply bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300;
    }
    .risk-high {
      @apply bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300;
    }
    .params {
      @apply p-4 border-t border-gray-200 dark:border-gray-700;
    }
    .param {
      @apply mb-3 last:mb-0;
    }
    .param-label {
      @apply text-xs font-medium text-gray-500 dark:text-gray-400 mb-1;
    }
    .param-value {
      @apply font-mono text-sm bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded;
    }
    .actions {
      @apply flex items-center justify-end gap-2 px-4 py-3 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800;
    }
    .warning {
      @apply flex items-center gap-2 text-sm text-yellow-700 dark:text-yellow-300 p-3 bg-yellow-50 dark:bg-yellow-900/20 border-t border-yellow-200 dark:border-yellow-800;
    }
  `;
	}
	approve() {
		this.dispatchEvent(new CustomEvent("sg-approve", {
			detail: this.tool,
			composed: true
		}));
	}
	deny() {
		this.dispatchEvent(new CustomEvent("sg-deny", {
			detail: this.tool,
			composed: true
		}));
	}
	toggleExpand() {
		this._expanded = !this._expanded;
	}
	render() {
		const riskClasses = {
			"risk-low": this.tool.riskLevel === "low",
			"risk-medium": this.tool.riskLevel === "medium",
			"risk-high": this.tool.riskLevel === "high"
		};
		const approvalClasses = {
			approval: true,
			"high-risk": this.tool.riskLevel === "high"
		};
		return html`
      <div class=${classMap(approvalClasses)}>
        <div class="header">
          <div class="icon">
            <sg-icon name="terminal" size="md" style="color: var(--icon-color)"></sg-icon>
          </div>
          <div class="info">
            <div class="name">${this.tool.name}</div>
            <div class="description">${this.tool.description}</div>
          </div>
          <span class="risk-badge ${classMap(riskClasses)}">${this.tool.riskLevel}</span>
        </div>
        ${this.showParameters && Object.keys(this.tool.parameters).length > 0 ? html`
              <div class="params">
                <sg-button variant="ghost" size="sm" @sg-click=${this.toggleExpand}>
                  <sg-icon name=${this._expanded ? "chevronUp" : "chevronDown"} size="xs"></sg-icon>
                  Parameters
                </sg-button>
                ${this._expanded ? html`
                      <div class="mt-3 space-y-3">
                        ${Object.entries(this.tool.parameters).map(([key, value]) => html`
                            <div class="param">
                              <div class="param-label">${key}</div>
                              <div class="param-value">${JSON.stringify(value, null, 2)}</div>
                            </div>
                          `)}
                      </div>
                    ` : ""}
              </div>
            ` : ""}
        ${this.tool.requiresConfirmation ? html`
              <div class="warning">
                <sg-icon name="warning" size="sm"></sg-icon>
                <span>This action requires confirmation</span>
              </div>
            ` : ""}
        <div class="actions">
          <sg-button variant="ghost" @sg-click=${this.deny}>Deny</sg-button>
          <sg-button variant=${this.tool.riskLevel === "high" ? "danger" : "primary"} @sg-click=${this.approve}>
            ${this.tool.requiresConfirmation ? "Confirm" : "Approve"}
          </sg-button>
        </div>
      </div>
    `;
	}
};
__decorate([property({ type: Object })], ToolApproval.prototype, "tool", void 0);
__decorate([property({ type: Boolean })], ToolApproval.prototype, "showParameters", void 0);
__decorate([state()], ToolApproval.prototype, "_expanded", void 0);
ToolApproval = __decorate([customElement("sg-tool-approval")], ToolApproval);
// src/primitives/badge.ts
let Badge = class Badge extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.variant = "default";
		this.size = "md";
		this.tone = "solid";
		this.dot = false;
		this.removable = false;
		this.label = "";
	}
	static {
		this.styles = css`
    :host {
      display: inline-flex;
      align-items: center;
    }
    .badge {
      @apply inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium;
    }
    .default {
      @apply bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300;
    }
    .primary {
      @apply bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300;
    }
    .success {
      @apply bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300;
    }
    .warning {
      @apply bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300;
    }
    .danger {
      @apply bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300;
    }
    .info {
      @apply bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300;
    }
    .outline {
      @apply border border-current bg-transparent;
    }
    .dot {
      @apply w-1.5 h-1.5 rounded-full bg-current;
    }
    .sm {
      @apply px-2 py-0 text-[10px] gap-1;
    }
    .lg {
      @apply px-3 py-1 text-sm gap-2;
    }
  `;
	}
	handleRemove(e) {
		e.stopPropagation();
		this.dispatchEvent(new CustomEvent("sg-remove", { composed: true }));
	}
	render() {
		const classes = {
			badge: true,
			[this.variant]: true,
			[this.size]: true,
			outline: this.tone === "outline"
		};
		return html`
      <span class=${classMap(classes)} role="status">
        ${this.dot ? html`<span class="dot" aria-hidden="true"></span>` : ""}
        <span>${this.label || this.textContent?.trim()}</span>
        ${this.removable ? html`<button
              type="button"
              class="ml-1 p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
              aria-label="Remove"
              @click=${this.handleRemove}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
              </svg>
            </button>` : ""}
      </span>
    `;
	}
};
__decorate([property({ type: String })], Badge.prototype, "variant", void 0);
__decorate([property({ type: String })], Badge.prototype, "size", void 0);
__decorate([property({ type: String })], Badge.prototype, "tone", void 0);
__decorate([property({ type: Boolean })], Badge.prototype, "dot", void 0);
__decorate([property({ type: Boolean })], Badge.prototype, "removable", void 0);
__decorate([property({ type: String })], Badge.prototype, "label", void 0);
Badge = __decorate([customElement("sg-badge")], Badge);
// src/primitives/banner.ts
let Banner = class Banner extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.variant = "info";
		this.title = "";
		this.dismissible = false;
		this.open = true;
		this._dismissed = false;
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .banner {
      @apply relative rounded-lg border p-4 flex items-start gap-3;
    }
    .info {
      @apply bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-900/20 dark:border-blue-800 dark:text-blue-300;
    }
    .success {
      @apply bg-green-50 border-green-200 text-green-900 dark:bg-green-900/20 dark:border-green-800 dark:text-green-300;
    }
    .warning {
      @apply bg-yellow-50 border-yellow-200 text-yellow-900 dark:bg-yellow-900/20 dark:border-yellow-800 dark:text-yellow-300;
    }
    .danger {
      @apply bg-red-50 border-red-200 text-red-900 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300;
    }
    .icon {
      @apply flex-shrink-0 mt-0.5;
    }
    .content {
      @apply flex-1 min-w-0;
    }
    .title {
      @apply font-medium text-base;
    }
    .message {
      @apply text-sm mt-1;
    }
    .actions {
      @apply flex items-center gap-2 mt-3;
    }
    .dismiss {
      @apply flex-shrink-0 p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current;
    }
  `;
	}
	dismiss() {
		this._dismissed = true;
		this.open = false;
		this.dispatchEvent(new CustomEvent("sg-dismiss", { composed: true }));
	}
	render() {
		if (this._dismissed || !this.open) return html``;
		const icons = {
			info: "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M12 16v-4M12 8h.01\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
			success: "<path d=\"M22 11.08V12a10 10 0 1 1-5.93-9.14\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M22 4L12 14.01l-3-3\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
			warning: "<path d=\"M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M12 9v4M12 17h.01\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
			danger: "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M15 9l-6 6M9 9l6 6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>"
		};
		const bannerClasses = {
			banner: true,
			[this.variant]: true
		};
		return html`
      <div class=${classMap(bannerClasses)} role="alert">
        <div class="icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            ${icons[this.variant]}
          </svg>
        </div>
        <div class="content">
          ${this.title ? html`<div class="title">${this.title}</div>` : ""}
          <div class="message"><slot></slot></div>
          <div class="actions"><slot name="actions"></slot></div>
        </div>
        ${this.dismissible ? html`
              <button
                type="button"
                class="dismiss"
                aria-label="Dismiss"
                @click=${this.dismiss}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                </svg>
              </button>
            ` : ""}
      </div>
    `;
	}
};
__decorate([property({ type: String })], Banner.prototype, "variant", void 0);
__decorate([property({ type: String })], Banner.prototype, "title", void 0);
__decorate([property({ type: Boolean })], Banner.prototype, "dismissible", void 0);
__decorate([property({
	type: Boolean,
	reflect: true
})], Banner.prototype, "open", void 0);
__decorate([state()], Banner.prototype, "_dismissed", void 0);
Banner = __decorate([customElement("sg-banner")], Banner);
// src/primitives/button.ts
let Button = class Button extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.variant = "primary";
		this.size = "md";
		this.disabled = false;
		this.loading = false;
		this.type = "button";
		this._pressed = signal(false);
	}
	static {
		this.styles = css`
    :host {
      display: inline-flex;
    }
    button {
      @apply inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2
             font-medium transition-colors focus-visible:outline-none
             focus-visible:ring-2 focus-visible:ring-offset-2
             disabled:opacity-50 disabled:cursor-not-allowed;
    }
    .primary {
      @apply bg-blue-600 text-white hover:bg-blue-700 focus-visible:ring-blue-500;
    }
    .secondary {
      @apply bg-gray-100 text-gray-900 hover:bg-gray-200 focus-visible:ring-gray-500 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700;
    }
    .ghost {
      @apply bg-transparent hover:bg-gray-100 focus-visible:ring-gray-500 dark:hover:bg-gray-800;
    }
    .danger {
      @apply bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500;
    }
    .loading {
      @apply relative pr-8;
    }
    .spinner {
      @apply absolute right-3 h-4 w-4 animate-spin text-current;
    }
    .sm {
      @apply px-3 py-1.5 text-sm gap-1.5;
    }
    .lg {
      @apply px-6 py-3 text-lg gap-2.5;
    }
  `;
	}
	render() {
		const classes = {
			[this.variant]: true,
			[this.size]: true,
			loading: this.loading
		};
		return html`
      <button
        type=${this.type}
        class=${classMap(classes)}
        ?disabled=${this.disabled || this.loading}
        @mousedown=${() => this._pressed.value = true}
        @mouseup=${() => this._pressed.value = false}
        @mouseleave=${() => this._pressed.value = false}
        @click=${(e) => this.dispatchEvent(new CustomEvent("sg-click", {
			detail: e,
			composed: true
		}))}
      >
        ${this.loading ? html`<svg class="spinner" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" fill="none" stroke-dasharray="30 60" stroke-linecap="round"/></svg>` : html`<slot></slot>`}
      </button>
    `;
	}
};
__decorate([property({ type: String })], Button.prototype, "variant", void 0);
__decorate([property({ type: String })], Button.prototype, "size", void 0);
__decorate([property({ type: Boolean })], Button.prototype, "disabled", void 0);
__decorate([property({ type: Boolean })], Button.prototype, "loading", void 0);
__decorate([property({ type: String })], Button.prototype, "type", void 0);
Button = __decorate([customElement("sg-button")], Button);
// src/primitives/divider.ts
let Divider = class Divider extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.orientation = "horizontal";
		this.variant = "solid";
		this.thick = false;
		this.label = "";
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .divider {
      @apply border-t border-gray-200 dark:border-gray-700;
    }
    .divider.vertical {
      @apply border-t-0 border-l h-12 w-px my-0 mx-2;
    }
    .divider.dashed {
      @apply border-dashed;
    }
    .divider.dotted {
      @apply border-dotted;
    }
    .divider.thick {
      @apply border-t-2;
    }
    .with-label {
      @apply flex items-center gap-4;
    }
    .with-label .label {
      @apply px-3 text-sm font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap;
    }
    .with-label::before,
    .with-label::after {
      content: '';
      @apply flex-1 border-t border-gray-200 dark:border-gray-700;
    }
    .with-label.vertical {
      @apply flex-col h-12 w-px;
    }
    .with-label.vertical::before,
    .with-label.vertical::after {
      @apply border-t-0 border-l flex-1;
    }
  `;
	}
	render() {
		const isVertical = this.orientation === "vertical";
		const hasLabel = !!this.label;
		const classes = {
			divider: true,
			vertical: isVertical,
			dashed: this.variant === "dashed",
			dotted: this.variant === "dotted",
			thick: this.thick,
			"with-label": hasLabel
		};
		if (hasLabel) return html`
        <div class=${classMap(classes)} role="separator" aria-orientation=${this.orientation}>
          ${!isVertical ? html`<span class="label">${this.label}</span>` : ""}
        </div>
      `;
		return html`<hr class=${classMap(classes)} role="separator" aria-orientation=${this.orientation} />`;
	}
};
__decorate([property({ type: String })], Divider.prototype, "orientation", void 0);
__decorate([property({ type: String })], Divider.prototype, "variant", void 0);
__decorate([property({ type: Boolean })], Divider.prototype, "thick", void 0);
__decorate([property({ type: String })], Divider.prototype, "label", void 0);
Divider = __decorate([customElement("sg-divider")], Divider);
// src/primitives/empty-state.ts
let EmptyState = class EmptyState extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.title = "No data";
		this.description = "";
		this.icon = "file";
		this.actionLabel = "";
		this.actionVariant = "primary";
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .empty-state {
      @apply flex flex-col items-center justify-center text-center py-12 px-4;
    }
    .icon {
      @apply text-gray-300 dark:text-gray-600 mb-4;
    }
    .title {
      @apply text-lg font-medium text-gray-900 dark:text-white mb-1;
    }
    .description {
      @apply text-sm text-gray-500 dark:text-gray-400 max-w-sm mb-4;
    }
    .action {
      @apply mt-4;
    }
  `;
	}
	handleAction() {
		this.dispatchEvent(new CustomEvent("sg-action", { composed: true }));
	}
	render() {
		const icons = {
			file: "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\" ry=\"2\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/><path d=\"M14 2v6h6\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
			folder: "<path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/>",
			search: "<circle cx=\"11\" cy=\"11\" r=\"8\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/><path d=\"M21 21l-4.35-4.35\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\"/>",
			inbox: "<path d=\"M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/><path d=\"M22 12l-10-7L2 12\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/>",
			users: "<path d=\"M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/><circle cx=\"9\" cy=\"7\" r=\"4\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/><path d=\"M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/>",
			code: "<polyline points=\"16 18 22 12 16 6\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/><polyline points=\"8 6 2 12 8 18\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/>",
			database: "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/><path d=\"M3 5v14a9 3 0 0 0 18 0V5\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/>",
			cloud: "<path d=\"M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z\" stroke=\"currentColor\" stroke-width=\"1.5\" fill=\"none\"/>",
			network: "<circle cx=\"12\" cy=\"12\" r=\"3\" fill=\"currentColor\"/><path d=\"M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\"/>"
		};
		const getIcon = (name) => icons[name] ?? icons["file"];
		const svgContent = getIcon(this.icon);
		return html`
      <div class="empty-state">
        <div class="icon" aria-hidden="true">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            ${svgContent}
          </svg>
        </div>
        <h2 class="title">${this.title}</h2>
        ${this.description ? html`<p class="description">${this.description}</p>` : ""}
        ${this.actionLabel ? html`
              <div class="action">
                <sg-button variant=${this.actionVariant} @sg-click=${this.handleAction}>
                  ${this.actionLabel}
                </sg-button>
              </div>
            ` : ""}
        <slot></slot>
      </div>
    `;
	}
};
__decorate([property({ type: String })], EmptyState.prototype, "title", void 0);
__decorate([property({ type: String })], EmptyState.prototype, "description", void 0);
__decorate([property({ type: String })], EmptyState.prototype, "icon", void 0);
__decorate([property({ type: String })], EmptyState.prototype, "actionLabel", void 0);
__decorate([property({ type: String })], EmptyState.prototype, "actionVariant", void 0);
EmptyState = __decorate([customElement("sg-empty-state")], EmptyState);
// src/primitives/icon.ts
const ICONS = {
	chevronLeft: "<path d=\"M15 18l-6-6 6-6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	chevronRight: "<path d=\"M9 6l6 6-6 6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	chevronUp: "<path d=\"M18 15l-6-6-6 6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	chevronDown: "<path d=\"M6 9l6 6 6-6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	arrowLeft: "<path d=\"M18 12H6M6 12l6-6 6 6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	arrowRight: "<path d=\"M6 12h12M18 12l-6 6-6-6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	arrowUp: "<path d=\"M12 18V6M12 6l-6 6 6 6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	arrowDown: "<path d=\"M12 6v12M12 18l-6-6 6-6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	plus: "<path d=\"M12 5v14M5 12h14\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	minus: "<path d=\"M5 12h14\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	close: "<path d=\"M18 6L6 18M6 6l12 12\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	check: "<path d=\"M20 6L9 17l-5-5\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	x: "<path d=\"M18 6L6 18M6 6l12 12\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	search: "<circle cx=\"11\" cy=\"11\" r=\"8\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M21 21l-4.35-4.35\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	settings: "<circle cx=\"12\" cy=\"12\" r=\"3\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 1 4.6 9a1.65 1.65 0 0 1 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 1-.33 1.82V9a1.65 1.65 0 0 1 1.51-1H9a1.65 1.65 0 0 1 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 1 1 1.51 1.65 1.65 0 0 1 1.82.33l.06.06a2 2 0 0 0 2.83 0 2 2 0 0 0 0-2.83l-.06-.06a1.65 1.65 0 0 1-.33-1.82 1.65 1.65 0 0 1 1.51-1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 1-1.51 1z\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	menu: "<path d=\"M3 12h18M3 6h18M3 18h18\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	moreHorizontal: "<circle cx=\"12\" cy=\"12\" r=\"1\" fill=\"currentColor\"/><circle cx=\"19\" cy=\"12\" r=\"1\" fill=\"currentColor\"/><circle cx=\"5\" cy=\"12\" r=\"1\" fill=\"currentColor\"/>",
	moreVertical: "<circle cx=\"12\" cy=\"12\" r=\"1\" fill=\"currentColor\"/><circle cx=\"12\" cy=\"19\" r=\"1\" fill=\"currentColor\"/><circle cx=\"12\" cy=\"5\" r=\"1\" fill=\"currentColor\"/>",
	info: "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M12 16v-4M12 8h.01\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	success: "<path d=\"M22 11.08V12a10 10 0 1 1-5.93-9.14\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M22 4L12 14.01l-3-3\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	warning: "<path d=\"M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M12 9v4M12 17h.01\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	error: "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M15 9l-6 6M9 9l6 6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	file: "<path d=\"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M14 2v6h6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	folder: "<path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	code: "<polyline points=\"16 18 22 12 16 6\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><polyline points=\"8 6 2 12 8 18\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	terminal: "<polyline points=\"4 17 10 11 4 5\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M12 19h10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	database: "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M3 5v14a9 3 0 0 0 18 0V5\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	server: "<rect x=\"2\" y=\"2\" width=\"20\" height=\"8\" rx=\"2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><rect x=\"2\" y=\"14\" width=\"20\" height=\"8\" rx=\"2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"6\" y1=\"6\" x2=\"6.01\" y2=\"6\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"6\" y1=\"18\" x2=\"6.01\" y2=\"18\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	image: "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\" ry=\"2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><circle cx=\"8.5\" cy=\"8.5\" r=\"1.5\" fill=\"currentColor\"/><path d=\"M21 15l-5-5L5 21\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	video: "<polygon points=\"23 7 16 12 23 17 23 7\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><rect x=\"1\" y=\"5\" width=\"15\" height=\"14\" rx=\"2\" ry=\"2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	type: "<polyline points=\"4 7 4 4 20 4 20 7\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"9\" y1=\"20\" x2=\"15\" y2=\"20\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"12\" y1=\"4\" x2=\"12\" y2=\"20\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	alignLeft: "<line x1=\"3\" y1=\"6\" x2=\"21\" y2=\"6\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"3\" y1=\"12\" x2=\"21\" y2=\"12\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"3\" y1=\"18\" x2=\"15\" y2=\"18\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	alignCenter: "<line x1=\"3\" y1=\"6\" x2=\"21\" y2=\"6\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"6\" y1=\"12\" x2=\"18\" y2=\"12\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"6\" y1=\"18\" x2=\"18\" y2=\"18\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	alignRight: "<line x1=\"3\" y1=\"6\" x2=\"21\" y2=\"6\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"3\" y1=\"12\" x2=\"21\" y2=\"12\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"9\" y1=\"18\" x2=\"21\" y2=\"18\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	gitBranch: "<path d=\"M6 3v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V5\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><circle cx=\"9\" cy=\"15\" r=\"2\" fill=\"currentColor\"/><path d=\"M22 9l-3 3 3 3\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	gitMerge: "<path d=\"M18 19c0 1.1-.9 2-2 2H8c-1.1 0-2-.9-2-2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><circle cx=\"6\" cy=\"19\" r=\"2\" fill=\"currentColor\"/><circle cx=\"18\" cy=\"5\" r=\"2\" fill=\"currentColor\"/><path d=\"M12 7v10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	network: "<circle cx=\"12\" cy=\"12\" r=\"3\" fill=\"currentColor\"/><path d=\"M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	share: "<circle cx=\"18\" cy=\"5\" r=\"3\" fill=\"currentColor\"/><circle cx=\"6\" cy=\"12\" r=\"3\" fill=\"currentColor\"/><circle cx=\"18\" cy=\"19\" r=\"3\" fill=\"currentColor\"/><path d=\"M8.59 13.51l5.88-5.88M15.47 6.53l5.88 5.88\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>"
};
let Icon = class Icon extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.name = "";
		this.size = "md";
		this.color = "currentColor";
		this.spin = false;
		this.pulse = false;
		this.customSvg = "";
	}
	static {
		this.styles = css`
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
	}
	getSize() {
		return typeof this.size === "number" ? `${this.size}px` : {
			xs: "12px",
			sm: "16px",
			md: "20px",
			lg: "24px",
			xl: "32px"
		}[this.size] ?? "20px";
	}
	render() {
		const size = this.getSize();
		const classes = {
			spin: this.spin,
			pulse: this.pulse
		};
		let svgContent = "";
		if (this.customSvg) svgContent = this.customSvg;
		else if (this.name) {
			const icon = ICONS[this.name];
			if (icon) svgContent = icon;
			else console.warn(`Icon "${this.name}" not found`);
		}
		if (!svgContent) return html``;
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
};
__decorate([property({ type: String })], Icon.prototype, "name", void 0);
__decorate([property({ type: String })], Icon.prototype, "size", void 0);
__decorate([property({ type: String })], Icon.prototype, "color", void 0);
__decorate([property({ type: Boolean })], Icon.prototype, "spin", void 0);
__decorate([property({ type: Boolean })], Icon.prototype, "pulse", void 0);
__decorate([property({ type: String })], Icon.prototype, "customSvg", void 0);
Icon = __decorate([customElement("sg-icon")], Icon);
// src/primitives/input.ts
let Input = class Input extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.label = "";
		this.placeholder = "";
		this.type = "text";
		this.value = "";
		this.disabled = false;
		this.required = false;
		this.error = "";
		this.hint = "";
		this.name = "";
		this.autocomplete = "off";
		this.iconLeft = "";
		this.iconRight = "";
		this.minlength = 0;
		this.maxlength = 0;
		this.pattern = "";
		this._focused = false;
		this._value = signal("");
	}
	static {
		this.styles = css`
    :host {
      display: inline-flex;
      flex-direction: column;
      gap: 0.375rem;
      width: 100%;
    }
    .input-wrapper {
      @apply relative flex items-center;
    }
    input,
    textarea {
      @apply w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800
             px-3 py-2 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500
             transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500
             focus-visible:border-transparent disabled:opacity-50 disabled:cursor-not-allowed;
    }
    input:not([type="checkbox"]):not([type="radio"]),
    textarea {
      @apply appearance-none;
    }
    .input-wrapper:has(input:focus-visible),
    .input-wrapper:has(textarea:focus-visible) {
      @apply z-10;
    }
    label {
      @apply text-sm font-medium text-gray-700 dark:text-gray-300;
    }
    .error-message {
      @apply text-sm text-red-600 dark:text-red-400;
    }
    .hint {
      @apply text-sm text-gray-500 dark:text-gray-400;
    }
    .icon {
      @apply absolute inset-y-0 flex items-center pointer-events-none text-gray-400 dark:text-gray-500;
    }
    .icon-left {
      @apply left-3;
      padding-left: 2.5rem;
    }
    .icon-right {
      @apply right-3;
      padding-right: 2.5rem;
    }
    textarea {
      @apply resize-y min-h-[80px];
    }
  `;
	}
	willUpdate(changed) {
		if (changed.has("value") && this._value.value !== this.value) this._value.value = this.value;
	}
	handleInput(e) {
		const target = e.target;
		this._value.value = target.value;
		this.dispatchEvent(new CustomEvent("sg-change", {
			detail: { value: target.value },
			composed: true
		}));
	}
	handleBlur() {
		this._focused = false;
		this.dispatchEvent(new CustomEvent("sg-blur", { composed: true }));
	}
	handleFocus() {
		this._focused = true;
		this.dispatchEvent(new CustomEvent("sg-focus", { composed: true }));
	}
	render() {
		const hasError = !!this.error;
		const wrapperClasses = {
			"input-wrapper": true,
			"focus-within": this._focused
		};
		return html`
      ${this.label ? html`<label for=${this.name}>${this.label}${this.required ? html`<span class="text-red-500" aria-hidden="true">*</span>` : ""}</label>` : ""}
      <div class=${classMap(wrapperClasses)}>
        ${this.iconLeft ? html`<span class="icon icon-left" aria-hidden="true">${this.iconLeft}</span>` : ""}
        ${this.type === "textarea" ? html`<textarea
              id=${this.name}
              name=${this.name}
              .value=${this._value.value}
              placeholder=${this.placeholder}
              ?disabled=${this.disabled}
              ?required=${this.required}
              autocomplete=${this.autocomplete}
              minlength=${this.minlength || void 0}
              maxlength=${this.maxlength || void 0}
              pattern=${this.pattern || void 0}
              aria-invalid=${hasError}
              aria-describedby=${hasError ? `${this.name}-error` : this.hint ? `${this.name}-hint` : void 0}
              @input=${this.handleInput}
              @blur=${this.handleBlur}
              @focus=${this.handleFocus}
            ></textarea>` : html`<input
              type=${this.type}
              id=${this.name}
              name=${this.name}
              .value=${this._value.value}
              placeholder=${this.placeholder}
              ?disabled=${this.disabled}
              ?required=${this.required}
              autocomplete=${this.autocomplete}
              minlength=${this.minlength || void 0}
              maxlength=${this.maxlength || void 0}
              pattern=${this.pattern || void 0}
              aria-invalid=${hasError}
              aria-describedby=${hasError ? `${this.name}-error` : this.hint ? `${this.name}-hint` : void 0}
              @input=${this.handleInput}
              @blur=${this.handleBlur}
              @focus=${this.handleFocus}
            />`}
        ${this.iconRight ? html`<span class="icon icon-right" aria-hidden="true">${this.iconRight}</span>` : ""}
      </div>
      ${hasError ? html`<p id=${`${this.name}-error`} class="error-message" role="alert">${this.error}</p>` : ""}
      ${!hasError && this.hint ? html`<p id=${`${this.name}-hint`} class="hint">${this.hint}</p>` : ""}
    `;
	}
};
__decorate([property({ type: String })], Input.prototype, "label", void 0);
__decorate([property({ type: String })], Input.prototype, "placeholder", void 0);
__decorate([property({ type: String })], Input.prototype, "type", void 0);
__decorate([property({ type: String })], Input.prototype, "value", void 0);
__decorate([property({ type: Boolean })], Input.prototype, "disabled", void 0);
__decorate([property({ type: Boolean })], Input.prototype, "required", void 0);
__decorate([property({ type: String })], Input.prototype, "error", void 0);
__decorate([property({ type: String })], Input.prototype, "hint", void 0);
__decorate([property({ type: String })], Input.prototype, "name", void 0);
__decorate([property({ type: String })], Input.prototype, "autocomplete", void 0);
__decorate([property({ type: String })], Input.prototype, "iconLeft", void 0);
__decorate([property({ type: String })], Input.prototype, "iconRight", void 0);
__decorate([property({ type: Number })], Input.prototype, "minlength", void 0);
__decorate([property({ type: Number })], Input.prototype, "maxlength", void 0);
__decorate([property({ type: String })], Input.prototype, "pattern", void 0);
__decorate([state()], Input.prototype, "_focused", void 0);
Input = __decorate([customElement("sg-input")], Input);
// src/primitives/panel.ts
let Panel = class Panel extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.variant = "default";
		this.title = "";
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .panel {
      @apply bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm;
    }
    .panel.elevated {
      @apply shadow-md;
    }
    .panel.outlined {
      @apply border-2;
    }
    .panel.filled {
      @apply bg-gray-50 dark:bg-gray-800 border-none;
    }
    .header {
      @apply px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between;
    }
    .header:empty {
      @apply hidden;
    }
    .title {
      @apply text-lg font-semibold text-gray-900 dark:text-white;
    }
    .content {
      @apply p-4;
    }
    .footer {
      @apply px-4 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-end gap-2;
    }
  `;
	}
	render() {
		const classes = {
			panel: true,
			[this.variant]: true
		};
		return html`
      <div class=${classMap(classes)}>
        ${this.title ? html`<div class="header"><span class="title">${this.title}</span><slot name="header-actions"></slot></div>` : html`<div class="header"><slot name="header-actions"></slot></div>`}
        <div class="content"><slot></slot></div>
        <div class="footer"><slot name="footer"></slot></div>
      </div>
    `;
	}
};
__decorate([property({ type: String })], Panel.prototype, "variant", void 0);
__decorate([property({ type: String })], Panel.prototype, "title", void 0);
Panel = __decorate([customElement("sg-panel")], Panel);
// src/primitives/spinner.ts
let Spinner = class Spinner extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.size = "md";
		this.overlay = false;
		this.label = "Loading";
		this.color = "currentColor";
	}
	static {
		this.styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .spinner {
      @apply animate-spin text-current;
    }
    .spinner-circle {
      @apply stroke-current;
    }
    .sm {
      @apply w-4 h-4;
    }
    .md {
      @apply w-6 h-6;
    }
    .lg {
      @apply w-8 h-8;
    }
    .xl {
      @apply w-12 h-12;
    }
    .overlay {
      @apply fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm;
    }
  `;
	}
	render() {
		const spinnerClasses = {
			spinner: true,
			[this.size]: true
		};
		const svg = html`
      <svg
        class=${classMap(spinnerClasses)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        role="status"
      >
        <circle
          class="spinner-circle"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          stroke-width="3"
          stroke-dasharray="30 60"
          stroke-linecap="round"
          style="color: ${this.color}"
        />
      </svg>
      <span class="sr-only">${this.label}</span>
    `;
		if (this.overlay) return html`<div class="overlay" role="status" aria-live="polite" aria-label=${this.label}>${svg}</div>`;
		return svg;
	}
};
__decorate([property({ type: String })], Spinner.prototype, "size", void 0);
__decorate([property({ type: Boolean })], Spinner.prototype, "overlay", void 0);
__decorate([property({ type: String })], Spinner.prototype, "label", void 0);
__decorate([property({ type: String })], Spinner.prototype, "color", void 0);
Spinner = __decorate([customElement("sg-spinner")], Spinner);
// src/primitives/toolbar.ts
let Toolbar = class Toolbar extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.overflow = false;
		this._overflowOpen = false;
	}
	static {
		this.styles = css`
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .toolbar {
      @apply flex flex-wrap items-center gap-2;
      width: 100%;
    }
    .group {
      @apply flex items-center gap-1.5;
    }
    .group:not(:last-child)::after {
      content: '';
      @apply w-px h-6 bg-gray-200 dark:bg-gray-700 mx-1.5;
    }
    .item {
      @apply flex items-center gap-1.5;
    }
    .spacer {
      @apply flex-1;
    }
    .overflow {
      @apply relative;
    }
    .overflow-menu {
      @apply absolute right-0 top-full z-50 mt-1 min-w-[160px] rounded-lg border border-gray-200 dark:border-gray-700
             bg-white dark:bg-gray-800 shadow-lg py-1 opacity-0 invisible transform translate-y-1
             transition-all duration-150;
    }
    .overflow.open .overflow-menu {
      @apply opacity-100 visible translate-y-0;
    }
    .overflow-item {
      @apply flex w-full items-center gap-2 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300
             hover:bg-gray-100 dark:hover:bg-gray-700;
    }
  `;
	}
	toggleOverflow() {
		this._overflowOpen = !this._overflowOpen;
	}
	handleClickOutside(e) {
		if (this._overflowOpen && !e.target.isConnected) this._overflowOpen = false;
	}
	connectedCallback() {
		super.connectedCallback();
		document.addEventListener("click", this.handleClickOutside);
	}
	disconnectedCallback() {
		super.disconnectedCallback();
		document.removeEventListener("click", this.handleClickOutside);
	}
	render() {
		const overflowItems = Array.from(this.querySelectorAll("[slot]")).filter((c) => c.slot === "overflow");
		return html`
      <div class="toolbar" role="toolbar">
        <div class="group">
          <slot name="start"></slot>
        </div>
        <div class="group">
          <slot></slot>
        </div>
        <div class="group spacer"><slot name="center"></slot></div>
        <div class="group">
          <slot name="end"></slot>
        </div>
        ${this.overflow && overflowItems.length > 0 ? html`
              <div class="group overflow ${this._overflowOpen ? "open" : ""}" @click=${this.toggleOverflow}>
                <button
                  type="button"
                  class="item p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  aria-expanded=${this._overflowOpen}
                  aria-haspopup="true"
                  aria-label="More actions"
                >
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <circle cx="10" cy="10" r="1.5" fill="currentColor"/>
                    <circle cx="10" cy="5" r="1.5" fill="currentColor"/>
                    <circle cx="10" cy="15" r="1.5" fill="currentColor"/>
                  </svg>
                </button>
                <div class="overflow-menu" role="menu">
                  ${overflowItems.map((item) => html`<div class="overflow-item" role="menuitem">${item}</div>`)}
                </div>
              </div>
            ` : ""}
      </div>
    `;
	}
};
__decorate([property({ type: Boolean })], Toolbar.prototype, "overflow", void 0);
__decorate([state()], Toolbar.prototype, "_overflowOpen", void 0);
Toolbar = __decorate([customElement("sg-toolbar")], Toolbar);
// src/primitives/tooltip.ts
let Tooltip = class Tooltip extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.content = "";
		this.position = "top";
		this.delay = 200;
		this.open = false;
		this._timeout = null;
	}
	static {
		this.styles = css`
    :host {
      display: inline-block;
      position: relative;
    }
    .tooltip {
      @apply absolute z-50 px-2 py-1.5 text-xs font-medium text-white bg-gray-900 dark:bg-gray-100 dark:text-gray-900
             rounded shadow-lg whitespace-nowrap pointer-events-none opacity-0 invisible transition-all duration-150;
    }
    .tooltip::before {
      content: '';
      @apply absolute w-0 h-0 border-4 border-transparent;
    }
    .top {
      @apply bottom-full left-1/2 -translate-x-1/2 mb-2;
    }
    .top::before {
      @apply bottom-[-8px] left-1/2 -translate-x-1/2 border-t-gray-900 dark:border-t-gray-100;
    }
    .bottom {
      @apply top-full left-1/2 -translate-x-1/2 mt-2;
    }
    .bottom::before {
      @apply top-[-8px] left-1/2 -translate-x-1/2 border-b-gray-900 dark:border-b-gray-100;
    }
    .left {
      @apply right-full top-1/2 -translate-y-1/2 mr-2;
    }
    .left::before {
      @apply right-[-8px] top-1/2 -translate-y-1/2 border-l-gray-900 dark:border-l-gray-100;
    }
    .right {
      @apply left-full top-1/2 -translate-y-1/2 ml-2;
    }
    .right::before {
      @apply left-[-8px] top-1/2 -translate-y-1/2 border-r-gray-900 dark:border-r-gray-100;
    }
    :host([open]) .tooltip {
      @apply opacity-100 visible;
    }
    :host([open]) .trigger {
      @apply relative z-10;
    }
  `;
	}
	show() {
		if (this._timeout) return;
		this._timeout = setTimeout(() => {
			this.open = true;
			this._timeout = null;
		}, this.delay);
	}
	hide() {
		if (this._timeout) {
			clearTimeout(this._timeout);
			this._timeout = null;
		}
		this.open = false;
	}
	connectedCallback() {
		super.connectedCallback();
		this.addEventListener("mouseenter", this.show);
		this.addEventListener("focusin", this.show);
		this.addEventListener("mouseleave", this.hide);
		this.addEventListener("focusout", this.hide);
	}
	disconnectedCallback() {
		super.disconnectedCallback();
		this.removeEventListener("mouseenter", this.show);
		this.removeEventListener("focusin", this.show);
		this.removeEventListener("mouseleave", this.hide);
		this.removeEventListener("focusout", this.hide);
		if (this._timeout) clearTimeout(this._timeout);
	}
	render() {
		return html`
      <slot class="trigger" @slotchange=${() => {
			this.hide();
		}}></slot>
      <div class="tooltip ${this.position}" role="tooltip">${this.content}</div>
    `;
	}
};
__decorate([property({ type: String })], Tooltip.prototype, "content", void 0);
__decorate([property({ type: String })], Tooltip.prototype, "position", void 0);
__decorate([property({ type: Number })], Tooltip.prototype, "delay", void 0);
__decorate([property({
	type: Boolean,
	reflect: true
})], Tooltip.prototype, "open", void 0);
__decorate([state()], Tooltip.prototype, "_timeout", void 0);
Tooltip = __decorate([customElement("sg-tooltip")], Tooltip);
// src/renderers/notebook.ts
let Notebook = class Notebook extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.cells = [];
		this.editable = true;
		this._editingId = null;
	}
	static {
		this.styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .notebook {
      @apply h-full w-full flex flex-col overflow-auto;
    }
    .cell {
      @apply border-b border-gray-200 dark:border-gray-700 p-4;
    }
    .cell:last-child {
      @apply border-b-0;
    }
    .cell-header {
      @apply flex items-center gap-2 mb-2 text-xs text-gray-500 dark:text-gray-400;
    }
    .cell-type {
      @apply px-2 py-0.5 rounded text-xs font-medium;
    }
    .cell-type.code {
      @apply bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300;
    }
    .cell-type.markdown {
      @apply bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300;
    }
    .cell-status {
      @apply w-2 h-2 rounded-full;
    }
    .cell-status.idle {
      @apply bg-gray-400;
    }
    .cell-status.running {
      @apply bg-yellow-400 animate-pulse;
    }
    .cell-status.success {
      @apply bg-green-400;
    }
    .cell-status.error {
      @apply bg-red-400;
    }
    .cell-content {
      @apply font-mono text-sm;
    }
    .cell-output {
      @apply mt-2 p-3 rounded bg-gray-100 dark:bg-gray-800 font-mono text-sm whitespace-pre-wrap overflow-auto max-h-64;
    }
    .cell-output.error {
      @apply bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300;
    }
    .actions {
      @apply flex items-center gap-1 ml-auto;
    }
  `;
	}
	handleRunCell(cell) {
		this.dispatchEvent(new CustomEvent("sg-run-cell", {
			detail: cell,
			composed: true
		}));
	}
	handleEditCell(cell) {
		this._editingId = cell.id;
		this.requestUpdate();
	}
	handleSaveCell(cell, content) {
		this.dispatchEvent(new CustomEvent("sg-save-cell", {
			detail: {
				...cell,
				content
			},
			composed: true
		}));
		this._editingId = null;
	}
	handleCancelEdit() {
		this._editingId = null;
	}
	render() {
		return html`
      <div class="notebook">
        ${this.cells.map((cell) => html`
            <div class="cell">
              <div class="cell-header">
                <span class="cell-type ${cell.type}">${cell.type}</span>
                ${cell.executionCount !== void 0 ? html`<span>[${cell.executionCount}]</span>` : ""}
                <span class="cell-status ${cell.status || "idle"}" title=${cell.status || "idle"}></span>
                <div class="actions">
                  ${this.editable && this._editingId !== cell.id ? html`
                        <sg-button variant="ghost" size="sm" @sg-click=${() => this.handleEditCell(cell)}>
                          <sg-icon name="code" size="xs"></sg-icon>
                        </sg-button>
                        <sg-button variant="primary" size="sm" @sg-click=${() => this.handleRunCell(cell)}>
                          <sg-icon name="play" size="xs"></sg-icon>
                        </sg-button>
                      ` : this._editingId === cell.id ? html`
                        <sg-button variant="primary" size="sm" @sg-click=${() => this.handleSaveCell(cell, (this.shadowRoot?.querySelector(`#cell-${cell.id}`))?.value || cell.content)}>
                          <sg-icon name="check" size="xs"></sg-icon>
                        </sg-button>
                        <sg-button variant="ghost" size="sm" @sg-click=${this.handleCancelEdit}>
                          <sg-icon name="close" size="xs"></sg-icon>
                        </sg-button>
                      ` : ""}
                </div>
              </div>
              ${this.editable && this._editingId === cell.id ? html`
                    <textarea
                      id="cell-${cell.id}"
                      class="cell-content w-full min-h-[100px] p-2 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                      .value=${cell.content}
                      spellcheck="false"
                    ></textarea>
                  ` : cell.type === "code" ? html`
                    <pre class="cell-content"><code>${cell.content}</code></pre>
                  ` : html`
                    <div class="cell-content prose prose-sm dark:prose-invert max-w-none" .innerHTML=${cell.content}></div>
                  `}
              ${cell.output ? html`
                    <div class="cell-output ${cell.status === "error" ? "error" : ""}">
                      ${typeof cell.output === "string" ? cell.output : JSON.stringify(cell.output, null, 2)}
                    </div>
                  ` : ""}
            </div>
          `)}
        ${this.editable ? html`
              <div class="cell p-4">
                <sg-button variant="secondary" size="sm" @sg-click=${() => this.dispatchEvent(new CustomEvent("sg-add-cell", { composed: true }))}>
                  <sg-icon name="plus" size="sm"></sg-icon>
                  Add Cell
                </sg-button>
              </div>
            ` : ""}
      </div>
    `;
	}
};
__decorate([property({ type: Array })], Notebook.prototype, "cells", void 0);
__decorate([property({ type: Boolean })], Notebook.prototype, "editable", void 0);
__decorate([state()], Notebook.prototype, "_editingId", void 0);
Notebook = __decorate([customElement("sg-notebook")], Notebook);
// src/views/code-view.ts
let CodeView = class CodeView extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.code = "";
		this.language = "typescript";
		this.readOnly = true;
		this.showLineNumbers = true;
		this.highlightLine = 0;
		this.theme = "github-dark";
		this._lines = [];
	}
	static {
		this.styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .code-view {
      @apply h-full w-full flex flex-col;
    }
    .header {
      @apply flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900;
    }
    .language {
      @apply text-sm font-medium text-gray-500 dark:text-gray-400;
    }
    .actions {
      @apply flex items-center gap-2;
    }
    .editor-container {
      @apply flex-1 relative overflow-hidden;
    }
    pre {
      @apply m-0 p-4 overflow-auto text-sm font-mono text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-950;
    }
    code {
      @apply whitespace-pre;
    }
    .line-numbers {
      @apply absolute left-0 top-0 bottom-0 w-12 px-2 text-right text-gray-400 dark:text-gray-500
             border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900
             select-none pointer-events-none;
    }
    .line-number {
      @apply block h-5 leading-5;
    }
    .line-number.current {
      @apply text-blue-500 font-medium;
    }
  `;
	}
	willUpdate(changed) {
		if (changed.has("code")) this._lines = this.code.split("\n");
	}
	copyCode() {
		navigator.clipboard.writeText(this.code);
		this.dispatchEvent(new CustomEvent("sg-copy", { composed: true }));
	}
	render() {
		return html`
      <div class="code-view">
        <div class="header">
          <span class="language">${this.language}</span>
          <div class="actions">
            <sg-button variant="ghost" size="sm" @sg-click=${this.copyCode} aria-label="Copy code">
              <sg-icon name="code" size="sm"></sg-icon>
              <span>Copy</span>
            </sg-button>
            <slot name="actions"></slot>
          </div>
        </div>
        <div class="editor-container">
          ${this.showLineNumbers ? html`
                <div class="line-numbers" aria-hidden="true">
                  ${this._lines.map((_, i) => html`<span class="line-number ${i + 1 === this.highlightLine ? "current" : ""}">${i + 1}</span>`)}
                </div>
              ` : ""}
          <pre><code class="language-${this.language}">${this.code}</code></pre>
        </div>
      </div>
    `;
	}
};
__decorate([property({ type: String })], CodeView.prototype, "code", void 0);
__decorate([property({ type: String })], CodeView.prototype, "language", void 0);
__decorate([property({ type: Boolean })], CodeView.prototype, "readOnly", void 0);
__decorate([property({ type: Boolean })], CodeView.prototype, "showLineNumbers", void 0);
__decorate([property({ type: Number })], CodeView.prototype, "highlightLine", void 0);
__decorate([property({ type: String })], CodeView.prototype, "theme", void 0);
__decorate([state()], CodeView.prototype, "_lines", void 0);
CodeView = __decorate([customElement("sg-code-view")], CodeView);
// src/views/diff-view.ts
let DiffView = class DiffView extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.diff = [];
		this.splitView = false;
		this._stats = {
			added: 0,
			removed: 0
		};
	}
	static {
		this.styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .diff-view {
      @apply h-full w-full flex flex-col;
    }
    .header {
      @apply flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900;
    }
    .stats {
      @apply flex items-center gap-4 text-sm;
    }
    .stat.added {
      @apply text-green-600 dark:text-green-400;
    }
    .stat.removed {
      @apply text-red-600 dark:text-red-400;
    }
    .editor-container {
      @apply flex-1 overflow-auto;
    }
    table {
      @apply w-full border-collapse text-sm font-mono;
    }
    td {
      @apply px-3 py-1;
    }
    .line-number {
      @apply w-12 text-right text-gray-400 dark:text-gray-500 select-none;
    }
    .line-number.blank {
      @apply text-gray-200 dark:text-gray-700;
    }
    .line-content {
      @apply whitespace-pre-wrap;
    }
    .added {
      @apply bg-green-50 dark:bg-green-900/20;
    }
    .removed {
      @apply bg-red-50 dark:bg-red-900/20;
    }
    .added .line-content {
      @apply text-green-800 dark:text-green-300;
    }
    .removed .line-content {
      @apply text-red-800 dark:text-red-300 line-through;
    }
    .unchanged .line-content {
      @apply text-gray-700 dark:text-gray-300;
    }
    .gutter {
      @apply w-8 text-center text-gray-300 dark:text-gray-600 select-none;
    }
  `;
	}
	willUpdate(changed) {
		if (changed.has("diff")) this._stats = this.diff.reduce((acc, line) => {
			if (line.type === "added") acc.added++;
			else if (line.type === "removed") acc.removed++;
			return acc;
		}, {
			added: 0,
			removed: 0
		});
	}
	render() {
		return html`
      <div class="diff-view">
        <div class="header">
          <div class="stats">
            <span class="stat added">+${this._stats.added}</span>
            <span class="stat removed">-${this._stats.removed}</span>
          </div>
          <div class="actions">
            <sg-button variant="ghost" size="sm" @sg-click=${() => this.splitView = !this.splitView}>
              ${this.splitView ? "Unified" : "Split"}
            </sg-button>
            <slot name="actions"></slot>
          </div>
        </div>
        <div class="editor-container">
          <table>
            <tbody>
              ${this.diff.map((line) => html`
                  <tr class=${line.type}>
                    <td class="line-number">${line.oldLineNumber ?? ""}</td>
                    <td class="line-number">${line.newLineNumber ?? ""}</td>
                    <td class="line-content">${line.content || " "}</td>
                  </tr>
                `)}
            </tbody>
          </table>
        </div>
      </div>
    `;
	}
};
__decorate([property({ type: Array })], DiffView.prototype, "diff", void 0);
__decorate([property({ type: Boolean })], DiffView.prototype, "splitView", void 0);
__decorate([state()], DiffView.prototype, "_stats", void 0);
DiffView = __decorate([customElement("sg-diff-view")], DiffView);
// src/views/series-view.ts
let SeriesView = class SeriesView extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.series = [];
		this.labels = [];
		this.type = "line";
		this.stacked = false;
		this.showLegend = true;
		this.showGrid = true;
		this.height = 300;
		this._chart = null;
	}
	static {
		this.styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .series-view {
      @apply h-full w-full;
    }
    .chart-container {
      @apply h-full w-full;
    }
    canvas {
      @apply h-full w-full;
    }
  `;
	}
	async initChart() {
		if (this._chart) this._chart.destroy();
		const { Chart, registerables } = await import("chart.js");
		Chart.register(...registerables);
		const canvas = this.shadowRoot?.querySelector("canvas");
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		const colors = [
			"rgb(59, 130, 246)",
			"rgb(22, 163, 74)",
			"rgb(249, 115, 22)",
			"rgb(236, 72, 153)",
			"rgb(139, 92, 246)",
			"rgb(234, 179, 8)",
			"rgb(20, 184, 166)",
			"rgb(244, 63, 94)"
		];
		const datasets = this.series.map((s, i) => ({
			label: s.label,
			data: s.data,
			borderColor: s.color || colors[i % colors.length],
			backgroundColor: s.color ? `${s.color}33` : `${colors[i % colors.length]}33`,
			fill: this.type === "line",
			tension: .3,
			pointRadius: 3,
			pointHoverRadius: 5
		}));
		this._chart = new Chart(ctx, {
			type: this.type,
			data: {
				labels: this.labels,
				datasets
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				interaction: {
					mode: "index",
					intersect: false
				},
				plugins: {
					legend: {
						display: this.showLegend,
						position: "top",
						labels: {
							usePointStyle: true,
							padding: 20
						}
					},
					tooltip: { enabled: true }
				},
				scales: {
					x: {
						display: true,
						grid: { display: this.showGrid }
					},
					y: {
						display: true,
						grid: { display: this.showGrid },
						beginAtZero: true
					}
				}
			}
		});
	}
	connectedCallback() {
		super.connectedCallback();
		this.initChart();
	}
	disconnectedCallback() {
		super.disconnectedCallback();
		if (this._chart) {
			this._chart.destroy();
			this._chart = null;
		}
	}
	willUpdate(changed) {
		if (changed.has("series") || changed.has("labels") || changed.has("type") || changed.has("stacked")) this.initChart();
	}
	render() {
		return html`
      <div class="series-view">
        <div class="chart-container">
          <canvas></canvas>
        </div>
      </div>
    `;
	}
};
__decorate([property({ type: Array })], SeriesView.prototype, "series", void 0);
__decorate([property({ type: Array })], SeriesView.prototype, "labels", void 0);
__decorate([property({ type: String })], SeriesView.prototype, "type", void 0);
__decorate([property({ type: Boolean })], SeriesView.prototype, "stacked", void 0);
__decorate([property({ type: Boolean })], SeriesView.prototype, "showLegend", void 0);
__decorate([property({ type: Boolean })], SeriesView.prototype, "showGrid", void 0);
__decorate([property({ type: Number })], SeriesView.prototype, "height", void 0);
__decorate([state()], SeriesView.prototype, "_chart", void 0);
SeriesView = __decorate([customElement("sg-series-view")], SeriesView);
// src/views/sparkline.ts
let Sparkline = class Sparkline extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.data = [];
		this.width = 100;
		this.height = 30;
		this.color = "rgb(59, 130, 246)";
		this.fill = true;
		this.value = "";
		this.label = "";
		this.trend = 0;
	}
	static {
		this.styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .sparkline {
      @apply block;
    }
    .sparkline-container {
      @apply relative inline-flex items-end gap-0.5;
    }
    .sparkline-value {
      @apply text-sm font-mono font-medium;
    }
    .sparkline-label {
      @apply text-xs text-gray-500 dark:text-gray-400;
    }
    .sparkline-trend {
      @apply flex items-center gap-1;
    }
    .trend-up {
      @apply text-green-600 dark:text-green-400;
    }
    .trend-down {
      @apply text-red-600 dark:text-red-400;
    }
  `;
	}
	getMinMax() {
		if (this.data.length === 0) return null;
		const max = Math.max(...this.data);
		const min = Math.min(...this.data);
		return {
			min,
			max,
			range: max - min || 1
		};
	}
	getPath(min, range) {
		if (this.data.length < 2) return "";
		return this.data.map((val, i) => {
			const x = i / (this.data.length - 1) * this.width;
			const y = this.height - (val - min) / range * this.height;
			return `${i === 0 ? "M" : "L"} ${x} ${y}`;
		}).join(" ");
	}
	getFillPath(min, range) {
		if (this.data.length < 2) return "";
		const points = this.data.map((val, i) => {
			return {
				x: i / (this.data.length - 1) * this.width,
				y: this.height - (val - min) / range * this.height
			};
		});
		if (points.length === 0) return "";
		const firstPoint = points[0];
		const lastPoint = points[points.length - 1];
		let path = `M ${firstPoint.x} ${this.height}`;
		points.forEach((p) => {
			path += ` L ${p.x} ${p.y}`;
		});
		path += ` L ${lastPoint.x} ${this.height} Z`;
		return path;
	}
	render() {
		const mm = this.getMinMax();
		if (!mm) return html`
        <div class="sparkline-container">
          <svg class="sparkline" width=${this.width} height=${this.height} viewBox="0 0 ${this.width} ${this.height}"></svg>
          <div class="flex flex-col">
            ${this.value ? html`<span class="sparkline-value">${this.value}</span>` : ""}
            ${this.label ? html`<span class="sparkline-label">${this.label}</span>` : ""}
          </div>
        </div>
      `;
		const { min, range } = mm;
		const path = this.getPath(min, range);
		const fillPath = this.getFillPath(min, range);
		const lastX = this.data.length > 1 ? this.width : this.width / 2;
		const lastVal = this.data[this.data.length - 1] ?? 0;
		const lastY = this.height - (lastVal - min) / range * this.height;
		return html`
      <div class="sparkline-container">
        <svg class="sparkline" width=${this.width} height=${this.height} viewBox="0 0 ${this.width} ${this.height}">
          ${this.fill ? html`<path d=${fillPath} fill=${this.color} fill-opacity="0.1" stroke="none"/>` : ""}
          <path d=${path} stroke=${this.color} stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          ${this.data.length > 0 ? html`
                <circle
                  cx=${lastX}
                  cy=${lastY}
                  r="3"
                  fill=${this.color}
                />
              ` : ""}
        </svg>
        <div class="flex flex-col">
          ${this.value ? html`<span class="sparkline-value">${this.value}</span>` : ""}
          ${this.label ? html`<span class="sparkline-label">${this.label}</span>` : ""}
        </div>
        ${this.trend !== 0 ? html`
              <div class="sparkline-trend ${this.trend > 0 ? "trend-up" : "trend-down"}">
                <sg-icon name=${this.trend > 0 ? "chevronUp" : "chevronDown"} size="xs"></sg-icon>
                <span class="text-xs font-medium">${Math.abs(this.trend)}%</span>
              </div>
            ` : ""}
      </div>
    `;
	}
};
__decorate([property({ type: Array })], Sparkline.prototype, "data", void 0);
__decorate([property({ type: Number })], Sparkline.prototype, "width", void 0);
__decorate([property({ type: Number })], Sparkline.prototype, "height", void 0);
__decorate([property({ type: String })], Sparkline.prototype, "color", void 0);
__decorate([property({ type: Boolean })], Sparkline.prototype, "fill", void 0);
__decorate([property({ type: String })], Sparkline.prototype, "value", void 0);
__decorate([property({ type: String })], Sparkline.prototype, "label", void 0);
__decorate([property({ type: Number })], Sparkline.prototype, "trend", void 0);
Sparkline = __decorate([customElement("sg-sparkline")], Sparkline);
// src/views/table-view.ts
let TableView = class TableView extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.columns = [];
		this.rows = [];
		this.selectedKey = "";
		this.keyField = "id";
		this.striped = false;
		this.hoverable = true;
		this._sortColumn = "";
		this._sortDirection = "asc";
	}
	static {
		this.styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .table-view {
      @apply h-full w-full flex flex-col;
    }
    .header {
      @apply flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900;
    }
    .table-container {
      @apply flex-1 overflow-auto;
    }
    table {
      @apply w-full border-collapse text-sm;
    }
    th,
    td {
      @apply px-4 py-3 text-left;
    }
    th {
      @apply font-medium text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800
             sticky top-0 z-10 border-b border-gray-200 dark:border-gray-700;
    }
    th.sortable {
      @apply cursor-pointer select-none hover:bg-gray-100 dark:hover:bg-gray-700;
    }
    td {
      @apply border-b border-gray-100 dark:border-gray-800;
    }
    tr:hover td {
      @apply bg-gray-50 dark:bg-gray-800/50;
    }
    tr.selected td {
      @apply bg-blue-50 dark:bg-blue-900/20;
    }
    .sort-icon {
      @apply inline-flex ml-1 w-4 h-4;
    }
    .empty {
      @apply text-center py-8 text-gray-500 dark:text-gray-400;
    }
    .cell-center {
      @apply text-center;
    }
    .cell-right {
      @apply text-right;
    }
  `;
	}
	handleSort(column) {
		if (!column.sortable) return;
		if (this._sortColumn === column.key) this._sortDirection = this._sortDirection === "asc" ? "desc" : "asc";
		else {
			this._sortColumn = column.key;
			this._sortDirection = "asc";
		}
		this.rows = [...this.rows].sort((a, b) => {
			const aVal = a[column.key];
			const bVal = b[column.key];
			const dir = this._sortDirection === "asc" ? 1 : -1;
			if (aVal < bVal) return -1 * dir;
			if (aVal > bVal) return 1 * dir;
			return 0;
		});
		this.requestUpdate();
	}
	handleRowClick(row) {
		this.selectedKey = String(row[this.keyField]);
		this.dispatchEvent(new CustomEvent("sg-select", {
			detail: row,
			composed: true
		}));
	}
	getSortIcon(column) {
		if (this._sortColumn !== column.key) return "";
		return this._sortDirection === "asc" ? html`<svg class="sort-icon" viewBox="0 0 16 16" fill="currentColor"><path d="M4 10l4-6 4 6H4z"/></svg>` : html`<svg class="sort-icon" viewBox="0 0 16 16" fill="currentColor"><path d="M4 6l4 6 4-6H4z"/></svg>`;
	}
	render() {
		return html`
      <div class="table-view">
        <div class="header">
          <slot name="header"></slot>
          <div class="actions">
            <slot name="actions"></slot>
          </div>
        </div>
        <div class="table-container">
          ${this.rows.length === 0 ? html`<div class="empty"><slot name="empty">No data</slot></div>` : html`
                <table>
                  <thead>
                    <tr>
                      ${this.columns.map((col) => html`
                          <th
                            class=${classMap({ sortable: col.sortable ?? false })}
                            style=${col.width ? `width: ${col.width}` : ""}
                            @click=${() => this.handleSort(col)}
                          >
                            ${col.header} ${col.sortable ? this.getSortIcon(col) : ""}
                          </th>
                        `)}
                    </tr>
                  </thead>
                  <tbody>
                    ${this.rows.map((row) => html`
                        <tr
                          class=${classMap({ selected: String(row[this.keyField]) === this.selectedKey })}
                          @click=${() => this.handleRowClick(row)}
                        >
                          ${this.columns.map((col) => html`
                              <td class=${classMap({
			"cell-center": col.align === "center",
			"cell-right": col.align === "right"
		})}>
                                ${col.render ? col.render(row, row[col.key]) : String(row[col.key] ?? "")}
                              </td>
                            `)}
                        </tr>
                      `)}
                  </tbody>
                </table>
              `}
        </div>
      </div>
    `;
	}
};
__decorate([property({ type: Array })], TableView.prototype, "columns", void 0);
__decorate([property({ type: Array })], TableView.prototype, "rows", void 0);
__decorate([property({ type: String })], TableView.prototype, "selectedKey", void 0);
__decorate([property({ type: String })], TableView.prototype, "keyField", void 0);
__decorate([property({ type: Boolean })], TableView.prototype, "striped", void 0);
__decorate([property({ type: Boolean })], TableView.prototype, "hoverable", void 0);
__decorate([state()], TableView.prototype, "_sortColumn", void 0);
__decorate([state()], TableView.prototype, "_sortDirection", void 0);
TableView = __decorate([customElement("sg-table-view")], TableView);
// src/views/text-view.ts
let TextView = class TextView extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.content = "";
		this.markdown = true;
		this.sanitize = true;
		this._rendered = "";
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .text-view {
      @apply prose prose-sm dark:prose-invert max-w-none;
    }
    .text-view code:not(pre code) {
      @apply bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded text-sm font-mono;
    }
    .text-view pre {
      @apply bg-gray-900 dark:bg-gray-950 rounded-lg p-4 overflow-x-auto;
    }
    .text-view pre code {
      @apply bg-transparent p-0 text-sm;
    }
    .text-view h1,
    .text-view h2,
    .text-view h3,
    .text-view h4 {
      @apply text-gray-900 dark:text-white;
    }
    .text-view a {
      @apply text-blue-600 dark:text-blue-400 hover:underline;
    }
    .text-view blockquote {
      @apply border-l-4 border-gray-300 dark:border-gray-600 pl-4 italic text-gray-600 dark:text-gray-400;
    }
    .text-view table {
      @apply w-full border-collapse;
    }
    .text-view th,
    .text-view td {
      @apply border border-gray-300 dark:border-gray-600 px-3 py-2 text-left;
    }
    .text-view th {
      @apply bg-gray-100 dark:bg-gray-800 font-medium;
    }
  `;
	}
	willUpdate(changed) {
		if (changed.has("content") || changed.has("markdown") || changed.has("sanitize")) this.renderContent();
	}
	async renderContent() {
		if (this.markdown) {
			const html = await marked.parse(this.content);
			this._rendered = this.sanitize ? DOMPurify.sanitize(html) : html;
		} else this._rendered = this.sanitize ? DOMPurify.sanitize(this.content) : this.content;
	}
	render() {
		return html`
      <div class="text-view" .innerHTML=${this._rendered}></div>
    `;
	}
};
__decorate([property({ type: String })], TextView.prototype, "content", void 0);
__decorate([property({ type: Boolean })], TextView.prototype, "markdown", void 0);
__decorate([property({ type: Boolean })], TextView.prototype, "sanitize", void 0);
__decorate([state()], TextView.prototype, "_rendered", void 0);
TextView = __decorate([customElement("sg-text-view")], TextView);
// src/views/token-render.ts
let TokenRender = class TokenRender extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.tokens = [];
		this.showProbability = false;
		this.interactive = false;
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .token-render {
      @apply font-mono text-sm leading-relaxed;
    }
    .token {
      @apply px-1 py-0.5 rounded transition-colors cursor-default;
    }
    .token:hover {
      @apply bg-gray-100 dark:bg-gray-800;
    }
    .token.high-prob {
      @apply bg-green-100 dark:bg-green-900/30;
    }
    .token.med-prob {
      @apply bg-yellow-100 dark:bg-yellow-900/30;
    }
    .token.low-prob {
      @apply bg-red-100 dark:bg-red-900/30;
    }
    .token.tooltip {
      @apply relative;
    }
    .token.tooltip:hover::after {
      content: attr(data-prob);
      @apply absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 text-xs bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 rounded whitespace-nowrap;
    }
  `;
	}
	getProbabilityClass(prob) {
		if (prob === void 0) return "";
		if (prob > .7) return "high-prob";
		if (prob > .3) return "med-prob";
		return "low-prob";
	}
	formatProbability(prob) {
		if (prob === void 0) return "";
		return `${(prob * 100).toFixed(1)}%`;
	}
	render() {
		return html`
      <div class="token-render">
        ${this.tokens.map((token) => html`
            <span
              class="token ${this.getProbabilityClass(token.probability)} ${this.showProbability && this.interactive ? "tooltip" : ""}"
              data-prob=${this.formatProbability(token.probability)}
              @click=${() => this.dispatchEvent(new CustomEvent("sg-token-click", {
			detail: token,
			composed: true
		}))}
            >
              ${token.text}
            </span>
          `)}
      </div>
    `;
	}
};
__decorate([property()], TokenRender.prototype, "tokens", void 0);
__decorate([property({ type: Boolean })], TokenRender.prototype, "showProbability", void 0);
__decorate([property({ type: Boolean })], TokenRender.prototype, "interactive", void 0);
TokenRender = __decorate([customElement("sg-token-render")], TokenRender);
// src/views/tree-view.ts
let TreeView = class TreeView extends LitElement {
	constructor(..._args) {
		super(..._args);
		this.nodes = [];
		this.selectedId = "";
		this._focusedId = "";
		this._expandedIds = /* @__PURE__ */ new Set();
	}
	static {
		this.styles = css`
    :host {
      display: block;
    }
    .tree {
      @apply overflow-auto;
    }
    .node {
      @apply flex items-center;
    }
    .node-content {
      @apply flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer select-none
             hover:bg-gray-100 dark:hover:bg-gray-800;
    }
    .node-content.selected {
      @apply bg-blue-100 dark:bg-blue-900/30 text-blue-900 dark:text-blue-300;
    }
    .node-content.focused {
      @apply outline-none ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-900;
    }
    .expand-icon {
      @apply w-5 h-5 flex items-center justify-center text-gray-400 dark:text-gray-500
             transition-transform duration-150;
    }
    .expand-icon.expanded {
      @apply rotate-90;
    }
    .expand-icon.leaf {
      @apply invisible;
    }
    .node-icon {
      @apply w-5 h-5 flex items-center justify-center;
    }
    .node-label {
      @apply flex-1 truncate text-sm;
    }
    .children {
      @apply ml-6 border-l border-gray-200 dark:border-gray-700 pl-2;
    }
    .children.collapsed {
      @apply hidden;
    }
  `;
	}
	toggleExpand(node) {
		const expanded = new Set(this._expandedIds);
		if (expanded.has(node.id)) expanded.delete(node.id);
		else expanded.add(node.id);
		this._expandedIds = expanded;
		this.dispatchEvent(new CustomEvent("sg-toggle", {
			detail: {
				node,
				expanded: expanded.has(node.id)
			},
			composed: true
		}));
	}
	selectNode(node) {
		this.selectedId = node.id;
		this.dispatchEvent(new CustomEvent("sg-select", {
			detail: node,
			composed: true
		}));
	}
	handleKeydown(e, node) {
		switch (e.key) {
			case "Enter":
			case " ":
				e.preventDefault();
				this.toggleExpand(node);
				break;
			case "ArrowRight":
				if (!this._expandedIds.has(node.id) && node.children?.length) {
					e.preventDefault();
					this.toggleExpand(node);
				}
				break;
			case "ArrowLeft": if (this._expandedIds.has(node.id)) {
				e.preventDefault();
				this.toggleExpand(node);
			}
		}
	}
	renderNode(node, depth = 0) {
		const hasChildren = node.children && node.children.length > 0;
		const expanded = this._expandedIds.has(node.id);
		const selected = this.selectedId === node.id;
		const focused = this._focusedId === node.id;
		return html`
      <div class="node" style="--depth: ${depth}">
        <div
          class="node-content ${classMap({
			selected,
			focused
		})}"
          @click=${() => this.selectNode(node)}
          @keydown=${(e) => this.handleKeydown(e, node)}
          tabindex=${selected ? 0 : -1}
          role="treeitem"
          aria-selected=${selected}
          aria-expanded=${hasChildren ? expanded : void 0}
          aria-level=${depth + 1}
        >
          ${hasChildren ? html`
                <svg
                  class="expand-icon ${classMap({
			expanded,
			leaf: false
		})}"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M5 4l6 4-6 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              ` : html`<div class="expand-icon leaf"></div>`}
          ${node.icon ? html`<span class="node-icon"><sg-icon name=${node.icon} size="sm"></sg-icon></span>` : ""}
          <span class="node-label">${node.label}</span>
          <slot name=${`node-${node.id}`}></slot>
        </div>
        ${hasChildren && expanded ? html`
              <div class="children" role="group">
                ${node.children.map((child) => this.renderNode(child, depth + 1))}
              </div>
            ` : ""}
      </div>
    `;
	}
	render() {
		return html`
      <div class="tree" role="tree">
        ${this.nodes.map((node) => this.renderNode(node))}
      </div>
    `;
	}
};
__decorate([property()], TreeView.prototype, "nodes", void 0);
__decorate([property()], TreeView.prototype, "selectedId", void 0);
__decorate([state()], TreeView.prototype, "_focusedId", void 0);
__decorate([state()], TreeView.prototype, "_expandedIds", void 0);
TreeView = __decorate([customElement("sg-tree-view")], TreeView);
export { Artifact, AspectPanel, Badge, Banner, Button, CodeView, ComposerFocus, DiffView, Divider, EmptyState, Icon, Input, Notebook, Panel, SeriesView, Sparkline, Spinner, TableView, TextView, TokenRender, ToolApproval, Toolbar, Tooltip, TreeView, WorkspaceHUD, assertValid, availableFacets, createDefaultValidator, createFilterFacet, createIdRegistry, createLayerFacet, createLensFacet, createModeFacet, defaultPresentation, defineFacetCatalog, facetFor, facetIds, facetKeysByGate, facetKeysByKind, getFacets, getSurfaces, isFilterFacet, isLayerFacet, isLensFacet, isModeFacet, registerFacet, registerSurface, resetFacets, resetSurfaces, resolvedPresentation, surfaceFor, surfaceIdsByPlacement, surfaceIdsWhere, surfaceRegistry, surfaceTag, surfacesByPlacement, surfacesWhere, validateAllCatalogs, validateContribution };

//# sourceMappingURL=index.mjs.map