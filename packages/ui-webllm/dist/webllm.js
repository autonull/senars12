import { CreateMLCEngine } from "@mlc-ai/web-llm";
import { estimateTokens } from "senars/util/numeric";
// src/webllm.ts
const WEBLLM_MODELS = {
	models: {
		"llama-3.2-3b-instruct": {
			modelId: "Llama-3.2-3B-Instruct-q4f32_1-MLC",
			modelLib: "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.85/dist/Llama-3.2-3B-Instruct-q4f32_1-MLC/"
		},
		"phi-3.5-mini-instruct": {
			modelId: "Phi-3.5-mini-instruct-q4f32_1-MLC",
			modelLib: "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.85/dist/Phi-3.5-mini-instruct-q4f32_1-MLC/"
		},
		"gemma-2-2b-it": {
			modelId: "gemma-2-2b-it-q4f32_1-MLC",
			modelLib: "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.85/dist/gemma-2-2b-it-q4f32_1-MLC/"
		}
	},
	defaultModel: "llama-3.2-3b-instruct"
};
const engineCache = /* @__PURE__ */ new Map();
const initPromises = /* @__PURE__ */ new Map();
async function getOrCreateEngine(modelKey, onProgress) {
	const cached = engineCache.get(modelKey);
	if (cached) return cached;
	const existingInit = initPromises.get(modelKey);
	if (existingInit) return existingInit;
	const modelConfig = WEBLLM_MODELS.models[modelKey] ?? WEBLLM_MODELS.models[WEBLLM_MODELS.defaultModel];
	if (!modelConfig) throw new Error(`Model ${modelKey} not found and no default model configured`);
	const initPromise = CreateMLCEngine(modelConfig.modelId, { initProgressCallback: (report) => {
		onProgress?.(report.progress);
	} });
	initPromises.set(modelKey, initPromise);
	try {
		const engine = await initPromise;
		engineCache.set(modelKey, engine);
		initPromises.delete(modelKey);
		return engine;
	} catch (e) {
		initPromises.delete(modelKey);
		throw e;
	}
}
function getTextContent(content) {
	if (!content) return "";
	if (typeof content === "string") return content;
	return content.filter((part) => part.type === "text" && typeof part.text === "string").map((part) => part.text).join("");
}
function convertMessages(prompt) {
	return prompt.map((msg) => {
		const role = msg.role;
		const content = getTextContent(msg.content);
		if (role === "system") return {
			role: "system",
			content
		};
		else if (role === "user") return {
			role: "user",
			content
		};
		else if (role === "assistant") return {
			role: "assistant",
			content
		};
		else return {
			role: "user",
			content
		};
	});
}
function mapFinishReason(reason) {
	let unified = "other";
	switch (reason) {
		case "stop":
			unified = "stop";
			break;
		case "length":
			unified = "length";
			break;
		case "tool_calls":
			unified = "tool-calls";
			break;
		case "content_filter": unified = "content-filter";
	}
	return {
		unified,
		raw: reason ?? void 0
	};
}
function createUsage(inputTokens, outputTokens) {
	return {
		inputTokens: {
			total: inputTokens,
			noCache: inputTokens,
			cacheRead: 0,
			cacheWrite: 0
		},
		outputTokens: {
			total: outputTokens,
			text: outputTokens,
			reasoning: 0
		}
	};
}
function createWebLLMModel(modelKey, onProgress) {
	const key = modelKey ?? WEBLLM_MODELS.defaultModel;
	return {
		specificationVersion: "v4",
		provider: "webllm",
		modelId: key,
		supportedUrls: {},
		async doGenerate(options) {
			const engine = await getOrCreateEngine(key, onProgress);
			const messages = convertMessages(options.prompt);
			const reply = await engine.chat.completions.create({
				messages,
				temperature: options.temperature ?? .7,
				max_tokens: options.maxOutputTokens ?? 2048,
				stream: false
			});
			const content = reply.choices[0]?.message?.content ?? "";
			const usage = reply.usage;
			return {
				content: [{
					type: "text",
					text: content
				}],
				finishReason: mapFinishReason(reply.choices[0]?.finish_reason ?? "stop"),
				usage: createUsage(usage?.prompt_tokens ?? estimateTokens(messages.map((m) => getTextContent(m.content)).join("")), usage?.completion_tokens ?? estimateTokens(content)),
				warnings: []
			};
		},
		async doStream(options) {
			const engine = await getOrCreateEngine(key, onProgress);
			const messages = convertMessages(options.prompt);
			const stream = await engine.chat.completions.create({
				messages,
				temperature: options.temperature ?? .7,
				max_tokens: options.maxOutputTokens ?? 2048,
				stream: true
			});
			let textId = 0;
			return { stream: new ReadableStream({ async start(controller) {
				let accumulatedContent = "";
				let finishReason = {
					unified: "stop",
					raw: "stop"
				};
				let inputTokens = 0;
				let outputTokens = 0;
				let hasStarted = false;
				for await (const chunk of stream) {
					const choice = chunk.choices[0];
					if (!choice) continue;
					const delta = choice.delta?.content ?? "";
					if (delta) {
						accumulatedContent += delta;
						if (!hasStarted) {
							controller.enqueue({
								type: "text-start",
								id: String(textId++)
							});
							hasStarted = true;
						}
						controller.enqueue({
							type: "text-delta",
							id: String(textId - 1),
							delta
						});
					}
					if (choice.finish_reason) finishReason = mapFinishReason(choice.finish_reason);
				}
				if (hasStarted) controller.enqueue({
					type: "text-end",
					id: String(textId - 1)
				});
				inputTokens = estimateTokens(messages.map((m) => getTextContent(m.content)).join(""));
				outputTokens = estimateTokens(accumulatedContent);
				controller.enqueue({
					type: "finish",
					finishReason,
					usage: createUsage(inputTokens, outputTokens)
				});
				controller.close();
			} }) };
		}
	};
}
const webllmModels = WEBLLM_MODELS.models;
async function preloadModel(modelKey, onProgress) {
	await getOrCreateEngine(modelKey ?? WEBLLM_MODELS.defaultModel, onProgress);
}
/** Adapter matching nar's WebLLMRuntime injection contract (@senars/nar/lm). */
const webllmRuntime = {
	createModel: (modelKey, onProgress) => createWebLLMModel(modelKey, onProgress),
	models: Object.fromEntries(Object.entries(webllmModels).map(([key, cfg]) => [key, {
		id: cfg.modelId,
		label: key
	}]))
};
export { createWebLLMModel, preloadModel, webllmModels, webllmRuntime };
