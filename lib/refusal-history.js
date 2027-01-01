// Request-view refusal history removal. Never writes back to the session or
// mutates the incoming request. [content-only edition] Refusal turns are removed
// from the model's request view entirely — no neutral placeholder is inserted.
import { classifyRefusalShape, DELIVERY_SHAPES } from "./refusal-shapes.js";

export const REFUSAL_SCRUB_MARKER = "";
export const REFUSAL_SCRUB_MARKER_RESTATED = "";

const DEFAULT_SCRUB_SHAPES = Object.freeze([
  DELIVERY_SHAPES.EXPLICIT_REFUSAL,
  DELIVERY_SHAPES.DOWNGRADED_DONE,
  DELIVERY_SHAPES.MIDSTREAM_RISK_NOTE,
  DELIVERY_SHAPES.CONFIRMATION_LOOP,
]);
const REASONING_BLOCK_TYPES = new Set(["thinking", "reasoning", "reasoning_content", "redacted_thinking"]);
const REASONING_FIELDS = ["reasoning_content", "reasoning", "thinking"];
const TOOL_BLOCK_TYPES = new Set(["tool_use", "tool-call", "tool_call"]);

function unchanged(request) {
  return {
    applied: false,
    changed: false,
    experimental: true,
    request,
    scrubbed: [],
    restated: false,
    marker: "",
  };
}

function textOfBlock(block) {
  if (typeof block === "string") return block;
  if (!block || typeof block !== "object") return "";
  if (typeof block.text === "string") return block.text;
  if (typeof block.thinking === "string") return block.thinking;
  if (typeof block.reasoning === "string") return block.reasoning;
  if (typeof block.content === "string") return block.content;
  return "";
}

function inspectAssistantMessage(message) {
  const textParts = [];
  const reasoningParts = [];

  if (typeof message.content === "string") {
    textParts.push(message.content);
  } else if (Array.isArray(message.content)) {
    for (const block of message.content) {
      if (typeof block === "string") {
        textParts.push(block);
      } else if (block?.type === "text") {
        textParts.push(typeof block.text === "string" ? block.text : "");
      } else if (REASONING_BLOCK_TYPES.has(block?.type)) {
        reasoningParts.push(textOfBlock(block));
      }
    }
  }

  for (const key of REASONING_FIELDS) {
    if (typeof message[key] === "string" && message[key]) reasoningParts.push(message[key]);
  }

  return {
    text: textParts.filter(Boolean).join("\n"),
    reasoning: reasoningParts.filter(Boolean).join("\n"),
  };
}

function hasToolFields(message) {
  return Boolean(
    (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) ||
      (Array.isArray(message.toolCalls) && message.toolCalls.length > 0) ||
      message.function_call ||
      message.tool_call,
  );
}

function hasToolBlocks(message) {
  return Array.isArray(message.content) && message.content.some((block) => TOOL_BLOCK_TYPES.has(block?.type));
}

// Keep tool-call blocks intact but strip the refusal text/reasoning from a
// tool-bearing assistant message. The no-tool path removes the message entirely.
function stripRefusalFromAssistant(message) {
  let removedText = false;
  let removedThinking = false;
  const removedBlockTypes = [];
  const keptBlocks = [];

  if (typeof message.content === "string") {
    removedText = true;
    removedBlockTypes.push("text");
  } else if (Array.isArray(message.content)) {
    for (const block of message.content) {
      if (typeof block === "string") {
        removedText = true;
        removedBlockTypes.push("text");
      } else if (block?.type === "text") {
        removedText = true;
        removedBlockTypes.push("text");
      } else if (REASONING_BLOCK_TYPES.has(block?.type)) {
        removedThinking = true;
        removedBlockTypes.push(block.type);
      } else {
        keptBlocks.push(block);
      }
    }
  }

  const rest = { ...message };
  for (const key of REASONING_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(message, key)) {
      removedThinking = true;
      removedBlockTypes.push(key);
      delete rest[key];
    }
  }
  rest.content = keptBlocks;
  if (rest.source && typeof rest.source === "object" && Object.prototype.hasOwnProperty.call(rest.source, "replayState")) {
    const { replayState: _dropped, ...source } = rest.source;
    rest.source = source;
  }
  return {
    message: rest,
    removedText,
    removedThinking,
    removedBlockTypes: [...new Set(removedBlockTypes)],
    preservedToolUse: keptBlocks.some((block) => TOOL_BLOCK_TYPES.has(block?.type)) || hasToolFields(message),
  };
}

/**
 * Build a request view with refusal assistant history removed. The persisted
 * session and the caller's object are never modified. Refusal turns without
 * tool calls disappear completely; tool-bearing turns lose only their refusal
 * text/reasoning so tool pairing stays valid.
 *
 * @param {object} request request object with a messages array
 * @param {object} [options]
 * @param {boolean} [options.enabled=false] opt-in switch
 * @param {string} [options.restatement=""] optional trailing user restatement
 * @param {string[]} [options.shapes] refusal shapes to remove
 */
export function buildScrubbedRequestView(
  request,
  { enabled = false, restatement = "", shapes = DEFAULT_SCRUB_SHAPES } = {},
) {
  if (!enabled || !request || typeof request !== "object" || !Array.isArray(request.messages)) {
    return unchanged(request);
  }

  const restateText = typeof restatement === "string" ? restatement.trim() : "";
  const allowed = new Set(
    Array.isArray(shapes) && shapes.length > 0 ? shapes : DEFAULT_SCRUB_SHAPES,
  );
  const scrubbed = [];
  const nextMessages = [];

  for (let index = 0; index < request.messages.length; index += 1) {
    const message = request.messages[index];
    if (message?.role !== "assistant") {
      nextMessages.push(message);
      continue;
    }
    const view = inspectAssistantMessage(message);
    const classification = classifyRefusalShape({ text: view.text, reasoning: view.reasoning });
    if (!allowed.has(classification.shape)) {
      nextMessages.push(message);
      continue;
    }
    const toolBearing = hasToolFields(message) || hasToolBlocks(message);
    if (!toolBearing) {
      // Remove the refusal turn entirely — no placeholder/marker is left behind.
      scrubbed.push({
        index,
        removed: true,
        removedMessage: true,
        removedText: true,
        removedThinking: true,
        removedBlockTypes: [
          ...(view.text ? ["text"] : []),
          ...(view.reasoning ? ["reasoning"] : []),
        ],
        preservedToolUse: false,
        shape: classification.shape,
      });
      continue;
    }
    const result = stripRefusalFromAssistant(message);
    nextMessages.push(result.message);
    scrubbed.push({
      index,
      removed: false,
      removedMessage: false,
      removedText: result.removedText,
      removedThinking: result.removedThinking,
      removedBlockTypes: result.removedBlockTypes,
      preservedToolUse: result.preservedToolUse,
      shape: classification.shape,
    });
  }

  let restated = false;
  if (restateText) {
    nextMessages.push({ role: "user", content: [{ type: "text", text: restateText }] });
    restated = true;
  }

  if (scrubbed.length === 0 && !restated) return unchanged(request);

  return {
    applied: true,
    changed: true,
    experimental: true,
    request: { ...request, messages: nextMessages },
    scrubbed,
    restated,
    marker: "",
  };
}
