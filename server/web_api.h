// Bridge between the HTTP library (web.cc, plain #include world) and the game
// server (main.cc, C++20-module world). GCC cannot mix #include of large system
// headers with imported header units in one file, so the two halves only share
// these declarations. This header deliberately has no #includes: the including
// file must already have std::string and std::function (via #include or import).
#pragma once

struct WebRequest {
    std::string method; // "GET" or "POST"
    std::string path;   // e.g. "/api/state"
    std::string body;
};

struct WebResponse {
    int status = 200;
    std::string body;
    std::string contentType = "application/json";
};

using WebHandler = std::function<WebResponse(const WebRequest &)>;

// Serves static files from webDir (auto-detected when empty) and forwards every
// /api/* request to `handler`. Binds 127.0.0.1 only. Returns a process exit code.
int runWebServer(int port, const std::string &webDir, bool openBrowser, const WebHandler &handler);
