/**
 * @rooms/engine: decision model, grounded extraction, cited Ask, visual planner,
 * comment anchoring and the LLM client.
 *
 * This entry loads the provider-backed code (LLM SDKs). Browser code should
 * import the narrower subpaths: `@rooms/engine/visual`, `@rooms/engine/agent/client`,
 * `@rooms/engine/semantic` (types only) and `@rooms/engine/persistence`.
 */
export * from "./semantic/index";
export * from "./agent/index";
export * from "./visual/index";
export * from "./collab/index";
export * from "./persistence/index";
export * from "./llm/client";
export type { TipTapDoc } from "./document/ir";
export { tipTapDocToPromptText } from "./document/to-text";
