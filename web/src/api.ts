// The only module that talks to the server (see docs/api.md).
// Every call resolves to { ok, data, error, status }; it never throws, so callers
// can always show a loading / error state instead of crashing.

import type { ApiResult } from "./types.js";

// Two ways to reach the game. Normally the page talks to the local server over HTTP. On a static host
// (no server) the very same C++ engine runs in the browser as WebAssembly (web/wasm, built by tools/build-wasm.sh)
// and answers the same requests. The first call decides which: add ?wasm to the address to force the browser engine.
interface Reply { status: number; text: string }
let backend: Promise<(method: string, url: string, body?: string) => Promise<Reply>> | null = null;

async function viaHttp(method: string, url: string, body?: string): Promise<Reply> {
  const res = await fetch(url, { method, headers: body === undefined ? {} : { "Content-Type": "application/json" }, body });
  return { status: res.status, text: await res.text() };
}

async function viaWasm(): Promise<(method: string, url: string, body?: string) => Promise<Reply>> {
  const factory = (await import(new URL("../wasm/engine.js", import.meta.url).href)).default;
  const mod = await factory();
  const call = mod.cwrap("uwc_request", "number", ["string", "string", "string"]) as (m: string, u: string, b: string) => number;
  return async (method, url, body) => {
    const ptr = call(method, url, body ?? "");
    const out: string = mod.UTF8ToString(ptr);
    mod._uwc_free(ptr);
    const nl = out.indexOf("\n");
    return { status: Number(out.slice(0, nl)), text: out.slice(nl + 1) };
  };
}

function pickBackend() {
  backend ??= (async () => {
    // only a local copy has the C++ server; the online version goes straight to the in-page engine
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
    if (local && !new URLSearchParams(location.search).has("wasm")) {
      try {
        const r = await fetch("/api/health");
        if (r.ok && (await r.json()).ok) return viaHttp;
      } catch { /* no server here */ }
    }
    return viaWasm();
  })();
  return backend;
}

async function request(method: string, url: string, body?: unknown): Promise<ApiResult> {
  let res: { ok: boolean; status: number; json(): Promise<any> };
  try {
    const send = await pickBackend();
    const r = await send(method, url, body === undefined ? undefined : JSON.stringify(body));
    res = { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.text) };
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
