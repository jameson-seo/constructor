// HTTP plumbing only (cpp-httplib). Contains no game logic and imports no modules;
// see web_api.h for why. Everything under /api/ is forwarded to the handler.

#include "httplib.h"

#include <cstdlib>
#include <filesystem>
#include <functional>
#include <iostream>
#include <string>

#include "web_api.h"

namespace {

std::string findWebDir(const std::string &requested) {
    namespace fs = std::filesystem;
    if (!requested.empty()) return requested;
    for (const char *c : {"web", "../web", "../../web", "../../../web"})
        if (fs::exists(fs::path{c} / "index.html")) return c;
    return "";
}

void launchBrowser(const std::string &url) {
#if defined(_WIN32)
    std::system(("start \"\" \"" + url + "\"").c_str());
#elif defined(__APPLE__)
    std::system(("open \"" + url + "\"").c_str());
#else
    std::system(("xdg-open \"" + url + "\" >/dev/null 2>&1 &").c_str());
#endif
}

} // namespace

int runWebServer(int port, const std::string &webDir, bool openBrowser, const WebHandler &handler) {
    httplib::Server svr;

    auto forward = [&handler](const std::string &method) {
        return [&handler, method](const httplib::Request &req, httplib::Response &res) {
            WebResponse out = handler(WebRequest{method, req.path, req.body});
            res.status = out.status;
            res.set_content(out.body, out.contentType);
        };
    };
    svr.Get(R"(/api/.*)", forward("GET"));
    svr.Post(R"(/api/.*)", forward("POST"));
    svr.set_exception_handler([](const httplib::Request &, httplib::Response &res, std::exception_ptr) {
        res.status = 500;
        res.set_content(R"({"ok":false,"error":{"code":"INTERNAL","message":"unexpected server error"}})",
                        "application/json");
    });

    // always revalidate static files, so a refresh picks up UI changes
    svr.set_file_request_handler([](const httplib::Request &, httplib::Response &res) { res.set_header("Cache-Control", "no-cache"); });

    std::string dir = findWebDir(webDir);
    if (dir.empty() || !svr.set_mount_point("/", dir)) {
        std::cerr << "warning: web UI folder not found (use --web DIR); only /api is available" << std::endl;
    } else {
        std::cout << "serving web UI from " << dir << std::endl;
    }

    std::string url = "http://localhost:" + std::to_string(port);
    std::cout << "UW Constructor server: " << url << "  (Ctrl+C to stop)" << std::endl;
    if (openBrowser) launchBrowser(url);
    if (!svr.listen("127.0.0.1", port)) {
        std::cerr << "could not listen on port " << port << " (is it already in use?)" << std::endl;
        return 1;
    }
    return 0;
}
