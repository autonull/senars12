import { z as z$1, z as z$2 } from "zod";
// src/core/types.ts
const html = (strings, ...values) => ({
	strings,
	values
});
const nothing$1 = Symbol("nothing");
// src/core/component.ts
function createComponent(config) {
	return {
		name: config.name,
		version: config.version,
		spec: config.spec,
		capabilities: config.capabilities,
		defaults: config.defaults ?? {},
		plugins: config.plugins ?? {},
		ai: config.ai,
		render: config.render,
		onMount: config.onMount,
		onUpdate: config.onUpdate,
		onUnmount: config.onUnmount
	};
}
function composeComponent(config) {
	const mergedCapabilities = { ...config.capabilities };
	const mergedDefaults = { ...config.defaults };
	const mergedPlugins = { ...config.plugins };
	for (const [capName, capability] of Object.entries(config.capabilities)) if (capability.dependencies) {
		for (const dep of capability.dependencies) if (!mergedCapabilities[dep]) throw new Error(`Component ${config.name}: capability '${capName}' requires '${dep}'`);
	}
	return createComponent({
		...config,
		capabilities: mergedCapabilities,
		defaults: mergedDefaults,
		plugins: mergedPlugins
	});
}
function defineSpec({ props, state, events, derived }) {
	return {
		props,
		state,
		events,
		derived
	};
}
// src/core/capability.ts
function createCapability(config) {
	return {
		name: config.name,
		version: config.version,
		configSchema: config.configSchema,
		defaultConfig: config.defaultConfig,
		api: config.api,
		defaultImpl: config.defaultImpl,
		dependencies: config.dependencies ?? []
	};
}
function mergeCapabilities(base, overrides) {
	const result = { ...base };
	for (const [key, override] of Object.entries(overrides)) if (override && result[key]) {
		const baseCap = result[key];
		const overrideCap = override;
		result[key] = {
			...baseCap,
			...overrideCap,
			configSchema: overrideCap.configSchema ?? baseCap.configSchema,
			defaultConfig: {
				...baseCap.defaultConfig,
				...overrideCap.defaultConfig
			},
			api: {
				...baseCap.api,
				...overrideCap.api
			},
			defaultImpl: overrideCap.defaultImpl ?? baseCap.defaultImpl,
			dependencies: [.../* @__PURE__ */ new Set([...baseCap.dependencies, ...overrideCap.dependencies ?? []])]
		};
	} else if (override) result[key] = override;
	return result;
}
function getCapabilityConfig(capabilities, name) {
	return capabilities[name]?.defaultConfig;
}
function getCapabilityApi(capabilities, name) {
	return capabilities[name]?.api;
}
function hasCapability(capabilities, name) {
	return name in capabilities;
}
// src/core/plugin.ts
function createPlugin(config) {
	return {
		id: config.id,
		version: config.version,
		capabilities: config.capabilities ?? {},
		provides: config.provides ?? {},
		requires: config.requires ?? {},
		onLoad: config.onLoad,
		onUnload: config.onUnload,
		onCapabilityInit: config.onCapabilityInit,
		onCapabilityDestroy: config.onCapabilityDestroy
	};
}
var PluginManager = class {
	plugins = /* @__PURE__ */ new Map();
	context;
	loadOrder = [];
	constructor(context) {
		this.context = context;
	}
	register(plugin) {
		if (this.plugins.has(plugin.id)) throw new Error(`Plugin ${plugin.id} already registered`);
		this.validateDependencies(plugin);
		this.plugins.set(plugin.id, plugin);
		this.loadOrder.push(plugin.id);
	}
	unregister(pluginId) {
		const plugin = this.plugins.get(pluginId);
		if (!plugin) return;
		if (plugin.onUnload) plugin.onUnload({
			registry: this,
			context: this.context
		});
		this.plugins.delete(pluginId);
		this.loadOrder = this.loadOrder.filter((id) => id !== pluginId);
	}
	get(pluginId) {
		return this.plugins.get(pluginId);
	}
	getAll() {
		return this.loadOrder.map((id) => this.plugins.get(id)).filter(Boolean);
	}
	async loadAll() {
		for (const plugin of this.getAll()) if (plugin.onLoad) await plugin.onLoad({
			registry: this,
			context: this.context
		});
	}
	async unloadAll() {
		for (const plugin of [...this.getAll()].reverse()) if (plugin.onUnload) await plugin.onUnload({
			registry: this,
			context: this.context
		});
	}
	applyToCapabilities(capabilities) {
		const result = { ...capabilities };
		for (const plugin of this.getAll()) for (const [capName, capOverride] of Object.entries(plugin.capabilities)) if (result[capName] && capOverride) {
			const baseCap = result[capName];
			const overrideCap = capOverride;
			result[capName] = {
				...baseCap,
				...overrideCap,
				configSchema: overrideCap.configSchema ?? baseCap.configSchema,
				defaultConfig: {
					...baseCap.defaultConfig,
					...overrideCap.defaultConfig
				},
				api: {
					...baseCap.api,
					...overrideCap.api
				},
				defaultImpl: overrideCap.defaultImpl ?? baseCap.defaultImpl,
				dependencies: [.../* @__PURE__ */ new Set([...baseCap.dependencies, ...overrideCap.dependencies ?? []])]
			};
		} else if (capOverride) result[capName] = capOverride;
		return result;
	}
	validateDependencies(plugin) {
		for (const [key] of Object.entries(plugin.requires)) if (!(key in this.context)) console.warn(`Plugin ${plugin.id} requires context '${key}' which is not available`);
	}
};
// src/core/context.ts
const contextStore = /* @__PURE__ */ new Map();
function provide(key, value) {
	contextStore.set(key, value);
}
function inject(key) {
	return contextStore.get(key);
}
function consume(key) {
	const value = contextStore.get(key);
	if (value === void 0) throw new Error(`Context '${String(key)}' not provided. Ensure it's provided before consumption.`);
	return value;
}
function hasContext(key) {
	return contextStore.has(key);
}
function removeContext(key) {
	return contextStore.delete(key);
}
function clearContext() {
	contextStore.clear();
}
function getContextKeys() {
	return Array.from(contextStore.keys());
}
function createContextScope() {
	const parentSnapshot = new Map(contextStore);
	return {
		provide(key, value) {
			contextStore.set(key, value);
		},
		inject(key) {
			return contextStore.get(key);
		},
		consume(key) {
			return consume(key);
		},
		restore() {
			contextStore.clear();
			for (const [key, value] of parentSnapshot) contextStore.set(key, value);
		}
	};
}
function withContextScope(fn) {
	const scope = createContextScope();
	try {
		return fn(scope);
	} finally {
		scope.restore();
	}
}
// src/core/signal.ts
function createSignal(initialValue) {
	let value = initialValue;
	const subscribers = /* @__PURE__ */ new Set();
	const signal = {
		get value() {
			return value;
		},
		set value(newValue) {
			if (newValue !== value) {
				value = newValue;
				for (const fn of subscribers) fn(value);
			}
		},
		subscribe(fn) {
			subscribers.add(fn);
			return () => subscribers.delete(fn);
		},
		map(fn) {
			const derived = createSignal(fn(value));
			const unsub = signal.subscribe((v) => {
				derived.value = fn(v);
			});
			return {
				...derived,
				subscribe: (fn) => {
					const u = derived.subscribe(fn);
					return () => {
						u();
						unsub();
					};
				}
			};
		},
		filter(fn) {
			const filtered = createSignal(fn(value) ? value : void 0);
			const unsub = signal.subscribe((v) => {
				if (fn(v)) filtered.value = v;
			});
			return {
				...filtered,
				subscribe: (fn) => {
					const u = filtered.subscribe(fn);
					return () => {
						u();
						unsub();
					};
				}
			};
		},
		debounce(ms) {
			let timeoutId = null;
			const debounced = createSignal(value);
			const unsub = signal.subscribe((v) => {
				if (timeoutId) clearTimeout(timeoutId);
				timeoutId = setTimeout(() => {
					debounced.value = v;
				}, ms);
			});
			return {
				...debounced,
				subscribe: (fn) => {
					const u = debounced.subscribe(fn);
					return () => {
						u();
						unsub();
						if (timeoutId) clearTimeout(timeoutId);
					};
				}
			};
		},
		distinct() {
			let lastValue = value;
			const distinct = createSignal(value);
			const unsub = signal.subscribe((v) => {
				if (v !== lastValue) {
					lastValue = v;
					distinct.value = v;
				}
			});
			return {
				...distinct,
				subscribe: (fn) => {
					const u = distinct.subscribe(fn);
					return () => {
						u();
						unsub();
					};
				}
			};
		}
	};
	return signal;
}
function state(initial) {
	const signal = createSignal(initial);
	return {
		get value() {
			return signal;
		},
		set(v) {
			signal.value = v;
		},
		update(fn) {
			signal.value = fn(signal.value);
		}
	};
}
function derived(depsOrFn, fn) {
	if (typeof depsOrFn === "function") {
		const signal = createSignal(depsOrFn());
		const compute = () => {
			signal.value = depsOrFn();
		};
		compute();
		return {
			...signal,
			subscribe: (listener) => {
				const unsub = signal.subscribe(listener);
				return () => {
					unsub();
				};
			}
		};
	} else {
		const deps = depsOrFn;
		const signal = createSignal(fn(...deps.map((d) => d.value)));
		const unsubs = deps.map((dep) => dep.subscribe(() => {
			signal.value = fn(...deps.map((d) => d.value));
		}));
		return {
			...signal,
			subscribe: (listener) => {
				const unsub = signal.subscribe(listener);
				return () => {
					unsub();
					for (const u of unsubs) u();
				};
			}
		};
	}
}
function createStore(initial) {
	const stateSignal = createSignal(initial);
	return {
		state: stateSignal,
		actions: {},
		select(selector) {
			return derived(() => selector(stateSignal.value));
		}
	};
}
function addAction(store, name, action) {
	store.actions[name] = (...args) => {
		const newState = action(store.state.value, ...args);
		store.state.value = newState;
	};
}
function batch(fn) {
	return fn();
}
function untracked(fn) {
	return fn();
}
// src/core/schema.ts
function createPropsSchema(shape) {
	return z$1.object(shape);
}
function createStateSchema(shape) {
	return z$1.object(shape);
}
function createEventsSchema(shape) {
	return z$1.object(shape);
}
function createDerivedFns(fns) {
	return fns;
}
function mergeSchemas(base, override) {
	return base.merge(override);
}
function extendSchema(base, extension) {
	return base.extend(extension);
}
function createEnumSchema(values) {
	return z$1.enum(values);
}
function createUnionSchema(schemas) {
	return z$1.union(schemas);
}
function createArraySchema(itemSchema) {
	return z$1.array(itemSchema);
}
function createRecordSchema(valueSchema) {
	return z$1.record(z$1.string(), valueSchema);
}
function createNullableSchema(schema) {
	return schema.nullable();
}
function createDefaultSchema(schema, defaultValue) {
	const fn = () => defaultValue;
	return schema.default(fn);
}
function createTransformSchema(schema, transform) {
	return schema.transform(transform);
}
function createRefineSchema(schema, refinement, message) {
	return schema.refine(refinement, { message });
}
function validateProps(spec, props) {
	return spec.props.parse(props);
}
function validateState(spec, state) {
	return spec.state.parse(state);
}
function validateEvents(spec, events) {
	return spec.events.parse(events);
}
function createComponentSchema({ props, state, events, derived }) {
	return {
		props,
		state,
		events,
		derived
	};
}
// src/core/renderer.ts
const backendRegistry = /* @__PURE__ */ new Map();
function registerBackend(name, backend) {
	backendRegistry.set(name, backend);
}
function getBackend(name) {
	return backendRegistry.get(name);
}
function createBackend(name, config) {
	const backend = getBackend(name);
	if (!backend) throw new Error(`Renderer backend '${name}' not found. Available: ${Array.from(backendRegistry.keys()).join(", ")}`);
	return backend;
}
const RenderingCapability = createCapability({
	name: "rendering",
	version: "1.0.0",
	configSchema: z.object({
		backend: z.string().default("spacegraphjs"),
		projection: z.enum([
			"2d",
			"3d",
			"fractal"
		]).default("2d"),
		lod: z.boolean().default(true),
		physics: z.boolean().default(false),
		layers: z.array(z.object({
			id: z.string(),
			type: z.enum([
				"nodes",
				"edges",
				"labels",
				"overlays",
				"custom"
			]),
			visible: z.boolean().default(true),
			order: z.number().default(0),
			config: z.record(z.unknown()).default({})
		})).default([])
	}),
	defaultConfig: {
		backend: "spacegraphjs",
		projection: "2d",
		lod: true,
		physics: false,
		layers: []
	},
	api: {},
	defaultImpl: (config, emit) => {
		let backend = createBackend(config.backend);
		return {
			setBackend: async (name) => {
				backend = createBackend(name);
			},
			setProjection: async (projection) => {
				config.projection = projection;
			},
			getViewport: async () => backend.getViewport(),
			setViewport: async (vp) => backend.setViewport(vp),
			addLayer: (layer) => {
				config.layers.push(layer);
				config.layers.sort((a, b) => a.order - b.order);
			},
			removeLayer: (layerId) => {
				const idx = config.layers.findIndex((l) => l.id === layerId);
				if (idx >= 0) config.layers.splice(idx, 1);
			},
			setLayerVisible: (layerId, visible) => {
				const layer = config.layers.find((l) => l.id === layerId);
				if (layer) layer.visible = visible;
			},
			setLayerOrder: (layerId, order) => {
				const layer = config.layers.find((l) => l.id === layerId);
				if (layer) layer.order = order;
			}
		};
	},
	dependencies: ["layouting", "interactive"]
});
const rendererFactories = /* @__PURE__ */ new Map();
function registerRendererFactory(name, factory) {
	rendererFactories.set(name, factory);
}
function createRendererFromFactory(name, config) {
	const factory = rendererFactories.get(name);
	if (!factory) throw new Error(`Renderer factory '${name}' not registered`);
	return factory(config);
}
// src/core/preset.ts
function createPreset(config) {
	return config;
}
function mergePresets(base, override) {
	return {
		name: override.name ?? base.name,
		description: override.description ?? base.description,
		version: override.version ?? base.version,
		capabilities: {
			...base.capabilities,
			...override.capabilities
		},
		components: {
			...base.components,
			...override.components
		},
		plugins: [.../* @__PURE__ */ new Set([...base.plugins, ...override.plugins ?? []])]
	};
}
function validatePreset(preset, registry) {
	const errors = [];
	const warnings = [];
	for (const [compName, compConfig] of Object.entries(preset.components)) if (!registry.getComponent(compConfig.component)) errors.push(`Component '${compConfig.component}' referenced in '${compName}' not found in registry`);
	for (const pluginName of preset.plugins) if (!registry.getPlugin(pluginName)) warnings.push(`Plugin '${pluginName}' not found in registry`);
	for (const [capName, capConfig] of Object.entries(preset.capabilities ?? {})) if (!registry.getCapability(capName)) warnings.push(`Capability '${capName}' configured but not in registry`);
	return {
		valid: errors.length === 0,
		errors,
		warnings
	};
}
var PresetRenderer = class {
	registry;
	context;
	constructor(config) {
		this.registry = config.registry;
		this.context = config.context;
	}
	hydrate(preset) {
		return Object.entries(preset.components).map(([name, config]) => this.hydrateComponent(name, config, preset.capabilities));
	}
	hydrateComponent(name, config, presetCapabilities = {}) {
		const component = this.registry.getComponent(config.component);
		if (!component) throw new Error(`Component '${config.component}' not found`);
		return {
			component,
			config,
			resolvedCapabilities: this.resolveCapabilities(component.capabilities, config.capabilities ?? {}, presetCapabilities),
			resolvedProps: {
				...component.defaults,
				...config.props
			},
			children: config.children ? Object.entries(config.children).map(([childName, childConfig]) => this.hydrateComponent(childName, childConfig, presetCapabilities)) : []
		};
	}
	resolveCapabilities(baseCapabilities, componentOverrides, presetOverrides) {
		const result = {};
		for (const [capName, capability] of Object.entries(baseCapabilities)) {
			const presetConfig = presetOverrides[capName] ?? {};
			const componentConfig = componentOverrides[capName] ?? {};
			const mergedConfig = {
				...capability.defaultConfig,
				...presetConfig,
				...componentConfig
			};
			result[capName] = {
				...capability,
				defaultConfig: mergedConfig
			};
		}
		return result;
	}
	render(root, preset) {
		const hydrated = this.hydrate(preset);
		for (const component of hydrated) this.renderComponent(root, component);
	}
	renderComponent(parent, hydrated) {
		const element = document.createElement("div");
		element.dataset.component = hydrated.component.name;
		element.dataset.presetComponent = hydrated.config.component;
		for (const child of hydrated.children) {
			const childElement = this.renderComponent(element, child);
			element.appendChild(childElement);
		}
		parent.appendChild(element);
		return element;
	}
	serialize(preset) {
		return JSON.stringify(preset, null, 2);
	}
	static deserialize(json) {
		return JSON.parse(json);
	}
};
function createPresetSchema() {
	return z.object({
		name: z.string(),
		description: z.string(),
		version: z.string(),
		capabilities: z.record(z.record(z.unknown())).optional(),
		components: z.record(z.object({
			component: z.string(),
			capabilities: z.record(z.record(z.unknown())).optional(),
			props: z.record(z.unknown()).optional(),
			children: z.record(z.lazy(() => createPresetComponentSchema())).optional()
		})),
		plugins: z.array(z.string()).default([])
	});
}
function createPresetComponentSchema() {
	return z.object({
		component: z.string(),
		capabilities: z.record(z.record(z.unknown())).optional(),
		props: z.record(z.unknown()).optional(),
		children: z.record(z.lazy(() => createPresetComponentSchema())).optional()
	});
}
// src/core/ai-registry.ts
let componentRegistry$1 = [];
function registerComponentForAI(component) {
	componentRegistry$1.push(component);
}
function getRegisteredComponents() {
	return [...componentRegistry$1];
}
// src/core/ai.ts
const AIEnablingCapability = createCapability({
	name: "ai-enabling",
	version: "1.0.0",
	configSchema: z$2.object({
		copilot: z$2.boolean().default(false),
		hints: z$2.boolean().default(true),
		explain: z$2.boolean().default(true)
	}),
	defaultConfig: {
		copilot: false,
		hints: true,
		explain: true
	},
	api: {},
	defaultImpl: (config, emit) => ({
		toPrompt: (ctx) => serializeComponent(ctx.component, ctx),
		explain: (detail) => generateExplanation(ctx.component, detail),
		generateExample: (variant) => generateExample(ctx.component, variant),
		generateCodemod: (from, to) => generateCodemod$1(from, to),
		suggest: (task, context) => suggestComponents(task, context)
	}),
	dependencies: ["data-driven"]
});
let componentRegistry = [];
function registerComponentForAI(component) {
	componentRegistry.push(component);
}
function getRegisteredComponents() {
	return [...componentRegistry];
}
function serializeComponent(component, context) {
	const parts = [
		`Component: ${component.name} v${component.version}`,
		`Purpose: ${component.ai.purpose}`,
		`Variants: ${component.ai.variants.join(", ")}`,
		`Patterns: ${component.ai.patterns.join(", ")}`,
		`Anti-patterns: ${component.ai.antiPatterns.join(", ")}`,
		`Complexity: ${component.ai.complexity}`,
		`Performance: memoize=${component.ai.performance.memoize}, virtualize=${component.ai.performance.virtualize}, lazyLoad=${component.ai.performance.lazyLoad}`,
		`Accessibility: roles=${component.ai.accessibility.roles.join(", ")}, keyboard=${component.ai.accessibility.keyboardSupport}`,
		`Capabilities: ${Object.keys(component.capabilities).join(", ")}`,
		`Props Schema: ${JSON.stringify(component.spec.props)}`,
		`State Schema: ${JSON.stringify(component.spec.state)}`,
		`Events Schema: ${JSON.stringify(component.spec.events)}`
	];
	if (context) parts.push(`Context: ${JSON.stringify(context)}`);
	return parts.join("\n");
}
function generateExplanation(component, detail = "brief") {
	if (detail === "brief") return `${component.name}: ${component.ai.purpose}. Variants: ${component.ai.variants.join(", ")}.`;
	return [
		`# ${component.name} v${component.version}`,
		"",
		`## Purpose`,
		component.ai.purpose,
		"",
		`## Variants`,
		component.ai.variants.map((v) => `- ${v}`).join("\n"),
		"",
		`## Usage Patterns`,
		component.ai.patterns.map((p) => `- ${p}`).join("\n"),
		"",
		`## Anti-Patterns`,
		component.ai.antiPatterns.map((a) => `- ${a}`).join("\n"),
		"",
		`## Related Components`,
		component.ai.related.map((r) => `- ${r}`).join("\n"),
		"",
		`## Capabilities`,
		Object.entries(component.capabilities).map(([name, cap]) => `- ${name} v${cap.version}`).join("\n"),
		"",
		`## AI Hints`,
		`- Complexity: ${component.ai.complexity}`,
		`- Performance: ${JSON.stringify(component.ai.performance)}`,
		`- Accessibility: ${JSON.stringify(component.ai.accessibility)}`
	].join("\n");
}
function generateExample(component, variant) {
	const variantStr = variant ? ` variant="${variant}"` : "";
	const props = Object.keys(component.spec.props.shape ?? {}).map((k) => `${k}="..."`).join(" ");
	return `<${component.name}${variantStr} ${props}></${component.name}>`;
}
function generateCodemod$1(from, to) {
	return `// Codemod: ${from.name} -> ${to.name}
// TODO: Implement automated codemod generation
export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.JSXElement, { openingElement: { name: { name: '${from.name}' } } })
    .replaceWith((path) => {
      path.node.openingElement.name.name = '${to.name}';
      return path.node;
    })
    .toSource();
}`;
}
function suggestComponents(task, context) {
	const keywords = task.toLowerCase().split(/\s+/);
	return componentRegistry.filter((comp) => {
		const searchText = `${comp.name} ${comp.ai.purpose} ${comp.ai.patterns.join(" ")}`.toLowerCase();
		return keywords.some((kw) => searchText.includes(kw));
	}).slice(0, 5);
}
function createAISystem(components) {
	componentRegistry = components;
	return {
		toPrompt: (component, context) => serializeComponent(component, context),
		explain: (component, detail) => generateExplanation(component, detail),
		generateExample: (component, variant) => generateExample(component, variant),
		generateCodemod: (from, to) => generateCodemod$1(from, to),
		suggest: (task, context) => suggestComponents(task, context)
	};
}
// src/core/registry.ts
var ComponentRegistry = class {
	components = /* @__PURE__ */ new Map();
	capabilities = /* @__PURE__ */ new Map();
	presets = /* @__PURE__ */ new Map();
	plugins = /* @__PURE__ */ new Map();
	registerComponent(component) {
		if (this.components.has(component.name)) throw new Error(`Component '${component.name}' already registered`);
		this.components.set(component.name, component);
	}
	unregisterComponent(name) {
		return this.components.delete(name);
	}
	getComponent(name) {
		return this.components.get(name);
	}
	getAllComponents() {
		return Array.from(this.components.values());
	}
	registerCapability(capability) {
		if (this.capabilities.has(capability.name)) throw new Error(`Capability '${capability.name}' already registered`);
		this.capabilities.set(capability.name, capability);
	}
	getCapability(name) {
		return this.capabilities.get(name);
	}
	getAllCapabilities() {
		return Array.from(this.capabilities.values());
	}
	registerPreset(preset) {
		if (this.presets.has(preset.name)) throw new Error(`Preset '${preset.name}' already registered`);
		this.presets.set(preset.name, preset);
	}
	getPreset(name) {
		return this.presets.get(name);
	}
	getAllPresets() {
		return Array.from(this.presets.values());
	}
	registerPlugin(plugin) {
		if (this.plugins.has(plugin.id)) throw new Error(`Plugin '${plugin.id}' already registered`);
		this.plugins.set(plugin.id, plugin);
	}
	getPlugin(id) {
		return this.plugins.get(id);
	}
	getAllPlugins() {
		return Array.from(this.plugins.values());
	}
	generateExports() {
		const imports = { ".": "./src/index.ts" };
		for (const component of this.getAllComponents()) imports[`./components/${component.name}`] = `./src/components/${component.name}.ts`;
		for (const capability of this.getAllCapabilities()) imports[`./capabilities/${capability.name}`] = `./src/capabilities/${capability.name}.ts`;
		for (const preset of this.getAllPresets()) imports[`./presets/${preset.name.toLowerCase()}`] = `./src/presets/${preset.name.toLowerCase()}.ts`;
		return {
			main: "./dist/index.js",
			types: "./dist/index.d.ts",
			imports,
			require: {}
		};
	}
	generateStorybook() {
		const stories = [];
		for (const component of this.getAllComponents()) stories.push(`../src/components/${component.name}.stories.ts`);
		return {
			stories,
			addons: [
				"@storybook/addon-essentials",
				"@storybook/addon-interactions",
				"@storybook/addon-a11y",
				"storybook-addon-paddings"
			],
			framework: "@storybook/web-components-vite",
			globals: { theme: {
				defaultValue: "dark",
				toolbar: {
					icon: "circlehollow",
					items: [
						"light",
						"dark",
						"high-contrast"
					]
				}
			} }
		};
	}
	generateBarrels() {
		const componentExports = this.getAllComponents().map((c) => `export * from './${c.name}';`).join("\n");
		const capabilityExports = this.getAllCapabilities().map((c) => `export * from './${c.name}';`).join("\n");
		const presetExports = this.getAllPresets().map((p) => `export * from './${p.name.toLowerCase()}';`).join("\n");
		const coreExports = [
			"export * from './component';",
			"export * from './capability';",
			"export * from './plugin';",
			"export * from './context';",
			"export * from './signal';",
			"export * from './schema';",
			"export * from './renderer';",
			"export * from './preset';",
			"export * from './ai';",
			"export * from './registry';",
			"export * from './types';"
		].join("\n");
		return {
			index: `export * from './core';${componentExports ? `\nexport * from './components';` : ""}${capabilityExports ? `\nexport * from './capabilities';` : ""}${presetExports ? `\nexport * from './presets';` : ""}`,
			components: componentExports,
			capabilities: capabilityExports,
			presets: presetExports,
			core: coreExports
		};
	}
	generateDocs() {
		const files = {};
		for (const component of this.getAllComponents()) files[component.name] = this.generateComponentDoc(component);
		for (const capability of this.getAllCapabilities()) files[`capabilities/${capability.name}`] = this.generateCapabilityDoc(capability);
		for (const preset of this.getAllPresets()) files[`presets/${preset.name.toLowerCase()}`] = this.generatePresetDoc(preset);
		return files;
	}
	generateComponentDoc(component) {
		return `---
title: ${component.name}
version: ${component.version}
---

# ${component.name}

${component.ai.purpose}

## Variants

${component.ai.variants.map((v) => `- ${v}`).join("\n")}

## Usage Patterns

${component.ai.patterns.map((p) => `- ${p}`).join("\n")}

## Anti-Patterns

${component.ai.antiPatterns.map((a) => `- ${a}`).join("\n")}

## Related Components

${component.ai.related.map((r) => `- ${r}`).join("\n")}

## Capabilities

${Object.entries(component.capabilities).map(([name, cap]) => `- **${name}** v${cap.version}`).join("\n")}

## Props Schema

\`\`\`json
${JSON.stringify(component.spec.props, null, 2)}
\`\`\`

## State Schema

\`\`\`json
${JSON.stringify(component.spec.state, null, 2)}
\`\`\`

## Events Schema

\`\`\`json
${JSON.stringify(component.spec.events, null, 2)}
\`\`\`

## AI Hints

- **Complexity**: ${component.ai.complexity}
- **Performance**: ${JSON.stringify(component.ai.performance)}
- **Accessibility**: ${JSON.stringify(component.ai.accessibility)}
`;
	}
	generateCapabilityDoc(capability) {
		return `---
title: ${capability.name} Capability
version: ${capability.version}
---

# ${capability.name} Capability

## Configuration Schema

\`\`\`json
${JSON.stringify(capability.configSchema, null, 2)}
\`\`\`

## Default Configuration

\`\`\`json
${JSON.stringify(capability.defaultConfig, null, 2)}
\`\`\`

## API

\`\`\`json
${JSON.stringify(capability.api, null, 2)}
\`\`\`

## Dependencies

${capability.dependencies.map((d) => `- ${d}`).join("\n")}
`;
	}
	generatePresetDoc(preset) {
		return `---
title: ${preset.name} Preset
version: ${preset.version}
---

# ${preset.name}

${preset.description}

## Capabilities

${Object.entries(preset.capabilities ?? {}).map(([name, config]) => `- **${name}**: ${JSON.stringify(config)}`).join("\n")}

## Components

${Object.entries(preset.components).map(([name, config]) => `- **${name}**: ${config.component} ${config.capabilities ? JSON.stringify(config.capabilities) : ""}`).join("\n")}

## Plugins

${preset.plugins.map((p) => `- ${p}`).join("\n")}
`;
	}
	generateCodemods() {
		const files = {};
		for (const component of this.getAllComponents()) files[`legacy-to-${component.name}`] = `// Codemod: Legacy -> ${component.name}
export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.ImportDeclaration, { source: { value: '@senars/ui-legacy' } })
    .replaceWith((path) => {
      const specifiers = path.node.specifiers.map((s) => {
        if (s.type === 'ImportSpecifier' && s.imported.name === 'Button') {
          return j.importSpecifier(j.identifier('${component.name}'), j.identifier('${component.name}'));
        }
        return s;
      });
      path.node.source.value = '@senars/ui-components';
      path.node.specifiers = specifiers;
      return path.node;
    })
    .toSource();
}`;
		return files;
	}
	generateSchematics() {
		return {
			component: `// Component Schematic Generator
export function generateComponent(spec: ComponentSpec): string {
  // TODO: Implement
  return '';
}`,
			test: `// Test Schematic Generator
export function generateTest(component: Component): string {
  // TODO: Implement
  return '';
}`,
			story: `// Story Schematic Generator
export function generateStory(component: Component): string {
  // TODO: Implement
  return '';
}`,
			codemod: `// Codemod Schematic Generator
export function generateCodemod(from: Component, to: Component): string {
  // TODO: Implement
  return '';
}`,
			docs: `// Docs Schematic Generator
export function generateDocs(component: Component): string {
  // TODO: Implement
  return '';
}`
		};
	}
	validate() {
		const errors = [];
		const warnings = [];
		for (const component of this.getAllComponents()) {
			if (!component.ai || !component.ai.purpose) errors.push({
				code: "MISSING_AI_PURPOSE",
				message: `Component '${component.name}' missing AI purpose`,
				path: `components/${component.name}`,
				severity: "error"
			});
			if (!component.spec || !component.spec.props) errors.push({
				code: "MISSING_PROPS_SCHEMA",
				message: `Component '${component.name}' missing props schema`,
				path: `components/${component.name}`,
				severity: "error"
			});
			for (const capName of Object.keys(component.capabilities)) if (!this.capabilities.has(capName)) errors.push({
				code: "MISSING_CAPABILITY",
				message: `Component '${component.name}' references unknown capability '${capName}'`,
				path: `components/${component.name}`,
				severity: "error"
			});
		}
		for (const preset of this.getAllPresets()) for (const [compName, compConfig] of Object.entries(preset.components)) if (!this.components.has(compConfig.component)) warnings.push({
			code: "PRESET_UNKNOWN_COMPONENT",
			message: `Preset '${preset.name}' references unknown component '${compConfig.component}'`,
			path: `presets/${preset.name}`
		});
		return {
			valid: errors.length === 0,
			errors,
			warnings,
			stats: {
				components: this.components.size,
				capabilities: this.capabilities.size,
				presets: this.presets.size,
				plugins: this.plugins.size,
				exports: this.getAllComponents().length + this.getAllCapabilities().length + this.getAllPresets().length,
				stories: this.getAllComponents().length,
				docs: this.getAllComponents().length + this.getAllCapabilities().length + this.getAllPresets().length
			}
		};
	}
};
const registry = new ComponentRegistry();
// src/capabilities/interactive.ts
const InteractiveCapability = createCapability({
	name: "interactive",
	version: "1.0.0",
	configSchema: z$2.object({
		keyboard: z$2.boolean().default(true),
		drag: z$2.boolean().default(false),
		hover: z$2.boolean().default(true),
		focus: z$2.boolean().default(true),
		shortcuts: z$2.record(z$2.string()).optional()
	}),
	defaultConfig: {
		keyboard: true,
		drag: false,
		hover: true,
		focus: true
	},
	api: {},
	defaultImpl: (config, emit) => ({
		onClick: (event) => emit("click", event),
		onHover: (hovering) => emit("hover", hovering),
		onFocus: (focused) => emit("focus", focused),
		onKeyDown: (event) => {
			if (config.keyboard) emit("keyDown", event);
			if (config.shortcuts) {
				const key = `${event.ctrlKey ? "ctrl+" : ""}${event.shiftKey ? "shift+" : ""}${event.altKey ? "alt+" : ""}${event.key.toLowerCase()}`;
				if (config.shortcuts[key]) emit("shortcut", config.shortcuts[key]);
			}
		},
		onDragStart: (event) => {
			if (config.drag) emit("dragStart", event);
		},
		onDragOver: (event) => {
			if (config.drag) emit("dragOver", event);
		},
		onDrop: (event) => {
			if (config.drag) emit("drop", event);
		},
		onDragEnd: (event) => {
			if (config.drag) emit("dragEnd", event);
		}
	}),
	dependencies: ["emitting"]
});
function createInteractiveConfig(overrides = {}) {
	return {
		keyboard: true,
		drag: false,
		hover: true,
		focus: true,
		...overrides
	};
}
const interactiveCapabilityDependencies = ["emitting"];
// src/capabilities/data-driven.ts
const DataDrivenCapability = createCapability({
	name: "data-driven",
	version: "1.0.0",
	configSchema: z$2.object({
		schema: z$2.any(),
		validateOnChange: z$2.boolean().default(true),
		transform: z$2.function().optional(),
		defaults: z$2.record(z$2.unknown()).optional()
	}),
	defaultConfig: {
		schema: z$2.any(),
		validateOnChange: true
	},
	api: {},
	defaultImpl: (config, emit) => {
		let currentData = config.defaults ?? {};
		const dataSignal = createSignal(currentData);
		const validate = (data) => {
			const result = config.schema.safeParse(data);
			if (result.success) {
				currentData = result.data;
				dataSignal.value = currentData;
				emit("dataChange", currentData);
				return {
					success: true,
					data: result.data
				};
			} else {
				emit("validationError", result.error);
				return {
					success: false,
					errors: result.error
				};
			}
		};
		const transform = (data) => {
			if (config.transform) return config.transform(data);
			return data;
		};
		return {
			validate,
			transform,
			derive: (fn) => derived(() => fn(dataSignal.value)),
			getData: () => currentData,
			setData: (data) => {
				const transformed = transform(data);
				if (config.validateOnChange) validate(transformed);
				else {
					currentData = transformed;
					dataSignal.value = currentData;
					emit("dataChange", currentData);
				}
			},
			reset: () => {
				currentData = config.defaults ?? {};
				dataSignal.value = currentData;
				emit("dataChange", currentData);
			}
		};
	},
	dependencies: ["schema", "emitting"]
});
function createDataDrivenConfig(schema, overrides = {}) {
	return {
		schema,
		validateOnChange: true,
		...overrides
	};
}
// src/capabilities/theming.ts
const defaultTokens = {
	colors: {
		primary: {
			50: "#eff6ff",
			100: "#dbeafe",
			200: "#bfdbfe",
			300: "#93c5fd",
			400: "#60a5fa",
			500: "#3b82f6",
			600: "#2563eb",
			700: "#1d4ed8",
			800: "#1e40af",
			900: "#1e3a8a",
			950: "#172554"
		},
		secondary: {
			50: "#f8fafc",
			100: "#f1f5f9",
			200: "#e2e8f0",
			300: "#cbd5e1",
			400: "#94a3b8",
			500: "#64748b",
			600: "#475569",
			700: "#334155",
			800: "#1e293b",
			900: "#0f172a",
			950: "#020617"
		},
		destructive: {
			50: "#fef2f2",
			100: "#fee2e2",
			200: "#fecaca",
			300: "#fca5a5",
			400: "#f87171",
			500: "#ef4444",
			600: "#dc2626",
			700: "#b91c1c",
			800: "#991b1b",
			900: "#7f1d1d",
			950: "#450a0a"
		},
		muted: {
			50: "#fafafa",
			100: "#f5f5f5",
			200: "#e5e5e5",
			300: "#d4d4d4",
			400: "#a3a3a3",
			500: "#737373",
			600: "#525252",
			700: "#404040",
			800: "#262626",
			900: "#171717",
			950: "#0a0a0a"
		},
		accent: {
			50: "#fdf4ff",
			100: "#fae8ff",
			200: "#f5d0fe",
			300: "#f0abfc",
			400: "#e879f9",
			500: "#d946ef",
			600: "#c026d3",
			700: "#a21caf",
			800: "#86198f",
			900: "#701a75",
			950: "#4a044e"
		},
		background: "#ffffff",
		foreground: "#0a0a0a",
		border: "#e5e5e5",
		ring: "#3b82f6"
	},
	spacing: {
		0: "0",
		1: "0.25rem",
		2: "0.5rem",
		3: "0.75rem",
		4: "1rem",
		5: "1.25rem",
		6: "1.5rem",
		8: "2rem",
		10: "2.5rem",
		12: "3rem",
		16: "4rem",
		20: "5rem",
		24: "6rem",
		32: "8rem"
	},
	typography: {
		fontFamily: {
			sans: "system-ui, sans-serif",
			mono: "ui-monospace, monospace",
			display: "system-ui, sans-serif"
		},
		fontSize: {
			xs: "0.75rem",
			sm: "0.875rem",
			base: "1rem",
			lg: "1.125rem",
			xl: "1.25rem",
			"2xl": "1.5rem",
			"3xl": "1.875rem",
			"4xl": "2.25rem"
		},
		fontWeight: {
			normal: 400,
			medium: 500,
			semibold: 600,
			bold: 700
		},
		lineHeight: {
			tight: 1.25,
			normal: 1.5,
			relaxed: 1.75
		}
	},
	borderRadius: {
		none: "0",
		sm: "0.25rem",
		md: "0.375rem",
		lg: "0.5rem",
		xl: "0.75rem",
		full: "9999px"
	},
	shadows: {
		sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
		md: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
		lg: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
		xl: "0 20px 25px -5px rgb(0 0 0 / 0.1)"
	},
	transitions: {
		fast: "150ms ease",
		normal: "200ms ease",
		slow: "300ms ease"
	},
	zIndex: {
		dropdown: 100,
		modal: 200,
		popover: 300,
		tooltip: 400,
		toast: 500
	}
};
const darkTokens = { colors: {
	background: "#0a0a0a",
	foreground: "#fafafa",
	border: "#262626",
	ring: "#60a5fa"
} };
const highContrastTokens = { colors: {
	background: "#000000",
	foreground: "#ffffff",
	border: "#ffffff",
	ring: "#ffff00",
	primary: {
		50: "#ffff00",
		100: "#ffff00",
		200: "#ffff00",
		300: "#ffff00",
		400: "#ffff00",
		500: "#ffff00",
		600: "#ffff00",
		700: "#ffff00",
		800: "#ffff00",
		900: "#ffff00",
		950: "#ffff00"
	}
} };
const ThemingCapability = createCapability({
	name: "theming",
	version: "1.0.0",
	configSchema: z$2.object({
		tokens: z$2.record(z$2.unknown()).default({}),
		theme: z$2.enum([
			"light",
			"dark",
			"high-contrast"
		]).default("dark"),
		density: z$2.enum([
			"compact",
			"comfortable",
			"spacious"
		]).default("comfortable"),
		cssVars: z$2.boolean().default(true)
	}),
	defaultConfig: {
		tokens: {},
		theme: "dark",
		density: "comfortable",
		cssVars: true
	},
	api: {},
	defaultImpl: (config, emit) => {
		let currentTheme = config.theme;
		config.density;
		let mergedTokens = {
			...defaultTokens,
			...config.tokens
		};
		const applyTheme = (theme) => {
			switch (theme) {
				case "dark":
					mergedTokens = {
						...mergedTokens,
						...darkTokens
					};
					break;
				case "high-contrast":
					mergedTokens = {
						...mergedTokens,
						...highContrastTokens
					};
					break;
				default: mergedTokens = {
					...defaultTokens,
					...config.tokens
				};
			}
			if (config.cssVars) applyCssVars(mergedTokens);
			emit("themeChange", {
				theme,
				tokens: mergedTokens
			});
		};
		const applyCssVars = (tokens) => {
			const root = document.documentElement;
			for (const [category, values] of Object.entries(tokens)) if (typeof values === "object" && values !== null) for (const [key, value] of Object.entries(values)) if (typeof value === "object" && value !== null) for (const [subKey, subValue] of Object.entries(value)) root.style.setProperty(`--${category}-${key}-${subKey}`, String(subValue));
			else root.style.setProperty(`--${category}-${key}`, String(value));
			else root.style.setProperty(`--${category}`, String(values));
		};
		applyTheme(currentTheme);
		return {
			token: (path) => {
				const parts = path.split(".");
				let value = mergedTokens;
				for (const part of parts) if (value && typeof value === "object" && part in value) value = value[part];
				else return "";
				return String(value ?? "");
			},
			cssVar: (name) => `var(--${name})`,
			registerTheme: (theme) => {
				if (theme.extends) {}
				if (theme.name === currentTheme) {
					mergedTokens = {
						...mergedTokens,
						...theme.tokens
					};
					if (config.cssVars) applyCssVars(mergedTokens);
				}
			},
			setTheme: (theme) => {
				currentTheme = theme;
				applyTheme(theme);
			},
			setDensity: (density) => {
				emit("densityChange", density);
			},
			classes: (classConfig) => {
				const { variant = "primary", size = "md", loading = false, disabled = false, ...rest } = classConfig;
				const parts = ["sg"];
				if (variant) parts.push(`sg-${variant}`);
				if (size) parts.push(`sg-${size}`);
				if (loading) parts.push("sg-loading");
				if (disabled) parts.push("sg-disabled");
				for (const [key, value] of Object.entries(rest)) if (value === true) parts.push(`sg-${key}`);
				else if (typeof value === "string") parts.push(`sg-${key}-${value}`);
				return parts.join(" ");
			},
			getTokens: () => mergedTokens
		};
	},
	dependencies: []
});
function createThemingConfig(overrides = {}) {
	return {
		tokens: {},
		theme: "dark",
		density: "comfortable",
		cssVars: true,
		...overrides
	};
}
// src/capabilities/internationalizing.ts
const rtlLocales = /* @__PURE__ */ new Set([
	"ar",
	"he",
	"fa",
	"ur",
	"yi"
]);
const InternationalizingCapability = createCapability({
	name: "internationalizing",
	version: "1.0.0",
	configSchema: z$2.object({
		locale: z$2.string().default("en"),
		fallbackLocale: z$2.string().default("en"),
		messages: z$2.record(z$2.record(z$2.string())).default({}),
		pluralization: z$2.function().optional()
	}),
	defaultConfig: {
		locale: "en",
		fallbackLocale: "en",
		messages: {}
	},
	api: {},
	defaultImpl: (config, emit) => {
		const localeSignal = createSignal(config.locale);
		const directionSignal = createSignal(rtlLocales.has(config.locale) ? "rtl" : "ltr");
		const messages = /* @__PURE__ */ new Map();
		for (const [locale, msgs] of Object.entries(config.messages)) messages.set(locale, msgs);
		const interpolate = (template, values) => {
			return template.replace(/\{(\w+)\}/g, (match, key) => String(values[key] ?? match));
		};
		const getMessage = (locale, key) => {
			const localeMessages = messages.get(locale);
			if (localeMessages?.[key]) return localeMessages[key];
			if (locale !== config.fallbackLocale) {
				const fallbackMessages = messages.get(config.fallbackLocale);
				if (fallbackMessages?.[key]) return fallbackMessages[key];
			}
		};
		const pluralize = (locale, count) => {
			if (config.pluralization) return config.pluralization(locale, count);
			if (locale.startsWith("zh") || locale.startsWith("ja") || locale.startsWith("ko")) return 0;
			if (locale === "ar") {
				if (count === 0) return 0;
				if (count === 1) return 1;
				if (count === 2) return 2;
				if (count >= 3 && count <= 10) return 3;
				if (count >= 11 && count <= 99) return 4;
				return 5;
			}
			return count === 1 ? 0 : 1;
		};
		return {
			t: (key, options) => {
				const locale = localeSignal.value;
				const message = getMessage(locale, key);
				if (message === void 0) return key;
				return interpolate(message, options ?? {});
			},
			tPlural: (key, count, options) => {
				const locale = localeSignal.value;
				const pluralKey = `${key}.${pluralize(locale, count)}`;
				const message = getMessage(locale, pluralKey) ?? getMessage(locale, key);
				if (message === void 0) return key;
				return interpolate(message, {
					...options,
					count
				});
			},
			locale: localeSignal,
			direction: directionSignal,
			setLocale: async (locale) => {
				localeSignal.value = locale;
				directionSignal.value = rtlLocales.has(locale) ? "rtl" : "ltr";
				emit("localeChange", locale);
			},
			addMessages: (locale, msgs) => {
				const existing = messages.get(locale) ?? {};
				messages.set(locale, {
					...existing,
					...msgs
				});
			},
			getMessages: (locale) => messages.get(locale)
		};
	},
	dependencies: []
});
function createI18nConfig(overrides = {}) {
	return {
		locale: "en",
		fallbackLocale: "en",
		messages: {},
		...overrides
	};
}
const commonMessages = {
	en: {
		"button.loading": "Loading...",
		"button.confirm": "Confirm",
		"button.cancel": "Cancel",
		"button.save": "Save",
		"button.delete": "Delete",
		"button.edit": "Edit",
		"button.close": "Close",
		"input.placeholder": "Enter text...",
		"input.required": "This field is required",
		"input.invalid": "Invalid input",
		"tooltip.copy": "Copy to clipboard",
		"tooltip.copied": "Copied!",
		"alert.error": "An error occurred",
		"alert.warning": "Warning",
		"alert.info": "Information",
		"alert.success": "Success",
		"dialog.confirm": "Are you sure?",
		"dialog.confirm.delete": "This action cannot be undone."
	},
	es: {
		"button.loading": "Cargando...",
		"button.confirm": "Confirmar",
		"button.cancel": "Cancelar",
		"button.save": "Guardar",
		"button.delete": "Eliminar",
		"button.edit": "Editar",
		"button.close": "Cerrar",
		"input.placeholder": "Ingrese texto...",
		"input.required": "Este campo es obligatorio",
		"input.invalid": "Entrada inválida",
		"tooltip.copy": "Copiar al portapapeles",
		"tooltip.copied": "¡Copiado!",
		"alert.error": "Ocurrió un error",
		"alert.warning": "Advertencia",
		"alert.info": "Información",
		"alert.success": "Éxito",
		"dialog.confirm": "¿Está seguro?",
		"dialog.confirm.delete": "Esta acción no se puede deshacer."
	}
};
// src/capabilities/accessibilizing.ts
const AccessibilizingCapability = createCapability({
	name: "accessibilizing",
	version: "1.0.0",
	configSchema: z$2.object({
		announceByDefault: z$2.boolean().default(true),
		trapFocus: z$2.boolean().default(false),
		focusVisible: z$2.boolean().default(true),
		reducedMotion: z$2.boolean().default(false)
	}),
	defaultConfig: {
		announceByDefault: true,
		trapFocus: false,
		focusVisible: true,
		reducedMotion: false
	},
	api: {},
	defaultImpl: (config, emit) => {
		const reducedMotionSignal = createSignal(config.reducedMotion);
		const announcer = createAnnouncer();
		config.focusVisible;
		const focusVisibleCallbacks = /* @__PURE__ */ new Set();
		if (config.focusVisible) setupFocusVisibleDetection();
		const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
		reducedMotionSignal.value = mediaQuery.matches;
		const handleChange = (e) => {
			reducedMotionSignal.value = e.matches;
		};
		mediaQuery.addEventListener("change", handleChange);
		return {
			announce: (message, priority = "polite") => {
				announcer.announce(message, priority);
				emit("announce", {
					message,
					priority
				});
			},
			trapFocus: (element) => {
				const focusableElements = getFocusableElements(element);
				if (focusableElements.length === 0) return () => {};
				const firstElement = focusableElements[0];
				const lastElement = focusableElements[focusableElements.length - 1];
				const handleTab = (e) => {
					if (e.key !== "Tab") return;
					if (e.shiftKey) {
						if (document.activeElement === firstElement) {
							e.preventDefault();
							lastElement.focus();
						}
					} else if (document.activeElement === lastElement) {
						e.preventDefault();
						firstElement.focus();
					}
				};
				element.addEventListener("keydown", handleTab);
				firstElement.focus();
				return () => {
					element.removeEventListener("keydown", handleTab);
				};
			},
			setRole: (element, role) => {
				element.setAttribute("role", role);
			},
			setAriaAttribute: (element, attribute, value) => {
				element.setAttribute(`aria-${attribute}`, value);
			},
			removeAriaAttribute: (element, attribute) => {
				element.removeAttribute(`aria-${attribute}`);
			},
			getFocusableElements: (container) => getFocusableElements(container),
			focusFirst: (container) => {
				const elements = getFocusableElements(container);
				if (elements.length > 0) {
					elements[0].focus();
					return true;
				}
				return false;
			},
			focusLast: (container) => {
				const elements = getFocusableElements(container);
				if (elements.length > 0) {
					elements[elements.length - 1].focus();
					return true;
				}
				return false;
			},
			onFocusVisible: (callback) => {
				focusVisibleCallbacks.add(callback);
				return () => focusVisibleCallbacks.delete(callback);
			},
			reducedMotion: reducedMotionSignal
		};
	},
	dependencies: []
});
function createAnnouncer() {
	const polite = document.createElement("div");
	polite.setAttribute("aria-live", "polite");
	polite.setAttribute("aria-atomic", "true");
	polite.style.position = "absolute";
	polite.style.left = "-9999px";
	polite.style.width = "1px";
	polite.style.height = "1px";
	polite.style.overflow = "hidden";
	const assertive = document.createElement("div");
	assertive.setAttribute("aria-live", "assertive");
	assertive.setAttribute("aria-atomic", "true");
	assertive.style.position = "absolute";
	assertive.style.left = "-9999px";
	assertive.style.width = "1px";
	assertive.style.height = "1px";
	assertive.style.overflow = "hidden";
	document.body.appendChild(polite);
	document.body.appendChild(assertive);
	return { announce: (message, priority) => {
		const target = priority === "assertive" ? assertive : polite;
		target.textContent = "";
		target.textContent = message;
	} };
}
function setupFocusVisibleDetection() {
	let hadKeyboardEvent = true;
	const keyboardEvents = ["keydown", "keyup"];
	const pointerEvents = [
		"mousedown",
		"mouseup",
		"touchstart",
		"touchend"
	];
	const handleKeyboard = () => {
		hadKeyboardEvent = true;
	};
	const handlePointer = () => {
		hadKeyboardEvent = false;
	};
	for (const event of keyboardEvents) document.addEventListener(event, handleKeyboard, true);
	for (const event of pointerEvents) document.addEventListener(event, handlePointer, true);
	document.addEventListener("focus", (e) => {
		const target = e.target;
		if (target && hadKeyboardEvent) target.classList.add("focus-visible");
	}, true);
	document.addEventListener("blur", (e) => {
		const target = e.target;
		if (target) target.classList.remove("focus-visible");
	}, true);
}
function getFocusableElements(container) {
	const selector = [
		"a[href]",
		"button:not([disabled])",
		"input:not([disabled])",
		"select:not([disabled])",
		"textarea:not([disabled])",
		"[tabindex]:not([tabindex=\"-1\"])",
		"[contenteditable=\"true\"]"
	].join(",");
	return Array.from(container.querySelectorAll(selector)).filter((el) => {
		const style = window.getComputedStyle(el);
		return style.display !== "none" && style.visibility !== "hidden" && el.offsetWidth > 0 && el.offsetHeight > 0;
	});
}
function createA11yConfig(overrides = {}) {
	return {
		announceByDefault: true,
		trapFocus: false,
		focusVisible: true,
		reducedMotion: false,
		...overrides
	};
}
const commonAriaRoles = {
	button: "button",
	link: "link",
	menu: "menu",
	menuitem: "menuitem",
	tab: "tab",
	tabpanel: "tabpanel",
	dialog: "dialog",
	alertdialog: "alertdialog",
	tooltip: "tooltip",
	status: "status",
	alert: "alert",
	progressbar: "progressbar",
	slider: "slider",
	spinbutton: "spinbutton",
	combobox: "combobox",
	listbox: "listbox",
	option: "option",
	tree: "tree",
	treeitem: "treeitem",
	grid: "grid",
	row: "row",
	cell: "cell",
	columnheader: "columnheader",
	rowheader: "rowheader"
};
// src/capabilities/animating.ts
const AnimatingCapability = createCapability({
	name: "animating",
	version: "1.0.0",
	configSchema: z$2.object({
		spring: z$2.object({
			stiffness: z$2.number().default(300),
			damping: z$2.number().default(30),
			mass: z$2.number().default(1),
			velocity: z$2.number().default(0)
		}).default({
			stiffness: 300,
			damping: 30,
			mass: 1,
			velocity: 0
		}),
		keyframe: z$2.object({
			duration: z$2.number().default(200),
			easing: z$2.string().default("ease"),
			iterations: z$2.union([z$2.number(), z$2.literal("infinite")]).default(1),
			direction: z$2.enum([
				"normal",
				"reverse",
				"alternate",
				"alternate-reverse"
			]).default("normal"),
			fill: z$2.enum([
				"none",
				"forwards",
				"backwards",
				"both",
				"auto"
			]).default("forwards")
		}).default({
			duration: 200,
			easing: "ease",
			iterations: 1,
			direction: "normal",
			fill: "forwards"
		}),
		stagger: z$2.object({
			delay: z$2.number().default(50),
			maxDelay: z$2.number().default(500)
		}).default({
			delay: 50,
			maxDelay: 500
		}),
		reducedMotion: z$2.boolean().default(false)
	}),
	defaultConfig: {
		spring: {
			stiffness: 300,
			damping: 30,
			mass: 1,
			velocity: 0
		},
		keyframe: {
			duration: 200,
			easing: "ease",
			iterations: 1,
			direction: "normal",
			fill: "forwards"
		},
		stagger: {
			delay: 50,
			maxDelay: 500
		},
		reducedMotion: false
	},
	api: {},
	defaultImpl: (config, emit) => {
		const reducedMotionSignal = createSignal(config.reducedMotion);
		const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
		reducedMotionSignal.value = mediaQuery.matches;
		const handleChange = (e) => reducedMotionSignal.value = e.matches;
		mediaQuery.addEventListener("change", handleChange);
		const createAnimation = (element, keyframes, options = {}) => {
			if (reducedMotionSignal.value) return element.animate(keyframes, {
				...options,
				duration: 0
			});
			return element.animate(keyframes, options);
		};
		return {
			animate: (element, keyframes, options) => createAnimation(element, keyframes, {
				...config.keyframe,
				...options
			}),
			transition: (element, property, from, to, options) => createAnimation(element, [{ [property]: from }, { [property]: to }], {
				...config.keyframe,
				...options
			}),
			stagger: (elements, keyframes, options) => {
				const { delay = config.stagger.delay, maxDelay = config.stagger.maxDelay } = options ?? {};
				return elements.map((el, i) => {
					const staggerDelay = Math.min(delay * i, maxDelay);
					return createAnimation(el, keyframes, {
						...config.keyframe,
						delay: staggerDelay
					});
				});
			},
			spring: (element, property, to, springConfig) => {
				({
					...config.spring,
					...springConfig
				});
				return createAnimation(element, [{ [property]: 0 }, { [property]: to }], {
					duration: 300,
					easing: "cubic-bezier(0.4, 0, 0.2, 1)"
				});
			},
			reducedMotion: reducedMotionSignal
		};
	},
	dependencies: ["theming"]
});
function createAnimatingConfig(overrides = {}) {
	return {
		spring: {
			stiffness: 300,
			damping: 30,
			mass: 1,
			velocity: 0
		},
		keyframe: {
			duration: 200,
			easing: "ease",
			iterations: 1,
			direction: "normal",
			fill: "forwards"
		},
		stagger: {
			delay: 50,
			maxDelay: 500
		},
		reducedMotion: false,
		...overrides
	};
}
const presetAnimations = {
	press: { scale: [
		1,
		.95,
		1
	] },
	loading: { opacity: [
		1,
		.5,
		1
	] },
	pulse: { transform: [
		"scale(1)",
		"scale(1.05)",
		"scale(1)"
	] },
	shake: { transform: [
		"translateX(0)",
		"translateX(-4px)",
		"translateX(4px)",
		"translateX(-4px)",
		"translateX(0)"
	] },
	fadeIn: { opacity: [0, 1] },
	fadeOut: { opacity: [1, 0] },
	slideUp: {
		transform: ["translateY(10px)", "translateY(0)"],
		opacity: [0, 1]
	},
	slideDown: {
		transform: ["translateY(-10px)", "translateY(0)"],
		opacity: [0, 1]
	},
	zoomIn: {
		transform: ["scale(0.9)", "scale(1)"],
		opacity: [0, 1]
	},
	zoomOut: {
		transform: ["scale(1)", "scale(0.9)"],
		opacity: [1, 0]
	}
};
// src/capabilities/layouting.ts
const LayoutingCapability = createCapability({
	name: "layouting",
	version: "1.0.0",
	configSchema: z$2.object({
		grid: z$2.object({
			areas: z$2.record(z$2.string()).optional(),
			rows: z$2.string().optional(),
			cols: z$2.string().optional(),
			gap: z$2.string().optional()
		}).optional(),
		flex: z$2.object({
			direction: z$2.enum([
				"row",
				"column",
				"row-reverse",
				"column-reverse"
			]).optional(),
			wrap: z$2.enum([
				"nowrap",
				"wrap",
				"wrap-reverse"
			]).optional(),
			justify: z$2.enum([
				"start",
				"center",
				"end",
				"between",
				"around",
				"evenly"
			]).optional(),
			align: z$2.enum([
				"start",
				"center",
				"end",
				"stretch",
				"baseline"
			]).optional(),
			gap: z$2.string().optional()
		}).optional(),
		split: z$2.object({
			orientation: z$2.enum(["horizontal", "vertical"]).optional(),
			sizes: z$2.array(z$2.number()).optional(),
			minSizes: z$2.array(z$2.number()).optional(),
			maxSizes: z$2.array(z$2.number()).optional()
		}).optional(),
		tabs: z$2.object({
			variant: z$2.enum([
				"line",
				"enclosed",
				"soft"
			]).optional(),
			activation: z$2.enum(["auto", "manual"]).optional(),
			orientation: z$2.enum(["horizontal", "vertical"]).optional()
		}).optional(),
		responsive: z$2.object({
			breakpoints: z$2.record(z$2.string()).optional(),
			containerQueries: z$2.boolean().optional()
		}).optional()
	}),
	defaultConfig: {},
	api: {},
	defaultImpl: (config, emit) => {
		return {
			layout: (container, layoutConfig) => {
				container.style.display = "grid";
				if (layoutConfig.grid?.areas) container.style.gridTemplateAreas = Object.entries(layoutConfig.grid.areas).map(([k, v]) => `'${v}'`).join(" ");
				if (layoutConfig.grid?.rows) container.style.gridTemplateRows = layoutConfig.grid.rows;
				if (layoutConfig.grid?.cols) container.style.gridTemplateCols = layoutConfig.grid.cols;
				if (layoutConfig.grid?.gap) container.style.gap = layoutConfig.grid.gap;
			},
			measure: (element) => element.getBoundingClientRect(),
			breakpoint: {
				value: "desktop",
				subscribe: () => () => {},
				map: () => ({
					value: "",
					subscribe: () => () => {}
				}),
				filter: () => ({
					value: "",
					subscribe: () => () => {}
				}),
				debounce: () => ({
					value: "",
					subscribe: () => () => {}
				}),
				distinct: () => ({
					value: "",
					subscribe: () => () => {}
				})
			},
			onResize: (callback) => {
				const ro = new ResizeObserver((entries) => {
					for (const entry of entries) callback({
						width: entry.contentRect.width,
						height: entry.contentRect.height
					});
				});
				ro.observe(document.body);
				return () => ro.disconnect();
			}
		};
	},
	dependencies: ["theming"]
});
// src/capabilities/performing.ts
const PerformingCapability = createCapability({
	name: "performing",
	version: "1.0.0",
	configSchema: z$2.object({
		lazy: z$2.boolean().default(false),
		virtual: z$2.boolean().default(false),
		skeleton: z$2.boolean().default(false),
		memo: z$2.boolean().default(false),
		transition: z$2.boolean().default(false)
	}),
	defaultConfig: {
		lazy: false,
		virtual: false,
		skeleton: false,
		memo: false,
		transition: false
	},
	api: {},
	defaultImpl: (config, emit) => ({
		Lazy: (component, fallback) => fallback,
		VirtualList: (items, render, options) => {
			const container = document.createElement("div");
			container.style.height = `${options?.containerHeight ?? 400}px`;
			container.style.overflow = "auto";
			const itemHeight = options?.itemHeight ?? 50;
			const overscan = options?.overscan ?? 5;
			const start = Math.max(0, Math.floor(container.scrollTop / itemHeight) - overscan);
			const end = Math.min(items.length, start + Math.ceil(container.clientHeight / itemHeight) + overscan * 2);
			for (let i = start; i < end; i++) {
				const item = render(items[i], i);
				item.style.position = "absolute";
				item.style.top = `${i * itemHeight}px`;
				item.style.height = `${itemHeight}px`;
				container.appendChild(item);
			}
			return container;
		},
		Skeleton: (variant) => {
			const el = document.createElement("div");
			el.className = `sg-skeleton sg-skeleton-${variant}`;
			return el;
		},
		Memo: (component, deps) => component,
		Transition: (element, from, to, duration = 200) => {
			element.style.transition = `all ${duration}ms ease`;
		}
	}),
	dependencies: []
});
// src/capabilities/securing.ts
const SecuringCapability = createCapability({
	name: "securing",
	version: "1.0.0",
	configSchema: z$2.object({
		csp: z$2.boolean().default(true),
		xss: z$2.boolean().default(true),
		sanitization: z$2.boolean().default(true),
		trustedTypes: z$2.boolean().default(true)
	}),
	defaultConfig: {
		csp: true,
		xss: true,
		sanitization: true,
		trustedTypes: true
	},
	api: {},
	defaultImpl: (config, emit) => ({
		sanitize: (html) => html,
		trustedTypes: (policyName) => null,
		nonce: () => Math.random().toString(36).substring(2),
		csp: (directives) => Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`).join("; ")
	}),
	dependencies: []
});
// src/capabilities/erroring.ts
const ErroringCapability = createCapability({
	name: "erroring",
	version: "1.0.0",
	configSchema: z$2.object({
		retry: z$2.object({
			attempts: z$2.number().default(3),
			delay: z$2.number().default(1e3),
			backoff: z$2.enum([
				"exponential",
				"linear",
				"constant"
			]).default("exponential"),
			retryable: z$2.function().optional()
		}).default({
			attempts: 3,
			delay: 1e3,
			backoff: "exponential"
		}),
		fallback: z$2.object({
			component: z$2.string().optional(),
			render: z$2.function().optional()
		}).optional(),
		boundary: z$2.boolean().default(true),
		recovery: z$2.object({
			onError: z$2.function().optional(),
			onRecover: z$2.function().optional()
		}).optional()
	}),
	defaultConfig: {
		retry: {
			attempts: 3,
			delay: 1e3,
			backoff: "exponential"
		},
		boundary: true
	},
	api: {},
	defaultImpl: (config, emit) => ({
		capture: (error, context) => emit("error", {
			error,
			context
		}),
		recover: async (error) => emit("recover", error),
		boundary: (component, fallback) => component,
		retry: async (fn, retryConfig) => {
			const attempts = retryConfig?.attempts ?? config.retry.attempts;
			const delay = retryConfig?.delay ?? config.retry.delay;
			const backoff = retryConfig?.backoff ?? config.retry.backoff;
			for (let i = 0; i < attempts; i++) try {
				return await fn();
			} catch (error) {
				if (i === attempts - 1) throw error;
				const waitTime = backoff === "exponential" ? delay * Math.pow(2, i) : backoff === "linear" ? delay * (i + 1) : delay;
				await new Promise((r) => setTimeout(r, waitTime));
			}
			throw new Error("Retry exhausted");
		}
	}),
	dependencies: []
});
// src/capabilities/persisting.ts
const PersistingCapability = createCapability({
	name: "persisting",
	version: "1.0.0",
	configSchema: z$2.object({
		snapshot: z$2.boolean().default(true),
		restore: z$2.boolean().default(true),
		sync: z$2.boolean().default(false),
		undo: z$2.boolean().default(true),
		storage: z$2.enum([
			"memory",
			"localStorage",
			"sessionStorage",
			"indexedDB"
		]).default("memory")
	}),
	defaultConfig: {
		snapshot: true,
		restore: true,
		sync: false,
		undo: true,
		storage: "memory"
	},
	api: {},
	defaultImpl: (config, emit) => {
		const history = [];
		let currentIndex = -1;
		return {
			snapshot: () => {
				const snap = {
					id: crypto.randomUUID(),
					timestamp: Date.now(),
					data: {},
					metadata: {}
				};
				history.push(snap);
				currentIndex = history.length - 1;
				if (history.length > 100) history.shift();
				return snap;
			},
			restore: (snapshot) => {
				const idx = history.findIndex((s) => s.id === snapshot.id);
				if (idx >= 0) currentIndex = idx;
			},
			undo: () => {
				if (currentIndex > 0) currentIndex--;
			},
			redo: () => {
				if (currentIndex < history.length - 1) currentIndex++;
			},
			get canUndo() {
				return currentIndex > 0;
			},
			get canRedo() {
				return currentIndex < history.length - 1;
			},
			get history() {
				return history;
			}
		};
	},
	dependencies: []
});
// src/capabilities/collaborating.ts
const CollaboratingCapability = createCapability({
	name: "collaborating",
	version: "1.0.0",
	configSchema: z$2.object({
		presence: z$2.boolean().default(true),
		cursors: z$2.boolean().default(true),
		locks: z$2.boolean().default(false),
		crdt: z$2.boolean().default(false)
	}),
	defaultConfig: {
		presence: true,
		cursors: true,
		locks: false,
		crdt: false
	},
	api: {},
	defaultImpl: (config, emit) => ({
		join: async (room, user) => emit("join", {
			room,
			user
		}),
		leave: async (room) => emit("leave", room),
		cursor: (room, position) => emit("cursor", {
			room,
			position
		}),
		lock: async (resource, user) => true,
		unlock: async (resource, user) => emit("unlock", {
			resource,
			user
		}),
		onPresence: (callback) => {
			emit("presence", []);
			return () => {};
		},
		onCursor: (callback) => {
			emit("cursors", []);
			return () => {};
		}
	}),
	dependencies: ["persisting"]
});
// src/capabilities/printing.ts
const PrintingCapability = createCapability({
	name: "printing",
	version: "1.0.0",
	configSchema: z$2.object({
		pagination: z$2.boolean().default(true),
		headers: z$2.boolean().default(true),
		footers: z$2.boolean().default(true),
		pdf: z$2.boolean().default(true)
	}),
	defaultConfig: {
		pagination: true,
		headers: true,
		footers: true,
		pdf: true
	},
	api: {},
	defaultImpl: (config, emit) => ({
		print: async (element) => window.print(),
		paginate: (element) => [element],
		pdf: async (element) => new Blob(["PDF"], { type: "application/pdf" })
	}),
	dependencies: ["layouting"]
});
// src/capabilities/exporting.ts
const ExportingCapability = createCapability({
	name: "exporting",
	version: "1.0.0",
	configSchema: z$2.object({
		csv: z$2.boolean().default(true),
		json: z$2.boolean().default(true),
		png: z$2.boolean().default(true),
		svg: z$2.boolean().default(true),
		pdf: z$2.boolean().default(true)
	}),
	defaultConfig: {
		csv: true,
		json: true,
		png: true,
		svg: true,
		pdf: true
	},
	api: {},
	defaultImpl: (config, emit) => ({
		exportCsv: (data, options) => {
			const delimiter = options?.delimiter ?? ",";
			const headers = options?.headers ?? (data[0] ? Object.keys(data[0]) : []);
			const csv = [headers.join(delimiter), ...data.map((row) => headers.map((h) => row[h] ?? "").join(delimiter))].join("\n");
			return new Blob([options?.bom ? "﻿" : "", csv], { type: "text/csv" });
		},
		exportJson: (data, options) => {
			const json = JSON.stringify(data, options?.replacer, options?.pretty ? 2 : 0);
			return new Blob([json], { type: "application/json" });
		},
		exportImage: async (element, format) => {
			return new Blob([`${format}`], { type: `image/${format}` });
		},
		exportPdf: async (element, options) => {
			return new Blob(["PDF"], { type: "application/pdf" });
		}
	}),
	dependencies: []
});
// src/capabilities/analyzing.ts
const AnalyzingCapability = createCapability({
	name: "analyzing",
	version: "1.0.0",
	configSchema: z$2.object({
		events: z$2.array(z$2.object({
			name: z$2.string(),
			schema: z$2.any(),
			required: z$2.boolean().optional()
		})).default([]),
		consent: z$2.boolean().default(false),
		sampling: z$2.number().min(0).max(1).default(1)
	}),
	defaultConfig: {
		events: [],
		consent: false,
		sampling: 1
	},
	api: {},
	defaultImpl: (config, emit) => ({
		track: (event, properties) => {
			if (Math.random() < config.sampling) emit("track", {
				event,
				properties
			});
		},
		identify: (userId, traits) => emit("identify", {
			userId,
			traits
		}),
		page: (name, properties) => emit("page", {
			name,
			properties
		}),
		flush: async () => {
			emit("flush");
		},
		consent: (given) => {
			config.consent = given;
			emit("consent", given);
		},
		sampling: (rate) => {
			config.sampling = rate;
		}
	}),
	dependencies: ["config"]
});
// src/capabilities/schema.ts
const SchemaCapability = createCapability({
	name: "schema",
	version: "1.0.0",
	configSchema: z$2.object({
		props: z$2.any(),
		state: z$2.any(),
		events: z$2.any(),
		derived: z$2.record(z$2.function()).default({})
	}),
	defaultConfig: {
		props: z$2.any(),
		state: z$2.any(),
		events: z$2.any(),
		derived: {}
	},
	api: {},
	defaultImpl: (config, emit) => ({
		validate: (schema, data) => {
			const result = schema.safeParse(data);
			if (!result.success) emit("validationError", result.error);
			return {
				success: result.success,
				data: result.data,
				errors: result.error
			};
		},
		parse: (schema, data) => schema.parse(data),
		safeParse: (schema, data) => schema.safeParse(data),
		createSpec: (specConfig) => ({
			props: specConfig.props,
			state: specConfig.state,
			events: specConfig.events,
			derived: specConfig.derived
		})
	}),
	dependencies: []
});
// src/components/action.ts
const actionPropsSchema = z$2.object({
	variant: z$2.enum([
		"primary",
		"secondary",
		"destructive",
		"ghost",
		"outline"
	]).default("primary"),
	size: z$2.enum([
		"xs",
		"sm",
		"md",
		"lg",
		"xl"
	]).default("md"),
	disabled: z$2.boolean().default(false),
	loading: z$2.boolean().default(false),
	icon: z$2.string().optional(),
	iconPosition: z$2.enum(["start", "end"]).default("start"),
	fullWidth: z$2.boolean().default(false),
	type: z$2.enum([
		"button",
		"submit",
		"reset"
	]).default("button"),
	ariaLabel: z$2.string().optional(),
	ariaPressed: z$2.boolean().optional(),
	ariaExpanded: z$2.boolean().optional(),
	ariaControls: z$2.string().optional()
});
const actionStateSchema = z$2.object({
	pressed: z$2.boolean().default(false),
	focused: z$2.boolean().default(false),
	hovered: z$2.boolean().default(false)
});
const actionEventsSchema = z$2.object({
	click: z$2.instanceof(MouseEvent),
	hover: z$2.boolean(),
	focus: z$2.boolean(),
	keyDown: z$2.instanceof(KeyboardEvent)
});
const actionSpec = defineSpec({
	props: actionPropsSchema,
	state: actionStateSchema,
	events: actionEventsSchema,
	derived: {
		isLoading: (state) => state.loading,
		isDisabled: (state, props) => props.disabled || state.loading,
		isPressed: (state) => state.pressed,
		isFocused: (state) => state.focused,
		isHovered: (state) => state.hovered,
		hasIcon: (props) => !!props.icon
	}
});
const ActionComponent = composeComponent({
	name: "action",
	version: "1.0.0",
	spec: actionSpec,
	capabilities: {
		interactive: InteractiveCapability,
		"data-driven": DataDrivenCapability,
		theming: ThemingCapability,
		accessibilizing: AccessibilizingCapability,
		animating: AnimatingCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		interactive: {
			keyboard: true,
			drag: false
		},
		theming: {
			variant: "primary",
			size: "md"
		},
		animating: {
			press: "spring",
			loading: "pulse"
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Trigger an action or command",
		variants: [
			"primary",
			"secondary",
			"destructive",
			"ghost",
			"outline"
		],
		patterns: [
			"Use primary for main actions",
			"Use destructive for irreversible actions with confirmation",
			"Use ghost for secondary/tertiary actions",
			"Show loading state for async operations",
			"Provide keyboard shortcuts for power users"
		],
		antiPatterns: [
			"Do not use buttons for navigation (use links)",
			"Do not disable buttons without explanation",
			"Do not use multiple primary buttons in one view"
		],
		related: [
			"action-bar",
			"chip",
			"menu"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["button"],
			ariaAttributes: [
				"pressed",
				"expanded",
				"controls",
				"label"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => html`
    <button
      class=${theme.classes({
		variant: props.variant,
		size: props.size,
		loading: state.loading,
		disabled: state.isDisabled
	})}
      type=${props.type}
      ?disabled=${state.isDisabled}
      ?aria-pressed=${props.ariaPressed ?? state.pressed}
      ?aria-expanded=${props.ariaExpanded}
      aria-controls=${props.ariaControls ?? ""}
      aria-label=${props.ariaLabel ?? ""}
      aria-busy=${state.loading}
      @click=${(e) => {
		if (!state.isDisabled) emit("click", e);
	}}
      @mousedown=${() => emit("hover", true)}
      @mouseup=${() => emit("hover", false)}
      @mouseleave=${() => emit("hover", false)}
      @focus=${() => emit("focus", true)}
      @blur=${() => emit("focus", false)}
      @keydown=${(e) => emit("keyDown", e)}
    >
      ${state.loading ? html`<sg-loader size="sm" aria-hidden="true"></sg-loader>` : props.icon && props.iconPosition === "start" ? html`<sg-glyph name=${props.icon} aria-hidden="true"></sg-glyph>` : nothing}
      <slot></slot>
      ${props.icon && props.iconPosition === "end" ? html`<sg-glyph name=${props.icon} aria-hidden="true"></sg-glyph>` : nothing}
    </button>
  `
});
// src/components/field.ts
const fieldPropsSchema = z$2.object({
	type: z$2.enum([
		"text",
		"email",
		"password",
		"number",
		"tel",
		"url",
		"search",
		"textarea",
		"select"
	]).default("text"),
	label: z$2.string().optional(),
	placeholder: z$2.string().optional(),
	value: z$2.string().default(""),
	defaultValue: z$2.string().optional(),
	disabled: z$2.boolean().default(false),
	readonly: z$2.boolean().default(false),
	required: z$2.boolean().default(false),
	error: z$2.string().optional(),
	hint: z$2.string().optional(),
	icon: z$2.string().optional(),
	iconPosition: z$2.enum(["start", "end"]).default("start"),
	size: z$2.enum([
		"xs",
		"sm",
		"md",
		"lg"
	]).default("md"),
	autocomplete: z$2.string().optional(),
	name: z$2.string().optional(),
	id: z$2.string().optional(),
	ariaLabel: z$2.string().optional(),
	ariaDescribedBy: z$2.string().optional(),
	min: z$2.string().optional(),
	max: z$2.string().optional(),
	step: z$2.string().optional(),
	pattern: z$2.string().optional(),
	maxLength: z$2.number().optional(),
	minLength: z$2.number().optional(),
	rows: z$2.number().default(3),
	cols: z$2.number().optional(),
	options: z$2.array(z$2.object({
		value: z$2.string(),
		label: z$2.string(),
		disabled: z$2.boolean().optional()
	})).optional(),
	multiple: z$2.boolean().default(false)
});
const fieldStateSchema = z$2.object({
	value: z$2.string().default(""),
	focused: z$2.boolean().default(false),
	hovered: z$2.boolean().default(false),
	dirty: z$2.boolean().default(false),
	valid: z$2.boolean().default(true)
});
const fieldEventsSchema = z$2.object({
	change: z$2.string(),
	input: z$2.string(),
	focus: z$2.boolean(),
	blur: z$2.boolean(),
	hover: z$2.boolean(),
	keyDown: z$2.instanceof(KeyboardEvent),
	invalid: z$2.string()
});
const fieldSpec = defineSpec({
	props: fieldPropsSchema,
	state: fieldStateSchema,
	events: fieldEventsSchema,
	derived: {
		isDisabled: (state, props) => props.disabled || props.readonly,
		isInvalid: (state, props) => !state.valid || !!props.error,
		hasValue: (state) => state.value.length > 0,
		hasError: (state, props) => !!props.error || !state.valid,
		hasHint: (state, props) => !!props.hint || !state.valid && props.error,
		showIcon: (props) => !!props.icon,
		isTextarea: (props) => props.type === "textarea",
		isSelect: (props) => props.type === "select"
	}
});
const FieldComponent = composeComponent({
	name: "field",
	version: "1.0.0",
	spec: fieldSpec,
	capabilities: {
		interactive: InteractiveCapability,
		"data-driven": DataDrivenCapability,
		theming: ThemingCapability,
		accessibilizing: AccessibilizingCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		interactive: {
			keyboard: true,
			drag: false
		},
		theming: { size: "md" },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Capture and validate user input",
		variants: [
			"text",
			"email",
			"password",
			"number",
			"tel",
			"url",
			"search",
			"textarea",
			"select"
		],
		patterns: [
			"Always associate with a label",
			"Show validation errors inline",
			"Use appropriate input types for mobile keyboards",
			"Provide helpful hints for complex fields",
			"Use autocomplete for better UX"
		],
		antiPatterns: [
			"Do not use placeholder as a label replacement",
			"Do not disable fields without explanation",
			"Do not validate on every keystroke without debounce"
		],
		related: [
			"field-group",
			"form",
			"select",
			"textarea"
		],
		complexity: "medium",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: [
				"textbox",
				"combobox",
				"searchbox"
			],
			ariaAttributes: [
				"label",
				"describedby",
				"required",
				"invalid",
				"readonly",
				"disabled"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const inputId = props.id ?? `sg-field-${Math.random().toString(36).slice(2, 9)}`;
		const errorId = props.error ? `${inputId}-error` : void 0;
		const hintId = props.hint ? `${inputId}-hint` : void 0;
		const describedBy = [errorId, hintId].filter(Boolean).join(" ") || void 0;
		const renderInput = () => {
			if (props.type === "textarea") return html`
          <textarea
            class=${theme.classes({
				variant: "field",
				size: props.size,
				error: state.isInvalid,
				disabled: state.isDisabled
			})}
            id=${inputId}
            ?disabled=${state.isDisabled}
            ?readonly=${props.readonly}
            ?required=${props.required}
            placeholder=${props.placeholder ?? ""}
            .value=${state.value}
            @input=${(e) => emit("input", e.target.value)}
            @change=${(e) => emit("change", e.target.value)}
            @focus=${() => emit("focus", true)}
            @blur=${() => emit("focus", false)}
            @mouseenter=${() => emit("hover", true)}
            @mouseleave=${() => emit("hover", false)}
            @keydown=${(e) => emit("keyDown", e)}
            aria-invalid=${state.isInvalid}
            aria-describedby=${describedBy ?? ""}
            aria-label=${props.ariaLabel ?? ""}
            rows=${props.rows}
            cols=${props.cols ?? ""}
            minlength=${props.minLength ?? ""}
            maxlength=${props.maxLength ?? ""}
          ></textarea>
        `;
			if (props.type === "select") return html`
          <select
            class=${theme.classes({
				variant: "field",
				size: props.size,
				error: state.isInvalid,
				disabled: state.isDisabled
			})}
            id=${inputId}
            ?disabled=${state.isDisabled}
            ?required=${props.required}
            ?multiple=${props.multiple}
            .value=${state.value}
            @input=${(e) => emit("input", e.target.value)}
            @change=${(e) => emit("change", e.target.value)}
            @focus=${() => emit("focus", true)}
            @blur=${() => emit("focus", false)}
            @mouseenter=${() => emit("hover", true)}
            @mouseleave=${() => emit("hover", false)}
            @keydown=${(e) => emit("keyDown", e)}
            aria-invalid=${state.isInvalid}
            aria-describedby=${describedBy ?? ""}
            aria-label=${props.ariaLabel ?? ""}
            name=${props.name ?? ""}
          >
            ${props.placeholder ? html`<option value="" disabled selected>${props.placeholder}</option>` : nothing$1}
            ${props.options?.map((opt) => html`
              <option value=${opt.value} ?disabled=${opt.disabled}>${opt.label}</option>
            `) ?? nothing$1}
          </select>
        `;
			return html`
        <input
          class=${theme.classes({
				variant: "field",
				size: props.size,
				error: state.isInvalid,
				disabled: state.isDisabled
			})}
          type=${props.type}
          id=${inputId}
          ?disabled=${state.isDisabled}
          ?readonly=${props.readonly}
          ?required=${props.required}
          placeholder=${props.placeholder ?? ""}
          .value=${state.value}
          @input=${(e) => emit("input", e.target.value)}
          @change=${(e) => emit("change", e.target.value)}
          @focus=${() => emit("focus", true)}
          @blur=${() => emit("focus", false)}
          @mouseenter=${() => emit("hover", true)}
          @mouseleave=${() => emit("hover", false)}
          @keydown=${(e) => emit("keyDown", e)}
          aria-invalid=${state.isInvalid}
          aria-describedby=${describedBy ?? ""}
          aria-label=${props.ariaLabel ?? ""}
          name=${props.name ?? ""}
          autocomplete=${props.autocomplete ?? ""}
          min=${props.min ?? ""}
          max=${props.max ?? ""}
          step=${props.step ?? ""}
          pattern=${props.pattern ?? ""}
          minlength=${props.minLength ?? ""}
          maxlength=${props.maxLength ?? ""}
        />
      `;
		};
		return html`
      <div class=${theme.classes({
			variant: "field-wrapper",
			size: props.size
		})}>
        ${props.label ? html`
          <label class=${theme.classes({ variant: "field-label" })} for=${inputId}>
            ${props.label}
            ${props.required ? html`<span class=${theme.classes({ variant: "field-required" })} aria-hidden="true">*</span>` : nothing$1}
          </label>
        ` : nothing$1}
        <div class=${theme.classes({ variant: "field-input-wrapper" })}>
          ${props.icon && props.iconPosition === "start" ? html`
            <sg-glyph name=${props.icon} class=${theme.classes({ variant: "field-icon" })} aria-hidden="true"></sg-glyph>
          ` : nothing$1}
          ${renderInput()}
          ${props.icon && props.iconPosition === "end" ? html`
            <sg-glyph name=${props.icon} class=${theme.classes({ variant: "field-icon" })} aria-hidden="true"></sg-glyph>
          ` : nothing$1}
        </div>
        ${props.error ? html`
          <div id=${errorId} class=${theme.classes({ variant: "field-error" })} role="alert">
            <sg-glyph name="alert-circle" aria-hidden="true"></sg-glyph>
            <span>${props.error}</span>
          </div>
        ` : nothing$1}
        ${props.hint && !props.error ? html`
          <div id=${hintId} class=${theme.classes({ variant: "field-hint" })}>
            <sg-glyph name="info" aria-hidden="true"></sg-glyph>
            <span>${props.hint}</span>
          </div>
        ` : nothing$1}
      </div>
    `;
	}
});
// src/components/chip.ts
const chipPropsSchema = z$2.object({
	variant: z$2.enum([
		"default",
		"outline",
		"filled",
		"ghost"
	]).default("default"),
	size: z$2.enum([
		"xs",
		"sm",
		"md",
		"lg"
	]).default("md"),
	color: z$2.enum([
		"primary",
		"secondary",
		"success",
		"warning",
		"destructive",
		"neutral"
	]).default("primary"),
	disabled: z$2.boolean().default(false),
	dismissible: z$2.boolean().default(false),
	selectable: z$2.boolean().default(false),
	selected: z$2.boolean().default(false),
	icon: z$2.string().optional(),
	iconPosition: z$2.enum(["start", "end"]).default("start"),
	avatar: z$2.string().optional(),
	label: z$2.string().optional(),
	count: z$2.number().optional(),
	ariaLabel: z$2.string().optional(),
	ariaPressed: z$2.boolean().optional()
});
const chipStateSchema = z$2.object({
	focused: z$2.boolean().default(false),
	hovered: z$2.boolean().default(false),
	pressed: z$2.boolean().default(false)
});
const chipEventsSchema = z$2.object({
	click: z$2.instanceof(MouseEvent),
	dismiss: z$2.void(),
	select: z$2.boolean(),
	focus: z$2.boolean(),
	hover: z$2.boolean(),
	keyDown: z$2.instanceof(KeyboardEvent)
});
const chipSpec = defineSpec({
	props: chipPropsSchema,
	state: chipStateSchema,
	events: chipEventsSchema,
	derived: {
		isDisabled: (state, props) => props.disabled,
		isSelected: (state, props) => props.selected,
		isDismissible: (props) => props.dismissible,
		isSelectable: (props) => props.selectable,
		hasIcon: (props) => !!props.icon,
		hasAvatar: (props) => !!props.avatar,
		hasCount: (props) => props.count !== void 0 && props.count > 0,
		hasLabel: (props) => !!props.label
	}
});
const ChipComponent = composeComponent({
	name: "chip",
	version: "1.0.0",
	spec: chipSpec,
	capabilities: {
		interactive: InteractiveCapability,
		theming: ThemingCapability,
		animating: AnimatingCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		interactive: {
			keyboard: true,
			drag: false
		},
		theming: {
			variant: "default",
			size: "md",
			color: "primary"
		},
		animating: {
			press: "spring",
			dismiss: "fadeOut"
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Represent a compact piece of information, action, or filter",
		variants: [
			"default",
			"outline",
			"filled",
			"ghost"
		],
		patterns: [
			"Use for tags, filters, or status indicators",
			"Make dismissible for removable items",
			"Use selectable for toggle states",
			"Show counts for filter chips",
			"Use avatars for user/entity chips"
		],
		antiPatterns: [
			"Do not use chips as primary buttons",
			"Do not nest interactive elements inside chips",
			"Do not use for long text content"
		],
		related: [
			"tag",
			"badge",
			"filter",
			"action"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["button", "option"],
			ariaAttributes: [
				"pressed",
				"selected",
				"label",
				"disabled"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => html`
    ${props.dismissible ? html`
      <button
        class=${theme.classes({
		variant: "chip",
		subVariant: props.variant,
		size: props.size,
		color: props.color,
		selected: props.selected,
		disabled: props.disabled,
		focused: state.focused,
		hovered: state.hovered
	})}
        ?disabled=${props.disabled}
        aria-pressed=${props.ariaPressed ?? props.selected}
        aria-label=${props.ariaLabel ?? (props.dismissible ? t("chip.dismiss") : "")}
        @click=${(e) => {
		if (!props.disabled) emit("dismiss");
	}}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
        @keydown=${(e) => emit("keyDown", e)}
        type="button"
      >
        ${props.avatar ? html`<img src=${props.avatar} alt="" class=${theme.classes({ variant: "chip-avatar" })} />` : nothing$1}
        ${props.icon && props.iconPosition === "start" ? html`<sg-glyph name=${props.icon} class=${theme.classes({ variant: "chip-icon" })} aria-hidden="true"></sg-glyph>` : nothing$1}
        <span class=${theme.classes({ variant: "chip-label" })}>${props.label ?? ""}</span>
        ${props.icon && props.iconPosition === "end" ? html`<sg-glyph name=${props.icon} class=${theme.classes({ variant: "chip-icon" })} aria-hidden="true"></sg-glyph>` : nothing$1}
        ${props.count !== void 0 && props.count > 0 ? html`<span class=${theme.classes({ variant: "chip-count" })}>${props.count}</span>` : nothing$1}
        ${props.dismissible ? html`<sg-glyph name="x" class=${theme.classes({ variant: "chip-dismiss" })} aria-hidden="true"></sg-glyph>` : nothing$1}
      </button>
    ` : html`
      <span
        class=${theme.classes({
		variant: "chip",
		subVariant: props.variant,
		size: props.size,
		color: props.color,
		selected: props.selected,
		disabled: props.disabled,
		focused: state.focused,
		hovered: state.hovered
	})}
        role=${props.selectable ? "button" : void 0}
        tabindex=${props.selectable && !props.disabled ? 0 : -1}
        aria-pressed=${props.selectable ? props.ariaPressed ?? props.selected : void 0}
        aria-label=${props.ariaLabel ?? ""}
        @click=${(e) => {
		if (!props.disabled && props.selectable) emit("select", !props.selected);
		else if (!props.disabled) emit("click", e);
	}}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
        @keydown=${(e) => {
		if (props.selectable && (e.key === "Enter" || e.key === " ")) {
			e.preventDefault();
			emit("select", !props.selected);
		}
		emit("keyDown", e);
	}}
      >
        ${props.avatar ? html`<img src=${props.avatar} alt="" class=${theme.classes({ variant: "chip-avatar" })} />` : nothing$1}
        ${props.icon && props.iconPosition === "start" ? html`<sg-glyph name=${props.icon} class=${theme.classes({ variant: "chip-icon" })} aria-hidden="true"></sg-glyph>` : nothing$1}
        <span class=${theme.classes({ variant: "chip-label" })}>${props.label ?? ""}</span>
        ${props.icon && props.iconPosition === "end" ? html`<sg-glyph name=${props.icon} class=${theme.classes({ variant: "chip-icon" })} aria-hidden="true"></sg-glyph>` : nothing$1}
        ${props.count !== void 0 && props.count > 0 ? html`<span class=${theme.classes({ variant: "chip-count" })}>${props.count}</span>` : nothing$1}
      </span>
    `}
  `
});
// src/components/loader.ts
const loaderPropsSchema = z$2.object({
	variant: z$2.enum([
		"spinner",
		"dots",
		"pulse",
		"bar",
		"skeleton"
	]).default("spinner"),
	size: z$2.enum([
		"xs",
		"sm",
		"md",
		"lg",
		"xl"
	]).default("md"),
	color: z$2.enum([
		"primary",
		"secondary",
		"neutral",
		"inherit"
	]).default("primary"),
	label: z$2.string().optional(),
	inline: z$2.boolean().default(false),
	overlay: z$2.boolean().default(false),
	progress: z$2.number().min(0).max(100).optional(),
	indeterminate: z$2.boolean().default(true),
	speed: z$2.number().positive().default(1),
	ariaLabel: z$2.string().optional(),
	ariaLive: z$2.enum([
		"polite",
		"assertive",
		"off"
	]).default("polite")
});
const loaderStateSchema = z$2.object({
	visible: z$2.boolean().default(true),
	progress: z$2.number().min(0).max(100).optional()
});
const loaderEventsSchema = z$2.object({
	complete: z$2.void(),
	cancel: z$2.void()
});
const loaderSpec = defineSpec({
	props: loaderPropsSchema,
	state: loaderStateSchema,
	events: loaderEventsSchema,
	derived: {
		isIndeterminate: (state, props) => props.indeterminate && props.progress === void 0,
		showProgress: (props) => props.progress !== void 0,
		isOverlay: (props) => props.overlay,
		isInline: (props) => props.inline,
		hasLabel: (props) => !!props.label
	}
});
const spinnerSvg = (size, color) => html`
  <svg
    class="sg-loader-spinner"
    width=${size}
    height=${size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <circle
      class="sg-loader-spinner-track"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      opacity="0.25"
    />
    <circle
      class="sg-loader-spinner-head"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      stroke-dasharray="31.4 31.4"
      stroke-dashoffset="0"
    />
  </svg>
`;
const dotsSvg = (size) => html`
  <svg class="sg-loader-dots" width=${size} height=${size} viewBox="0 0 40 12" aria-hidden="true">
    <circle cx="6" cy="6" r="5" fill="currentColor" class="sg-loader-dot" />
    <circle cx="20" cy="6" r="5" fill="currentColor" class="sg-loader-dot" style="animation-delay: 0.15s" />
    <circle cx="34" cy="6" r="5" fill="currentColor" class="sg-loader-dot" style="animation-delay: 0.3s" />
  </svg>
`;
const pulseSvg = (size) => html`
  <svg class="sg-loader-pulse" width=${size} height=${size} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="4" fill="currentColor" class="sg-loader-pulse-rect" />
  </svg>
`;
const barSvg = (size, progress) => html`
  <svg class="sg-loader-bar" width=${size} height="4" viewBox="0 0 100 4" aria-hidden="true">
    <rect x="0" y="0" width="100" height="4" rx="2" fill="currentColor" opacity="0.2" />
    <rect
      x="0"
      y="0"
      width=${progress ?? 0}
      height="4"
      rx="2"
      fill="currentColor"
      class="sg-loader-bar-progress"
    />
  </svg>
`;
const skeletonSvg = (width, height) => html`
  <svg class="sg-loader-skeleton" width=${width} height=${height} viewBox="0 0 100 10" aria-hidden="true">
    <rect x="0" y="0" width="100" height="10" rx="4" fill="currentColor" class="sg-loader-skeleton-rect" />
  </svg>
`;
const sizeMap = {
	xs: "16px",
	sm: "24px",
	md: "32px",
	lg: "48px",
	xl: "64px"
};
const LoaderComponent = composeComponent({
	name: "loader",
	version: "1.0.0",
	spec: loaderSpec,
	capabilities: {
		theming: ThemingCapability,
		accessibilizing: AccessibilizingCapability,
		animating: AnimatingCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: {
			variant: "spinner",
			size: "md",
			color: "primary"
		},
		animating: {
			spin: "linear",
			pulse: "ease-in-out"
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Indicate loading, progress, or pending state",
		variants: [
			"spinner",
			"dots",
			"pulse",
			"bar",
			"skeleton"
		],
		patterns: [
			"Use spinner for indeterminate short loads",
			"Use progress bar for determinate operations",
			"Use skeleton for content placeholders",
			"Use dots/pulse for subtle inline loading",
			"Provide accessible label for screen readers"
		],
		antiPatterns: [
			"Do not use spinner for long operations without progress",
			"Do not block interaction unnecessarily with overlays",
			"Do not use multiple loaders for the same operation"
		],
		related: [
			"progress",
			"skeleton",
			"placeholder"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["status", "progressbar"],
			ariaAttributes: [
				"label",
				"live",
				"valuenow",
				"valuemin",
				"valuemax"
			],
			keyboardSupport: false,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const size = sizeMap[props.size];
		const colorClass = theme.classes({
			variant: "loader",
			color: props.color
		});
		const wrapperClass = theme.classes({
			variant: "loader-wrapper",
			inline: props.inline,
			overlay: props.overlay,
			variant: props.variant
		});
		const renderLoader = () => {
			switch (props.variant) {
				case "spinner": return spinnerSvg(size, colorClass);
				case "dots": return dotsSvg(size);
				case "pulse": return pulseSvg(size);
				case "bar": return barSvg(size, state.progress ?? props.progress);
				case "skeleton": return skeletonSvg(props.inline ? "auto" : "100%", size);
				default: return spinnerSvg(size, colorClass);
			}
		};
		return html`
      <div
        class=${wrapperClass}
        role=${props.progress !== void 0 || !props.indeterminate ? "progressbar" : "status"}
        aria-label=${props.ariaLabel ?? t("loader.loading")}
        aria-live=${props.ariaLive}
        aria-busy=${props.indeterminate ? "true" : "false"}
        aria-valuenow=${state.progress ?? props.progress ?? 0}
        aria-valuemin="0"
        aria-valuemax="100"
        style=${props.overlay ? "position: fixed; inset: 0; z-index: var(--z-modal);" : ""}
      >
        <div class=${theme.classes({
			variant: "loader-content",
			color: props.color
		})} style="font-size: ${size};">
          ${renderLoader()}
        </div>
        ${props.label ? html`<span class=${theme.classes({ variant: "loader-label" })}>${props.label}</span>` : nothing$1}
        ${props.overlay && !props.inline ? html`
          <div class=${theme.classes({ variant: "loader-overlay" })} @click=${() => emit("cancel")}></div>
        ` : nothing$1}
      </div>
    `;
	}
});
// src/presets/agent-dashboard.ts
const agentDashboardPreset = {
	name: "AgentDashboard",
	description: "Full-featured agent monitoring and control",
	version: "1.0.0",
	capabilities: {
		theming: {
			theme: "dark",
			density: "comfortable"
		},
		layouting: {
			grid: {
				areas: {
					header: "h h h",
					sidebar: "s m m",
					footer: "f f f"
				},
				rows: "auto 1fr auto",
				cols: "280px 1fr 1fr"
			},
			breakpoints: { mobile: "1fr / 1fr / 1fr" }
		},
		interactive: {
			keyboard: true,
			shortcuts: true
		},
		analyzing: {
			enabled: true,
			sampleRate: .1
		},
		"ai-enabling": {
			copilot: true,
			hints: true
		}
	},
	components: {
		header: {
			component: "surface",
			capabilities: { layouting: { kind: "header" } }
		},
		sidebar: {
			component: "surface",
			capabilities: { layouting: {
				kind: "drawer",
				docked: "left"
			} }
		},
		main: {
			component: "graph",
			capabilities: { rendering: {
				backend: "spacegraphjs",
				projection: "3d"
			} }
		},
		bottom: {
			component: "lens",
			capabilities: {
				rendering: { projection: "2d" },
				layouting: { paginated: true }
			}
		},
		actionBar: {
			component: "action-bar",
			capabilities: { layouting: { groups: [
				"control",
				"view",
				"tools"
			] } }
		},
		focus: {
			component: "focus",
			capabilities: { interactive: { scope: "workspace" } }
		},
		aspects: {
			component: "aspects",
			capabilities: { "data-driven": { taxonomy: "cognitive" } }
		},
		hud: {
			component: "hud",
			capabilities: { analyzing: { metrics: [
				"cpu",
				"memory",
				"tokens"
			] } }
		}
	},
	plugins: [
		"analytics",
		"ai-copilot",
		"a11y",
		"error-boundary"
	]
};
// src/presets/human-editor.ts
const humanEditorPreset = {
	name: "HumanEditor",
	description: "Rich text and code editing environment",
	version: "1.0.0",
	capabilities: {
		theming: {
			theme: "light",
			density: "comfortable"
		},
		layouting: {
			grid: {
				areas: {
					toolbar: "t t t",
					sidebar: "s e e",
					status: "s b b"
				},
				rows: "auto 1fr auto",
				cols: "260px 1fr 1fr"
			},
			breakpoints: { mobile: "1fr / 1fr / 1fr" }
		},
		interactive: {
			keyboard: true,
			shortcuts: true,
			drag: true
		},
		internationalizing: { locale: "en" },
		accessibilizing: {
			announceByDefault: true,
			trapFocus: true
		},
		"ai-enabling": {
			copilot: true,
			hints: true,
			explain: true
		}
	},
	components: {
		toolbar: {
			component: "action-bar",
			capabilities: { layouting: { groups: [
				"file",
				"edit",
				"view",
				"tools"
			] } }
		},
		sidebar: {
			component: "tree",
			capabilities: { layouting: {
				kind: "sidebar",
				collapsible: true
			} }
		},
		editor: {
			component: "code",
			capabilities: {
				rendering: { backend: "monaco" },
				"data-driven": { schema: "typescript" }
			}
		},
		status: {
			component: "hud",
			capabilities: { analyzing: { metrics: [
				"lines",
				"chars",
				"encoding"
			] } }
		}
	},
	plugins: [
		"ai-copilot",
		"a11y",
		"error-boundary",
		"auto-save"
	]
};
// src/presets/audit-viewer.ts
const auditViewerPreset = {
	name: "AuditViewer",
	description: "Security and compliance audit log viewer",
	version: "1.0.0",
	capabilities: {
		theming: {
			theme: "dark",
			density: "compact"
		},
		layouting: {
			grid: {
				areas: {
					header: "h h h",
					filters: "f l l",
					timeline: "t l l",
					details: "d d d"
				},
				rows: "auto auto 1fr auto",
				cols: "300px 1fr 1fr"
			},
			breakpoints: { mobile: "1fr / 1fr / 1fr" }
		},
		interactive: {
			keyboard: true,
			shortcuts: true
		},
		analyzing: {
			enabled: true,
			sampleRate: 1
		},
		accessibilizing: {
			announceByDefault: true,
			focusVisible: true
		},
		exporting: { formats: [
			"csv",
			"json",
			"pdf"
		] }
	},
	components: {
		header: {
			component: "action-bar",
			capabilities: { layouting: { groups: [
				"search",
				"filter",
				"export"
			] } }
		},
		filters: {
			component: "field",
			capabilities: { "data-driven": { schema: "audit-filter" } }
		},
		timeline: {
			component: "chart",
			capabilities: { rendering: {
				backend: "chartjs",
				projection: "2d"
			} }
		},
		list: {
			component: "tree",
			capabilities: { layouting: { virtualized: true } }
		},
		details: {
			component: "diff",
			capabilities: { rendering: { backend: "diff2html" } }
		}
	},
	plugins: [
		"analytics",
		"export",
		"a11y",
		"error-boundary"
	]
};
// src/presets/training-monitor.ts
const trainingMonitorPreset = {
	name: "TrainingMonitor",
	description: "ML model training metrics and visualization",
	version: "1.0.0",
	capabilities: {
		theming: {
			theme: "dark",
			density: "comfortable"
		},
		layouting: {
			grid: {
				areas: {
					header: "h h h h",
					metrics: "m1 m2 m3 m4",
					charts: "c c c c",
					logs: "l l l l"
				},
				rows: "auto auto 1fr auto",
				cols: "1fr 1fr 1fr 1fr"
			},
			breakpoints: { mobile: "1fr / 1fr / 1fr / 1fr" }
		},
		interactive: { keyboard: true },
		analyzing: {
			enabled: true,
			sampleRate: .5
		},
		exporting: { formats: [
			"csv",
			"json",
			"png",
			"pdf"
		] },
		"ai-enabling": {
			copilot: true,
			hints: true
		}
	},
	components: {
		header: {
			component: "action-bar",
			capabilities: { layouting: { groups: [
				"control",
				"config",
				"export"
			] } }
		},
		metrics: {
			component: "micro-chart",
			capabilities: { rendering: { backend: "sparkline" } }
		},
		charts: {
			component: "chart",
			capabilities: { rendering: {
				backend: "chartjs",
				projection: "2d",
				lod: true
			} }
		},
		logs: {
			component: "text",
			capabilities: { exporting: { formats: ["txt", "json"] } }
		}
	},
	plugins: [
		"analytics",
		"export",
		"a11y",
		"error-boundary",
		"real-time"
	]
};
// src/contracts/exports.ts
function generatePackageExports(registry) {
	return registry.generateExports();
}
function writePackageExports(exports, outputPath) {
	console.log("Writing package exports to", outputPath);
}
// src/contracts/storybook.ts
function generateStorybookConfig(registry) {
	return registry.generateStorybook();
}
function generateComponentStory(componentName) {
	return `import type { Meta, StoryObj } from '@storybook/web-components';
import { ${componentName}Component } from '@senars/ui-components/components/${componentName}';
import { html } from '@senars/ui-components';

const meta: Meta = {
  title: 'Components/${componentName}',
  component: '${componentName}',
  argTypes: {
    // Auto-generated from component spec
  },
  render: (args) => html\`<${componentName} \${Object.entries(args).map(([k, v]) => \`.\${k}=\${JSON.stringify(v)}\`).join(' ')}></${componentName}>\`,
};

export default meta;
type Story = StoryObj;

export const Default: Story = {
  args: {
    // Default props from component spec
  },
};

export const Variants: Story = {
  args: {
    // Variant examples
  },
};
`;
}
function generateStoryIndex(components) {
	return components.map((c) => `export * from './${c}.stories';`).join("\n");
}
// src/contracts/barrels.ts
function generateBarrelFiles(registry) {
	return registry.generateBarrels();
}
function writeBarrelFiles(barrels, outputDir) {
	console.log("Writing barrel files to", outputDir);
}
// src/contracts/docs.ts
function generateDocs(registry) {
	return registry.generateDocs();
}
function writeDocs(docs, outputDir) {
	console.log("Writing docs to", outputDir);
}
function generateReadme(components) {
	return `# @senars/ui-components

Unified UI component library for SeNARS.

## Components

${components.map((c) => `- [${c}](./components/${c}.md)`).join("\n")}

## Capabilities

- interactive
- data-driven
- theming
- internationalizing
- accessibilizing
- ai-enabling
- animating
- rendering
- layouting
- performing
- securing
- erroring
- persisting
- collaborating
- printing
- exporting
- testing
- analyzing
- schema
- context
- signal
- plugin
- preset
- registry

## Presets

- AgentDashboard
- HumanEditor
- AuditViewer
- TrainingMonitor
`;
}
// src/contracts/codemods.ts
function generateCodemods(registry) {
	return registry.generateCodemods();
}
function writeCodemods(codemods, outputDir) {
	console.log("Writing codemods to", outputDir);
}
// src/contracts/schematics.ts
function generateSchematics(registry) {
	return registry.generateSchematics();
}
function writeSchematics(schematics, outputDir) {
	console.log("Writing schematics to", outputDir);
}
// src/schematics/component.ts
function generateComponent(spec) {
	const propsSchema = generateZodSchema(spec, "Props");
	const stateSchema = generateZodSchema(spec, "State");
	const eventsSchema = generateZodSchema(spec, "Events");
	const capabilities = spec.capabilities.map((c) => `    ${c}: ${c}Capability,`).join("\n");
	const defaults = generateDefaults(spec.props);
	return `import { z } from 'zod';
import { html } from '../core/types.js';
import type { Component, Spec } from '../core/types.js';
import { composeComponent, defineSpec } from '../core/component.js';
${spec.capabilities.map((c) => `import { ${c.charAt(0).toUpperCase() + c.slice(1)}Capability } from '../capabilities/${c}.js';`).join("\n")}

${propsSchema}

${stateSchema}

${eventsSchema}

export const ${spec.name}Spec = defineSpec({
  props: ${spec.name}PropsSchema,
  state: ${spec.name}StateSchema,
  events: ${spec.name}EventsSchema,
  derived: {},
});

export const ${spec.name}Component = composeComponent({
  name: '${spec.name}',
  version: '${spec.version}',
  spec: ${spec.name}Spec,
  capabilities: {
${capabilities}
  },
  defaults: {
${defaults}
  },
  ai: {
    purpose: '${spec.ai.purpose}',
    variants: ${JSON.stringify(spec.ai.variants)},
    patterns: ${JSON.stringify(spec.ai.patterns)},
    antiPatterns: ${JSON.stringify(spec.ai.antiPatterns)},
    related: ${JSON.stringify(spec.ai.related)},
    complexity: '${spec.ai.complexity}',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: { roles: [], ariaAttributes: [], keyboardSupport: true, screenReaderSupport: true },
  },
  render: ({ props, state, emit, theme, t, ai }) => html\`\`,
});
`;
}
function generateZodSchema(spec, suffix) {
	const fields = Object.entries(spec[suffix.toLowerCase()]).map(([key, value]) => {
		if ("payload" in value) return `  ${key}: z.any(), // ${value.description ?? ""}`;
		const prop = value;
		let zodType;
		switch (prop.type) {
			case "string":
				zodType = "z.string()";
				break;
			case "number":
				zodType = "z.number()";
				break;
			case "boolean":
				zodType = "z.boolean()";
				break;
			case "enum":
				zodType = `z.enum([${prop.enum?.map((e) => `'${e}'`).join(", ")}])`;
				break;
			case "object":
				zodType = "z.object({})";
				break;
			case "array":
				zodType = "z.array(z.unknown())";
				break;
			default: zodType = "z.unknown()";
		}
		if (!prop.required) zodType += ".optional()";
		if (prop.default !== void 0) zodType += `.default(${JSON.stringify(prop.default)})`;
		return `  ${key}: ${zodType}, // ${prop.description ?? ""}`;
	}).join("\n");
	return `export const ${spec.name}${suffix}Schema = z.object({
${fields}
});`;
}
function generateDefaults(props) {
	return Object.entries(props).filter(([, v]) => v.default !== void 0).map(([k, v]) => `    ${k}: ${JSON.stringify(v.default)},`).join("\n");
}
// src/schematics/test.ts
function generateTest(spec) {
	const testCases = spec.testCases.map((tc) => `
  it('${tc.name}', () => {
    const { container } = render(${spec.componentName}Component.render({
      props: ${JSON.stringify({
		...spec.props,
		...tc.props
	})},
      state: {},
      emit: () => {},
      theme: {},
      t: {},
      ai: {},
    }));
    ${tc.snapshot ? `expect(container).toMatchSnapshot();` : ""}
    ${tc.a11y ? `expect(container).toHaveNoViolations();` : ""}
    ${tc.expect ? tc.expect : ""}
  });`).join("");
	return `import { describe, it, expect } from 'vitest';
import { ${spec.componentName}Component } from './${spec.componentName}';
import { render } from '@testing-library/dom';
${spec.testCases.some((tc) => tc.a11y) ? "import '@testing-library/jest-dom';" : ""}

describe('${spec.componentName}', () => {
${testCases}
});
`;
}
// src/schematics/story.ts
function generateStory(spec) {
	const variants = spec.variants.map((v) => `
export const ${v.name}: Story = {
  args: ${JSON.stringify(v.props, null, 2)},
  ${v.description ? `parameters: { docs: { description: { story: '${v.description}' } } },` : ""}
};`).join("");
	return `import type { Meta, StoryObj } from '@storybook/web-components';
import { ${spec.componentName}Component } from './${spec.componentName}';
import { html } from '../core/types.js';

const meta: Meta = {
  title: 'Components/${spec.componentName}',
  component: '${spec.componentName}',
  argTypes: {
    // Auto-generated from component spec
  },
  render: (args) => html\`<${spec.componentName} \${Object.entries(args).map(([k, v]) => \`.\${k}=\${JSON.stringify(v)}\`).join(' ')}></${spec.componentName}>\`,
};

export default meta;
type Story = StoryObj;
${variants}
`;
}
// src/schematics/codemod.ts
function generateCodemod(spec) {
	switch (spec.type) {
		case "import": return `export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.ImportDeclaration, { source: { value: '${spec.from}' } })
    .replaceWith((path) => {
      path.node.source.value = '${spec.to}';
      return path.node;
    })
    .toSource();
}`;
		case "component": return `export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.JSXElement, { openingElement: { name: { name: '${spec.from}' } } })
    .replaceWith((path) => {
      path.node.openingElement.name.name = '${spec.to}';
      if (path.node.closingElement) {
        path.node.closingElement.name.name = '${spec.to}';
      }
      return path.node;
    })
    .toSource();
}`;
		case "prop":
			const mappings = spec.mapping ?? {};
			return `export default function transformer(file, api) {
  const j = api.jscodeshift;
  ${Object.entries(mappings).map(([oldProp, newProp]) => `
  const ${oldProp}Replaced = j(file.source)
    .find(j.JSXAttribute, { name: { name: '${oldProp}' } })
    .replaceWith((path) => {
      return j.jsxAttribute(j.jsxIdentifier('${newProp}'), path.node.value);
    });`).join("")}
  return ${Object.keys(mappings)[0] ?? "j(file.source)"}.toSource();
}`;
		case "custom": return `// Custom codemod: ${spec.from} -> ${spec.to}
export default function transformer(file, api) {
  const j = api.jscodeshift;
  // TODO: Implement custom transformation
  return j(file.source).toSource();
}`;
		default: return `// Unknown codemod type
export default function transformer(file, api) {
  return file.source;
}`;
	}
}
// src/schematics/docs.ts
function generateDocs$1(spec) {
	return `---
title: ${spec.componentName}
version: ${spec.version}
---

# ${spec.componentName}

${spec.description}

## Purpose

${spec.ai.purpose}

## Variants

${spec.ai.variants.map((v) => `- ${v}`).join("\n")}

## Usage Patterns

${spec.ai.patterns.map((p) => `- ${p}`).join("\n")}

## Anti-Patterns

${spec.ai.antiPatterns.map((a) => `- ${a}`).join("\n")}

## Related Components

${spec.ai.related.map((r) => `- ${r}`).join("\n")}

## Props Schema

\`\`\`json
${JSON.stringify(spec.props, null, 2)}
\`\`\`

## State Schema

\`\`\`json
${JSON.stringify(spec.state, null, 2)}
\`\`\`

## Events Schema

\`\`\`json
${JSON.stringify(spec.events, null, 2)}
\`\`\`

## AI Hints

- **Complexity**: ${spec.ai.complexity}
- **Performance**: ${JSON.stringify(spec.ai.performance)}
- **Accessibility**: ${JSON.stringify(spec.ai.accessibility)}
`;
}
// src/schematics/generate.ts
async function generateAll(options) {
	const fs = await import("node:fs/promises");
	const path = await import("node:path");
	await fs.mkdir(options.outputDir, { recursive: true });
	if (options.component) {
		const componentCode = generateComponent(options.component);
		await fs.writeFile(path.join(options.outputDir, `${options.component.name}.ts`), componentCode);
	}
	if (options.test) {
		const testCode = generateTest(options.test);
		await fs.writeFile(path.join(options.outputDir, `${options.test.componentName}.test.ts`), testCode);
	}
	if (options.story) {
		const storyCode = generateStory(options.story);
		await fs.writeFile(path.join(options.outputDir, `${options.story.componentName}.stories.ts`), storyCode);
	}
	if (options.codemod) {
		const codemodCode = generateCodemod(options.codemod);
		await fs.writeFile(path.join(options.outputDir, `codemod-${options.codemod.from}-to-${options.codemod.to}.ts`), codemodCode);
	}
	if (options.docs) {
		const docsCode = generateDocs$1(options.docs);
		await fs.writeFile(path.join(options.outputDir, `${options.docs.componentName}.md`), docsCode);
	}
}
function createComponentSpecFromPrompt(prompt) {
	return {
		name: "GeneratedComponent",
		version: "1.0.0",
		description: prompt,
		props: {},
		state: {},
		events: {},
		capabilities: [
			"interactive",
			"theming",
			"accessibilizing"
		],
		ai: {
			purpose: prompt,
			variants: [],
			patterns: [],
			antiPatterns: [],
			related: [],
			complexity: "simple"
		}
	};
}
export { AIEnablingCapability, AccessibilizingCapability, ActionComponent, AnalyzingCapability, AnimatingCapability, ChipComponent, CollaboratingCapability, ComponentRegistry, DataDrivenCapability, ErroringCapability, ExportingCapability, FieldComponent, InteractiveCapability, InternationalizingCapability, LayoutingCapability, LoaderComponent, PerformingCapability, PersistingCapability, PluginManager, PresetRenderer, PrintingCapability, RenderingCapability, SchemaCapability, SecuringCapability, ThemingCapability, actionEventsSchema, actionPropsSchema, actionSpec, actionStateSchema, addAction, agentDashboardPreset, auditViewerPreset, batch, chipEventsSchema, chipPropsSchema, chipSpec, chipStateSchema, clearContext, commonAriaRoles, commonMessages, composeComponent, consume, createA11yConfig, createAISystem, createAnimatingConfig, createArraySchema, createBackend, createCapability, createComponent, createComponentSchema, createComponentSpecFromPrompt, createContextScope, createDataDrivenConfig, createDefaultSchema, createDerivedFns, createEnumSchema, createEventsSchema, createI18nConfig, createInteractiveConfig, createNullableSchema, createPlugin, createPreset, createPresetSchema, createPropsSchema, createRecordSchema, createRefineSchema, createRendererFromFactory, createSignal, createStateSchema, createStore, createThemingConfig, createTransformSchema, createUnionSchema, derived, extendSchema, fieldEventsSchema, fieldPropsSchema, fieldSpec, fieldStateSchema, generateAll, generateBarrelFiles, generateCodemod, generateCodemods, generateComponent, generateComponentStory, generateDocs as generateContractDocs, generatePackageExports, generateReadme, generateDocs$1 as generateSchematicDocs, generateSchematics, generateStory, generateStoryIndex, generateStorybookConfig, generateTest, getBackend, getCapabilityApi, getCapabilityConfig, getContextKeys, getRegisteredComponents, hasCapability, hasContext, html, humanEditorPreset, inject, interactiveCapabilityDependencies, loaderEventsSchema, loaderPropsSchema, loaderSpec, loaderStateSchema, mergeCapabilities, mergePresets, mergeSchemas, nothing$1 as nothing, presetAnimations, provide, registerBackend, registerComponentForAI, registerRendererFactory, registry, removeContext, rendererFactories, state, trainingMonitorPreset, untracked, validateEvents, validatePreset, validateProps, validateState, withContextScope, writeBarrelFiles, writeCodemods, writeDocs, writePackageExports, writeSchematics, z$1 as z };
