// 面板访问宿主会话的轻量绑定（env-gate / redteam-mode 共用）。
let host = null;
let workspace = null;
let conversation = null;

export function bindSessionHost(ctx) {
  host = ctx || null;
  workspace = (ctx && ctx.uiWorkspace) || null;
  conversation = (ctx && ctx.conversation) || null;
}

export function hostSessions() {
  return (host && host.sessions) || null;
}

export function currentSessionId(sessions) {
  try {
    const selected = workspace?.selection?.getSnapshot?.()?.sessionId;
    if (typeof selected === "string" && selected) return selected;
  } catch {
    /* ignore */
  }
  try {
    const snap = (sessions?.list || host?.sessions?.list)?.getSnapshot?.();
    if (typeof snap?.current === "string" && snap.current) return snap.current;
  } catch {
    /* ignore */
  }
  return "";
}

export function conversationInput(sessionId) {
  try {
    const input = conversationFace()?.input;
    if (!input || !sessionId) return null;
    if (typeof input.shell === "function") {
      try {
        return input.shell(sessionId);
      } catch {
        /* session not retained yet */
      }
    }
    const sessions = host?.sessions;
    const actx = typeof sessions?.scope === "function" ? sessions.scope(sessionId) : undefined;
    if (typeof input.for === "function" && actx) return input.for(actx);
    return null;
  } catch {
    return null;
  }
}

function conversationFace() {
  if (conversation) return conversation;
  if (host?.conversation) return host.conversation;
  if (typeof host?.get === "function") {
    try {
      return host.get("conversation");
    } catch {
      return undefined;
    }
  }
  return undefined;
}
