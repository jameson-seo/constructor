// The only module that talks to the server (see docs/api.md).
// Every call resolves to { ok, data, error, status }; it never throws, so callers
// can always show a loading / error state instead of crashing.

import type { ApiResult } from "./types.js";

async function request(method: string, url: string, body?: unknown): Promise<ApiResult> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return {
      ok: false,
      status: 0,
      error: { code: "NETWORK", message: "Cannot reach the game server. Is it still running?" },
    };
  }
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* handled below */
  }
  if (!json) {
    return {
      ok: false,
      status: res.status,
      error: { code: "BAD_RESPONSE", message: `The server sent an unexpected reply (${res.status}).` },
    };
  }
  if (res.ok && json.ok) return { ok: true, status: res.status, data: json };
  return {
    ok: false,
    status: res.status,
    data: json, // may carry `state` so the UI can resync
    error: json.error || { code: "ERROR", message: "The request failed." },
  };
}

export const api = {
  topology: () => request("GET", "/api/topology"),
  state: () => request("GET", "/api/state"),
  newGame: (options?: object) => request("POST", "/api/new-game", options),
  save: () => request("GET", "/api/save"),
  load: (save: object) => request("POST", "/api/load", save),
  command: (command: { type: string; [field: string]: unknown }) => request("POST", "/api/command", command),
  botStep: () => request("POST", "/api/bot-step"),
};
