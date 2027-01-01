// The only module that talks to the server (see docs/api.md).
// Every call resolves to { ok, data, error, status }; it never throws, so callers
// can always show a loading / error state instead of crashing.
let backend = null;
async function viaHttp(method, url, body) {
    const res = await fetch(url, { method, headers: body === undefined ? {} : { "Content-Type": "application/json" }, body });
    return { status: res.status, text: await res.text() };
}
async function viaWasm() {
    const factory = (await import(new URL("../wasm/engine.js", import.meta.url).href)).default;
    const mod = await factory();
    const call = mod.cwrap("uwc_request", "number", ["string", "string", "string"]);
    return async (method, url, body) => {
        const ptr = call(method, url, body ?? "");
        const out = mod.UTF8ToString(ptr);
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
                if (r.ok && (await r.json()).ok)
                    return viaHttp;
            }
            catch { /* no server here */ }
        }
        return viaWasm();
    })();
    return backend;
}
async function request(method, url, body) {
    let res;
    try {
        const send = await pickBackend();
        const r = await send(method, url, body === undefined ? undefined : JSON.stringify(body));
        res = { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.text) };
    }
    catch {
        return {
            ok: false,
            status: 0,
            error: { code: "NETWORK", message: "Cannot reach the game server. Is it still running?" },
        };
    }
    let json = null;
    try {
        json = await res.json();
    }
    catch {
        /* handled below */
    }
    if (!json) {
        return {
            ok: false,
            status: res.status,
            error: { code: "BAD_RESPONSE", message: `The server sent an unexpected reply (${res.status}).` },
        };
    }
    if (res.ok && json.ok)
        return { ok: true, status: res.status, data: json };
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
    newGame: (options) => request("POST", "/api/new-game", options),
    save: () => request("GET", "/api/save"),
    load: (save) => request("POST", "/api/load", save),
    command: (command) => request("POST", "/api/command", command),
    botStep: () => request("POST", "/api/bot-step"),
};
