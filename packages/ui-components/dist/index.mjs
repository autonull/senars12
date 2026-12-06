import { z, z as z$1 } from "zod";
// \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __exportAll = (all, flags) => {
	let target = Object.setPrototypeOf({}, null);
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!(flags & 1)) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return flags & 2 ? target : Object.preventExtensions(target);
};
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
	configSchema: z$1.object({
		backend: z$1.string().default("spacegraphjs"),
		projection: z$1.enum([
			"2d",
			"3d",
			"fractal"
		]).default("2d"),
		lod: z$1.boolean().default(true),
		physics: z$1.boolean().default(false),
		layers: z$1.array(z$1.object({
			id: z$1.string(),
			type: z$1.enum([
				"nodes",
				"edges",
				"labels",
				"overlays",
				"custom"
			]),
			visible: z$1.boolean().default(true),
			order: z$1.number().default(0),
			config: z$1.record(z$1.string(), z$1.unknown()).default({})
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
		let mutableConfig = {
			...config,
			layers: [...config.layers]
		};
		return {
			setBackend: async (name) => {
				backend = createBackend(name);
			},
			setProjection: async (projection) => {
				mutableConfig.projection = projection;
			},
			getViewport: async () => backend.getViewport(),
			setViewport: async (vp) => backend.setViewport(vp),
			addLayer: (layer) => {
				mutableConfig.layers.push(layer);
				mutableConfig.layers.sort((a, b) => a.order - b.order);
			},
			removeLayer: (layerId) => {
				const idx = mutableConfig.layers.findIndex((l) => l.id === layerId);
				if (idx >= 0) mutableConfig.layers.splice(idx, 1);
			},
			setLayerVisible: (layerId, visible) => {
				const layer = mutableConfig.layers.find((l) => l.id === layerId);
				if (layer) layer.visible = visible;
			},
			setLayerOrder: (layerId, order) => {
				const layer = mutableConfig.layers.find((l) => l.id === layerId);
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
// src/capabilities/accessibilizing.ts
const AccessibilizingCapability = createCapability({
	name: "accessibilizing",
	version: "1.0.0",
	configSchema: z$1.object({
		announceByDefault: z$1.boolean().default(true),
		trapFocus: z$1.boolean().default(false),
		focusVisible: z$1.boolean().default(true),
		reducedMotion: z$1.boolean().default(false)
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
// src/core/ai-registry.ts
let componentRegistry = [];
function registerComponentForAI(component) {
	componentRegistry.push(component);
}
function getRegisteredComponents() {
	return [...componentRegistry];
}
// src/core/ai.ts
const AIEnablingCapability = createCapability({
	name: "ai-enabling",
	version: "1.0.0",
	configSchema: z$1.object({
		copilot: z$1.boolean().default(false),
		hints: z$1.boolean().default(true),
		explain: z$1.boolean().default(true)
	}),
	defaultConfig: {
		copilot: false,
		hints: true,
		explain: true
	},
	api: {},
	defaultImpl: (config, emit) => ({
		toPrompt: (context) => `AI-enabled component (context: ${JSON.stringify(context)})`,
		explain: (detail) => detail === "brief" ? "AI-enabled component" : "This component has AI capabilities enabled.",
		generateExample: (variant) => `<component${variant ? ` variant="${variant}"` : ""}></component>`,
		generateCodemod: (from, to) => `// Codemod: ${from.name} -> ${to.name}`,
		suggest: (task, context) => suggestComponents(task, context)
	}),
	dependencies: ["data-driven"]
});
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
	return getRegisteredComponents().filter((comp) => {
		const searchText = `${comp.name} ${comp.ai.purpose} ${comp.ai.patterns.join(" ")}`.toLowerCase();
		return keywords.some((kw) => searchText.includes(kw));
	}).slice(0, 5);
}
function createAISystem(components) {
	for (const component of components) registerComponentForAI(component);
	return {
		toPrompt: (component, context) => serializeComponent(component, context),
		explain: (component, detail) => generateExplanation(component, detail),
		generateExample: (component, variant) => generateExample(component, variant),
		generateCodemod: (from, to) => generateCodemod$1(from, to),
		suggest: (task, context) => suggestComponents(task, context)
	};
}
// src/capabilities/analyzing.ts
const AnalyzingCapability = createCapability({
	name: "analyzing",
	version: "1.0.0",
	configSchema: z$1.object({
		events: z$1.array(z$1.object({
			name: z$1.string(),
			schema: z$1.any(),
			required: z$1.boolean().optional()
		})).default([]),
		consent: z$1.boolean().default(false),
		sampling: z$1.number().min(0).max(1).default(1)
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
	dependencies: []
});
// src/capabilities/animating.ts
const AnimatingCapability = createCapability({
	name: "animating",
	version: "1.0.0",
	configSchema: z$1.object({
		spring: z$1.object({
			stiffness: z$1.number().default(300),
			damping: z$1.number().default(30),
			mass: z$1.number().default(1),
			velocity: z$1.number().default(0)
		}).default({
			stiffness: 300,
			damping: 30,
			mass: 1,
			velocity: 0
		}),
		keyframe: z$1.object({
			duration: z$1.number().default(200),
			easing: z$1.string().default("ease"),
			iterations: z$1.union([z$1.number(), z$1.literal("infinite")]).default(1),
			direction: z$1.enum([
				"normal",
				"reverse",
				"alternate",
				"alternate-reverse"
			]).default("normal"),
			fill: z$1.enum([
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
		stagger: z$1.object({
			delay: z$1.number().default(50),
			maxDelay: z$1.number().default(500)
		}).default({
			delay: 50,
			maxDelay: 500
		}),
		reducedMotion: z$1.boolean().default(false)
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
// src/capabilities/collaborating.ts
const CollaboratingCapability = createCapability({
	name: "collaborating",
	version: "1.0.0",
	configSchema: z$1.object({
		presence: z$1.boolean().default(true),
		cursors: z$1.boolean().default(true),
		locks: z$1.boolean().default(false),
		crdt: z$1.boolean().default(false)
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
// src/capabilities/data-driven.ts
const DataDrivenCapability = createCapability({
	name: "data-driven",
	version: "1.0.0",
	configSchema: z$1.object({
		schema: z$1.any(),
		validateOnChange: z$1.boolean().default(true),
		transform: z$1.function().optional(),
		defaults: z$1.record(z$1.string(), z$1.unknown()).optional()
	}),
	defaultConfig: {
		schema: z$1.any(),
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
	dependencies: ["schema"]
});
function createDataDrivenConfig(schema, overrides = {}) {
	return {
		schema,
		validateOnChange: true,
		...overrides
	};
}
// src/capabilities/erroring.ts
const ErroringCapability = createCapability({
	name: "erroring",
	version: "1.0.0",
	configSchema: z$1.object({
		retry: z$1.object({
			attempts: z$1.number().default(3),
			delay: z$1.number().default(1e3),
			backoff: z$1.enum([
				"exponential",
				"linear",
				"constant"
			]).default("exponential"),
			retryable: z$1.function().optional()
		}).default({
			attempts: 3,
			delay: 1e3,
			backoff: "exponential"
		}),
		fallback: z$1.object({
			component: z$1.string().optional(),
			render: z$1.function().optional()
		}).optional(),
		boundary: z$1.boolean().default(true),
		recovery: z$1.object({
			onError: z$1.function().optional(),
			onRecover: z$1.function().optional()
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
// src/capabilities/exporting.ts
const ExportingCapability = createCapability({
	name: "exporting",
	version: "1.0.0",
	configSchema: z$1.object({
		csv: z$1.boolean().default(true),
		json: z$1.boolean().default(true),
		png: z$1.boolean().default(true),
		svg: z$1.boolean().default(true),
		pdf: z$1.boolean().default(true)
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
// src/capabilities/interactive.ts
const InteractiveCapability = createCapability({
	name: "interactive",
	version: "1.0.0",
	configSchema: z$1.object({
		keyboard: z$1.boolean().default(true),
		drag: z$1.boolean().default(false),
		hover: z$1.boolean().default(true),
		focus: z$1.boolean().default(true),
		shortcuts: z$1.record(z$1.string()).optional()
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
	dependencies: []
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
	configSchema: z$1.object({
		locale: z$1.string().default("en"),
		fallbackLocale: z$1.string().default("en"),
		messages: z$1.record(z$1.record(z$1.string())).default({}),
		pluralization: z$1.function().optional()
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
// src/capabilities/layouting.ts
const LayoutingCapability = createCapability({
	name: "layouting",
	version: "1.0.0",
	configSchema: z$1.object({
		grid: z$1.object({
			areas: z$1.record(z$1.string()).optional(),
			rows: z$1.string().optional(),
			cols: z$1.string().optional(),
			gap: z$1.string().optional()
		}).optional(),
		flex: z$1.object({
			direction: z$1.enum([
				"row",
				"column",
				"row-reverse",
				"column-reverse"
			]).optional(),
			wrap: z$1.enum([
				"nowrap",
				"wrap",
				"wrap-reverse"
			]).optional(),
			justify: z$1.enum([
				"start",
				"center",
				"end",
				"between",
				"around",
				"evenly"
			]).optional(),
			align: z$1.enum([
				"start",
				"center",
				"end",
				"stretch",
				"baseline"
			]).optional(),
			gap: z$1.string().optional()
		}).optional(),
		split: z$1.object({
			orientation: z$1.enum(["horizontal", "vertical"]).optional(),
			sizes: z$1.array(z$1.number()).optional(),
			minSizes: z$1.array(z$1.number()).optional(),
			maxSizes: z$1.array(z$1.number()).optional()
		}).optional(),
		tabs: z$1.object({
			variant: z$1.enum([
				"line",
				"enclosed",
				"soft"
			]).optional(),
			activation: z$1.enum(["auto", "manual"]).optional(),
			orientation: z$1.enum(["horizontal", "vertical"]).optional()
		}).optional(),
		responsive: z$1.object({
			breakpoints: z$1.record(z$1.string()).optional(),
			containerQueries: z$1.boolean().optional()
		}).optional()
	}),
	defaultConfig: {
		grid: {},
		flex: {},
		split: {},
		tabs: {},
		responsive: {}
	},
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
	configSchema: z$1.object({
		lazy: z$1.boolean().default(false),
		virtual: z$1.boolean().default(false),
		skeleton: z$1.boolean().default(false),
		memo: z$1.boolean().default(false),
		transition: z$1.boolean().default(false)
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
				const itemData = items[i];
				if (itemData === void 0) continue;
				const item = render(itemData, i);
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
// src/capabilities/persisting.ts
const PersistingCapability = createCapability({
	name: "persisting",
	version: "1.0.0",
	configSchema: z$1.object({
		snapshot: z$1.boolean().default(true),
		restore: z$1.boolean().default(true),
		sync: z$1.boolean().default(false),
		undo: z$1.boolean().default(true),
		storage: z$1.enum([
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
// src/capabilities/printing.ts
const PrintingCapability = createCapability({
	name: "printing",
	version: "1.0.0",
	configSchema: z$1.object({
		pagination: z$1.boolean().default(true),
		headers: z$1.boolean().default(true),
		footers: z$1.boolean().default(true),
		pdf: z$1.boolean().default(true)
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
// src/core/schema.ts
function createPropsSchema(shape) {
	return z.object(shape);
}
function createStateSchema(shape) {
	return z.object(shape);
}
function createEventsSchema(shape) {
	return z.object(shape);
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
	return z.enum(values);
}
function createUnionSchema(schemas) {
	return z.union(schemas);
}
function createArraySchema(itemSchema) {
	return z.array(itemSchema);
}
function createRecordSchema(valueSchema) {
	return z.record(z.string(), valueSchema);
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
// src/capabilities/schema.ts
const SchemaCapability = createCapability({
	name: "schema",
	version: "1.0.0",
	configSchema: z$1.object({
		props: z$1.any(),
		state: z$1.any(),
		events: z$1.any(),
		derived: z$1.record(z$1.function()).default({})
	}),
	defaultConfig: {
		props: z$1.any(),
		state: z$1.any(),
		events: z$1.any(),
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
// src/capabilities/securing.ts
const SecuringCapability = createCapability({
	name: "securing",
	version: "1.0.0",
	configSchema: z$1.object({
		csp: z$1.boolean().default(true),
		xss: z$1.boolean().default(true),
		sanitization: z$1.boolean().default(true),
		trustedTypes: z$1.boolean().default(true)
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
// src/capabilities/testing.ts
const createRandom = (seed) => {
	let state = seed >>> 0;
	return () => {
		state = state * 1664525 + 0x3c6ef35f >>> 0;
		return state / 4294967296;
	};
};
const stableSerialize = (value) => {
	if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "undefined";
	if (Array.isArray(value)) return `[${value.map(stableSerialize).join(",")}]`;
	return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => `${JSON.stringify(key)}:${stableSerialize(entry)}`).join(",")}}`;
};
const hash = (input) => {
	let h = 0x811c9dc5;
	for (let i = 0; i < input.length; i += 1) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return (h >>> 0).toString(16).padStart(8, "0");
};
const TestingCapability = createCapability({
	name: "testing",
	version: "1.0.0",
	configSchema: z$1.object({
		property: z$1.boolean().default(true),
		visual: z$1.boolean().default(false),
		a11y: z$1.boolean().default(true),
		contract: z$1.boolean().default(true),
		runs: z$1.number().int().positive().default(100),
		seed: z$1.number().int().default(1)
	}),
	defaultConfig: {
		property: true,
		visual: false,
		a11y: true,
		contract: true,
		runs: 100,
		seed: 1
	},
	api: {},
	defaultImpl: (config, emit) => ({
		property: (name, generate, predicate, options) => {
			if (!config.property) return {
				name,
				passed: true,
				runs: 0,
				seed: config.seed,
				failures: []
			};
			const runs = options?.runs ?? config.runs;
			const seed = options?.seed ?? config.seed;
			const random = createRandom(seed);
			const failures = [];
			for (let run = 0; run < runs; run += 1) {
				const value = generate(random);
				try {
					if (!predicate(value)) failures.push({
						run,
						value,
						message: "Property returned false"
					});
				} catch (error) {
					failures.push({
						run,
						value,
						message: error instanceof Error ? error.message : String(error)
					});
				}
				if (failures.length > 0) break;
			}
			const result = {
				name,
				passed: failures.length === 0,
				runs,
				seed,
				failures
			};
			emit("property", result);
			return result;
		},
		snapshot: (_name, value) => hash(stableSerialize(value)),
		a11y: (element) => {
			const violations = [];
			const role = element.getAttribute("role");
			const label = element.getAttribute("aria-label") ?? element.getAttribute("aria-labelledby");
			if (!role && !label) violations.push({
				rule: "missing-accessible-name",
				target: element.tagName.toLowerCase(),
				message: "Element has neither a role nor an accessible name"
			});
			const describedBy = element.getAttribute("aria-describedby");
			if (describedBy && !document.getElementById(describedBy)) violations.push({
				rule: "missing-describedby",
				target: describedBy,
				message: `aria-describedby references missing element '${describedBy}'`
			});
			if (!config.a11y) violations.length = 0;
			const check = {
				passed: violations.length === 0,
				violations
			};
			emit("a11y", check);
			return check;
		},
		contract: (component) => {
			const missing = [];
			if (!component.ai?.purpose) missing.push("ai.purpose");
			if (!component.spec?.props) missing.push("spec.props");
			if (!component.spec?.state) missing.push("spec.state");
			if (!component.spec?.events) missing.push("spec.events");
			if (Object.keys(component.capabilities).length === 0) missing.push("capabilities");
			if (config.contract && !component.ai?.patterns?.length) missing.push("ai.patterns");
			const check = {
				name: component.name,
				passed: missing.length === 0,
				missing
			};
			emit("contract", check);
			return check;
		}
	}),
	dependencies: []
});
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
	configSchema: z$1.object({
		tokens: z$1.record(z$1.string(), z$1.unknown()).default({}),
		theme: z$1.enum([
			"light",
			"dark",
			"high-contrast"
		]).default("dark"),
		density: z$1.enum([
			"compact",
			"comfortable",
			"spacious"
		]).default("comfortable"),
		cssVars: z$1.boolean().default(true)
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
// src/capabilities/index.ts
var capabilities_exports = /* @__PURE__ */ __exportAll({
	AIEnablingCapability: () => AIEnablingCapability,
	AccessibilizingCapability: () => AccessibilizingCapability,
	AnalyzingCapability: () => AnalyzingCapability,
	AnimatingCapability: () => AnimatingCapability,
	CollaboratingCapability: () => CollaboratingCapability,
	DataDrivenCapability: () => DataDrivenCapability,
	ErroringCapability: () => ErroringCapability,
	ExportingCapability: () => ExportingCapability,
	InteractiveCapability: () => InteractiveCapability,
	InternationalizingCapability: () => InternationalizingCapability,
	LayoutingCapability: () => LayoutingCapability,
	PerformingCapability: () => PerformingCapability,
	PersistingCapability: () => PersistingCapability,
	PrintingCapability: () => PrintingCapability,
	RenderingCapability: () => RenderingCapability,
	SchemaCapability: () => SchemaCapability,
	SecuringCapability: () => SecuringCapability,
	TestingCapability: () => TestingCapability,
	ThemingCapability: () => ThemingCapability,
	commonAriaRoles: () => commonAriaRoles,
	commonMessages: () => commonMessages,
	createA11yConfig: () => createA11yConfig,
	createAISystem: () => createAISystem,
	createAnimatingConfig: () => createAnimatingConfig,
	createDataDrivenConfig: () => createDataDrivenConfig,
	createI18nConfig: () => createI18nConfig,
	createInteractiveConfig: () => createInteractiveConfig,
	createThemingConfig: () => createThemingConfig,
	getRegisteredComponents: () => getRegisteredComponents,
	interactiveCapabilityDependencies: () => interactiveCapabilityDependencies,
	presetAnimations: () => presetAnimations,
	registerComponentForAI: () => registerComponentForAI
});
// src/core/types.ts
const html = (strings, ...values) => ({
	strings,
	values
});
const nothing = Symbol("nothing");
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
// src/components/action.ts
const actionPropsSchema = z$1.object({
	variant: z$1.enum([
		"primary",
		"secondary",
		"destructive",
		"ghost",
		"outline"
	]).default("primary"),
	size: z$1.enum([
		"xs",
		"sm",
		"md",
		"lg",
		"xl"
	]).default("md"),
	disabled: z$1.boolean().default(false),
	loading: z$1.boolean().default(false),
	icon: z$1.string().optional(),
	iconPosition: z$1.enum(["start", "end"]).default("start"),
	fullWidth: z$1.boolean().default(false),
	type: z$1.enum([
		"button",
		"submit",
		"reset"
	]).default("button"),
	ariaLabel: z$1.string().optional(),
	ariaPressed: z$1.boolean().optional(),
	ariaExpanded: z$1.boolean().optional(),
	ariaControls: z$1.string().optional()
});
const actionStateSchema = z$1.object({
	pressed: z$1.boolean().default(false),
	focused: z$1.boolean().default(false),
	hovered: z$1.boolean().default(false)
});
const actionEventsSchema = z$1.object({
	click: z$1.custom((value) => typeof MouseEvent !== "undefined" && value instanceof MouseEvent),
	hover: z$1.boolean(),
	focus: z$1.boolean(),
	keyDown: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent)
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
		schema: SchemaCapability,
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
	render: ({ props, state, emit, theme, t, ai }) => {
		const actionProps = props;
		const actionState = state;
		return html`
    <button
      class=${theme.classes({
			variant: actionProps.variant,
			size: actionProps.size,
			loading: actionState.loading,
			disabled: actionState.isDisabled
		})}
      type=${actionProps.type}
      ?disabled=${actionState.isDisabled}
      ?aria-pressed=${actionProps.ariaPressed ?? actionState.pressed}
      ?aria-expanded=${actionProps.ariaExpanded}
      aria-controls=${actionProps.ariaControls ?? ""}
      aria-label=${actionProps.ariaLabel ?? ""}
      aria-busy=${actionState.loading}
      @click=${(e) => {
			if (!actionState.isDisabled) emit("click", e);
		}}
      @mousedown=${() => emit("hover", true)}
      @mouseup=${() => emit("hover", false)}
      @mouseleave=${() => emit("hover", false)}
      @focus=${() => emit("focus", true)}
      @blur=${() => emit("focus", false)}
      @keydown=${(e) => emit("keyDown", e)}
    >
      ${actionState.loading ? html`<sg-loader size="sm" aria-hidden="true"></sg-loader>` : actionProps.icon && actionProps.iconPosition === "start" ? html`<sg-glyph name=${actionProps.icon} aria-hidden="true"></sg-glyph>` : nothing}
      <slot></slot>
      ${actionProps.icon && actionProps.iconPosition === "end" ? html`<sg-glyph name=${actionProps.icon} aria-hidden="true"></sg-glyph>` : nothing}
    </button>
  `;
	}
});
// src/components/action-bar.ts
const actionBarPropsSchema = z$1.object({
	variant: z$1.enum([
		"toolbar",
		"tabs",
		"breadcrumb",
		"pagination",
		"header"
	]).default("toolbar"),
	groups: z$1.array(z$1.string()).default([]),
	orientation: z$1.enum(["horizontal", "vertical"]).default("horizontal"),
	overflow: z$1.enum([
		"scroll",
		"menu",
		"hidden"
	]).default("scroll"),
	ariaLabel: z$1.string().optional(),
	ariaOrientation: z$1.enum(["horizontal", "vertical"]).optional()
});
const actionBarStateSchema = z$1.object({
	focusedIndex: z$1.number().default(-1),
	overflowOpen: z$1.boolean().default(false)
});
const actionBarEventsSchema = z$1.object({
	action: z$1.object({
		group: z$1.string(),
		action: z$1.string()
	}),
	groupChange: z$1.string(),
	focus: z$1.boolean(),
	keyDown: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent)
});
const actionBarSpec = defineSpec({
	props: actionBarPropsSchema,
	state: actionBarStateSchema,
	events: actionBarEventsSchema,
	derived: {
		hasGroups: (props) => props.groups.length > 0,
		isHorizontal: (props) => props.orientation === "horizontal",
		showOverflow: (props, state) => props.overflow === "menu" && state.overflowOpen
	}
});
const ActionBarComponent = composeComponent({
	name: "action-bar",
	version: "1.0.0",
	spec: actionBarSpec,
	capabilities: {
		interactive: InteractiveCapability,
		layouting: LayoutingCapability,
		theming: ThemingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		interactive: {
			keyboard: true,
			shortcuts: true
		},
		layouting: {
			orientation: "horizontal",
			gap: "sm"
		},
		theming: { variant: "toolbar" },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Grouped action controls for toolbars, tabs, and navigation",
		variants: [
			"toolbar",
			"tabs",
			"breadcrumb",
			"pagination",
			"header"
		],
		patterns: [
			"Group related actions with separators",
			"Use keyboard navigation with arrow keys",
			"Provide overflow menu for small screens",
			"Support custom action groups"
		],
		antiPatterns: [
			"Do not exceed 7 groups",
			"Do not mix destructive and primary actions without separation",
			"Do not use for single actions"
		],
		related: [
			"action",
			"menu",
			"tabs",
			"breadcrumb"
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
				"toolbar",
				"tablist",
				"navigation",
				"group"
			],
			ariaAttributes: [
				"label",
				"orientation",
				"selected",
				"controls",
				"expanded"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => html`
    <div
      class=${theme.classes({
		variant: "action-bar",
		subVariant: props.variant,
		orientation: props.orientation
	})}
      role=${props.variant === "tabs" ? "tablist" : props.variant === "breadcrumb" ? "navigation" : "toolbar"}
      aria-label=${props.ariaLabel ?? ""}
      aria-orientation=${props.ariaOrientation ?? props.orientation}
      @focus=${() => emit("focus", true)}
      @blur=${() => emit("focus", false)}
      @keydown=${(e) => emit("keyDown", e)}
    >
      ${props.groups.map((group) => html`
        <div class=${theme.classes({
		variant: "action-bar-group",
		group
	})}>
          <slot name=${group}></slot>
        </div>
      `)}
      ${!props.groups.length ? html`<slot></slot>` : nothing}
    </div>
  `
});
// src/components/alert.ts
const alertPropsSchema = z$1.object({
	variant: z$1.enum([
		"info",
		"success",
		"warning",
		"destructive",
		"neutral"
	]).default("info"),
	severity: z$1.enum([
		"low",
		"medium",
		"high",
		"critical"
	]).default("medium"),
	title: z$1.string().optional(),
	description: z$1.string().optional(),
	dismissible: z$1.boolean().default(false),
	action: z$1.object({
		label: z$1.string(),
		variant: z$1.enum([
			"primary",
			"secondary",
			"ghost"
		]).default("primary")
	}).optional(),
	icon: z$1.boolean().default(true),
	iconName: z$1.string().optional(),
	role: z$1.enum([
		"alert",
		"status",
		"log",
		"marquee"
	]).default("alert"),
	ariaLive: z$1.enum([
		"polite",
		"assertive",
		"off"
	]).default("polite"),
	ariaLabel: z$1.string().optional(),
	autoDismiss: z$1.number().positive().optional()
});
const alertStateSchema = z$1.object({
	visible: z$1.boolean().default(true),
	dismissed: z$1.boolean().default(false)
});
const alertEventsSchema = z$1.object({
	dismiss: z$1.void(),
	action: z$1.void(),
	focus: z$1.boolean(),
	hover: z$1.boolean()
});
const alertSpec = defineSpec({
	props: alertPropsSchema,
	state: alertStateSchema,
	events: alertEventsSchema,
	derived: {
		isVisible: (state) => state.visible && !state.dismissed,
		isDismissible: (props) => props.dismissible,
		hasAction: (props) => !!props.action,
		hasTitle: (props) => !!props.title,
		severityClass: (props) => `alert-${props.severity}`
	}
});
const iconMap$1 = {
	info: "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	success: "<path d=\"M22 11.08V12a10 10 0 1 1-5.93-9.14\"/><polyline points=\"22 4 12 14.01 9 11.01\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	warning: "<path d=\"M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z\"/><line x1=\"12\" y1=\"9\" x2=\"12\" y2=\"13\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"12\" y1=\"17\" x2=\"12.01\" y2=\"17\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	destructive: "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"15\" y1=\"9\" x2=\"9\" y2=\"15\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"9\" y1=\"9\" x2=\"15\" y2=\"15\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	neutral: "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"8\" y1=\"12\" x2=\"16\" y2=\"12\" stroke=\"currentColor\" stroke-width=\"2\"/>"
};
const AlertComponent = composeComponent({
	name: "alert",
	version: "1.0.0",
	spec: alertSpec,
	capabilities: {
		interactive: InteractiveCapability,
		theming: ThemingCapability,
		accessibilizing: AccessibilizingCapability,
		animating: AnimatingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		interactive: { keyboard: true },
		theming: { variant: "info" },
		animating: {
			enter: "slideUp",
			exit: "fadeOut"
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Display important messages requiring user attention",
		variants: [
			"info",
			"success",
			"warning",
			"destructive",
			"neutral"
		],
		patterns: [
			"Use appropriate variant for message type",
			"Make dismissible for non-critical alerts",
			"Provide action for recoverable errors",
			"Use auto-dismiss for transient messages"
		],
		antiPatterns: [
			"Do not use for validation errors (use field error)",
			"Do not stack more than 3 alerts",
			"Do not use critical severity without action"
		],
		related: [
			"toast",
			"banner",
			"notification",
			"dialog"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: [
				"alert",
				"status",
				"log"
			],
			ariaAttributes: [
				"live",
				"label",
				"describedby",
				"atomic"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const alertProps = props;
		if (!state.isVisible) return nothing;
		const icon = alertProps.iconName ? iconMap$1[alertProps.iconName] : iconMap$1[alertProps.variant];
		return html`
      <div
        class=${theme.classes({
			variant: "alert",
			subVariant: alertProps.variant,
			severity: alertProps.severity,
			dismissible: alertProps.dismissible
		})}
        role=${alertProps.role}
        aria-live=${alertProps.ariaLive}
        aria-label=${alertProps.ariaLabel ?? ""}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
      >
        ${alertProps.icon ? html`
          <div class=${theme.classes({
			variant: "alert-icon",
			color: alertProps.variant
		})}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${icon}</svg>
          </div>
        ` : nothing}
        <div class=${theme.classes({ variant: "alert-content" })}>
          ${alertProps.title ? html`<div class=${theme.classes({ variant: "alert-title" })}>${alertProps.title}</div>` : nothing}
          ${alertProps.description ? html`<div class=${theme.classes({ variant: "alert-description" })}>${alertProps.description}</div>` : nothing}
          <slot></slot>
        </div>
        ${alertProps.action ? html`
          <sg-action
            variant=${alertProps.action.variant}
            size="sm"
            @click=${() => emit("action")}
          >
            ${alertProps.action.label}
          </sg-action>
        ` : nothing}
        ${alertProps.dismissible ? html`
          <button
            class=${theme.classes({ variant: "alert-dismiss" })}
            @click=${() => emit("dismiss")}
            aria-label=${t("alert.dismiss")}
          >
            <sg-glyph name="x" size="sm" aria-hidden="true"></sg-glyph>
          </button>
        ` : nothing}
      </div>
    `;
	}
});
// src/components/aspects.ts
const aspectSchema = z$1.object({
	id: z$1.string(),
	name: z$1.string(),
	kind: z$1.enum([
		"cognitive",
		"perceptual",
		"social",
		"technical"
	]).default("cognitive"),
	weight: z$1.number().min(0).max(1).default(.5),
	enabled: z$1.boolean().default(true),
	description: z$1.string().optional(),
	color: z$1.string().optional()
});
const aspectsPropsSchema = z$1.object({
	aspects: z$1.array(aspectSchema).default([]),
	taxonomy: z$1.enum([
		"cognitive",
		"perceptual",
		"social",
		"technical",
		"mixed"
	]).default("mixed"),
	groupBy: z$1.enum([
		"kind",
		"enabled",
		"none"
	]).default("kind"),
	sort: z$1.enum([
		"name",
		"weight",
		"kind"
	]).default("weight"),
	filter: z$1.string().default(""),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const aspectsStateSchema = z$1.object({
	active: z$1.string().optional(),
	hovered: z$1.string().optional(),
	query: z$1.string().default(""),
	collapsed: z$1.array(z$1.string()).default([]),
	changed: z$1.boolean().default(false)
});
const aspectsEventsSchema = z$1.object({
	select: z$1.object({
		id: z$1.string(),
		enabled: z$1.boolean()
	}),
	toggle: z$1.object({
		id: z$1.string(),
		enabled: z$1.boolean()
	}),
	reorder: z$1.object({
		id: z$1.string(),
		index: z$1.number().int()
	}),
	filter: z$1.string(),
	hover: z$1.object({
		id: z$1.string(),
		hovering: z$1.boolean()
	}),
	collapse: z$1.string()
});
const totalAspectWeight = (props) => props.aspects.reduce((sum, aspect) => sum + (aspect.enabled ? aspect.weight : 0), 0);
const groupAspects = (props) => {
	if (props.groupBy === "none") return { all: props.aspects };
	if (props.groupBy === "enabled") return {
		enabled: props.aspects.filter((aspect) => aspect.enabled),
		disabled: props.aspects.filter((aspect) => !aspect.enabled)
	};
	return props.aspects.reduce((groups, aspect) => {
		const bucket = groups[aspect.kind] ?? [];
		bucket.push(aspect);
		groups[aspect.kind] = bucket;
		return groups;
	}, {});
};
const aspectsSpec = defineSpec({
	props: aspectsPropsSchema,
	state: aspectsStateSchema,
	events: aspectsEventsSchema,
	derived: {
		enabledAspects: (props) => props.aspects.filter((a) => a.enabled),
		activeAspect: (props, state) => props.aspects.find((a) => a.id === state.active),
		aspectCount: (props) => props.aspects.length,
		enabledCount: (props) => props.aspects.filter((a) => a.enabled).length,
		totalWeight: (props) => totalAspectWeight(props),
		grouped: (props) => groupAspects(props)
	}
});
const AspectsComponent = composeComponent({
	name: "aspects",
	version: "1.0.0",
	spec: aspectsSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "aspects" },
		layouting: { kind: "list" },
		interactive: {
			keyboard: true,
			hover: true
		},
		"data-driven": {
			validate: true,
			transform: true
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Enumerate, weight, and toggle grouped cognitive or perceptual aspects",
		variants: [
			"cognitive",
			"perceptual",
			"social",
			"technical",
			"mixed"
		],
		patterns: [
			"Group by kind and sort by descending weight",
			"Keep enabled aspects above the fold",
			"Expose the total enabled weight for scoring"
		],
		antiPatterns: [
			"Do not change aspect weights silently",
			"Do not drop disabled aspects from the source list",
			"Do not render an empty taxonomy group"
		],
		related: [
			"field",
			"graph",
			"hud",
			"fractal-workspace"
		],
		complexity: "medium",
		performance: {
			memoize: true,
			virtualize: true,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: [
				"list",
				"listitem",
				"switch"
			],
			ariaAttributes: [
				"label",
				"describedby",
				"checked"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t }) => {
		const p = props;
		const s = state;
		const groups = groupAspects(p);
		return html`
      <div
        class=${theme.classes({
			variant: "aspects",
			taxonomy: p.taxonomy,
			groupBy: p.groupBy
		})}
        role="list"
        aria-label=${p.ariaLabel ?? t("aspects.label", { taxonomy: p.taxonomy })}
        aria-describedby=${p.ariaDescribedBy ?? ""}
        data-total-weight=${totalAspectWeight(p)}
      >
        ${Object.entries(groups).map(([group, items]) => html`
          <section class=${theme.classes({
			variant: "aspects-group",
			group
		})} aria-label=${group}>
            <header class=${theme.classes({ variant: "aspects-group-header" })}>
              <span>${group}</span>
              <span>${items.length}</span>
            </header>
            <ul class=${theme.classes({ variant: "aspects-list" })}>
              ${items.map((aspect) => html`
                <li
                  class=${theme.classes({
			variant: "aspect",
			kind: aspect.kind,
			enabled: aspect.enabled,
			active: s.active === aspect.id
		})}
                  role="listitem"
                  aria-current=${s.active === aspect.id ? "true" : nothing}
                  @mouseenter=${() => emit("hover", {
			id: aspect.id,
			hovering: true
		})}
                  @mouseleave=${() => emit("hover", {
			id: aspect.id,
			hovering: false
		})}
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked=${aspect.enabled ? "true" : "false"}
                    class=${theme.classes({ variant: "aspect-toggle" })}
                    @click=${() => emit("select", {
			id: aspect.id,
			enabled: !aspect.enabled
		})}
                  >
                    <span class=${theme.classes({ variant: "aspect-name" })}>${aspect.name}</span>
                    <span class=${theme.classes({ variant: "aspect-weight" })}>${Math.round(aspect.weight * 100)}%</span>
                  </button>
                  ${aspect.description ? html`<p class=${theme.classes({ variant: "aspect-description" })}>${aspect.description}</p>` : nothing}
                </li>
              `)}
            </ul>
          </section>
        `)}
        ${p.aspects.length === 0 ? html`<sg-placeholder variant="empty" message=${t("aspects.empty")}></sg-placeholder>` : nothing}
      </div>
    `;
	}
});
// src/components/canvas.ts
const canvasPropsSchema = z$1.object({
	projection: z$1.enum([
		"2d",
		"3d",
		"fractal"
	]).default("2d"),
	backend: z$1.enum([
		"spacegraphjs",
		"three",
		"canvas",
		"webgl"
	]).default("canvas"),
	width: z$1.string().default("100%"),
	height: z$1.string().default("320px"),
	fallback: z$1.string().default(""),
	fit: z$1.enum([
		"contain",
		"cover",
		"fill",
		"none",
		"scale-down"
	]).default("contain"),
	pixelRatio: z$1.number().min(1).max(4).default(1),
	antialias: z$1.boolean().default(true),
	preserveDrawingBuffer: z$1.boolean().default(false),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const canvasStateSchema = z$1.object({
	ready: z$1.boolean().default(false),
	failed: z$1.boolean().default(false),
	width: z$1.number().default(0),
	height: z$1.number().default(0),
	fps: z$1.number().default(0)
});
const canvasEventsSchema = z$1.object({
	ready: z$1.boolean(),
	resize: z$1.object({
		width: z$1.number(),
		height: z$1.number()
	}),
	error: z$1.string(),
	frame: z$1.number()
});
const canvasSpec = defineSpec({
	props: canvasPropsSchema,
	state: canvasStateSchema,
	events: canvasEventsSchema,
	derived: {
		is3D: (props) => props.projection === "3d",
		isFractal: (props) => props.projection === "fractal",
		isWebGL: (props) => props.backend === "three" || props.backend === "webgl",
		hasFallback: (props) => typeof props.fallback === "string" && props.fallback.length > 0,
		aspectLabel: (props) => props.projection === "3d" ? "3D" : props.projection === "fractal" ? "Fractal" : "2D"
	}
});
const CanvasComponent = composeComponent({
	name: "canvas",
	version: "1.0.0",
	spec: canvasSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		rendering: RenderingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "canvas" },
		layouting: { inline: false },
		interactive: {
			keyboard: false,
			drag: false
		},
		rendering: {
			backend: "canvas",
			projection: "2d",
			lod: true,
			physics: false
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Render interactive 2D or 3D graphics using a pluggable rendering backend",
		variants: [
			"2d",
			"3d",
			"fractal",
			"webgl"
		],
		patterns: [
			"Pick the backend that matches the projection",
			"Always provide a text fallback for accessibility",
			"Dispose of GPU resources when unmounting",
			"Use pixelRatio to match high-DPI displays"
		],
		antiPatterns: [
			"Do not render without a canvas or fallback",
			"Do not share a single canvas context across components",
			"Do not block the main thread with heavy 3D work"
		],
		related: [
			"graph",
			"canvas2d",
			"canvas3d",
			"chart"
		],
		complexity: "complex",
		performance: {
			memoize: false,
			virtualize: false,
			lazyLoad: true,
			bundleSize: "large"
		},
		accessibility: {
			roles: ["img", "application"],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const canvasProps = props;
		const canvasState = state;
		return html`
      <div
        class=${theme.classes({
			variant: "canvas",
			projection: canvasProps.projection,
			backend: canvasProps.backend
		})}
        style=${`width: ${canvasProps.width}; height: ${canvasProps.height};`}
        role=${canvasProps.projection === "3d" ? "application" : "img"}
        aria-label=${canvasProps.ariaLabel ?? t("canvas.label", { projection: canvasProps.projection })}
        aria-describedby=${canvasProps.ariaDescribedBy ?? ""}
        data-ready=${canvasState.ready || void 0}
        data-failed=${canvasState.failed || void 0}
      >
        <canvas
          class=${theme.classes({
			variant: "canvas-surface",
			fit: canvasProps.fit
		})}
          data-projection=${canvasProps.projection}
          data-backend=${canvasProps.backend}
          data-pixel-ratio=${canvasProps.pixelRatio}
          data-antialias=${canvasProps.antialias}
          data-preserve-drawing-buffer=${canvasProps.preserveDrawingBuffer}
          aria-hidden="true"
        ></canvas>
        ${canvasState.failed && canvasProps.fallback ? html`<div class=${theme.classes({ variant: "canvas-fallback" })} role="status">${canvasProps.fallback}</div>` : nothing}
        ${canvasState.ready && canvasState.width > 0 ? html`<span class=${theme.classes({ variant: "canvas-caption" })} aria-hidden="true">${canvasState.width}×${canvasState.height} ${canvasProps.projection}</span>` : nothing}
      </div>
    `;
	}
});
// src/components/canvas2d.ts
const canvas2dPropsSchema = z$1.object({
	backend: z$1.enum([
		"canvas",
		"webgl",
		"spacegraphjs"
	]).default("canvas"),
	mode: z$1.enum([
		"draw",
		"plot",
		"diagram",
		"annotate"
	]).default("draw"),
	tool: z$1.enum([
		"select",
		"pen",
		"line",
		"rect",
		"ellipse",
		"text",
		"eraser"
	]).default("select"),
	brush: z$1.object({
		color: z$1.string().default("#3b82f6"),
		size: z$1.number().positive().default(2),
		opacity: z$1.number().min(0).max(1).default(1)
	}).default({
		color: "#3b82f6",
		size: 2,
		opacity: 1
	}),
	grid: z$1.boolean().default(true),
	snap: z$1.number().int().positive().default(8),
	width: z$1.string().default("100%"),
	height: z$1.string().default("320px"),
	fallback: z$1.string().default(""),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const canvas2dStateSchema = z$1.object({
	ready: z$1.boolean().default(false),
	failed: z$1.boolean().default(false),
	drawing: z$1.boolean().default(false),
	strokes: z$1.number().int().default(0),
	pointer: z$1.object({
		x: z$1.number(),
		y: z$1.number()
	}).default({
		x: 0,
		y: 0
	}),
	width: z$1.number().default(0),
	height: z$1.number().default(0)
});
const canvas2dEventsSchema = z$1.object({
	ready: z$1.boolean(),
	stroke: z$1.object({
		start: z$1.object({
			x: z$1.number(),
			y: z$1.number()
		}),
		end: z$1.object({
			x: z$1.number(),
			y: z$1.number()
		}),
		color: z$1.string()
	}),
	pointer: z$1.object({
		x: z$1.number(),
		y: z$1.number()
	}),
	resize: z$1.object({
		width: z$1.number(),
		height: z$1.number()
	}),
	error: z$1.string()
});
const canvas2dSpec = defineSpec({
	props: canvas2dPropsSchema,
	state: canvas2dStateSchema,
	events: canvas2dEventsSchema,
	derived: {
		isReady: (state) => state.ready && !state.failed,
		isDrawing: (state) => !!state.drawing,
		isDrawMode: (props) => props.mode === "draw" || props.mode === "annotate",
		isGridEnabled: (props) => !!props.grid,
		hasBrush: (props) => props.brush.size > 0,
		coordinateSpace: (props) => props.mode === "plot" ? "data" : "canvas",
		projectionLabel: () => "2D"
	}
});
const Canvas2DComponent = composeComponent({
	name: "canvas2d",
	version: "1.0.0",
	spec: canvas2dSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		rendering: RenderingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "canvas2d" },
		layouting: { inline: false },
		interactive: {
			keyboard: true,
			drag: true,
			hover: true
		},
		rendering: {
			backend: "canvas",
			projection: "2d",
			lod: true,
			physics: false
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Draw, plot, or annotate on a 2D canvas with grid snapping and brush tools",
		variants: [
			"draw",
			"plot",
			"diagram",
			"annotate"
		],
		patterns: [
			"Render at devicePixelRatio for crisp strokes",
			"Use vector redraws instead of accumulating pixels",
			"Expose the active tool to keyboard shortcuts"
		],
		antiPatterns: [
			"Do not leak canvas contexts on remount",
			"Do not issue a redraw per pointer event without batching",
			"Do not hide the grid toggle from assistive tech"
		],
		related: [
			"canvas",
			"canvas3d",
			"chart",
			"graph"
		],
		complexity: "medium",
		performance: {
			memoize: false,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "medium"
		},
		accessibility: {
			roles: ["img", "application"],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, theme, t }) => {
		const p = props;
		const s = state;
		return html`
      <div
        class=${theme.classes({
			variant: "canvas2d",
			mode: p.mode,
			tool: p.tool
		})}
        style=${`width: ${p.width}; height: ${p.height};`}
        role="application"
        aria-label=${p.ariaLabel ?? t("canvas2d.label", { mode: p.mode })}
        aria-describedby=${p.ariaDescribedBy ?? ""}
        data-ready=${s.ready || void 0}
        data-failed=${s.failed || void 0}
        data-drawing=${s.drawing || void 0}
      >
        <canvas
          class=${theme.classes({ variant: "canvas2d-surface" })}
          data-mode=${p.mode}
          data-tool=${p.tool}
          data-grid=${p.grid}
          data-snap=${p.snap}
          data-brush-color=${p.brush.color}
          data-brush-size=${p.brush.size}
          data-brush-opacity=${p.brush.opacity}
          aria-hidden="true"
        ></canvas>
        ${s.failed && p.fallback ? html`<div class=${theme.classes({ variant: "canvas2d-fallback" })} role="status">${p.fallback}</div>` : nothing}
        ${s.ready ? html`<span class=${theme.classes({ variant: "canvas2d-caption" })} aria-hidden="true">
              ${p.mode} · ${p.tool} · ${s.strokes} strokes · ${Math.round(s.pointer.x)},${Math.round(s.pointer.y)}
            </span>` : nothing}
      </div>
    `;
	}
});
// src/components/canvas3d.ts
const canvas3dPropsSchema = z$1.object({
	backend: z$1.enum([
		"three",
		"webgl",
		"spacegraphjs"
	]).default("three"),
	camera: z$1.enum(["perspective", "orthographic"]).default("perspective"),
	fov: z$1.number().min(1).max(179).default(50),
	near: z$1.number().positive().default(.1),
	far: z$1.number().positive().default(1e3),
	shadows: z$1.boolean().default(false),
	toneMapping: z$1.enum([
		"none",
		"linear",
		"aces",
		"reinhard"
	]).default("aces"),
	environment: z$1.string().default("studio"),
	background: z$1.string().default("#0a0a0a"),
	width: z$1.string().default("100%"),
	height: z$1.string().default("480px"),
	fallback: z$1.string().default(""),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const canvas3dStateSchema = z$1.object({
	ready: z$1.boolean().default(false),
	failed: z$1.boolean().default(false),
	fps: z$1.number().default(0),
	drawCalls: z$1.number().int().default(0),
	triangles: z$1.number().int().default(0),
	width: z$1.number().default(0),
	height: z$1.number().default(0)
});
const canvas3dEventsSchema = z$1.object({
	ready: z$1.boolean(),
	frame: z$1.object({
		fps: z$1.number(),
		drawCalls: z$1.number()
	}),
	resize: z$1.object({
		width: z$1.number(),
		height: z$1.number()
	}),
	cameraChange: z$1.object({
		position: z$1.tuple([
			z$1.number(),
			z$1.number(),
			z$1.number()
		]),
		target: z$1.tuple([
			z$1.number(),
			z$1.number(),
			z$1.number()
		])
	}),
	error: z$1.string(),
	dispose: z$1.boolean()
});
const canvas3dSpec = defineSpec({
	props: canvas3dPropsSchema,
	state: canvas3dStateSchema,
	events: canvas3dEventsSchema,
	derived: {
		isReady: (state) => state.ready && !state.failed,
		hasFallback: (props) => typeof props.fallback === "string" && props.fallback.length > 0,
		usesShadows: (props) => !!props.shadows,
		usesPerspective: (props) => props.camera === "perspective",
		drawCallBudget: (state) => state.drawCalls > 500 ? "over" : "ok",
		projectionLabel: () => "3D"
	}
});
const Canvas3DComponent = composeComponent({
	name: "canvas3d",
	version: "1.0.0",
	spec: canvas3dSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		rendering: RenderingCapability,
		animating: AnimatingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "canvas3d" },
		layouting: { inline: false },
		interactive: {
			keyboard: true,
			drag: true,
			hover: true
		},
		rendering: {
			backend: "three",
			projection: "3d",
			lod: true,
			physics: false
		},
		animating: { reducedMotion: false },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Render interactive 3D scenes with camera, lighting, and GPU budget reporting",
		variants: [
			"perspective",
			"orthographic",
			"webgl",
			"shadows"
		],
		patterns: [
			"Reuse one renderer per scene and dispose on unmount",
			"Prefer orthographic cameras for CAD-style views",
			"Budget draw calls below 500 for 60fps targets"
		],
		antiPatterns: [
			"Do not allocate geometries inside the frame loop",
			"Do not render without a text fallback",
			"Do not block the main thread with shader compilation"
		],
		related: [
			"canvas",
			"canvas2d",
			"graph",
			"fractal-workspace"
		],
		complexity: "complex",
		performance: {
			memoize: false,
			virtualize: false,
			lazyLoad: true,
			bundleSize: "large"
		},
		accessibility: {
			roles: ["application", "img"],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t }) => {
		const p = props;
		const s = state;
		return html`
      <div
        class=${theme.classes({
			variant: "canvas3d",
			backend: p.backend,
			camera: p.camera
		})}
        style=${`width: ${p.width}; height: ${p.height}; background: ${p.background};`}
        role="application"
        aria-label=${p.ariaLabel ?? t("canvas3d.label")}
        aria-describedby=${p.ariaDescribedBy ?? ""}
        data-ready=${s.ready || void 0}
        data-failed=${s.failed || void 0}
        data-shadows=${p.shadows || void 0}
      >
        <canvas
          class=${theme.classes({ variant: "canvas3d-surface" })}
          data-camera=${p.camera}
          data-fov=${p.fov}
          data-near=${p.near}
          data-far=${p.far}
          data-tone-mapping=${p.toneMapping}
          data-environment=${p.environment}
          aria-hidden="true"
        ></canvas>
        ${s.failed && p.fallback ? html`<div class=${theme.classes({ variant: "canvas3d-fallback" })} role="status">${p.fallback}</div>` : nothing}
        ${s.ready ? html`<dl class=${theme.classes({ variant: "canvas3d-stats" })} aria-hidden="true">
              <div><dt>FPS</dt><dd>${Math.round(s.fps)}</dd></div>
              <div><dt>Draws</dt><dd>${s.drawCalls}</dd></div>
              <div><dt>Tris</dt><dd>${s.triangles.toLocaleString()}</dd></div>
            </dl>` : nothing}
      </div>
    `;
	}
});
// src/components/chart.ts
const dataPointSchema = z$1.object({
	label: z$1.string(),
	value: z$1.number(),
	color: z$1.string().optional(),
	group: z$1.string().optional()
});
const chartPropsSchema = z$1.object({
	type: z$1.enum([
		"bar",
		"line",
		"area",
		"pie",
		"donut",
		"scatter"
	]).default("bar"),
	data: z$1.array(dataPointSchema).default([]),
	series: z$1.array(z$1.object({
		name: z$1.string(),
		data: z$1.array(z$1.number()).default([]),
		color: z$1.string().optional()
	})).default([]),
	xAxisLabel: z$1.string().optional(),
	yAxisLabel: z$1.string().optional(),
	showLegend: z$1.boolean().default(true),
	showTooltip: z$1.boolean().default(true),
	showGrid: z$1.boolean().default(true),
	stacked: z$1.boolean().default(false),
	animate: z$1.boolean().default(true),
	ariaLabel: z$1.string().optional()
});
const chartStateSchema = z$1.object({
	hoveredIndex: z$1.number().int().default(-1),
	focused: z$1.boolean().default(false),
	ready: z$1.boolean().default(false)
});
const chartEventsSchema = z$1.object({
	dataPointClick: z$1.object({
		label: z$1.string(),
		value: z$1.number(),
		index: z$1.number()
	}),
	dataPointHover: z$1.number().int().nullable(),
	legendToggle: z$1.string(),
	ready: z$1.boolean()
});
const chartSpec = defineSpec({
	props: chartPropsSchema,
	state: chartStateSchema,
	events: chartEventsSchema,
	derived: {
		isEmpty: (props) => !Array.isArray(props.data) || props.data.length === 0,
		maxValue: (props) => Array.isArray(props.data) ? props.data.reduce((max, p) => Math.max(max, Number(p.value) || 0), 0) : 0,
		minValue: (props) => Array.isArray(props.data) && props.data.length > 0 ? props.data.reduce((min, p) => Math.min(min, Number(p.value) || 0), 1e400) : 0,
		labels: (props) => Array.isArray(props.data) ? props.data.map((p) => p.label) : [],
		values: (props) => Array.isArray(props.data) ? props.data.map((p) => Number(p.value) || 0) : [],
		total: (props) => Array.isArray(props.data) ? props.data.reduce((sum, p) => sum + (Number(p.value) || 0), 0) : 0
	}
});
const ChartComponent = composeComponent({
	name: "chart",
	version: "1.0.0",
	spec: chartSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		rendering: RenderingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "chart" },
		layouting: { inline: false },
		interactive: { keyboard: true },
		rendering: {
			backend: "svg",
			projection: "2d"
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Visualize quantitative data as bars, lines, areas, or pie slices",
		variants: [
			"bar",
			"line",
			"area",
			"pie",
			"donut",
			"scatter"
		],
		patterns: [
			"Use bar for comparisons across categories",
			"Use line/area for trends over time",
			"Use pie/donut for part-to-whole with few categories",
			"Label axes and include units",
			"Use stacked only when sub-totals are meaningful"
		],
		antiPatterns: [
			"Do not use 3D charts for flat data",
			"Do not truncate the y-axis for misleading comparisons",
			"Do not exceed 7 categories in a pie chart",
			"Do not use charts without accessible descriptions"
		],
		related: [
			"micro-chart",
			"sparkline",
			"graph",
			"table"
		],
		complexity: "complex",
		performance: {
			memoize: true,
			virtualize: true,
			lazyLoad: true,
			bundleSize: "large"
		},
		accessibility: {
			roles: ["img", "figure"],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const chartProps = props;
		const values = chartProps.data.map((p) => Number(p.value) || 0);
		const max = values.reduce((m, v) => Math.max(m, v), 0) || 1;
		const min = values.length > 0 ? values.reduce((m, v) => Math.min(m, v), values[0] ?? 0) : 0;
		const range = max - min || 1;
		const renderBars = () => {
			const barWidth = 100 / Math.max(1, values.length);
			return values.map((value, index) => {
				const height = (value - min) / range * 100;
				const point = chartProps.data[index] ?? {
					label: "",
					value
				};
				return html`
          <rect
            class=${theme.classes({
					variant: "chart-bar",
					point: point.color
				})}
            x=${index * barWidth}
            y=${100 - height}
            width=${barWidth * .8}
            height=${height}
            role="presentation"
            data-index=${index}
            @click=${() => emit("dataPointClick", {
					label: point.label,
					value,
					index
				})}
            @mouseenter=${() => emit("dataPointHover", index)}
            @mouseleave=${() => emit("dataPointHover", null)}
          >
            <title>${point.label}: ${value}</title>
          </rect>
        `;
			});
		};
		const renderLine = () => {
			if (values.length === 0) return nothing;
			const stepX = 100 / Math.max(1, values.length - 1 || 1);
			const points = values.map((value, index) => {
				return `${index * stepX},${100 - (value - min) / range * 100}`;
			}).join(" ");
			return html`<polyline class=${theme.classes({ variant: "chart-line" })} points=${points} fill="none" />`;
		};
		const renderPie = () => {
			const total = values.reduce((sum, v) => sum + v, 0) || 1;
			let accumulated = 0;
			const radius = 40;
			const cx = 50;
			const cy = 50;
			const inner = chartProps.type === "donut" ? 20 : 0;
			return values.map((value, index) => {
				const startAngle = accumulated / total * Math.PI * 2 - Math.PI / 2;
				accumulated += value;
				const endAngle = accumulated / total * Math.PI * 2 - Math.PI / 2;
				const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
				const x1 = cx + radius * Math.cos(startAngle);
				const y1 = cy + radius * Math.sin(startAngle);
				const x2 = cx + radius * Math.cos(endAngle);
				const y2 = cy + radius * Math.sin(endAngle);
				const x3 = cx + inner * Math.cos(endAngle);
				const y3 = cy + inner * Math.sin(endAngle);
				const x4 = cx + inner * Math.cos(startAngle);
				const y4 = cy + inner * Math.sin(startAngle);
				const path = inner > 0 ? `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${inner} ${inner} 0 ${largeArc} 0 ${x4} ${y4} Z` : `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
				return html`
          <path
            class=${theme.classes({
					variant: "chart-slice",
					point: chartProps.data[index]?.color
				})}
            d=${path}
            data-index=${index}
            role="presentation"
            @click=${() => emit("dataPointClick", {
					label: chartProps.data[index]?.label ?? "",
					value,
					index
				})}
            @mouseenter=${() => emit("dataPointHover", index)}
            @mouseleave=${() => emit("dataPointHover", null)}
          >
            <title>${chartProps.data[index]?.label ?? ""}: ${value}</title>
          </path>
        `;
			});
		};
		const isPie = chartProps.type === "pie" || chartProps.type === "donut";
		return html`
      <figure
        class=${theme.classes({
			variant: "chart",
			type: chartProps.type
		})}
        role="figure"
        aria-label=${chartProps.ariaLabel ?? t("chart.label", { type: chartProps.type })}
      >
        ${chartProps.showLegend ? html`
          <figcaption class=${theme.classes({ variant: "chart-legend" })}>
            ${chartProps.data.map((point, index) => html`
              <span class=${theme.classes({
			variant: "chart-legend-item",
			point: point.color
		})}>
                <span class=${theme.classes({ variant: "chart-swatch" })} aria-hidden="true"></span>
                ${point.label}
              </span>
            `)}
          </figcaption>
        ` : nothing}
        <svg
          class=${theme.classes({ variant: "chart-canvas" })}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          role="img"
          aria-label=${chartProps.ariaLabel ?? t("chart.label", { type: chartProps.type })}
        >
          ${isPie ? renderPie() : chartProps.type === "bar" ? renderBars() : renderLine()}
        </svg>
        ${chartProps.data.length === 0 ? html`<p class=${theme.classes({ variant: "chart-empty" })}>${t("chart.empty")}</p>` : nothing}
      </figure>
    `;
	}
});
// src/components/chip.ts
const chipPropsSchema = z$1.object({
	variant: z$1.enum([
		"default",
		"outline",
		"filled",
		"ghost"
	]).default("default"),
	size: z$1.enum([
		"xs",
		"sm",
		"md",
		"lg"
	]).default("md"),
	color: z$1.enum([
		"primary",
		"secondary",
		"success",
		"warning",
		"destructive",
		"neutral"
	]).default("primary"),
	disabled: z$1.boolean().default(false),
	dismissible: z$1.boolean().default(false),
	selectable: z$1.boolean().default(false),
	selected: z$1.boolean().default(false),
	icon: z$1.string().optional(),
	iconPosition: z$1.enum(["start", "end"]).default("start"),
	avatar: z$1.string().optional(),
	label: z$1.string().optional(),
	count: z$1.number().optional(),
	ariaLabel: z$1.string().optional(),
	ariaPressed: z$1.boolean().optional()
});
const chipStateSchema = z$1.object({
	focused: z$1.boolean().default(false),
	hovered: z$1.boolean().default(false),
	pressed: z$1.boolean().default(false)
});
const chipEventsSchema = z$1.object({
	click: z$1.custom((value) => typeof MouseEvent !== "undefined" && value instanceof MouseEvent),
	dismiss: z$1.void(),
	select: z$1.boolean(),
	focus: z$1.boolean(),
	hover: z$1.boolean(),
	keyDown: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent)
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
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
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
	render: ({ props, state, emit, theme, t, ai }) => {
		const chipProps = props;
		const chipState = state;
		return html`
    ${chipProps.dismissible ? html`
      <button
        class=${theme.classes({
			variant: "chip",
			subVariant: chipProps.variant,
			size: chipProps.size,
			color: chipProps.color,
			selected: chipProps.selected,
			disabled: chipProps.disabled,
			focused: chipState.focused,
			hovered: chipState.hovered
		})}
        ?disabled=${chipProps.disabled}
        aria-pressed=${chipProps.ariaPressed ?? chipProps.selected}
        aria-label=${chipProps.ariaLabel ?? (chipProps.dismissible ? t("chip.dismiss") : "")}
        @click=${(e) => {
			if (!chipProps.disabled) emit("dismiss");
		}}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
        @keydown=${(e) => emit("keyDown", e)}
        type="button"
      >
        ${chipProps.avatar ? html`<img src=${chipProps.avatar} alt="" class=${theme.classes({ variant: "chip-avatar" })} />` : nothing}
        ${chipProps.icon && chipProps.iconPosition === "start" ? html`<sg-glyph name=${chipProps.icon} class=${theme.classes({ variant: "chip-icon" })} aria-hidden="true"></sg-glyph>` : nothing}
        <span class=${theme.classes({ variant: "chip-label" })}>${chipProps.label ?? ""}</span>
        ${chipProps.icon && chipProps.iconPosition === "end" ? html`<sg-glyph name=${chipProps.icon} class=${theme.classes({ variant: "chip-icon" })} aria-hidden="true"></sg-glyph>` : nothing}
        ${chipProps.count !== void 0 && chipProps.count > 0 ? html`<span class=${theme.classes({ variant: "chip-count" })}>${chipProps.count}</span>` : nothing}
        ${chipProps.dismissible ? html`<sg-glyph name="x" class=${theme.classes({ variant: "chip-dismiss" })} aria-hidden="true"></sg-glyph>` : nothing}
      </button>
    ` : html`
      <span
        class=${theme.classes({
			variant: "chip",
			subVariant: chipProps.variant,
			size: chipProps.size,
			color: chipProps.color,
			selected: chipProps.selected,
			disabled: chipProps.disabled,
			focused: chipState.focused,
			hovered: chipState.hovered
		})}
        role=${chipProps.selectable ? "button" : void 0}
        tabindex=${chipProps.selectable && !chipProps.disabled ? 0 : -1}
        aria-pressed=${chipProps.selectable ? chipProps.ariaPressed ?? chipProps.selected : void 0}
        aria-label=${chipProps.ariaLabel ?? ""}
        @click=${(e) => {
			if (!chipProps.disabled && chipProps.selectable) emit("select", !chipProps.selected);
			else if (!chipProps.disabled) emit("click", e);
		}}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
        @keydown=${(e) => {
			if (chipProps.selectable && (e.key === "Enter" || e.key === " ")) {
				e.preventDefault();
				emit("select", !chipProps.selected);
			}
			emit("keyDown", e);
		}}
      >
        ${chipProps.avatar ? html`<img src=${chipProps.avatar} alt="" class=${theme.classes({ variant: "chip-avatar" })} />` : nothing}
        ${chipProps.icon && chipProps.iconPosition === "start" ? html`<sg-glyph name=${chipProps.icon} class=${theme.classes({ variant: "chip-icon" })} aria-hidden="true"></sg-glyph>` : nothing}
        <span class=${theme.classes({ variant: "chip-label" })}>${chipProps.label ?? ""}</span>
        ${chipProps.icon && chipProps.iconPosition === "end" ? html`<sg-glyph name=${chipProps.icon} class=${theme.classes({ variant: "chip-icon" })} aria-hidden="true"></sg-glyph>` : nothing}
        ${chipProps.count !== void 0 && chipProps.count > 0 ? html`<span class=${theme.classes({ variant: "chip-count" })}>${chipProps.count}</span>` : nothing}
      </span>
    `}
  `;
	}
});
// src/components/code.ts
const codePropsSchema = z$1.object({
	code: z$1.string().default(""),
	language: z$1.string().default("text"),
	filename: z$1.string().optional(),
	lineNumbers: z$1.boolean().default(true),
	startLine: z$1.number().int().positive().default(1),
	highlight: z$1.array(z$1.number().int().positive()).default([]),
	highlightRange: z$1.object({
		from: z$1.number().int().positive(),
		to: z$1.number().int().positive()
	}).optional(),
	copyable: z$1.boolean().default(false),
	wrap: z$1.boolean().default(false),
	tabSize: z$1.number().int().min(1).max(8).default(2),
	maxHeight: z$1.string().optional(),
	ariaLabel: z$1.string().optional()
});
const codeStateSchema = z$1.object({
	copied: z$1.boolean().default(false),
	focused: z$1.boolean().default(false),
	hovered: z$1.boolean().default(false)
});
const codeEventsSchema = z$1.object({
	copy: z$1.string(),
	focus: z$1.boolean(),
	hover: z$1.boolean(),
	lineClick: z$1.number()
});
const codeSpec = defineSpec({
	props: codePropsSchema,
	state: codeStateSchema,
	events: codeEventsSchema,
	derived: {
		lines: (props) => typeof props.code === "string" && props.code.length > 0 ? props.code.split("\n") : [],
		lineCount: (props) => typeof props.code === "string" && props.code.length > 0 ? props.code.split("\n").length : 0,
		hasFilename: (props) => typeof props.filename === "string" && props.filename.length > 0,
		isHighlighted: (props) => (line) => {
			if (Array.isArray(props.highlight) && props.highlight.includes(line)) return true;
			const range = props.highlightRange;
			return !!range && line >= range.from && line <= range.to;
		}
	}
});
const CodeComponent = composeComponent({
	name: "code",
	version: "1.0.0",
	spec: codeSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: {
			variant: "code",
			size: "sm"
		},
		layouting: { inline: false },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Display source code with syntax, line numbers, and highlighting",
		variants: [
			"inline",
			"block",
			"diff",
			"terminal"
		],
		patterns: [
			"Specify language for syntax highlighting",
			"Use line numbers for multi-line snippets",
			"Highlight the current or changed lines",
			"Make copyable for developer ergonomics",
			"Constrain maxHeight for long files"
		],
		antiPatterns: [
			"Do not render untrusted code with script tags",
			"Do not paginate code blocks without copy affordance",
			"Do not use as an editable field (use code-editor)"
		],
		related: [
			"code-view",
			"diff",
			"text",
			"token"
		],
		complexity: "medium",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: true,
			bundleSize: "medium"
		},
		accessibility: {
			roles: ["code", "figure"],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const codeProps = props;
		const codeState = state;
		const lines = codeProps.code.length > 0 ? codeProps.code.split("\n") : [];
		const highlight = /* @__PURE__ */ new Set([...codeProps.highlight ?? []]);
		const range = codeProps.highlightRange;
		const isHighlighted = (line) => highlight.has(line) || !!range && line >= range.from && line <= range.to;
		const copyLabel = codeState.copied ? t("code.copied") : t("code.copy");
		const style = codeProps.maxHeight ? `max-height: ${codeProps.maxHeight}; overflow: auto;` : void 0;
		return html`
      <figure
        class=${theme.classes({
			variant: "code",
			language: codeProps.language,
			wrap: codeProps.wrap
		})}
        aria-label=${codeProps.ariaLabel ?? t("code.label", { language: codeProps.language })}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
      >
        ${codeProps.filename ? html`
          <figcaption class=${theme.classes({ variant: "code-header" })}>
            <span class=${theme.classes({ variant: "code-filename" })}>${codeProps.filename}</span>
            <span class=${theme.classes({ variant: "code-language" })}>${codeProps.language}</span>
            ${codeProps.copyable ? html`
              <button
                class=${theme.classes({ variant: "code-copy" })}
                type="button"
                aria-label=${copyLabel}
                @click=${() => emit("copy", codeProps.code)}
              >${copyLabel}</button>
            ` : nothing}
          </figcaption>
        ` : nothing}
        <pre class=${theme.classes({ variant: "code-body" })} style=${style}>
          <code class=${theme.classes({ variant: "code-code" })} data-language=${codeProps.language} data-tab-size=${codeProps.tabSize}>
            ${lines.map((line, index) => {
			const lineNumber = codeProps.startLine + index;
			return html`
                <span
                  class=${theme.classes({
				variant: "code-line",
				highlighted: isHighlighted(lineNumber)
			})}
                  data-line=${lineNumber}
                  @click=${() => emit("lineClick", lineNumber)}
                >
                  ${codeProps.lineNumbers ? html`<span class=${theme.classes({ variant: "code-line-number" })} aria-hidden="true">${lineNumber}</span>` : nothing}
                  <span class=${theme.classes({ variant: "code-line-content" })}>${line || " "}</span>
                </span>
              `;
		})}
          </code>
        </pre>
      </figure>
    `;
	}
});
// src/components/diff.ts
const diffLineSchema = z$1.object({
	type: z$1.enum([
		"add",
		"remove",
		"context"
	]),
	content: z$1.string().default(""),
	oldLineNumber: z$1.number().int().positive().optional(),
	newLineNumber: z$1.number().int().positive().optional()
});
const diffHunkSchema = z$1.object({
	header: z$1.string().default(""),
	lines: z$1.array(diffLineSchema).default([])
});
const diffPropsSchema = z$1.object({
	hunks: z$1.array(diffHunkSchema).default([]),
	filename: z$1.string().optional(),
	language: z$1.string().default("text"),
	view: z$1.enum(["unified", "split"]).default("unified"),
	showLineNumbers: z$1.boolean().default(true),
	wrap: z$1.boolean().default(false),
	collapsed: z$1.boolean().default(false),
	ariaLabel: z$1.string().optional()
});
const diffStateSchema = z$1.object({
	expanded: z$1.boolean().default(true),
	focused: z$1.boolean().default(false)
});
const diffEventsSchema = z$1.object({
	toggle: z$1.boolean(),
	lineClick: diffLineSchema,
	collapseChange: z$1.boolean()
});
const diffSpec = defineSpec({
	props: diffPropsSchema,
	state: diffStateSchema,
	events: diffEventsSchema,
	derived: {
		isEmpty: (props) => !Array.isArray(props.hunks) || props.hunks.length === 0,
		additions: (props) => Array.isArray(props.hunks) ? props.hunks.reduce((sum, hunk) => sum + (hunk.lines?.filter((l) => l.type === "add").length ?? 0), 0) : 0,
		deletions: (props) => Array.isArray(props.hunks) ? props.hunks.reduce((sum, hunk) => sum + (hunk.lines?.filter((l) => l.type === "remove").length ?? 0), 0) : 0,
		isSplit: (props) => props.view === "split",
		hasFilename: (props) => typeof props.filename === "string" && props.filename.length > 0
	}
});
const DiffComponent = composeComponent({
	name: "diff",
	version: "1.0.0",
	spec: diffSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "diff" },
		layouting: { inline: false },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Display code changes with added and removed lines for review",
		variants: [
			"unified",
			"split",
			"inline"
		],
		patterns: [
			"Use unified view for compact reviews",
			"Use split view for larger changes",
			"Show line numbers on both old and new sides",
			"Collapse unchanged context for long files"
		],
		antiPatterns: [
			"Do not render diffs without line references",
			"Do not hide removed lines in review UI",
			"Do not auto-apply a diff without confirmation"
		],
		related: [
			"code",
			"code-view",
			"diff-view"
		],
		complexity: "medium",
		performance: {
			memoize: true,
			virtualize: true,
			lazyLoad: true,
			bundleSize: "medium"
		},
		accessibility: {
			roles: ["table", "region"],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const diffProps = props;
		const diffState = state;
		const additions = diffProps.hunks.reduce((sum, hunk) => sum + hunk.lines.filter((l) => l.type === "add").length, 0);
		const deletions = diffProps.hunks.reduce((sum, hunk) => sum + hunk.lines.filter((l) => l.type === "remove").length, 0);
		return html`
      <section
        class=${theme.classes({
			variant: "diff",
			view: diffProps.view,
			collapsed: !diffState.expanded
		})}
        role="region"
        aria-label=${diffProps.ariaLabel ?? (diffProps.filename ? t("diff.label", { filename: diffProps.filename }) : t("diff.changes"))}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
      >
        ${diffProps.filename || diffProps.collapsed ? html`
          <header class=${theme.classes({ variant: "diff-header" })}>
            ${diffProps.filename ? html`<span class=${theme.classes({ variant: "diff-filename" })}>${diffProps.filename}</span>` : nothing}
            <span class=${theme.classes({ variant: "diff-stat-add" })} aria-label=${t("diff.additions", { count: additions })}>+${additions}</span>
            <span class=${theme.classes({ variant: "diff-stat-remove" })} aria-label=${t("diff.deletions", { count: deletions })}>−${deletions}</span>
            ${diffProps.collapsed ? html`
              <button
                class=${theme.classes({ variant: "diff-toggle" })}
                type="button"
                aria-expanded=${diffState.expanded}
                @click=${() => {
			emit("toggle", !diffState.expanded);
			emit("collapseChange", !diffState.expanded);
		}}
              >${diffState.expanded ? t("diff.collapse") : t("diff.expand")}</button>
            ` : nothing}
          </header>
        ` : nothing}

        ${diffState.expanded ? html`
          <div class=${theme.classes({ variant: "diff-body" })}>
            ${diffProps.hunks.length === 0 ? html`<p class=${theme.classes({ variant: "diff-empty" })}>${t("diff.empty")}</p>` : diffProps.hunks.map((hunk, hunkIndex) => html`
                <div class=${theme.classes({ variant: "diff-hunk" })} role="rowgroup">
                  <div class=${theme.classes({ variant: "diff-hunk-header" })}>${hunk.header}</div>
                  <table class=${theme.classes({ variant: "diff-table" })} role="presentation">
                    <tbody>
                      ${hunk.lines.map((line, lineIndex) => html`
                        <tr
                          class=${theme.classes({
			variant: "diff-line",
			add: line.type === "add",
			remove: line.type === "remove",
			wrap: diffProps.wrap
		})}
                          role="row"
                          data-hunk=${hunkIndex}
                          data-line=${lineIndex}
                          @click=${() => emit("lineClick", line)}
                        >
                          <td class=${theme.classes({ variant: "diff-marker" })} aria-hidden="true">${line.type === "add" ? "+" : line.type === "remove" ? "−" : " "}</td>
                          ${diffProps.showLineNumbers ? html`
                            <td class=${theme.classes({ variant: "diff-line-number" })} aria-hidden="true">${line.oldLineNumber ?? ""}</td>
                            <td class=${theme.classes({ variant: "diff-line-number" })} aria-hidden="true">${line.newLineNumber ?? ""}</td>
                          ` : nothing}
                          <td class=${theme.classes({ variant: "diff-line-content" })}><code>${line.content || " "}</code></td>
                        </tr>
                      `)}
                    </tbody>
                  </table>
                </div>
              `)}
          </div>
        ` : nothing}
      </section>
    `;
	}
});
// src/components/field.ts
const fieldPropsSchema = z$1.object({
	type: z$1.enum([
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
	label: z$1.string().optional(),
	placeholder: z$1.string().optional(),
	value: z$1.string().default(""),
	defaultValue: z$1.string().optional(),
	disabled: z$1.boolean().default(false),
	readonly: z$1.boolean().default(false),
	required: z$1.boolean().default(false),
	error: z$1.string().optional(),
	hint: z$1.string().optional(),
	icon: z$1.string().optional(),
	iconPosition: z$1.enum(["start", "end"]).default("start"),
	size: z$1.enum([
		"xs",
		"sm",
		"md",
		"lg"
	]).default("md"),
	autocomplete: z$1.string().optional(),
	name: z$1.string().optional(),
	id: z$1.string().optional(),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional(),
	min: z$1.string().optional(),
	max: z$1.string().optional(),
	step: z$1.string().optional(),
	pattern: z$1.string().optional(),
	maxLength: z$1.number().optional(),
	minLength: z$1.number().optional(),
	rows: z$1.number().default(3),
	cols: z$1.number().optional(),
	options: z$1.array(z$1.object({
		value: z$1.string(),
		label: z$1.string(),
		disabled: z$1.boolean().optional()
	})).optional(),
	multiple: z$1.boolean().default(false)
});
const fieldStateSchema = z$1.object({
	value: z$1.string().default(""),
	focused: z$1.boolean().default(false),
	hovered: z$1.boolean().default(false),
	dirty: z$1.boolean().default(false),
	valid: z$1.boolean().default(true)
});
const fieldEventsSchema = z$1.object({
	change: z$1.string(),
	input: z$1.string(),
	focus: z$1.boolean(),
	blur: z$1.boolean(),
	hover: z$1.boolean(),
	keyDown: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent),
	invalid: z$1.string()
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
		schema: SchemaCapability,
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
		const fieldProps = props;
		const fieldState = state;
		const inputId = fieldProps.id ?? `sg-field-${Math.random().toString(36).slice(2, 9)}`;
		const errorId = fieldProps.error ? `${inputId}-error` : void 0;
		const hintId = fieldProps.hint ? `${inputId}-hint` : void 0;
		const describedBy = [errorId, hintId].filter(Boolean).join(" ") || void 0;
		const renderInput = () => {
			if (fieldProps.type === "textarea") return html`
          <textarea
            class=${theme.classes({
				variant: "field",
				size: fieldProps.size,
				error: fieldState.isInvalid,
				disabled: fieldState.isDisabled
			})}
            id=${inputId}
            ?disabled=${fieldState.isDisabled}
            ?readonly=${fieldProps.readonly}
            ?required=${fieldProps.required}
            placeholder=${fieldProps.placeholder ?? ""}
            .value=${fieldState.value}
            @input=${(e) => emit("input", e.target.value)}
            @change=${(e) => emit("change", e.target.value)}
            @focus=${() => emit("focus", true)}
            @blur=${() => emit("focus", false)}
            @mouseenter=${() => emit("hover", true)}
            @mouseleave=${() => emit("hover", false)}
            @keydown=${(e) => emit("keyDown", e)}
            aria-invalid=${fieldState.isInvalid}
            aria-describedby=${describedBy ?? ""}
            aria-label=${fieldProps.ariaLabel ?? ""}
            rows=${fieldProps.rows}
            cols=${fieldProps.cols ?? ""}
            minlength=${fieldProps.minLength ?? ""}
            maxlength=${fieldProps.maxLength ?? ""}
          ></textarea>
        `;
			if (fieldProps.type === "select") return html`
          <select
            class=${theme.classes({
				variant: "field",
				size: fieldProps.size,
				error: fieldState.isInvalid,
				disabled: fieldState.isDisabled
			})}
            id=${inputId}
            ?disabled=${fieldState.isDisabled}
            ?required=${fieldProps.required}
            ?multiple=${fieldProps.multiple}
            .value=${fieldState.value}
            @input=${(e) => emit("input", e.target.value)}
            @change=${(e) => emit("change", e.target.value)}
            @focus=${() => emit("focus", true)}
            @blur=${() => emit("focus", false)}
            @mouseenter=${() => emit("hover", true)}
            @mouseleave=${() => emit("hover", false)}
            @keydown=${(e) => emit("keyDown", e)}
            aria-invalid=${fieldState.isInvalid}
            aria-describedby=${describedBy ?? ""}
            aria-label=${fieldProps.ariaLabel ?? ""}
            name=${fieldProps.name ?? ""}
          >
            ${fieldProps.placeholder ? html`<option value="" disabled selected>${fieldProps.placeholder}</option>` : nothing}
            ${fieldProps.options?.map((opt) => html`
              <option value=${opt.value} ?disabled=${opt.disabled}>${opt.label}</option>
            `) ?? nothing}
          </select>
        `;
			return html`
        <input
          class=${theme.classes({
				variant: "field",
				size: fieldProps.size,
				error: fieldState.isInvalid,
				disabled: fieldState.isDisabled
			})}
          type=${fieldProps.type}
          id=${inputId}
          ?disabled=${fieldState.isDisabled}
          ?readonly=${fieldProps.readonly}
          ?required=${fieldProps.required}
          placeholder=${fieldProps.placeholder ?? ""}
          .value=${fieldState.value}
          @input=${(e) => emit("input", e.target.value)}
          @change=${(e) => emit("change", e.target.value)}
          @focus=${() => emit("focus", true)}
          @blur=${() => emit("focus", false)}
          @mouseenter=${() => emit("hover", true)}
          @mouseleave=${() => emit("hover", false)}
          @keydown=${(e) => emit("keyDown", e)}
          aria-invalid=${fieldState.isInvalid}
          aria-describedby=${describedBy ?? ""}
          aria-label=${fieldProps.ariaLabel ?? ""}
          name=${fieldProps.name ?? ""}
          autocomplete=${fieldProps.autocomplete ?? ""}
          min=${fieldProps.min ?? ""}
          max=${fieldProps.max ?? ""}
          step=${fieldProps.step ?? ""}
          pattern=${fieldProps.pattern ?? ""}
          minlength=${fieldProps.minLength ?? ""}
          maxlength=${fieldProps.maxLength ?? ""}
        />
      `;
		};
		return html`
      <div class=${theme.classes({
			variant: "field-wrapper",
			size: fieldProps.size
		})}>
        ${fieldProps.label ? html`
          <label class=${theme.classes({ variant: "field-label" })} for=${inputId}>
            ${fieldProps.label}
            ${fieldProps.required ? html`<span class=${theme.classes({ variant: "field-required" })} aria-hidden="true">*</span>` : nothing}
          </label>
        ` : nothing}
        <div class=${theme.classes({ variant: "field-input-wrapper" })}>
          ${fieldProps.icon && fieldProps.iconPosition === "start" ? html`
            <sg-glyph name=${fieldProps.icon} class=${theme.classes({ variant: "field-icon" })} aria-hidden="true"></sg-glyph>
          ` : nothing}
          ${renderInput()}
          ${fieldProps.icon && fieldProps.iconPosition === "end" ? html`
            <sg-glyph name=${fieldProps.icon} class=${theme.classes({ variant: "field-icon" })} aria-hidden="true"></sg-glyph>
          ` : nothing}
        </div>
        ${fieldProps.error ? html`
          <div id=${errorId} class=${theme.classes({ variant: "field-error" })} role="alert">
            <sg-glyph name="alert-circle" aria-hidden="true"></sg-glyph>
            <span>${fieldProps.error}</span>
          </div>
        ` : nothing}
        ${fieldProps.hint && !fieldProps.error ? html`
          <div id=${hintId} class=${theme.classes({ variant: "field-hint" })}>
            <sg-glyph name="info" aria-hidden="true"></sg-glyph>
            <span>${fieldProps.hint}</span>
          </div>
        ` : nothing}
      </div>
    `;
	}
});
// src/components/focus.ts
const focusPropsSchema = z$1.object({
	scope: z$1.enum([
		"self",
		"workspace",
		"global",
		"custom"
	]).default("self"),
	trap: z$1.boolean().default(false),
	restore: z$1.boolean().default(true),
	autoFocus: z$1.boolean().default(false),
	initialSelector: z$1.string().optional(),
	includeFocusables: z$1.array(z$1.string()).default([]),
	excludeFocusables: z$1.array(z$1.string()).default([]),
	ariaLabel: z$1.string().optional()
});
const focusStateSchema = z$1.object({
	active: z$1.boolean().default(false),
	trapped: z$1.boolean().default(false),
	focusedElement: z$1.string().optional(),
	focusableCount: z$1.number().int().default(0)
});
const focusEventsSchema = z$1.object({
	focusEnter: z$1.object({ scope: z$1.string() }),
	focusExit: z$1.object({ scope: z$1.string() }),
	trap: z$1.boolean(),
	invalidTab: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent)
});
const focusSpec = defineSpec({
	props: focusPropsSchema,
	state: focusStateSchema,
	events: focusEventsSchema,
	derived: {
		isTrapped: (props) => !!props.trap,
		isScoped: (props) => props.scope !== "global",
		shouldRestore: (props) => !!props.restore,
		isCustom: (props) => props.scope === "custom",
		selector: (props) => props.initialSelector ?? "[autofocus], button, [href], input, select, textarea, [tabindex]:not([tabindex=\"-1\"])",
		getFocusableSelectors: (props) => {
			return props.initialSelector ?? "button, [href], input, select, textarea, [tabindex]:not([tabindex=\"-1\"])";
		}
	}
});
const FocusComponent = composeComponent({
	name: "focus",
	version: "1.0.0",
	spec: focusSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "focus" },
		layouting: { inline: false },
		interactive: { keyboard: true },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Manage keyboard focus scope, trapping, and restoration",
		variants: [
			"self",
			"workspace",
			"global",
			"custom"
		],
		patterns: [
			"Trap focus in modals and dialogs",
			"Restore focus to the trigger on close",
			"Scope focus to a workspace for app-shell navigation",
			"Provide a visible focus indicator for accessibility"
		],
		antiPatterns: [
			"Do not trap focus without a keyboard escape",
			"Do not steal focus on page load without justification",
			"Do not use focus scope for unrelated components"
		],
		related: [
			"action",
			"field",
			"popover",
			"surface"
		],
		complexity: "medium",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["group"],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const focusProps = props;
		const focusState = state;
		const isTrapped = focusState.trapped;
		return html`
      <div
        class=${theme.classes({
			variant: "focus",
			scope: focusProps.scope,
			trapped: isTrapped
		})}
        role="group"
        aria-label=${focusProps.ariaLabel ?? t("focus.scope", { scope: focusProps.scope })}
        data-scope=${focusProps.scope}
        data-trap=${isTrapped || void 0}
        data-active=${focusState.active || void 0}
        tabindex="-1"
        @focusin=${(e) => {
			if (!focusState.active) emit("focusEnter", { scope: focusProps.scope });
		}}
        @focusout=${(e) => {
			if (focusProps.restore && !e.relatedTarget) emit("focusExit", { scope: focusProps.scope });
		}}
        @keydown=${(e) => {
			if (e.key !== "Tab") return;
			if (!(focusProps.trap || focusState.trapped)) return;
			const focusables = e.currentTarget.querySelectorAll(focusProps.initialSelector ?? "button, [href], input, select, textarea, [tabindex]:not([tabindex=\"-1\"])");
			if (focusables.length === 0) return;
			const first = focusables[0];
			const last = focusables[focusables.length - 1];
			if (!first || !last) return;
			if (e.shiftKey && (document.activeElement === first || document.activeElement === e.currentTarget)) {
				e.preventDefault();
				last.focus();
				emit("invalidTab", e);
			} else if (!e.shiftKey && document.activeElement === last) {
				e.preventDefault();
				first.focus();
				emit("invalidTab", e);
			}
		}}
      >
        <slot></slot>
      </div>
    `;
	}
});
// src/components/fractal-workspace.ts
const workspaceNodeSchema = z$1.object({
	id: z$1.string(),
	label: z$1.string().optional(),
	parent: z$1.string().optional(),
	kind: z$1.enum([
		"document",
		"view",
		"panel",
		"fragment"
	]).default("document"),
	x: z$1.number().default(0),
	y: z$1.number().default(0),
	width: z$1.number().default(0),
	height: z$1.number().default(0),
	zIndex: z$1.number().int().default(0)
});
const fractalWorkspacePropsSchema = z$1.object({
	workspaceId: z$1.string().default("default"),
	nodes: z$1.array(workspaceNodeSchema).default([]),
	projection: z$1.enum([
		"2d",
		"3d",
		"fractal"
	]).default("fractal"),
	depth: z$1.number().int().min(1).max(8).default(4),
	autosave: z$1.boolean().default(true),
	autosaveDelay: z$1.number().int().min(0).default(500),
	room: z$1.string().default(""),
	collaborative: z$1.boolean().default(false),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const fractalWorkspaceStateSchema = z$1.object({
	ready: z$1.boolean().default(false),
	dirty: z$1.boolean().default(false),
	lastSaved: z$1.number().default(0),
	collaborators: z$1.number().int().default(0),
	errors: z$1.array(z$1.string()).default([]),
	viewport: z$1.object({
		x: z$1.number(),
		y: z$1.number(),
		scale: z$1.number()
	}).default({
		x: 0,
		y: 0,
		scale: 1
	})
});
const fractalWorkspaceEventsSchema = z$1.object({
	ready: z$1.boolean(),
	save: z$1.object({
		workspaceId: z$1.string(),
		at: z$1.number()
	}),
	restore: z$1.object({
		workspaceId: z$1.string(),
		at: z$1.number()
	}),
	moveNode: z$1.object({
		id: z$1.string(),
		x: z$1.number(),
		y: z$1.number()
	}),
	viewportChange: z$1.object({
		x: z$1.number(),
		y: z$1.number(),
		scale: z$1.number()
	}),
	join: z$1.string(),
	leave: z$1.string(),
	error: z$1.string()
});
const workspaceNodeCount = (props) => props.nodes.length;
const workspaceRootNodes = (props) => props.nodes.filter((node) => !node.parent);
const canRestoreWorkspace = (props, state) => props.autosave && state.lastSaved > 0;
const maySaveWorkspace = (props, state) => props.autosave && state.dirty && !state.errors.length;
const fractalWorkspaceSpec = defineSpec({
	props: fractalWorkspacePropsSchema,
	state: fractalWorkspaceStateSchema,
	events: fractalWorkspaceEventsSchema,
	derived: {
		isReady: (state) => state.ready && state.errors.length === 0,
		isDirty: (state) => !!state.dirty,
		hasNodes: (props) => props.nodes.length > 0,
		nodeCount: (props) => workspaceNodeCount(props),
		rootNodes: (props) => workspaceRootNodes(props),
		canRestore: (props, state) => canRestoreWorkspace(props, state),
		isCollaborative: (props) => !!props.collaborative,
		hasCollaborators: (state) => state.collaborators > 0,
		maySave: (props, state) => maySaveWorkspace(props, state)
	}
});
const FractalWorkspaceComponent = composeComponent({
	name: "fractal-workspace",
	version: "1.0.0",
	spec: fractalWorkspaceSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		rendering: RenderingCapability,
		persisting: PersistingCapability,
		collaborating: CollaboratingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "fractal-workspace" },
		layouting: { inline: false },
		interactive: {
			keyboard: true,
			drag: true,
			hover: true
		},
		rendering: {
			backend: "spacegraphjs",
			projection: "fractal",
			lod: true,
			physics: false
		},
		persisting: {
			snapshot: true,
			restore: true,
			sync: true,
			undo: true,
			storage: "indexedDB"
		},
		collaborating: {
			presence: true,
			cursors: true,
			locks: true,
			crdt: true
		},
		"ai-enabling": {
			copilot: true,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Host a persistent, collaborative fractal workspace of document, view, and panel nodes",
		variants: [
			"2d",
			"3d",
			"fractal",
			"collaborative"
		],
		patterns: [
			"Autosave the workspace after edits settle",
			"Restore the last viewport from persistence",
			"Merge concurrent node moves through CRDT"
		],
		antiPatterns: [
			"Do not autosave while the workspace has errors",
			"Do not overwrite a remote change before merging",
			"Do not drop the last snapshot on unload"
		],
		related: [
			"canvas",
			"canvas3d",
			"notebook",
			"hud"
		],
		complexity: "complex",
		performance: {
			memoize: true,
			virtualize: true,
			lazyLoad: true,
			bundleSize: "large"
		},
		accessibility: {
			roles: [
				"application",
				"tree",
				"group"
			],
			ariaAttributes: [
				"label",
				"describedby",
				"live"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t }) => {
		const p = props;
		const s = state;
		return html`
      <div
        class=${theme.classes({
			variant: "fractal-workspace",
			projection: p.projection
		})}
        role="application"
        aria-label=${p.ariaLabel ?? t("fractalWorkspace.label", { id: p.workspaceId })}
        aria-describedby=${p.ariaDescribedBy ?? ""}
        aria-busy=${!s.ready}
        data-dirty=${s.dirty || void 0}
        data-collaborative=${p.collaborative || void 0}
      >
        <header class=${theme.classes({ variant: "fractal-workspace-toolbar" })} role="toolbar">
          <span class=${theme.classes({ variant: "fractal-workspace-title" })}>${p.workspaceId}</span>
          <span class=${theme.classes({ variant: "fractal-workspace-depth" })}>
            ${t("fractalWorkspace.depth", {
			depth: p.depth,
			nodes: s.ready ? workspaceNodeCount(p) : 0
		})}
          </span>
          <sg-action variant="ghost" size="sm" icon="save" ?disabled=${!maySaveWorkspace(p, s)}
            @click=${() => emit("save", {
			workspaceId: p.workspaceId,
			at: Date.now()
		})}
            aria-label=${t("fractalWorkspace.save")}></sg-action>
          <sg-action variant="ghost" size="sm" icon="rotate-ccw" ?disabled=${!canRestoreWorkspace(p, s)}
            @click=${() => emit("restore", {
			workspaceId: p.workspaceId,
			at: Date.now()
		})}
            aria-label=${t("fractalWorkspace.restore")}></sg-action>
          ${p.collaborative ? html`<span class=${theme.classes({ variant: "fractal-workspace-presence" })}>
                ${s.collaborators} ${t("fractalWorkspace.collaborators")}
              </span>` : nothing}
        </header>
        <div
          class=${theme.classes({ variant: "fractal-workspace-canvas" })}
          ref=${(el) => {
			if (el) emit("ready", true);
		}}
          @wheel=${(e) => emit("viewportChange", {
			x: s.viewport.x,
			y: s.viewport.y,
			scale: Math.max(.1, s.viewport.scale * (e.deltaY < 0 ? 1.1 : .9))
		})}
        >
          ${workspaceRootNodes(p).map((node) => html`
            <article
              class=${theme.classes({
			variant: "fractal-workspace-node",
			kind: node.kind
		})}
              style=${`left: ${node.x}px; top: ${node.y}px; width: ${node.width}px; height: ${node.height}px; z-index: ${node.zIndex};`}
              data-node-id=${node.id}
              aria-label=${node.label ?? node.id}
            >
              <span>${node.label ?? node.id}</span>
            </article>
          `)}
          ${p.nodes.length === 0 ? html`<sg-placeholder variant="empty" message=${t("fractalWorkspace.empty")}></sg-placeholder>` : nothing}
        </div>
        ${s.errors.map((error) => html`
          <div class=${theme.classes({ variant: "fractal-workspace-error" })} role="alert">${error}</div>
        `)}
        <footer class=${theme.classes({ variant: "fractal-workspace-footer" })}>
          <span>${s.dirty ? t("fractalWorkspace.unsaved") : t("fractalWorkspace.saved")}</span>
          <span>${s.lastSaved > 0 ? new Date(s.lastSaved).toLocaleTimeString() : t("fractalWorkspace.never")}</span>
        </footer>
      </div>
    `;
	}
});
// src/components/glyph.ts
const glyphPropsSchema = z$1.object({
	name: z$1.string(),
	size: z$1.enum([
		"xs",
		"sm",
		"md",
		"lg",
		"xl",
		"2xl"
	]).default("md"),
	variant: z$1.enum([
		"default",
		"filled",
		"outlined",
		"duotone"
	]).default("default"),
	weight: z$1.enum([
		"thin",
		"light",
		"regular",
		"medium",
		"semibold",
		"bold"
	]).default("regular"),
	animated: z$1.boolean().default(false),
	animation: z$1.enum([
		"spin",
		"pulse",
		"bounce",
		"shake",
		"flip"
	]).optional(),
	color: z$1.enum([
		"inherit",
		"primary",
		"secondary",
		"success",
		"warning",
		"destructive",
		"muted"
	]).default("inherit"),
	flip: z$1.enum([
		"none",
		"horizontal",
		"vertical",
		"both"
	]).default("none"),
	rotate: z$1.number().default(0),
	ariaLabel: z$1.string().optional(),
	ariaHidden: z$1.boolean().default(false)
});
const glyphStateSchema = z$1.object({ animating: z$1.boolean().default(false) });
const glyphEventsSchema = z$1.object({
	animationEnd: z$1.string(),
	click: z$1.custom((value) => typeof MouseEvent !== "undefined" && value instanceof MouseEvent),
	focus: z$1.boolean(),
	hover: z$1.boolean()
});
const glyphSpec = defineSpec({
	props: glyphPropsSchema,
	state: glyphStateSchema,
	events: glyphEventsSchema,
	derived: {
		isAnimated: (state, props) => props.animated || !!props.animation,
		hasAnimation: (props) => !!props.animation,
		transform: (props) => {
			const transforms = [];
			if (props.flip === "horizontal" || props.flip === "both") transforms.push("scaleX(-1)");
			if (props.flip === "vertical" || props.flip === "both") transforms.push("scaleY(-1)");
			if (props.rotate !== 0) transforms.push(`rotate(${props.rotate}deg)`);
			return transforms.join(" ");
		}
	}
});
const iconMap = {
	"alert-circle": "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"12\" y1=\"8\" x2=\"12\" y2=\"12\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"12\" y1=\"16\" x2=\"12.01\" y2=\"16\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	"alert-triangle": "<path d=\"M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z\"/><line x1=\"12\" y1=\"9\" x2=\"12\" y2=\"13\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"12\" y1=\"17\" x2=\"12.01\" y2=\"17\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	"chevron-left": "<polyline points=\"15 18 9 12 15 6\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	"chevron-right": "<polyline points=\"9 18 15 12 9 6\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	"chevron-up": "<polyline points=\"18 15 12 9 6 15\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	"chevron-down": "<polyline points=\"6 9 12 15 18 9\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	"x": "<line x1=\"18\" y1=\"6\" x2=\"6\" y2=\"18\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/><line x1=\"6\" y1=\"6\" x2=\"18\" y2=\"18\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	"check": "<polyline points=\"20 6 9 17 4 12\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
	"info": "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	"loader": "<circle cx=\"12\" cy=\"12\" r=\"10\" stroke=\"currentColor\" stroke-width=\"3\" fill=\"none\" stroke-linecap=\"round\" stroke-dasharray=\"31.4 31.4\"/>",
	"menu": "<line x1=\"3\" y1=\"12\" x2=\"21\" y2=\"12\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/><line x1=\"3\" y1=\"6\" x2=\"21\" y2=\"6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/><line x1=\"3\" y1=\"18\" x2=\"21\" y2=\"18\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	"home": "<path d=\"M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/><polyline points=\"9 22 9 12 15 12 15 22\"/>",
	"settings": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z\"/>",
	"search": "<circle cx=\"11\" cy=\"11\" r=\"8\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"21\" y1=\"21\" x2=\"16.65\" y2=\"16.65\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	"user": "<path d=\"M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2\"/><circle cx=\"12\" cy=\"7\" r=\"4\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	"bell": "<path d=\"M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9\"/><path d=\"M13.73 21a2 2 0 0 1-3.46 0\"/>",
	"mail": "<path d=\"M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z\"/><polyline points=\"22,6 12,13 2,6\"/>",
	"lock": "<rect x=\"3\" y=\"11\" width=\"18\" height=\"11\" rx=\"2\" ry=\"2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M7 11V7a5 5 0 0 1 10 0v4\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	"unlock": "<rect x=\"3\" y=\"11\" width=\"18\" height=\"11\" rx=\"2\" ry=\"2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M7 11V7a5 5 0 0 1 10 0v4\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"16\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	"eye": "<path d=\"M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z\"/><circle cx=\"12\" cy=\"12\" r=\"3\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	"eye-off": "<path d=\"M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24\"/><line x1=\"1\" y1=\"1\" x2=\"23\" y2=\"23\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	"download": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><polyline points=\"7 10 12 15 17 10\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><line x1=\"12\" y1=\"15\" x2=\"12\" y2=\"3\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	"upload": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><polyline points=\"17 8 12 3 7 8\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><line x1=\"12\" y1=\"3\" x2=\"12\" y2=\"15\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
	"copy": "<rect x=\"9\" y=\"9\" width=\"13\" height=\"13\" rx=\"2\" ry=\"2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	"paste": "<rect x=\"9\" y=\"9\" width=\"13\" height=\"13\" rx=\"2\" ry=\"2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><path d=\"M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"12\" y1=\"9\" x2=\"12\" y2=\"15\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"9\" y1=\"12\" x2=\"15\" y2=\"12\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	"trash": "<polyline points=\"3 6 5 6 21 6\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	"edit": "<path d=\"M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7\"/><path d=\"M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	"share": "<circle cx=\"18\" cy=\"5\" r=\"3\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><circle cx=\"6\" cy=\"12\" r=\"3\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><circle cx=\"18\" cy=\"19\" r=\"3\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><line x1=\"8.59\" y1=\"13.51\" x2=\"15.42\" y2=\"17.49\" stroke=\"currentColor\" stroke-width=\"2\"/><line x1=\"15.41\" y1=\"6.51\" x2=\"8.59\" y2=\"10.49\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	"external-link": "<path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\"/><polyline points=\"15 3 21 3 21 9\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><line x1=\"10\" y1=\"14\" x2=\"21\" y2=\"3\" stroke=\"currentColor\" stroke-width=\"2\"/>",
	"github": "<path d=\"M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	"gitlab": "<path d=\"M22.65 14.39L12 22.13 1.35 14.39a.84.84 0 0 1-.3-.94l1.22-3.78 2.44-7.51A.42.42 0 0 1 4.82 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.49h8.1l2.44-7.51A.42.42 0 0 1 18.6 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.51L23 13.45a.84.84 0 0 1-.35.94z\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	"twitter": "<path d=\"M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>",
	"linkedin": "<path d=\"M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z\"/><rect x=\"2\" y=\"9\" width=\"4\" height=\"12\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/><circle cx=\"4\" cy=\"4\" r=\"2\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/>"
};
const sizeMap$1 = {
	xs: "12px",
	sm: "16px",
	md: "20px",
	lg: "24px",
	xl: "32px",
	"2xl": "48px"
};
const GlyphComponent = composeComponent({
	name: "glyph",
	version: "1.0.0",
	spec: glyphSpec,
	capabilities: {
		theming: ThemingCapability,
		animating: AnimatingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: {
			size: "md",
			color: "inherit"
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
		purpose: "Display scalable vector icons with animation support",
		variants: [
			"default",
			"filled",
			"outlined",
			"duotone"
		],
		patterns: [
			"Use semantic names for icons",
			"Set aria-hidden for decorative icons",
			"Use animated variants for loading states",
			"Support custom color and size"
		],
		antiPatterns: [
			"Do not use for interactive elements (use action)",
			"Do not use images for simple icons",
			"Do not animate continuously without user preference"
		],
		related: [
			"icon",
			"avatar",
			"badge"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["img", "presentation"],
			ariaAttributes: ["label", "hidden"],
			keyboardSupport: false,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const glyphProps = props;
		const glyphState = state;
		const size = sizeMap$1[glyphProps.size];
		const iconPath = iconMap[glyphProps.name] ?? `<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="10" fill="currentColor">${glyphProps.name}</text>`;
		theme.classes({
			variant: "glyph",
			color: glyphProps.color
		});
		glyphProps.animation && theme.classes({
			variant: "glyph-animation",
			animation: glyphProps.animation
		});
		return html`
      <svg
        class=${theme.classes({
			variant: "glyph",
			glyphVariant: glyphProps.variant,
			size: glyphProps.size,
			weight: glyphProps.weight,
			animated: glyphState.animating,
			animation: glyphProps.animation,
			flip: glyphProps.flip,
			rotate: glyphProps.rotate
		})}
        width=${size}
        height=${size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        role=${glyphProps.ariaHidden ? "presentation" : "img"}
        aria-label=${glyphProps.ariaHidden ? void 0 : glyphProps.ariaLabel ?? glyphProps.name}
        aria-hidden=${glyphProps.ariaHidden}
        style=${glyphProps.transform ? `transform: ${glyphProps.transform};` : ""}
        @click=${(e) => emit("click", e)}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
        @animationend=${(e) => emit("animationEnd", e.animationName)}
      >
        ${glyphProps.animated || glyphProps.animation ? html`<animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="1s" repeatCount="indefinite" />` : nothing}
        ${iconPath}
      </svg>
    `;
	}
});
// src/components/graph.ts
const graphPropsSchema = z$1.object({
	nodes: z$1.array(z$1.object({
		id: z$1.string(),
		label: z$1.string().optional(),
		x: z$1.number().optional(),
		y: z$1.number().optional(),
		z: z$1.number().optional(),
		size: z$1.number().positive().optional(),
		color: z$1.string().optional(),
		shape: z$1.enum([
			"circle",
			"rect",
			"ellipse",
			"diamond",
			"triangle"
		]).optional(),
		data: z$1.record(z$1.unknown()).optional()
	})).default([]),
	edges: z$1.array(z$1.object({
		source: z$1.string(),
		target: z$1.string(),
		label: z$1.string().optional(),
		weight: z$1.number().optional(),
		directed: z$1.boolean().default(false),
		color: z$1.string().optional(),
		style: z$1.enum([
			"solid",
			"dashed",
			"dotted"
		]).default("solid"),
		data: z$1.record(z$1.unknown()).optional()
	})).default([]),
	backend: z$1.enum([
		"cytoscape",
		"spacegraphjs",
		"three",
		"canvas",
		"webgl"
	]).default("spacegraphjs"),
	projection: z$1.enum([
		"2d",
		"3d",
		"fractal"
	]).default("2d"),
	layout: z$1.enum([
		"force",
		"hierarchical",
		"circular",
		"grid",
		"preset"
	]).default("force"),
	physics: z$1.boolean().default(false),
	lod: z$1.boolean().default(true),
	zoomable: z$1.boolean().default(true),
	panable: z$1.boolean().default(true),
	selectable: z$1.boolean().default(true),
	multiSelect: z$1.boolean().default(false),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const graphStateSchema = z$1.object({
	viewport: z$1.object({
		x: z$1.number().default(0),
		y: z$1.number().default(0),
		scale: z$1.number().positive().default(1)
	}),
	selectedNodes: z$1.array(z$1.string()).default([]),
	selectedEdges: z$1.array(z$1.string()).default([]),
	hoveredNode: z$1.string().optional(),
	hoveredEdge: z$1.string().optional(),
	layoutRunning: z$1.boolean().default(false)
});
const graphEventsSchema = z$1.object({
	nodeClick: z$1.string(),
	edgeClick: z$1.string(),
	nodeHover: z$1.string().nullable(),
	edgeHover: z$1.string().nullable(),
	selectionChange: z$1.object({
		nodes: z$1.array(z$1.string()),
		edges: z$1.array(z$1.string())
	}),
	viewportChange: z$1.object({
		x: z$1.number(),
		y: z$1.number(),
		scale: z$1.number()
	}),
	layoutComplete: z$1.void(),
	focus: z$1.boolean(),
	keyDown: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent)
});
const graphSpec = defineSpec({
	props: graphPropsSchema,
	state: graphStateSchema,
	events: graphEventsSchema,
	derived: {
		nodeCount: (props) => props.nodes.length,
		edgeCount: (props) => props.edges.length,
		hasSelection: (state) => state.selectedNodes.length > 0 || state.selectedEdges.length > 0,
		is3D: (props) => props.projection === "3d" || props.projection === "fractal"
	}
});
const GraphComponent = composeComponent({
	name: "graph",
	version: "1.0.0",
	spec: graphSpec,
	capabilities: {
		rendering: RenderingCapability,
		interactive: InteractiveCapability,
		animating: AnimatingCapability,
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		rendering: {
			backend: "spacegraphjs",
			projection: "2d",
			lod: true
		},
		interactive: {
			keyboard: true,
			drag: true,
			hover: true
		},
		animating: { transition: "smooth" },
		theming: { variant: "graph" },
		layouting: { kind: "graph" },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Interactive graph visualization with multiple layout algorithms and rendering backends",
		variants: [
			"2d",
			"3d",
			"fractal"
		],
		patterns: [
			"Use force layout for organic networks",
			"Use hierarchical for trees/DAGs",
			"Enable LOD for large graphs (>1000 nodes)",
			"Use 3D projection for spatial data"
		],
		antiPatterns: [
			"Do not render >10000 nodes without LOD",
			"Do not use physics for static layouts",
			"Do not nest graph components"
		],
		related: [
			"chart",
			"tree",
			"canvas",
			"canvas3d"
		],
		complexity: "complex",
		performance: {
			memoize: true,
			virtualize: true,
			lazyLoad: true,
			bundleSize: "large"
		},
		accessibility: {
			roles: ["graphics-document", "graphics-symbol"],
			ariaAttributes: [
				"label",
				"describedby",
				"roledescription",
				"busy"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const graphProps = props;
		const graphState = state;
		return html`
    <div
      class=${theme.classes({
			variant: "graph",
			projection: graphProps.projection,
			backend: graphProps.backend
		})}
      role="graphics-document"
      aria-label=${graphProps.ariaLabel ?? t("graph.network")}
      aria-describedby=${graphProps.ariaDescribedBy ?? ""}
      aria-roledescription="interactive graph"
      aria-busy=${graphState.layoutRunning}
      @focus=${() => emit("focus", true)}
      @blur=${() => emit("focus", false)}
      @keydown=${(e) => emit("keyDown", e)}
    >
      <div class=${theme.classes({ variant: "graph-toolbar" })}>
        <div class=${theme.classes({ variant: "graph-controls" })}>
          <sg-action
            variant="ghost"
            size="sm"
            icon="zoom-in"
            @click=${() => emit("viewportChange", {
			...graphState.viewport,
			scale: graphState.viewport.scale * 1.2
		})}
            aria-label=${t("graph.zoomIn")}
          ></sg-action>
          <sg-action
            variant="ghost"
            size="sm"
            icon="zoom-out"
            @click=${() => emit("viewportChange", {
			...graphState.viewport,
			scale: graphState.viewport.scale / 1.2
		})}
            aria-label=${t("graph.zoomOut")}
          ></sg-action>
          <sg-action
            variant="ghost"
            size="sm"
            icon="rotate-cw"
            @click=${() => emit("layoutChange", { layout: "force" })}
            aria-label=${t("graph.relayout")}
          ></sg-action>
        </div>
        <div class=${theme.classes({ variant: "graph-info" })}>
          <span>${graphProps.nodes.length} nodes, ${graphProps.edges.length} edges</span>
        </div>
      </div>
      <div
        class=${theme.classes({ variant: "graph-canvas" })}
        ref=${(el) => {
			if (el) emit("canvasReady", el);
		}}
      ></div>
      ${graphState.hoveredNode ? html`
        <div class=${theme.classes({
			variant: "graph-tooltip",
			target: "node"
		})}>
          <sg-glyph name="circle" size="sm"></sg-glyph>
          <span>${graphState.hoveredNode}</span>
        </div>
      ` : nothing}
      ${graphState.hoveredEdge ? html`
        <div class=${theme.classes({
			variant: "graph-tooltip",
			target: "edge"
		})}>
          <sg-glyph name="arrow-right" size="sm"></sg-glyph>
          <span>${graphState.hoveredEdge}</span>
        </div>
      ` : nothing}
    </div>
  `;
	}
});
// src/components/hud.ts
const hudMetricSchema = z$1.object({
	key: z$1.string(),
	label: z$1.string(),
	value: z$1.number().default(0),
	unit: z$1.string().default(""),
	max: z$1.number().optional(),
	status: z$1.enum([
		"ok",
		"warn",
		"critical"
	]).default("ok")
});
const hudPropsSchema = z$1.object({
	metrics: z$1.array(hudMetricSchema).default([]),
	position: z$1.enum([
		"top-left",
		"top-right",
		"bottom-left",
		"bottom-right"
	]).default("top-right"),
	refreshInterval: z$1.number().int().min(0).default(1e3),
	visible: z$1.boolean().default(true),
	compact: z$1.boolean().default(false),
	opacity: z$1.number().min(0).max(1).default(.9),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const hudStateSchema = z$1.object({
	updatedAt: z$1.number().default(0),
	sampled: z$1.number().int().default(0),
	visible: z$1.boolean().default(true),
	status: z$1.enum([
		"ok",
		"warn",
		"critical"
	]).default("ok"),
	dropped: z$1.number().int().default(0)
});
const hudEventsSchema = z$1.object({
	sample: z$1.object({
		metrics: z$1.array(hudMetricSchema),
		at: z$1.number()
	}),
	refresh: z$1.boolean(),
	visibilityChange: z$1.boolean(),
	threshold: z$1.object({
		key: z$1.string(),
		status: z$1.enum([
			"ok",
			"warn",
			"critical"
		])
	})
});
const worstMetricStatus = (props) => {
	const order = [
		"ok",
		"warn",
		"critical"
	];
	return props.metrics.reduce((worst, metric) => order.indexOf(metric.status) > order.indexOf(worst) ? metric.status : worst, "ok");
};
const isStaleSample = (props, state) => props.refreshInterval > 0 && state.updatedAt > 0 && Date.now() - state.updatedAt > props.refreshInterval * 3;
const hudSpec = defineSpec({
	props: hudPropsSchema,
	state: hudStateSchema,
	events: hudEventsSchema,
	derived: {
		isCompact: (props) => !!props.compact,
		isVisible: (props, state) => !!props.visible && !!state.visible,
		hasMetrics: (props) => props.metrics.length > 0,
		metricCount: (props) => props.metrics.length,
		worstStatus: (props) => worstMetricStatus(props),
		isStale: (props, state) => isStaleSample(props, state)
	}
});
const HudComponent = composeComponent({
	name: "hud",
	version: "1.0.0",
	spec: hudSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		analyzing: AnalyzingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "hud" },
		layouting: { inline: true },
		interactive: { hover: true },
		analyzing: {
			events: [],
			consent: false,
			sampling: .1
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Display a live heads-up overlay of sampled performance and resource metrics",
		variants: [
			"top-left",
			"top-right",
			"bottom-left",
			"bottom-right",
			"compact"
		],
		patterns: [
			"Sample metrics off the animation frame",
			"Mark stale values when the refresh interval overruns",
			"Escalate the HUD status to the worst metric status"
		],
		antiPatterns: [
			"Do not sample faster than the refresh interval",
			"Do not block rendering for metric collection",
			"Do not show the HUD over a modal overlay"
		],
		related: [
			"aspects",
			"canvas3d",
			"fractal-workspace",
			"analyzing"
		],
		complexity: "medium",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: true,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["status", "list"],
			ariaAttributes: [
				"label",
				"describedby",
				"live"
			],
			keyboardSupport: false,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t }) => {
		const p = props;
		const s = state;
		const worst = worstMetricStatus(p);
		return html`
      <aside
        class=${theme.classes({
			variant: "hud",
			position: p.position,
			compact: p.compact,
			status: worst
		})}
        style=${`opacity: ${p.opacity};`}
        role="status"
        aria-live="polite"
        aria-label=${p.ariaLabel ?? t("hud.label")}
        aria-describedby=${p.ariaDescribedBy ?? ""}
        data-visible=${p.visible && s.visible ? "true" : "false"}
        data-stale=${isStaleSample(p, s) || void 0}
      >
        <header class=${theme.classes({ variant: "hud-header" })}>
          <span>${t("hud.title")}</span>
          <sg-action variant="ghost" size="sm" icon=${s.visible ? "eye-off" : "eye"}
            @click=${() => emit("visibilityChange", !s.visible)}
            aria-label=${t("hud.toggle")}></sg-action>
        </header>
        <ul class=${theme.classes({ variant: "hud-metrics" })} role="list">
          ${p.metrics.map((metric) => html`
            <li class=${theme.classes({
			variant: "hud-metric",
			status: metric.status
		})} role="listitem">
              <span class=${theme.classes({ variant: "hud-metric-label" })}>${metric.label}</span>
              <span class=${theme.classes({ variant: "hud-metric-value" })}>
                ${metric.value}${metric.unit}
              </span>
              ${typeof metric.max === "number" && metric.max > 0 ? html`<meter
                    class=${theme.classes({ variant: "hud-meter" })}
                    min="0" max=${metric.max} value=${Math.min(metric.value, metric.max)}
                    aria-label=${metric.label}></meter>` : nothing}
            </li>
          `)}
        </ul>
        ${p.metrics.length === 0 ? html`<div class=${theme.classes({ variant: "hud-empty" })}>${t("hud.empty")}</div>` : nothing}
        <footer class=${theme.classes({ variant: "hud-footer" })}>
          ${s.dropped > 0 ? html`<span>${s.dropped} ${t("hud.dropped")}</span>` : nothing}
          <span>${s.updatedAt > 0 ? new Date(s.updatedAt).toLocaleTimeString() : t("hud.never")}</span>
        </footer>
      </aside>
    `;
	}
});
// src/components/lens.ts
const lensPropsSchema = z$1.object({
	data: z$1.unknown().default([]),
	schema: z$1.any().optional(),
	view: z$1.enum([
		"grid",
		"list",
		"table",
		"cards",
		"masonry"
	]).default("grid"),
	paginated: z$1.boolean().default(false),
	pageSize: z$1.number().int().positive().default(20),
	sortable: z$1.boolean().default(true),
	filterable: z$1.boolean().default(true),
	selectable: z$1.boolean().default(false),
	multiSelect: z$1.boolean().default(false),
	groupBy: z$1.string().optional(),
	layout: z$1.object({
		columns: z$1.number().int().positive().default(4),
		gap: z$1.string().default("md"),
		responsive: z$1.boolean().default(true)
	}).optional(),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const lensStateSchema = z$1.object({
	filteredData: z$1.unknown().default([]),
	sortedData: z$1.unknown().default([]),
	paginatedData: z$1.unknown().default([]),
	currentPage: z$1.number().int().positive().default(1),
	sortKey: z$1.string().optional(),
	sortDirection: z$1.enum(["asc", "desc"]).default("asc"),
	filters: z$1.record(z$1.unknown()).default({}),
	selectedItems: z$1.array(z$1.unknown()).default([]),
	focusedIndex: z$1.number().int().default(-1)
});
const lensEventsSchema = z$1.object({
	dataChange: z$1.unknown(),
	pageChange: z$1.number(),
	sortChange: z$1.object({
		key: z$1.string(),
		direction: z$1.enum(["asc", "desc"])
	}),
	filterChange: z$1.record(z$1.unknown()),
	selectionChange: z$1.array(z$1.unknown()),
	itemClick: z$1.unknown(),
	focus: z$1.boolean(),
	keyDown: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent)
});
const lensSpec = defineSpec({
	props: lensPropsSchema,
	state: lensStateSchema,
	events: lensEventsSchema,
	derived: {
		totalPages: (state, props) => Math.ceil(state.filteredData.length / props.pageSize),
		hasNextPage: (state, props) => state.currentPage < Math.ceil(state.filteredData.length / props.pageSize),
		hasPrevPage: (state) => state.currentPage > 1,
		isEmpty: (state) => state.filteredData.length === 0,
		showPagination: (state, props) => props.paginated && Math.ceil(state.filteredData.length / props.pageSize) > 1
	}
});
const LensComponent = composeComponent({
	name: "lens",
	version: "1.0.0",
	spec: lensSpec,
	capabilities: {
		"data-driven": DataDrivenCapability,
		rendering: RenderingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		theming: ThemingCapability,
		accessibilizing: AccessibilizingCapability,
		animating: AnimatingCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		"data-driven": { validateOnChange: true },
		rendering: {
			backend: "list",
			projection: "2d"
		},
		layouting: { grid: {
			columns: 4,
			gap: "md"
		} },
		interactive: { keyboard: true },
		theming: { variant: "lens" },
		animating: { transition: "fade" },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Data exploration and visualization with filtering, sorting, and pagination",
		variants: [
			"grid",
			"list",
			"table",
			"cards",
			"masonry"
		],
		patterns: [
			"Use grid for visual content",
			"Use table for dense data",
			"Enable server-side pagination for large datasets",
			"Provide keyboard navigation for accessibility"
		],
		antiPatterns: [
			"Do not render thousands of items without virtualization",
			"Do not use client-side filtering for large datasets",
			"Do not nest lenses"
		],
		related: [
			"table",
			"grid",
			"list",
			"tree",
			"chart"
		],
		complexity: "complex",
		performance: {
			memoize: true,
			virtualize: true,
			lazyLoad: true,
			bundleSize: "large"
		},
		accessibility: {
			roles: [
				"grid",
				"listbox",
				"table"
			],
			ariaAttributes: [
				"label",
				"describedby",
				"selected",
				"multiselectable",
				"sort",
				"busy"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const lensProps = props;
		const lensState = state;
		return html`
    <div
      class=${theme.classes({
			variant: "lens",
			view: lensProps.view
		})}
      role=${lensProps.view === "table" ? "grid" : "list"}
      aria-label=${lensProps.ariaLabel ?? t("lens.dataView")}
      aria-describedby=${lensProps.ariaDescribedBy ?? ""}
      @focus=${() => emit("focus", true)}
      @blur=${() => emit("focus", false)}
      @keydown=${(e) => emit("keyDown", e)}
    >
      ${lensProps.filterable ? html`
        <div class=${theme.classes({ variant: "lens-toolbar" })}>
          <slot name="filters"></slot>
          <sg-field
            placeholder=${t("lens.searchPlaceholder")}
            icon="search"
            @input=${(e) => emit("filterChange", { search: e.target.value })}
          ></sg-field>
        </div>
      ` : nothing}

      <div class=${theme.classes({
			variant: "lens-content",
			view: lensProps.view
		})}>
        ${lensState.isEmpty ? html`
          <sg-placeholder
            variant=${lensProps.view === "table" ? "table" : lensProps.view === "grid" ? "cards" : "list"}
            title=${t("lens.noDataTitle")}
            description=${t("lens.noDataDescription")}
          ></sg-placeholder>
        ` : html`
          ${lensProps.view === "table" ? html`
            <table class=${theme.classes({ variant: "lens-table" })} role="grid">
              <thead>
                <tr>
                  <slot name="columns"></slot>
                </tr>
              </thead>
              <tbody>
                ${lensState.paginatedData.map((item, index) => html`
                  <tr
                    class=${theme.classes({
			variant: "lens-row",
			selected: lensState.selectedItems.includes(item)
		})}
                    @click=${() => emit("itemClick", item)}
                  >
                    <slot name="row" data=${JSON.stringify(item)}></slot>
                  </tr>
                `)}
              </tbody>
            </table>
          ` : html`
            <div class=${theme.classes({
			variant: "lens-grid",
			columns: lensProps.layout?.columns ?? 4
		})}>
              ${lensState.paginatedData.map((item) => html`
                <div
                  class=${theme.classes({
			variant: "lens-card",
			selected: lensState.selectedItems.includes(item)
		})}
                  @click=${() => emit("itemClick", item)}
                >
                  <slot name="card" data=${JSON.stringify(item)}></slot>
                </div>
              `)}
            </div>
          `}
        `}
      </div>

      ${lensState.showPagination ? html`
        <div class=${theme.classes({ variant: "lens-pagination" })}>
          <sg-action
            variant="ghost"
            size="sm"
            icon="chevron-left"
            ?disabled=${!lensState.hasPrevPage}
            @click=${() => emit("pageChange", lensState.currentPage - 1)}
          ></sg-action>
          <span class=${theme.classes({ variant: "lens-page-info" })}>
            ${t("lens.page", {
			current: lensState.currentPage,
			total: lensState.totalPages
		})}
          </span>
          <sg-action
            variant="ghost"
            size="sm"
            icon="chevron-right"
            ?disabled=${!lensState.hasNextPage}
            @click=${() => emit("pageChange", lensState.currentPage + 1)}
          ></sg-action>
        </div>
      ` : nothing}
    </div>
  `;
	}
});
// src/components/loader.ts
const loaderPropsSchema = z$1.object({
	variant: z$1.enum([
		"spinner",
		"dots",
		"pulse",
		"bar",
		"skeleton"
	]).default("spinner"),
	size: z$1.enum([
		"xs",
		"sm",
		"md",
		"lg",
		"xl"
	]).default("md"),
	color: z$1.enum([
		"primary",
		"secondary",
		"neutral",
		"inherit"
	]).default("primary"),
	label: z$1.string().optional(),
	inline: z$1.boolean().default(false),
	overlay: z$1.boolean().default(false),
	progress: z$1.number().min(0).max(100).optional(),
	indeterminate: z$1.boolean().default(true),
	speed: z$1.number().positive().default(1),
	ariaLabel: z$1.string().optional(),
	ariaLive: z$1.enum([
		"polite",
		"assertive",
		"off"
	]).default("polite")
});
const loaderStateSchema = z$1.object({
	visible: z$1.boolean().default(true),
	progress: z$1.number().min(0).max(100).optional()
});
const loaderEventsSchema = z$1.object({
	complete: z$1.void(),
	cancel: z$1.void()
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
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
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
		const loaderProps = props;
		const loaderState = state;
		const size = sizeMap[loaderProps.size];
		const colorClass = theme.classes({
			variant: "loader",
			color: loaderProps.color
		});
		const wrapperClass = theme.classes({
			variant: "loader-wrapper",
			inline: loaderProps.inline,
			overlay: loaderProps.overlay,
			loaderVariant: loaderProps.variant
		});
		const renderLoader = () => {
			switch (loaderProps.variant) {
				case "spinner": return spinnerSvg(size, colorClass);
				case "dots": return dotsSvg(size);
				case "pulse": return pulseSvg(size);
				case "bar": return barSvg(size, loaderState.progress ?? loaderProps.progress);
				case "skeleton": return skeletonSvg(loaderProps.inline ? "auto" : "100%", size);
				default: return spinnerSvg(size, colorClass);
			}
		};
		return html`
      <div
        class=${wrapperClass}
        role=${loaderProps.progress !== void 0 || !loaderProps.indeterminate ? "progressbar" : "status"}
        aria-label=${loaderProps.ariaLabel ?? t("loader.loading")}
        aria-live=${loaderProps.ariaLive}
        aria-busy=${loaderProps.indeterminate ? "true" : "false"}
        aria-valuenow=${loaderState.progress ?? loaderProps.progress ?? 0}
        aria-valuemin="0"
        aria-valuemax="100"
        style=${loaderProps.overlay ? "position: fixed; inset: 0; z-index: var(--z-modal);" : ""}
      >
        <div class=${theme.classes({
			variant: "loader-content",
			color: loaderProps.color
		})} style="font-size: ${size};">
          ${renderLoader()}
        </div>
        ${loaderProps.label ? html`<span class=${theme.classes({ variant: "loader-label" })}>${loaderProps.label}</span>` : nothing}
        ${loaderProps.overlay && !loaderProps.inline ? html`
          <div class=${theme.classes({ variant: "loader-overlay" })} @click=${() => emit("cancel")}></div>
        ` : nothing}
      </div>
    `;
	}
});
// src/components/micro-chart.ts
const microChartPropsSchema = z$1.object({
	data: z$1.array(z$1.number()).default([]),
	type: z$1.enum([
		"line",
		"area",
		"bar"
	]).default("line"),
	width: z$1.number().int().positive().default(80),
	height: z$1.number().int().positive().default(24),
	min: z$1.number().optional(),
	max: z$1.number().optional(),
	variant: z$1.enum([
		"positive",
		"negative",
		"neutral",
		"auto"
	]).default("auto"),
	showTrend: z$1.boolean().default(true),
	showLast: z$1.boolean().default(false),
	ariaLabel: z$1.string().optional()
});
const microChartStateSchema = z$1.object({ hoveredIndex: z$1.number().int().default(-1) });
const microChartEventsSchema = z$1.object({
	pointHover: z$1.number().int().nullable(),
	click: z$1.custom((value) => typeof MouseEvent !== "undefined" && value instanceof MouseEvent)
});
const microChartSpec = defineSpec({
	props: microChartPropsSchema,
	state: microChartStateSchema,
	events: microChartEventsSchema,
	derived: {
		isEmpty: (props) => !Array.isArray(props.data) || props.data.length < 2,
		values: (props) => Array.isArray(props.data) ? props.data.map((v) => Number(v) || 0) : [],
		minValue: (props) => {
			const values = Array.isArray(props.data) ? props.data.map((v) => Number(v) || 0) : [];
			if (values.length === 0) return 0;
			return values.reduce((m, v) => Math.min(m, v), values[0]);
		},
		maxValue: (props) => {
			const values = Array.isArray(props.data) ? props.data.map((v) => Number(v) || 0) : [];
			if (values.length === 0) return 0;
			return values.reduce((m, v) => Math.max(m, v), values[0]);
		},
		trend: (props) => {
			const values = Array.isArray(props.data) ? props.data.map((v) => Number(v) || 0) : [];
			if (values.length < 2) return 0;
			return values[values.length - 1] - values[0];
		},
		last: (props) => {
			const values = Array.isArray(props.data) ? props.data.map((v) => Number(v) || 0) : [];
			return values.length > 0 ? values[values.length - 1] : 0;
		}
	}
});
const MicroChartComponent = composeComponent({
	name: "micro-chart",
	version: "1.0.0",
	spec: microChartSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "micro-chart" },
		layouting: { inline: true },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Show a compact sparkline trend inline with metrics or tables",
		variants: [
			"line",
			"area",
			"bar"
		],
		patterns: [
			"Pair with numeric value and delta for KPIs",
			"Use area for cumulative metrics",
			"Use auto variant to color by trend direction",
			"Keep within 24-48px height for inline placement"
		],
		antiPatterns: ["Do not use sparklines for precise readings", "Do not omit context (units, period) for dashboards"],
		related: [
			"chart",
			"stat",
			"metric",
			"table"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["img"],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: false,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const microProps = props;
		const values = microProps.data.map((v) => Number(v) || 0);
		const firstValue = values[0] ?? 0;
		const lastValue = values[values.length - 1] ?? 0;
		const min = microProps.min ?? (values.length > 0 ? values.reduce((m, v) => Math.min(m, v), firstValue) : 0);
		const span = (microProps.max ?? (values.length > 0 ? values.reduce((m, v) => Math.max(m, v), firstValue) : 0)) - min || 1;
		const trend = values.length >= 2 ? lastValue - firstValue : 0;
		const trendClass = microProps.variant === "auto" ? trend >= 0 ? "positive" : "negative" : microProps.variant;
		const toY = (value) => microProps.height - (value - min) / span * microProps.height;
		const stepX = microProps.width / Math.max(1, values.length - 1 || 1);
		const points = values.map((value, index) => `${(index * stepX).toFixed(2)},${toY(value).toFixed(2)}`).join(" ");
		const areaPoints = `0,${microProps.height} ${points} ${microProps.width.toFixed(2)},${microProps.height}`;
		return html`
      <figure
        class=${theme.classes({
			variant: "micro-chart",
			type: microProps.type,
			trend: trendClass
		})}
        role="img"
        aria-label=${microProps.ariaLabel ?? t("microChart.label", { trend })}
        @click=${(e) => emit("click", e)}
      >
        <svg
          class=${theme.classes({ variant: "micro-chart-svg" })}
          width=${microProps.width}
          height=${microProps.height}
          viewBox=${`0 0 ${microProps.width} ${microProps.height}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          ${microProps.type === "area" ? html`<polygon class=${theme.classes({ variant: "micro-chart-area" })} points=${areaPoints} />` : nothing}
          ${microProps.type === "bar" ? values.map((value, index) => {
			const barWidth = Math.max(1, microProps.width / values.length - 1);
			const y = toY(value);
			return html`<rect class=${theme.classes({ variant: "micro-chart-bar" })} x=${index * (microProps.width / values.length)} y=${y} width=${barWidth} height=${microProps.height - y} />`;
		}) : html`<polyline class=${theme.classes({ variant: "micro-chart-line" })} points=${points} fill="none" />`}
          ${values.length > 0 && microProps.type !== "bar" ? html`<circle class=${theme.classes({ variant: "micro-chart-last" })} cx=${(values.length - 1) * stepX} cy=${toY(lastValue)} r="1.5" />` : nothing}
        </svg>
        ${microProps.showTrend ? html`
          <span class=${theme.classes({
			variant: "micro-chart-trend",
			trend: trendClass
		})} aria-hidden="true">
            ${trend >= 0 ? "▲" : "▼"}
          </span>
        ` : nothing}
        ${microProps.showLast ? html`<span class=${theme.classes({ variant: "micro-chart-last-value" })}>${values[values.length - 1] ?? 0}</span>` : nothing}
      </figure>
    `;
	}
});
// src/components/notebook.ts
const notebookCellSchema = z$1.object({
	id: z$1.string(),
	kind: z$1.enum([
		"code",
		"markdown",
		"output"
	]).default("code"),
	source: z$1.string().default(""),
	output: z$1.string().default(""),
	status: z$1.enum([
		"idle",
		"queued",
		"running",
		"done",
		"error"
	]).default("idle"),
	executionCount: z$1.number().int().optional()
});
const notebookPropsSchema = z$1.object({
	cells: z$1.array(notebookCellSchema).default([]),
	kernel: z$1.enum([
		"javascript",
		"python",
		"typescript",
		"none"
	]).default("javascript"),
	executionMode: z$1.enum([
		"manual",
		"auto",
		"on-save"
	]).default("manual"),
	readOnly: z$1.boolean().default(false),
	collaborative: z$1.boolean().default(false),
	room: z$1.string().default(""),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const notebookStateSchema = z$1.object({
	running: z$1.boolean().default(false),
	activeCell: z$1.string().optional(),
	executionCount: z$1.number().int().default(0),
	collaborators: z$1.number().int().default(0),
	dirty: z$1.boolean().default(false),
	error: z$1.string().default("")
});
const notebookEventsSchema = z$1.object({
	execute: z$1.object({
		id: z$1.string(),
		source: z$1.string()
	}),
	change: z$1.object({
		id: z$1.string(),
		source: z$1.string()
	}),
	add: z$1.object({
		kind: z$1.enum([
			"code",
			"markdown",
			"output"
		]),
		after: z$1.string().optional()
	}),
	remove: z$1.string(),
	move: z$1.object({
		id: z$1.string(),
		index: z$1.number().int()
	}),
	focus: z$1.string(),
	runAll: z$1.boolean(),
	interrupt: z$1.boolean(),
	join: z$1.string(),
	leave: z$1.string()
});
const notebookSpec = defineSpec({
	props: notebookPropsSchema,
	state: notebookStateSchema,
	events: notebookEventsSchema,
	derived: {
		cellCount: (props) => props.cells.length,
		codeCells: (props) => props.cells.filter((c) => c.kind === "code").length,
		hasCells: (props) => (props.cells?.length ?? 0) > 0,
		isRunning: (state) => !!state.running,
		isCollaborative: (props) => !!props.collaborative,
		canEdit: (props) => !props.readOnly,
		hasError: (state) => state.error.length > 0
	}
});
const NotebookComponent = composeComponent({
	name: "notebook",
	version: "1.0.0",
	spec: notebookSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		collaborating: CollaboratingCapability,
		persisting: PersistingCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "notebook" },
		layouting: { kind: "list" },
		interactive: {
			keyboard: true,
			hover: true
		},
		collaborating: {
			presence: true,
			cursors: true,
			locks: false,
			crdt: false
		},
		persisting: {
			snapshot: true,
			restore: true,
			sync: true,
			undo: true,
			storage: "memory"
		},
		"ai-enabling": {
			copilot: true,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Edit and execute a reactive notebook of code, markdown, and output cells",
		variants: [
			"javascript",
			"python",
			"typescript",
			"collaborative"
		],
		patterns: [
			"Queue one execution at a time per kernel",
			"Show execution counts on code cells",
			"Sync cell edits through the collaborating capability"
		],
		antiPatterns: [
			"Do not execute a cell while another is running",
			"Do not drop unsaved cell source on remount",
			"Do not render markdown output as raw HTML without sanitizing"
		],
		related: [
			"code",
			"text",
			"canvas",
			"fractal-workspace"
		],
		complexity: "complex",
		performance: {
			memoize: true,
			virtualize: true,
			lazyLoad: true,
			bundleSize: "large"
		},
		accessibility: {
			roles: [
				"document",
				"group",
				"status"
			],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t }) => {
		const p = props;
		const s = state;
		return html`
      <div
        class=${theme.classes({
			variant: "notebook",
			kernel: p.kernel
		})}
        role="document"
        aria-label=${p.ariaLabel ?? t("notebook.label", { kernel: p.kernel })}
        aria-describedby=${p.ariaDescribedBy ?? ""}
        aria-busy=${s.running}
        data-collaborative=${p.collaborative || void 0}
        data-dirty=${s.dirty || void 0}
      >
        <div class=${theme.classes({ variant: "notebook-toolbar" })} role="toolbar">
          <sg-action variant="ghost" size="sm" icon="play" ?disabled=${p.readOnly || s.running}
            @click=${() => emit("runAll", true)} aria-label=${t("notebook.runAll")}></sg-action>
          <sg-action variant="ghost" size="sm" icon="square" ?disabled=${!s.running}
            @click=${() => emit("interrupt", true)} aria-label=${t("notebook.interrupt")}></sg-action>
          <sg-action variant="ghost" size="sm" icon="plus" ?disabled=${p.readOnly}
            @click=${() => emit("add", { kind: "code" })} aria-label=${t("notebook.addCell")}></sg-action>
          <span class=${theme.classes({ variant: "notebook-status" })} role="status">
            ${s.running ? t("notebook.running") : t("notebook.idle")} · ${s.executionCount}
            ${p.collaborative ? ` · ${s.collaborators} ${t("notebook.collaborators")}` : ""}
          </span>
        </div>
        <ol class=${theme.classes({ variant: "notebook-cells" })}>
          ${p.cells.map((cell) => html`
            <li
              class=${theme.classes({
			variant: "notebook-cell",
			kind: cell.kind,
			status: cell.status,
			active: s.activeCell === cell.id
		})}
              data-cell-id=${cell.id}
              aria-current=${s.activeCell === cell.id ? "true" : nothing}
            >
              <span class=${theme.classes({ variant: "notebook-prompt" })} aria-hidden="true">
                ${cell.kind === "code" ? `[${cell.executionCount ?? " "}]:` : "md"}
              </span>
              ${cell.kind === "output" ? html`<pre class=${theme.classes({ variant: "notebook-output" })}>${cell.output || cell.source}</pre>` : html`<textarea
                    class=${theme.classes({ variant: "notebook-source" })}
                    .value=${cell.source}
                    ?readonly=${p.readOnly}
                    rows=${Math.max(1, cell.source.split("\n").length)}
                    aria-label=${t("notebook.cell", { kind: cell.kind })}
                    @focus=${() => emit("focus", cell.id)}
                    @input=${(e) => emit("change", {
			id: cell.id,
			source: e.target.value
		})}
                  ></textarea>`}
              ${cell.status === "error" && cell.output ? html`<pre class=${theme.classes({ variant: "notebook-error" })} role="alert">${cell.output}</pre>` : nothing}
            </li>
          `)}
        </ol>
        ${s.error ? html`<div class=${theme.classes({ variant: "notebook-error" })} role="alert">${s.error}</div>` : nothing}
      </div>
    `;
	}
});
// src/components/placeholder.ts
const placeholderPropsSchema = z$1.object({
	variant: z$1.enum([
		"text",
		"card",
		"table",
		"list",
		"chart",
		"code",
		"image",
		"custom"
	]).default("text"),
	lines: z$1.number().int().positive().default(3),
	lineHeight: z$1.enum([
		"sm",
		"md",
		"lg"
	]).default("md"),
	showAnimation: z$1.boolean().default(true),
	animation: z$1.enum([
		"pulse",
		"wave",
		"shimmer",
		"none"
	]).default("pulse"),
	title: z$1.string().optional(),
	description: z$1.string().optional(),
	action: z$1.object({
		label: z$1.string(),
		variant: z$1.enum([
			"primary",
			"secondary",
			"ghost"
		]).default("primary")
	}).optional(),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const placeholderStateSchema = z$1.object({ animating: z$1.boolean().default(true) });
const placeholderEventsSchema = z$1.object({
	action: z$1.void(),
	focus: z$1.boolean(),
	hover: z$1.boolean()
});
const placeholderSpec = defineSpec({
	props: placeholderPropsSchema,
	state: placeholderStateSchema,
	events: placeholderEventsSchema,
	derived: {
		isAnimating: (state, props) => props.showAnimation && props.animation !== "none",
		hasTitle: (props) => !!props.title,
		hasDescription: (props) => !!props.description,
		hasAction: (props) => !!props.action
	}
});
const PlaceholderComponent = composeComponent({
	name: "placeholder",
	version: "1.0.0",
	spec: placeholderSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		internationalizing: InternationalizingCapability,
		animating: AnimatingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "text" },
		layouting: { gap: "md" },
		animating: { animation: "pulse" },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Display loading placeholders for content that is not yet available",
		variants: [
			"text",
			"card",
			"table",
			"list",
			"chart",
			"code",
			"image",
			"custom"
		],
		patterns: [
			"Match placeholder structure to actual content",
			"Use appropriate variant for content type",
			"Animate to indicate loading state",
			"Provide accessible label for screen readers"
		],
		antiPatterns: [
			"Do not use for error states",
			"Do not show for content that loads instantly",
			"Do not use overly complex placeholders"
		],
		related: [
			"skeleton",
			"loader",
			"empty-state"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: true,
			bundleSize: "small"
		},
		accessibility: {
			roles: [
				"status",
				"img",
				"text"
			],
			ariaAttributes: [
				"label",
				"describedby",
				"live",
				"busy"
			],
			keyboardSupport: false,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const placeholderProps = props;
		const placeholderState = state;
		theme.classes({
			variant: "placeholder",
			subVariant: placeholderProps.variant
		});
		const animationClass = placeholderState.isAnimating ? theme.classes({
			variant: "placeholder-animation",
			animation: placeholderProps.animation
		}) : "";
		const renderLines = () => {
			const lines = [];
			for (let i = 0; i < placeholderProps.lines; i++) {
				const width = i === placeholderProps.lines - 1 ? "60%" : "100%";
				lines.push(html`
          <div
            class=${theme.classes({
					variant: "placeholder-line",
					lineHeight: placeholderProps.lineHeight,
					animation: animationClass
				})}
            style="width: ${width};"
          ></div>
        `);
			}
			return lines;
		};
		const renderVariant = () => {
			switch (placeholderProps.variant) {
				case "card": return html`
            <div class=${theme.classes({ variant: "placeholder-card" })}>
              <div class=${theme.classes({
					variant: "placeholder-image",
					animation: animationClass
				})}></div>
              <div class=${theme.classes({ variant: "placeholder-body" })}>
                ${placeholderProps.title ? html`<div class=${theme.classes({
					variant: "placeholder-title",
					animation: animationClass
				})}></div>` : nothing}
                ${renderLines()}
              </div>
            </div>
          `;
				case "table": return html`
            <div class=${theme.classes({ variant: "placeholder-table" })}>
              <div class=${theme.classes({
					variant: "placeholder-header",
					animation: animationClass
				})}>
                ${Array.from({ length: 4 }, (_, i) => html`<div class=${theme.classes({
					variant: "placeholder-cell",
					animation: animationClass
				})}></div>`)}
              </div>
              ${Array.from({ length: 5 }, () => html`
                <div class=${theme.classes({
					variant: "placeholder-row",
					animation: animationClass
				})}>
                  ${Array.from({ length: 4 }, () => html`<div class=${theme.classes({
					variant: "placeholder-cell",
					animation: animationClass
				})}></div>`)}
                </div>
              `)}
            </div>
          `;
				case "list": return html`
            <div class=${theme.classes({ variant: "placeholder-list" })}>
              ${Array.from({ length: placeholderProps.lines }, () => html`
                <div class=${theme.classes({
					variant: "placeholder-item",
					animation: animationClass
				})}>
                  <div class=${theme.classes({
					variant: "placeholder-avatar",
					animation: animationClass
				})}></div>
                  <div class=${theme.classes({
					variant: "placeholder-text",
					animation: animationClass
				})}></div>
                </div>
              `)}
            </div>
          `;
				case "chart": return html`
            <div class=${theme.classes({
					variant: "placeholder-chart",
					animation: animationClass
				})}></div>
          `;
				case "code": return html`
            <div class=${theme.classes({ variant: "placeholder-code" })}>
              ${renderLines()}
            </div>
          `;
				case "image": return html`
            <div class=${theme.classes({
					variant: "placeholder-image",
					animation: animationClass
				})}></div>
          `;
				default: return html`
            <div class=${theme.classes({ variant: "placeholder-text" })}>
              ${renderLines()}
            </div>
          `;
			}
		};
		return html`
      <div
        class=${theme.classes({
			variant: "placeholder-wrapper",
			subVariant: placeholderProps.variant
		})}
        role="status"
        aria-label=${placeholderProps.ariaLabel ?? t("placeholder.loading")}
        aria-describedby=${placeholderProps.ariaDescribedBy ?? ""}
        aria-busy="true"
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
      >
        ${placeholderProps.title ? html`<div class=${theme.classes({
			variant: "placeholder-title",
			animation: animationClass
		})}>${placeholderProps.title}</div>` : nothing}
        ${placeholderProps.description ? html`<div class=${theme.classes({ variant: "placeholder-description" })}>${placeholderProps.description}</div>` : nothing}
        ${renderVariant()}
        ${placeholderProps.action ? html`
          <sg-action
            variant=${placeholderProps.action.variant}
            size="sm"
            @click=${() => emit("action")}
          >
            ${placeholderProps.action.label}
          </sg-action>
        ` : nothing}
      </div>
    `;
	}
});
// src/components/popover.ts
const popoverPropsSchema = z$1.object({
	open: z$1.boolean().default(false),
	trigger: z$1.enum([
		"click",
		"hover",
		"focus",
		"manual"
	]).default("click"),
	placement: z$1.enum([
		"top",
		"bottom",
		"left",
		"right",
		"top-start",
		"top-end",
		"bottom-start",
		"bottom-end",
		"left-start",
		"left-end",
		"right-start",
		"right-end"
	]).default("bottom"),
	offset: z$1.number().default(8),
	flip: z$1.boolean().default(true),
	shift: z$1.boolean().default(true),
	arrow: z$1.boolean().default(true),
	arrowSize: z$1.number().default(6),
	closeOnClickOutside: z$1.boolean().default(true),
	closeOnEscape: z$1.boolean().default(true),
	modal: z$1.boolean().default(false),
	disabled: z$1.boolean().default(false),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const popoverStateSchema = z$1.object({
	open: z$1.boolean().default(false),
	focused: z$1.boolean().default(false),
	hovered: z$1.boolean().default(false)
});
const popoverEventsSchema = z$1.object({
	openChange: z$1.boolean(),
	close: z$1.void(),
	focus: z$1.boolean(),
	hover: z$1.boolean(),
	keyDown: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent)
});
const popoverSpec = defineSpec({
	props: popoverPropsSchema,
	state: popoverStateSchema,
	events: popoverEventsSchema,
	derived: {
		isOpen: (state) => state.open,
		isClosed: (state) => !state.open,
		isFocused: (state) => state.focused,
		isHovered: (state) => state.hovered
	}
});
const PopoverComponent = composeComponent({
	name: "popover",
	version: "1.0.0",
	spec: popoverSpec,
	capabilities: {
		interactive: InteractiveCapability,
		theming: ThemingCapability,
		animating: AnimatingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		interactive: {
			keyboard: true,
			drag: false
		},
		theming: { variant: "popover" },
		animating: {
			enter: "fadeIn",
			exit: "fadeOut"
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Display floating content anchored to a trigger element",
		variants: [
			"tooltip",
			"menu",
			"dialog",
			"dropdown"
		],
		patterns: [
			"Use click trigger for menus and dropdowns",
			"Use hover trigger for tooltips",
			"Provide arrow for visual anchoring",
			"Close on escape key and click outside"
		],
		antiPatterns: [
			"Do not nest popovers",
			"Do not use for critical information (use dialog)",
			"Do not trigger on hover for mobile"
		],
		related: [
			"tooltip",
			"menu",
			"dialog",
			"dropdown"
		],
		complexity: "medium",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: true,
			bundleSize: "small"
		},
		accessibility: {
			roles: [
				"dialog",
				"tooltip",
				"menu"
			],
			ariaAttributes: [
				"label",
				"describedby",
				"expanded",
				"controls"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const popoverProps = props;
		const popoverState = state;
		return html`
    <div
      class=${theme.classes({
			variant: "popover-wrapper",
			open: popoverState.open
		})}
      @click=${(e) => {
			if (popoverProps.trigger === "click") emit("openChange", !popoverState.open);
		}}
      @mouseenter=${() => {
			if (popoverProps.trigger === "hover") emit("openChange", true);
		}}
      @mouseleave=${() => {
			if (popoverProps.trigger === "hover") emit("openChange", false);
		}}
      @focusin=${() => {
			if (popoverProps.trigger === "focus") emit("openChange", true);
		}}
      @focusout=${() => {
			if (popoverProps.trigger === "focus") emit("openChange", false);
		}}
      @keydown=${(e) => emit("keyDown", e)}
    >
      <slot name="trigger"></slot>
      ${popoverState.open ? html`
        <div
          class=${theme.classes({
			variant: "popover-content",
			placement: popoverProps.placement
		})}
          role=${popoverProps.modal ? "dialog" : "tooltip"}
          aria-label=${popoverProps.ariaLabel ?? ""}
          aria-describedby=${popoverProps.ariaDescribedBy ?? ""}
          @focus=${() => emit("focus", true)}
          @blur=${() => emit("focus", false)}
          @mouseenter=${() => emit("hover", true)}
          @mouseleave=${() => emit("hover", false)}
        >
          ${popoverProps.arrow ? html`<div class=${theme.classes({ variant: "popover-arrow" })}></div>` : nothing}
          <div class=${theme.classes({ variant: "popover-body" })}><slot></slot></div>
        </div>
      ` : nothing}
    </div>
  `;
	}
});
// src/components/separator.ts
const separatorPropsSchema = z$1.object({
	orientation: z$1.enum(["horizontal", "vertical"]).default("horizontal"),
	variant: z$1.enum([
		"solid",
		"dashed",
		"dotted",
		"gradient",
		"spaced"
	]).default("solid"),
	thickness: z$1.enum([
		"hairline",
		"thin",
		"medium",
		"thick"
	]).default("thin"),
	length: z$1.enum([
		"full",
		"content",
		"half",
		"quarter"
	]).default("full"),
	decorative: z$1.boolean().default(true),
	ariaLabel: z$1.string().optional(),
	ariaOrientation: z$1.enum(["horizontal", "vertical"]).optional()
});
const separatorStateSchema = z$1.object({ focused: z$1.boolean().default(false) });
const separatorEventsSchema = z$1.object({
	focus: z$1.boolean(),
	keyDown: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent)
});
const separatorSpec = defineSpec({
	props: separatorPropsSchema,
	state: separatorStateSchema,
	events: separatorEventsSchema,
	derived: {
		isHorizontal: (props) => props.orientation === "horizontal",
		isDecorative: (props) => props.decorative
	}
});
const SeparatorComponent = composeComponent({
	name: "separator",
	version: "1.0.0",
	spec: separatorSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: {
			variant: "solid",
			thickness: "thin"
		},
		layouting: { orientation: "horizontal" },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Visual or semantic divider between content sections",
		variants: [
			"solid",
			"dashed",
			"dotted",
			"gradient",
			"spaced"
		],
		patterns: [
			"Use horizontal for section breaks",
			"Use vertical for inline separation",
			"Use spaced variant with label for major sections",
			"Mark as decorative when purely visual"
		],
		antiPatterns: [
			"Do not use as layout grid lines",
			"Do not use for interactive elements",
			"Do not nest separators"
		],
		related: [
			"divider",
			"hr",
			"spacer"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["separator"],
			ariaAttributes: [
				"label",
				"orientation",
				"valuenow",
				"valuemin",
				"valuemax"
			],
			keyboardSupport: false,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const separatorProps = props;
		return html`
    <hr
      class=${theme.classes({
			variant: "separator",
			orientation: separatorProps.orientation,
			subVariant: separatorProps.variant,
			thickness: separatorProps.thickness,
			length: separatorProps.length
		})}
      role=${separatorProps.decorative ? "none" : "separator"}
      aria-label=${separatorProps.decorative ? void 0 : separatorProps.ariaLabel ?? t("separator.divider")}
      aria-orientation=${separatorProps.decorative ? void 0 : separatorProps.ariaOrientation ?? separatorProps.orientation}
      aria-valuenow=${separatorProps.decorative ? void 0 : 0}
      aria-valuemin=${separatorProps.decorative ? void 0 : 0}
      aria-valuemax=${separatorProps.decorative ? void 0 : 100}
      @focus=${() => emit("focus", true)}
      @blur=${() => emit("focus", false)}
      @keydown=${(e) => emit("keyDown", e)}
    />
  `;
	}
});
// src/components/surface.ts
const surfacePropsSchema = z$1.object({
	kind: z$1.enum([
		"panel",
		"card",
		"drawer",
		"header",
		"footer",
		"sidebar",
		"overlay",
		"modal"
	]).default("panel"),
	variant: z$1.enum([
		"default",
		"elevated",
		"outlined",
		"filled",
		"ghost"
	]).default("default"),
	padding: z$1.enum([
		"none",
		"xs",
		"sm",
		"md",
		"lg",
		"xl"
	]).default("md"),
	collapsible: z$1.boolean().default(false),
	collapsed: z$1.boolean().default(false),
	docked: z$1.enum([
		"left",
		"right",
		"top",
		"bottom"
	]).optional(),
	resizable: z$1.boolean().default(false),
	scrollable: z$1.boolean().default(true),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional(),
	role: z$1.string().optional()
});
const surfaceStateSchema = z$1.object({
	collapsed: z$1.boolean().default(false),
	focused: z$1.boolean().default(false),
	hovered: z$1.boolean().default(false),
	size: z$1.number().optional()
});
const surfaceEventsSchema = z$1.object({
	collapseChange: z$1.boolean(),
	resize: z$1.number(),
	focus: z$1.boolean(),
	hover: z$1.boolean(),
	keyDown: z$1.custom((value) => typeof KeyboardEvent !== "undefined" && value instanceof KeyboardEvent)
});
const surfaceSpec = defineSpec({
	props: surfacePropsSchema,
	state: surfaceStateSchema,
	events: surfaceEventsSchema,
	derived: {
		isCollapsed: (state, props) => props.collapsible && (state.collapsed ?? props.collapsed),
		isDrawer: (props) => props.kind === "drawer",
		isModal: (props) => props.kind === "modal",
		hasDock: (props) => !!props.docked,
		showResizeHandle: (props) => props.resizable && !props.collapsible
	}
});
const SurfaceComponent = composeComponent({
	name: "surface",
	version: "1.0.0",
	spec: surfaceSpec,
	capabilities: {
		layouting: LayoutingCapability,
		theming: ThemingCapability,
		persisting: PersistingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		layouting: { kind: "panel" },
		theming: {
			variant: "default",
			padding: "md"
		},
		persisting: {
			snapshot: true,
			restore: true,
			undo: false
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Layout container for organizing content with optional persistence",
		variants: [
			"panel",
			"card",
			"drawer",
			"header",
			"footer",
			"sidebar",
			"overlay",
			"modal"
		],
		patterns: [
			"Use drawer for persistent navigation",
			"Use card for grouped content",
			"Use modal for focused tasks",
			"Persist collapse state for user preference"
		],
		antiPatterns: [
			"Do not nest drawers",
			"Do not use modal for non-critical content",
			"Do not persist scroll position without user consent"
		],
		related: [
			"panel",
			"drawer",
			"modal",
			"sidebar"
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
				"region",
				"complementary",
				"dialog",
				"banner",
				"contentinfo"
			],
			ariaAttributes: [
				"label",
				"describedby",
				"expanded",
				"controls"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const surfaceProps = props;
		const isCollapsed = state.isCollapsed;
		const paddingClass = theme.classes({
			variant: "surface-padding",
			size: surfaceProps.padding
		});
		const variantClass = theme.classes({
			variant: "surface",
			subVariant: surfaceProps.variant,
			kind: surfaceProps.kind
		});
		return html`
      <div
        class=${theme.classes({
			variant: "surface-wrapper",
			kind: surfaceProps.kind,
			docked: surfaceProps.docked,
			collapsed: isCollapsed
		})}
        role=${surfaceProps.role ?? (surfaceProps.kind === "drawer" ? "complementary" : surfaceProps.kind === "modal" ? "dialog" : "region")}
        aria-label=${surfaceProps.ariaLabel ?? ""}
        aria-describedby=${surfaceProps.ariaDescribedBy ?? ""}
        aria-expanded=${!isCollapsed}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
        @keydown=${(e) => emit("keyDown", e)}
      >
        ${surfaceProps.collapsible && !isCollapsed ? html`
          <button
            class=${theme.classes({ variant: "surface-collapse-trigger" })}
            @click=${() => emit("collapseChange", !isCollapsed)}
            aria-label=${isCollapsed ? t("surface.expand") : t("surface.collapse")}
            aria-expanded=${!isCollapsed}
          >
            <sg-glyph name=${isCollapsed ? "chevron-right" : "chevron-left"} aria-hidden="true"></sg-glyph>
          </button>
        ` : nothing}
        <div class=${variantClass}>
          <div class=${paddingClass}><slot></slot></div>
        </div>
        ${surfaceProps.resizable && !isCollapsed ? html`
          <div
            class=${theme.classes({
			variant: "surface-resize-handle",
			docked: surfaceProps.docked
		})}
            role="separator"
            aria-orientation=${surfaceProps.docked === "left" || surfaceProps.docked === "right" ? "vertical" : "horizontal"}
          ></div>
        ` : nothing}
      </div>
    `;
	}
});
// src/components/surface-overlay.ts
const surfaceOverlayPropsSchema = z$1.object({
	side: z$1.enum([
		"top",
		"right",
		"bottom",
		"left"
	]).default("right"),
	size: z$1.string().default("320px"),
	offset: z$1.string().default("0"),
	modal: z$1.boolean().default(false),
	dismissible: z$1.boolean().default(true),
	backdrop: z$1.boolean().default(true),
	persistKey: z$1.string().default(""),
	ariaLabel: z$1.string().optional(),
	ariaDescribedBy: z$1.string().optional()
});
const surfaceOverlayStateSchema = z$1.object({
	open: z$1.boolean().default(false),
	restoring: z$1.boolean().default(false),
	width: z$1.number().default(0),
	height: z$1.number().default(0),
	zIndex: z$1.number().int().default(0)
});
const surfaceOverlayEventsSchema = z$1.object({
	open: z$1.boolean(),
	close: z$1.string(),
	backdropClick: z$1.boolean(),
	escape: z$1.boolean(),
	restore: z$1.boolean(),
	resize: z$1.object({
		width: z$1.number(),
		height: z$1.number()
	})
});
const surfaceOverlaySpec = defineSpec({
	props: surfaceOverlayPropsSchema,
	state: surfaceOverlayStateSchema,
	events: surfaceOverlayEventsSchema,
	derived: {
		isOpen: (state) => !!state.open,
		isModal: (props) => !!props.modal,
		isDismissible: (props) => !!props.dismissible,
		hasBackdrop: (props) => !!props.backdrop && !!props.modal,
		isPersistent: (props) => typeof props.persistKey === "string" && props.persistKey.length > 0,
		isVertical: (props) => props.side === "top" || props.side === "bottom",
		transformOrigin: (props) => props.side
	}
});
const SurfaceOverlayComponent = composeComponent({
	name: "surface-overlay",
	version: "1.0.0",
	spec: surfaceOverlaySpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		animating: AnimatingCapability,
		persisting: PersistingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "surface-overlay" },
		layouting: { inline: false },
		interactive: {
			keyboard: true,
			hover: true
		},
		animating: { reducedMotion: false },
		persisting: {
			snapshot: true,
			restore: true,
			sync: false,
			undo: false,
			storage: "localStorage"
		},
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Overlay a sliding surface panel with modal, dismissible, and persisted state",
		variants: [
			"top",
			"right",
			"bottom",
			"left",
			"modal"
		],
		patterns: [
			"Restore open state from the persist key",
			"Trap focus while modal and restore on close",
			"Close on Escape and backdrop click when dismissible"
		],
		antiPatterns: [
			"Do not stack more than one modal overlay",
			"Do not persist transient open state without a key",
			"Do not animate when reduced motion is requested"
		],
		related: [
			"surface",
			"popover",
			"focus",
			"aspects"
		],
		complexity: "medium",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: true,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["dialog", "complementary"],
			ariaAttributes: [
				"label",
				"describedby",
				"modal"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t }) => {
		const p = props;
		const s = state;
		return html`
      <div
        class=${theme.classes({
			variant: "surface-overlay",
			side: p.side,
			modal: p.modal,
			open: s.open
		})}
        style=${`--overlay-size: ${p.size}; --overlay-offset: ${p.offset}; z-index: ${s.zIndex};`}
        role=${p.modal ? "dialog" : "complementary"}
        aria-label=${p.ariaLabel ?? t("surfaceOverlay.label")}
        aria-describedby=${p.ariaDescribedBy ?? ""}
        aria-modal=${p.modal ? "true" : nothing}
        data-open=${s.open || void 0}
        data-restoring=${s.restoring || void 0}
        @keydown=${(e) => {
			if (e.key === "Escape" && p.dismissible) emit("escape", true);
		}}
      >
        ${p.backdrop && p.modal ? html`<div class=${theme.classes({ variant: "surface-overlay-backdrop" })}
              @click=${() => {
			if (p.dismissible) emit("backdropClick", true);
		}}></div>` : nothing}
        <div class=${theme.classes({ variant: "surface-overlay-panel" })}>
          <header class=${theme.classes({ variant: "surface-overlay-header" })}>
            <slot name="header"></slot>
            ${p.dismissible ? html`<sg-action variant="ghost" size="sm" icon="x"
                  @click=${() => emit("close", "button")} aria-label=${t("surfaceOverlay.close")}></sg-action>` : nothing}
          </header>
          <div class=${theme.classes({ variant: "surface-overlay-body" })}><slot></slot></div>
          <footer class=${theme.classes({ variant: "surface-overlay-footer" })}><slot name="footer"></slot></footer>
        </div>
      </div>
    `;
	}
});
// src/components/text.ts
const textPropsSchema = z$1.object({
	as: z$1.enum([
		"p",
		"span",
		"div",
		"h1",
		"h2",
		"h3",
		"h4",
		"h5",
		"h6",
		"label",
		"strong",
		"em",
		"small"
	]).default("p"),
	variant: z$1.enum([
		"body",
		"caption",
		"heading",
		"code",
		"muted",
		"lead"
	]).default("body"),
	size: z$1.enum([
		"xs",
		"sm",
		"md",
		"lg",
		"xl",
		"2xl",
		"3xl",
		"4xl"
	]).default("md"),
	weight: z$1.enum([
		"normal",
		"medium",
		"semibold",
		"bold"
	]).default("normal"),
	align: z$1.enum([
		"start",
		"center",
		"end",
		"justify"
	]).default("start"),
	truncate: z$1.boolean().default(false),
	clamp: z$1.number().int().positive().optional(),
	content: z$1.string().default(""),
	ariaLabel: z$1.string().optional(),
	ariaLive: z$1.enum([
		"polite",
		"assertive",
		"off"
	]).optional(),
	ariaHidden: z$1.boolean().default(false)
});
const textStateSchema = z$1.object({
	focused: z$1.boolean().default(false),
	hovered: z$1.boolean().default(false)
});
const textEventsSchema = z$1.object({
	focus: z$1.boolean(),
	hover: z$1.boolean(),
	click: z$1.custom((value) => typeof MouseEvent !== "undefined" && value instanceof MouseEvent)
});
const textSpec = defineSpec({
	props: textPropsSchema,
	state: textStateSchema,
	events: textEventsSchema,
	derived: {
		isEmpty: (props) => !props.content,
		hasClamp: (props) => typeof props.clamp === "number",
		headingLevel: (props) => /^h[1-6]$/.test(props.as) ? parseInt(props.as.slice(1), 10) : 0
	}
});
const TextComponent = composeComponent({
	name: "text",
	version: "1.0.0",
	spec: textSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: {
			variant: "body",
			size: "md",
			weight: "normal"
		},
		layouting: { align: "start" },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Display static or dynamic textual content with semantic styling",
		variants: [
			"body",
			"caption",
			"heading",
			"code",
			"muted",
			"lead"
		],
		patterns: [
			"Use semantic heading levels for document structure",
			"Use caption for helper text and annotations",
			"Use code variant for inline code",
			"Use clamp to limit visible lines",
			"Prefer semantic elements (p, h1-h6) over generic divs"
		],
		antiPatterns: [
			"Do not use heading levels to control font size alone",
			"Do not use truncated text without accessible label or title",
			"Do not nest multiple heading levels",
			"Do not use text for interactive actions (use action)"
		],
		related: [
			"heading",
			"paragraph",
			"label",
			"code",
			"pre"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: [
				"heading",
				"paragraph",
				"code",
				"text"
			],
			ariaAttributes: [
				"label",
				"hidden",
				"live",
				"level"
			],
			keyboardSupport: false,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const textProps = props;
		const classes = [theme.classes({
			variant: "text",
			subVariant: textProps.variant,
			size: textProps.size,
			weight: textProps.weight,
			align: textProps.align
		}), textProps.truncate ? theme.classes({ variant: "text-truncate" }) : ""].filter(Boolean).join(" ");
		const ariaLabel = textProps.ariaHidden ? void 0 : textProps.ariaLabel ?? void 0;
		const ariaLive = textProps.ariaHidden ? void 0 : textProps.ariaLive;
		const ariaHidden = textProps.ariaHidden || void 0;
		const style = textProps.clamp ? `--text-clamp: ${textProps.clamp}; display: -webkit-box; -webkit-line-clamp: ${textProps.clamp}; -webkit-box-orient: vertical; overflow: hidden;` : void 0;
		switch (textProps.as) {
			case "span": return html`<span class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style} @click=${() => emit("click", void 0)} @mouseenter=${() => emit("hover", true)} @mouseleave=${() => emit("hover", false)}>${textProps.content}</span>`;
			case "div": return html`<div class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style} @click=${() => emit("click", void 0)} @mouseenter=${() => emit("hover", true)} @mouseleave=${() => emit("hover", false)}>${textProps.content}</div>`;
			case "h1": return html`<h1 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h1>`;
			case "h2": return html`<h2 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h2>`;
			case "h3": return html`<h3 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h3>`;
			case "h4": return html`<h4 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h4>`;
			case "h5": return html`<h5 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h5>`;
			case "h6": return html`<h6 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h6>`;
			case "label": return html`<label class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</label>`;
			case "strong": return html`<strong class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</strong>`;
			case "em": return html`<em class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</em>`;
			case "small": return html`<small class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</small>`;
			default: return html`<p class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</p>`;
		}
	}
});
// src/components/token.ts
const tokenPropsSchema = z$1.object({
	category: z$1.enum([
		"color",
		"spacing",
		"typography",
		"radius",
		"shadow",
		"z-index",
		"transition",
		"mixed"
	]).default("color"),
	name: z$1.string().default(""),
	value: z$1.string().default(""),
	prefix: z$1.string().default("--sg"),
	format: z$1.enum([
		"css-var",
		"json",
		"scss",
		"tailwind",
		"raw"
	]).default("css-var"),
	variant: z$1.enum([
		"inline",
		"block",
		"chip",
		"list"
	]).default("inline"),
	copyable: z$1.boolean().default(false),
	showValue: z$1.boolean().default(true),
	ariaLabel: z$1.string().optional()
});
const tokenStateSchema = z$1.object({
	copied: z$1.boolean().default(false),
	focused: z$1.boolean().default(false),
	hovered: z$1.boolean().default(false)
});
const tokenEventsSchema = z$1.object({
	copy: z$1.string(),
	focus: z$1.boolean(),
	hover: z$1.boolean(),
	click: z$1.custom((value) => typeof MouseEvent !== "undefined" && value instanceof MouseEvent)
});
const tokenSpec = defineSpec({
	props: tokenPropsSchema,
	state: tokenStateSchema,
	events: tokenEventsSchema,
	derived: {
		cssName: (props) => `${props.prefix}-${props.name}`.replace(/--+/g, "--"),
		isEmpty: (props) => !props.name && !props.value,
		displayValue: (props) => props.format === "css-var" && props.value ? `var(${`${props.prefix}-${props.name}`.replace(/--+/g, "--")})` : props.value
	}
});
function formatToken(props) {
	const cssName = `${props.prefix}-${props.name}`.replace(/--+/g, "--");
	switch (props.format) {
		case "json": return JSON.stringify({ [cssName]: props.value });
		case "scss": return `$${props.name.replace(/-/g, "_")}: ${props.value};`;
		case "tailwind": return `theme('${props.category}.${props.name}')`;
		case "raw": return props.value;
		default: return props.value ? `var(${cssName})` : cssName;
	}
}
const TokenComponent = composeComponent({
	name: "token",
	version: "1.0.0",
	spec: tokenSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "token" },
		layouting: { inline: true },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Display a design token name and value for documentation and inspection",
		variants: [
			"inline",
			"block",
			"chip",
			"list"
		],
		patterns: [
			"Use css-var format for live design system values",
			"Use json/scss/tailwind formats for copy-paste snippets",
			"Make copyable for developer ergonomics",
			"Group by category for token galleries"
		],
		antiPatterns: [
			"Do not edit tokens inline in production docs",
			"Do not render raw token values without names",
			"Do not use for user-facing content"
		],
		related: [
			"swatch",
			"token-list",
			"theme-inspector",
			"code"
		],
		complexity: "simple",
		performance: {
			memoize: true,
			virtualize: false,
			lazyLoad: false,
			bundleSize: "small"
		},
		accessibility: {
			roles: ["figure", "code"],
			ariaAttributes: ["label", "describedby"],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const tokenProps = props;
		const tokenState = state;
		const formatted = formatToken(tokenProps);
		const copyLabel = tokenState.copied ? t("token.copied") : t("token.copy");
		return html`
      <span
        class=${theme.classes({
			variant: "token",
			subVariant: tokenProps.variant,
			category: tokenProps.category,
			copied: tokenState.copied
		})}
        role="figure"
        aria-label=${tokenProps.ariaLabel ?? t("token.label", { name: tokenProps.name })}
        @focus=${() => emit("focus", true)}
        @blur=${() => emit("focus", false)}
        @mouseenter=${() => emit("hover", true)}
        @mouseleave=${() => emit("hover", false)}
        @click=${() => emit("click", void 0)}
      >
        ${tokenProps.name ? html`<span class=${theme.classes({ variant: "token-name" })}>${tokenProps.name}</span>` : nothing}
        ${tokenProps.showValue && tokenProps.value ? html`<span class=${theme.classes({ variant: "token-value" })}>${tokenProps.value}</span>` : nothing}
        ${tokenProps.copyable ? html`
          <button
            class=${theme.classes({ variant: "token-copy" })}
            type="button"
            aria-label=${copyLabel}
            @click=${() => emit("copy", formatted)}
          >${copyLabel}</button>
        ` : html`<code class=${theme.classes({ variant: "token-code" })}>${formatted}</code>`}
      </span>
    `;
	}
});
// src/components/tree.ts
const treeNodeSchema = z$1.object({
	id: z$1.string(),
	label: z$1.string().default(""),
	icon: z$1.string().optional(),
	children: z$1.array(z$1.lazy(() => treeNodeSchema)).optional(),
	disabled: z$1.boolean().default(false),
	expanded: z$1.boolean().default(false),
	selected: z$1.boolean().default(false),
	data: z$1.record(z$1.string(), z$1.unknown()).optional()
});
const treePropsSchema = z$1.object({
	nodes: z$1.array(treeNodeSchema).default([]),
	selectedIds: z$1.array(z$1.string()).default([]),
	expandedIds: z$1.array(z$1.string()).default([]),
	multiSelect: z$1.boolean().default(false),
	showGuides: z$1.boolean().default(true),
	indentSize: z$1.number().int().positive().default(16),
	ariaLabel: z$1.string().optional()
});
const treeStateSchema = z$1.object({
	focusedId: z$1.string().optional(),
	hoveredId: z$1.string().optional()
});
const treeEventsSchema = z$1.object({
	select: z$1.object({
		id: z$1.string(),
		selected: z$1.boolean()
	}),
	expand: z$1.object({
		id: z$1.string(),
		expanded: z$1.boolean()
	}),
	toggle: z$1.string(),
	focus: z$1.string(),
	hover: z$1.string().nullable()
});
const treeSpec = defineSpec({
	props: treePropsSchema,
	state: treeStateSchema,
	events: treeEventsSchema,
	derived: {
		isEmpty: (props) => Array.isArray(props.nodes) && props.nodes.length === 0,
		isExpanded: (props) => (id) => Array.isArray(props.expandedIds) && props.expandedIds.includes(id),
		isSelected: (props) => (id) => Array.isArray(props.selectedIds) && props.selectedIds.includes(id),
		visibleNodes: (props) => {
			const expanded = Array.isArray(props.expandedIds) ? props.expandedIds : [];
			const walk = (nodes) => {
				const out = [];
				for (const node of nodes) {
					out.push(node);
					if (node.children?.length && expanded.includes(node.id)) out.push(...walk(node.children));
				}
				return out;
			};
			return walk(Array.isArray(props.nodes) ? props.nodes : []);
		}
	}
});
const TreeComponent = composeComponent({
	name: "tree",
	version: "1.0.0",
	spec: treeSpec,
	capabilities: {
		theming: ThemingCapability,
		layouting: LayoutingCapability,
		interactive: InteractiveCapability,
		internationalizing: InternationalizingCapability,
		accessibilizing: AccessibilizingCapability,
		"data-driven": DataDrivenCapability,
		schema: SchemaCapability,
		"ai-enabling": AIEnablingCapability
	},
	defaults: {
		theming: { variant: "tree" },
		layouting: { inline: false },
		interactive: { keyboard: true },
		"ai-enabling": {
			copilot: false,
			hints: true,
			explain: true
		}
	},
	ai: {
		purpose: "Display and navigate hierarchical data with expand/collapse and selection",
		variants: [
			"default",
			"compact",
			"file",
			"outline"
		],
		patterns: [
			"Use for file systems, outlines, and nested categories",
			"Support multi-select for bulk operations",
			"Preserve expanded state across re-renders",
			"Provide keyboard navigation for accessibility"
		],
		antiPatterns: [
			"Do not use for flat lists (use lens)",
			"Do not render deep trees without virtualization",
			"Do not nest trees more than 8 levels"
		],
		related: [
			"code",
			"lens",
			"graph",
			"list"
		],
		complexity: "complex",
		performance: {
			memoize: true,
			virtualize: true,
			lazyLoad: true,
			bundleSize: "medium"
		},
		accessibility: {
			roles: [
				"tree",
				"treeitem",
				"group"
			],
			ariaAttributes: [
				"expanded",
				"selected",
				"level",
				"label"
			],
			keyboardSupport: true,
			screenReaderSupport: true
		}
	},
	render: ({ props, state, emit, theme, t, ai }) => {
		const treeProps = props;
		const treeState = state;
		const expanded = new Set(treeProps.expandedIds);
		const selected = new Set(treeProps.selectedIds);
		const renderNodes = (nodes, depth) => nodes.map((node) => {
			const hasChildren = !!(node.children && node.children.length > 0);
			const isExpanded = expanded.has(node.id);
			const isSelected = selected.has(node.id);
			const padding = depth * treeProps.indentSize;
			return html`
          <li
            role="treeitem"
            class=${theme.classes({
				variant: "tree-item",
				selected: isSelected,
				disabled: node.disabled,
				expanded: isExpanded
			})}
            aria-selected=${isSelected}
            aria-expanded=${hasChildren ? isExpanded : void 0}
            aria-level=${depth + 1}
            aria-disabled=${node.disabled || void 0}
            data-id=${node.id}
            style=${`padding-left: ${padding}px;`}
            @click=${() => emit("select", {
				id: node.id,
				selected: !isSelected
			})}
            @keydown=${(e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					emit("select", {
						id: node.id,
						selected: !isSelected
					});
				} else if (e.key === "ArrowRight" && hasChildren) emit("expand", {
					id: node.id,
					expanded: true
				});
				else if (e.key === "ArrowLeft" && hasChildren) emit("expand", {
					id: node.id,
					expanded: false
				});
			}}
            @focus=${() => emit("focus", node.id)}
            @mouseenter=${() => emit("hover", node.id)}
            @mouseleave=${() => emit("hover", null)}
          >
            ${hasChildren ? html`
              <button
                type="button"
                class=${theme.classes({
				variant: "tree-toggle",
				expanded: isExpanded
			})}
                aria-label=${isExpanded ? t("tree.collapse") : t("tree.expand")}
                @click=${(e) => {
				e.stopPropagation();
				emit("toggle", node.id);
			}}
              >${isExpanded ? "−" : "+"}</button>
            ` : html`<span class=${theme.classes({ variant: "tree-spacer" })} aria-hidden="true"></span>`}
            ${node.icon ? html`<sg-glyph class=${theme.classes({ variant: "tree-icon" })} name=${node.icon} aria-hidden="true"></sg-glyph>` : nothing}
            <span class=${theme.classes({ variant: "tree-label" })}>${node.label || node.id}</span>
          </li>
          ${hasChildren && isExpanded ? html`
            <li role="group">
              <ul role="group" class=${theme.classes({ variant: "tree-children" })}>
                ${renderNodes(node.children ?? [], depth + 1)}
              </ul>
            </li>
          ` : nothing}
        `;
		});
		return html`
      <div
        class=${theme.classes({
			variant: "tree",
			focusedId: treeState.focusedId
		})}
        role="tree"
        aria-label=${treeProps.ariaLabel ?? t("tree.label")}
        aria-multiselectable=${treeProps.multiSelect || void 0}
      >
        ${treeProps.nodes.length === 0 ? html`<span class=${theme.classes({ variant: "tree-empty" })}>${t("tree.empty")}</span>` : html`<ul role="group" class=${theme.classes({ variant: "tree-root" })}>${renderNodes(treeProps.nodes, 0)}</ul>`}
      </div>
    `;
	}
});
// src/components/index.ts
var components_exports = /* @__PURE__ */ __exportAll({
	ActionBarComponent: () => ActionBarComponent,
	ActionComponent: () => ActionComponent,
	AlertComponent: () => AlertComponent,
	AspectsComponent: () => AspectsComponent,
	Canvas2DComponent: () => Canvas2DComponent,
	Canvas3DComponent: () => Canvas3DComponent,
	CanvasComponent: () => CanvasComponent,
	ChartComponent: () => ChartComponent,
	ChipComponent: () => ChipComponent,
	CodeComponent: () => CodeComponent,
	DiffComponent: () => DiffComponent,
	FieldComponent: () => FieldComponent,
	FocusComponent: () => FocusComponent,
	FractalWorkspaceComponent: () => FractalWorkspaceComponent,
	GlyphComponent: () => GlyphComponent,
	GraphComponent: () => GraphComponent,
	HudComponent: () => HudComponent,
	LensComponent: () => LensComponent,
	LoaderComponent: () => LoaderComponent,
	MicroChartComponent: () => MicroChartComponent,
	NotebookComponent: () => NotebookComponent,
	PlaceholderComponent: () => PlaceholderComponent,
	PopoverComponent: () => PopoverComponent,
	SeparatorComponent: () => SeparatorComponent,
	SurfaceComponent: () => SurfaceComponent,
	SurfaceOverlayComponent: () => SurfaceOverlayComponent,
	TextComponent: () => TextComponent,
	TokenComponent: () => TokenComponent,
	TreeComponent: () => TreeComponent,
	actionBarEventsSchema: () => actionBarEventsSchema,
	actionBarPropsSchema: () => actionBarPropsSchema,
	actionBarSpec: () => actionBarSpec,
	actionBarStateSchema: () => actionBarStateSchema,
	actionEventsSchema: () => actionEventsSchema,
	actionPropsSchema: () => actionPropsSchema,
	actionSpec: () => actionSpec,
	actionStateSchema: () => actionStateSchema,
	alertEventsSchema: () => alertEventsSchema,
	alertPropsSchema: () => alertPropsSchema,
	alertSpec: () => alertSpec,
	alertStateSchema: () => alertStateSchema,
	aspectSchema: () => aspectSchema,
	aspectsEventsSchema: () => aspectsEventsSchema,
	aspectsPropsSchema: () => aspectsPropsSchema,
	aspectsSpec: () => aspectsSpec,
	aspectsStateSchema: () => aspectsStateSchema,
	canvas2dEventsSchema: () => canvas2dEventsSchema,
	canvas2dPropsSchema: () => canvas2dPropsSchema,
	canvas2dSpec: () => canvas2dSpec,
	canvas2dStateSchema: () => canvas2dStateSchema,
	canvas3dEventsSchema: () => canvas3dEventsSchema,
	canvas3dPropsSchema: () => canvas3dPropsSchema,
	canvas3dSpec: () => canvas3dSpec,
	canvas3dStateSchema: () => canvas3dStateSchema,
	canvasEventsSchema: () => canvasEventsSchema,
	canvasPropsSchema: () => canvasPropsSchema,
	canvasSpec: () => canvasSpec,
	canvasStateSchema: () => canvasStateSchema,
	chartEventsSchema: () => chartEventsSchema,
	chartPropsSchema: () => chartPropsSchema,
	chartSpec: () => chartSpec,
	chartStateSchema: () => chartStateSchema,
	chipEventsSchema: () => chipEventsSchema,
	chipPropsSchema: () => chipPropsSchema,
	chipSpec: () => chipSpec,
	chipStateSchema: () => chipStateSchema,
	codeEventsSchema: () => codeEventsSchema,
	codePropsSchema: () => codePropsSchema,
	codeSpec: () => codeSpec,
	codeStateSchema: () => codeStateSchema,
	diffEventsSchema: () => diffEventsSchema,
	diffHunkSchema: () => diffHunkSchema,
	diffLineSchema: () => diffLineSchema,
	diffPropsSchema: () => diffPropsSchema,
	diffSpec: () => diffSpec,
	diffStateSchema: () => diffStateSchema,
	fieldEventsSchema: () => fieldEventsSchema,
	fieldPropsSchema: () => fieldPropsSchema,
	fieldSpec: () => fieldSpec,
	fieldStateSchema: () => fieldStateSchema,
	focusEventsSchema: () => focusEventsSchema,
	focusPropsSchema: () => focusPropsSchema,
	focusSpec: () => focusSpec,
	focusStateSchema: () => focusStateSchema,
	fractalWorkspaceEventsSchema: () => fractalWorkspaceEventsSchema,
	fractalWorkspacePropsSchema: () => fractalWorkspacePropsSchema,
	fractalWorkspaceSpec: () => fractalWorkspaceSpec,
	fractalWorkspaceStateSchema: () => fractalWorkspaceStateSchema,
	glyphEventsSchema: () => glyphEventsSchema,
	glyphPropsSchema: () => glyphPropsSchema,
	glyphSpec: () => glyphSpec,
	glyphStateSchema: () => glyphStateSchema,
	graphEventsSchema: () => graphEventsSchema,
	graphPropsSchema: () => graphPropsSchema,
	graphSpec: () => graphSpec,
	graphStateSchema: () => graphStateSchema,
	hudEventsSchema: () => hudEventsSchema,
	hudMetricSchema: () => hudMetricSchema,
	hudPropsSchema: () => hudPropsSchema,
	hudSpec: () => hudSpec,
	hudStateSchema: () => hudStateSchema,
	lensEventsSchema: () => lensEventsSchema,
	lensPropsSchema: () => lensPropsSchema,
	lensSpec: () => lensSpec,
	lensStateSchema: () => lensStateSchema,
	loaderEventsSchema: () => loaderEventsSchema,
	loaderPropsSchema: () => loaderPropsSchema,
	loaderSpec: () => loaderSpec,
	loaderStateSchema: () => loaderStateSchema,
	microChartEventsSchema: () => microChartEventsSchema,
	microChartPropsSchema: () => microChartPropsSchema,
	microChartSpec: () => microChartSpec,
	microChartStateSchema: () => microChartStateSchema,
	notebookCellSchema: () => notebookCellSchema,
	notebookEventsSchema: () => notebookEventsSchema,
	notebookPropsSchema: () => notebookPropsSchema,
	notebookSpec: () => notebookSpec,
	notebookStateSchema: () => notebookStateSchema,
	placeholderEventsSchema: () => placeholderEventsSchema,
	placeholderPropsSchema: () => placeholderPropsSchema,
	placeholderSpec: () => placeholderSpec,
	placeholderStateSchema: () => placeholderStateSchema,
	popoverEventsSchema: () => popoverEventsSchema,
	popoverPropsSchema: () => popoverPropsSchema,
	popoverSpec: () => popoverSpec,
	popoverStateSchema: () => popoverStateSchema,
	separatorEventsSchema: () => separatorEventsSchema,
	separatorPropsSchema: () => separatorPropsSchema,
	separatorSpec: () => separatorSpec,
	separatorStateSchema: () => separatorStateSchema,
	surfaceEventsSchema: () => surfaceEventsSchema,
	surfaceOverlayEventsSchema: () => surfaceOverlayEventsSchema,
	surfaceOverlayPropsSchema: () => surfaceOverlayPropsSchema,
	surfaceOverlaySpec: () => surfaceOverlaySpec,
	surfaceOverlayStateSchema: () => surfaceOverlayStateSchema,
	surfacePropsSchema: () => surfacePropsSchema,
	surfaceSpec: () => surfaceSpec,
	surfaceStateSchema: () => surfaceStateSchema,
	textEventsSchema: () => textEventsSchema,
	textPropsSchema: () => textPropsSchema,
	textSpec: () => textSpec,
	textStateSchema: () => textStateSchema,
	tokenEventsSchema: () => tokenEventsSchema,
	tokenPropsSchema: () => tokenPropsSchema,
	tokenSpec: () => tokenSpec,
	tokenStateSchema: () => tokenStateSchema,
	treeEventsSchema: () => treeEventsSchema,
	treeNodeSchema: () => treeNodeSchema,
	treePropsSchema: () => treePropsSchema,
	treeSpec: () => treeSpec,
	treeStateSchema: () => treeStateSchema,
	workspaceNodeSchema: () => workspaceNodeSchema
});
// src/contracts/barrels.ts
function generateBarrelFiles(registry) {
	return registry.generateBarrels();
}
function writeBarrelFiles(barrels, outputDir) {
	console.log("Writing barrel files to", outputDir);
}
// src/contracts/codemods.ts
function generateCodemods(registry) {
	return registry.generateCodemods();
}
function writeCodemods(codemods, outputDir) {
	console.log("Writing codemods to", outputDir);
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
// src/contracts/exports.ts
function generatePackageExports(registry) {
	return registry.generateExports();
}
function writePackageExports(exports, outputPath) {
	console.log("Writing package exports to", outputPath);
}
// src/contracts/schematics.ts
function generateSchematics(registry) {
	return registry.generateSchematics();
}
function writeSchematics(schematics, outputDir) {
	console.log("Writing schematics to", outputDir);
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
				name: overrideCap.name ?? baseCap.name,
				version: overrideCap.version ?? baseCap.version,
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
	return z$1.object({
		name: z$1.string(),
		description: z$1.string(),
		version: z$1.string(),
		capabilities: z$1.record(z$1.string(), z$1.record(z$1.string(), z$1.unknown())).optional(),
		components: z$1.record(z$1.string(), z$1.object({
			component: z$1.string(),
			capabilities: z$1.record(z$1.string(), z$1.record(z$1.string(), z$1.unknown())).optional(),
			props: z$1.record(z$1.string(), z$1.unknown()).optional(),
			children: z$1.record(z$1.string(), z$1.lazy(() => createPresetComponentSchema())).optional()
		})),
		plugins: z$1.array(z$1.string()).default([])
	});
}
function createPresetComponentSchema() {
	return z$1.object({
		component: z$1.string(),
		capabilities: z$1.record(z$1.string(), z$1.record(z$1.string(), z$1.unknown())).optional(),
		props: z$1.record(z$1.string(), z$1.unknown()).optional(),
		children: z$1.record(z$1.string(), z$1.lazy(() => createPresetComponentSchema())).optional()
	});
}
const clonePreset = (preset) => structuredClone(preset);
var PresetGallery = class {
	presets = /* @__PURE__ */ new Map();
	constructor(presets = []) {
		for (const preset of presets) this.add(preset);
	}
	add(preset) {
		this.presets.set(preset.name, preset);
	}
	remove(name) {
		return this.presets.delete(name);
	}
	get(name) {
		return this.presets.get(name);
	}
	list(query = {}) {
		const text = query.text?.toLowerCase();
		return [...this.presets.values()].filter((preset) => {
			if (text && !`${preset.name} ${preset.description}`.toLowerCase().includes(text)) return false;
			if (query.capability && !Object.hasOwn(preset.capabilities ?? {}, query.capability)) return false;
			if (query.component && !Object.values(preset.components).some((config) => config.component === query.component)) return false;
			return true;
		}).map((preset) => ({
			name: preset.name,
			description: preset.description,
			version: preset.version,
			components: Object.keys(preset.components).length,
			capabilities: Object.keys(preset.capabilities ?? {})
		}));
	}
	preview(name, renderer) {
		const preset = this.presets.get(name);
		return preset ? renderer.hydrate(preset) : void 0;
	}
	render(name, renderer, root) {
		const preset = this.presets.get(name);
		if (!preset) return false;
		renderer.render(root, preset);
		return true;
	}
};
var LivePresetEditor = class LivePresetEditor {
	history;
	index = 0;
	listeners = /* @__PURE__ */ new Set();
	constructor(preset) {
		this.history = [clonePreset(preset)];
	}
	get current() {
		return this.history[this.index];
	}
	get canUndo() {
		return this.index > 0;
	}
	get canRedo() {
		return this.index < this.history.length - 1;
	}
	subscribe(listener) {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}
	update(partial) {
		this.commit(mergePresets(this.current, partial));
	}
	updateComponent(name, config) {
		this.commit({
			...this.current,
			components: {
				...this.current.components,
				[name]: config
			}
		});
	}
	setCapability(name, config) {
		this.commit({
			...this.current,
			capabilities: {
				...this.current.capabilities,
				[name]: config
			}
		});
	}
	undo() {
		if (!this.canUndo) return;
		this.index -= 1;
		this.emit();
	}
	redo() {
		if (!this.canRedo) return;
		this.index += 1;
		this.emit();
	}
	toJSON() {
		return JSON.stringify(this.current, null, 2);
	}
	static fromJSON(json) {
		return new LivePresetEditor(JSON.parse(json));
	}
	commit(next) {
		this.history = this.history.slice(0, this.index + 1);
		this.history.push(clonePreset(next));
		this.index = this.history.length - 1;
		this.emit();
	}
	emit() {
		for (const listener of this.listeners) listener(this.current);
	}
};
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
// src/presets/index.ts
var presets_exports = /* @__PURE__ */ __exportAll({
	agentDashboardPreset: () => agentDashboardPreset,
	auditViewerPreset: () => auditViewerPreset,
	humanEditorPreset: () => humanEditorPreset,
	trainingMonitorPreset: () => trainingMonitorPreset
});
// src/register.ts
const isCapability = (value) => typeof value === "object" && value !== null && "configSchema" in value && "defaultImpl" in value && "defaultConfig" in value;
const isComponent = (value) => typeof value === "object" && value !== null && "name" in value && "spec" in value && "capabilities" in value && "ai" in value && "render" in value;
const isPreset = (value) => typeof value === "object" && value !== null && "name" in value && "description" in value && "version" in value && "components" in value;
function registerBuiltins(target = registry) {
	for (const value of Object.values(capabilities_exports)) {
		if (!isCapability(value)) continue;
		if (!target.getCapability(value.name)) target.registerCapability(value);
	}
	for (const value of Object.values(components_exports)) {
		if (!isComponent(value)) continue;
		if (!target.getComponent(value.name)) target.registerComponent(value);
	}
	for (const value of Object.values(presets_exports)) {
		if (!isPreset(value)) continue;
		if (!target.getPreset(value.name)) target.registerPreset(value);
	}
	return target;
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
export { AIEnablingCapability, AccessibilizingCapability, ActionBarComponent, ActionComponent, AlertComponent, AnalyzingCapability, AnimatingCapability, AspectsComponent, Canvas2DComponent, Canvas3DComponent, CanvasComponent, ChartComponent, ChipComponent, CodeComponent, CollaboratingCapability, ComponentRegistry, DataDrivenCapability, DiffComponent, ErroringCapability, ExportingCapability, FieldComponent, FocusComponent, FractalWorkspaceComponent, GlyphComponent, GraphComponent, HudComponent, InteractiveCapability, InternationalizingCapability, LayoutingCapability, LensComponent, LivePresetEditor, LoaderComponent, MicroChartComponent, NotebookComponent, PerformingCapability, PersistingCapability, PlaceholderComponent, PluginManager, PopoverComponent, PresetGallery, PresetRenderer, PrintingCapability, RenderingCapability, SchemaCapability, SecuringCapability, SeparatorComponent, SurfaceComponent, SurfaceOverlayComponent, TestingCapability, TextComponent, ThemingCapability, TokenComponent, TreeComponent, actionBarEventsSchema, actionBarPropsSchema, actionBarSpec, actionBarStateSchema, actionEventsSchema, actionPropsSchema, actionSpec, actionStateSchema, addAction, agentDashboardPreset, alertEventsSchema, alertPropsSchema, alertSpec, alertStateSchema, aspectSchema, aspectsEventsSchema, aspectsPropsSchema, aspectsSpec, aspectsStateSchema, auditViewerPreset, batch, canvas2dEventsSchema, canvas2dPropsSchema, canvas2dSpec, canvas2dStateSchema, canvas3dEventsSchema, canvas3dPropsSchema, canvas3dSpec, canvas3dStateSchema, canvasEventsSchema, canvasPropsSchema, canvasSpec, canvasStateSchema, chartEventsSchema, chartPropsSchema, chartSpec, chartStateSchema, chipEventsSchema, chipPropsSchema, chipSpec, chipStateSchema, clearContext, codeEventsSchema, codePropsSchema, codeSpec, codeStateSchema, commonAriaRoles, commonMessages, composeComponent, consume, createA11yConfig, createAISystem, createAnimatingConfig, createArraySchema, createBackend, createCapability, createComponent, createComponentSchema, createComponentSpecFromPrompt, createContextScope, createDataDrivenConfig, createDefaultSchema, createDerivedFns, createEnumSchema, createEventsSchema, createI18nConfig, createInteractiveConfig, createNullableSchema, createPlugin, createPreset, createPresetSchema, createPropsSchema, createRecordSchema, createRefineSchema, createRendererFromFactory, createSignal, createStateSchema, createStore, createThemingConfig, createTransformSchema, createUnionSchema, defineSpec, derived, diffEventsSchema, diffHunkSchema, diffLineSchema, diffPropsSchema, diffSpec, diffStateSchema, extendSchema, fieldEventsSchema, fieldPropsSchema, fieldSpec, fieldStateSchema, focusEventsSchema, focusPropsSchema, focusSpec, focusStateSchema, fractalWorkspaceEventsSchema, fractalWorkspacePropsSchema, fractalWorkspaceSpec, fractalWorkspaceStateSchema, generateAll, generateBarrelFiles, generateCodemod, generateCodemods, generateComponent, generateComponentStory, generateDocs as generateContractDocs, generatePackageExports, generateReadme, generateDocs$1 as generateSchematicDocs, generateSchematics, generateStory, generateStoryIndex, generateStorybookConfig, generateTest, getBackend, getCapabilityApi, getCapabilityConfig, getContextKeys, getRegisteredComponents, glyphEventsSchema, glyphPropsSchema, glyphSpec, glyphStateSchema, graphEventsSchema, graphPropsSchema, graphSpec, graphStateSchema, hasCapability, hasContext, html, hudEventsSchema, hudMetricSchema, hudPropsSchema, hudSpec, hudStateSchema, humanEditorPreset, inject, interactiveCapabilityDependencies, lensEventsSchema, lensPropsSchema, lensSpec, lensStateSchema, loaderEventsSchema, loaderPropsSchema, loaderSpec, loaderStateSchema, mergeCapabilities, mergePresets, mergeSchemas, microChartEventsSchema, microChartPropsSchema, microChartSpec, microChartStateSchema, notebookCellSchema, notebookEventsSchema, notebookPropsSchema, notebookSpec, notebookStateSchema, nothing, placeholderEventsSchema, placeholderPropsSchema, placeholderSpec, placeholderStateSchema, popoverEventsSchema, popoverPropsSchema, popoverSpec, popoverStateSchema, presetAnimations, provide, registerBackend, registerBuiltins, registerComponentForAI, registerRendererFactory, registry, removeContext, rendererFactories, separatorEventsSchema, separatorPropsSchema, separatorSpec, separatorStateSchema, state, surfaceEventsSchema, surfaceOverlayEventsSchema, surfaceOverlayPropsSchema, surfaceOverlaySpec, surfaceOverlayStateSchema, surfacePropsSchema, surfaceSpec, surfaceStateSchema, textEventsSchema, textPropsSchema, textSpec, textStateSchema, tokenEventsSchema, tokenPropsSchema, tokenSpec, tokenStateSchema, trainingMonitorPreset, treeEventsSchema, treeNodeSchema, treePropsSchema, treeSpec, treeStateSchema, untracked, validateEvents, validatePreset, validateProps, validateState, withContextScope, workspaceNodeSchema, writeBarrelFiles, writeCodemods, writeDocs, writePackageExports, writeSchematics, z };
