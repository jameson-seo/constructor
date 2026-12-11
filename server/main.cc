// HTTP/JSON front door for the game: serves the web UI and a small REST API.
// This file contains no game rules; it parses requests into engine Commands,
// calls GameEngine / BotPlayer, and serializes the results (see docs/api.md).
//
// HTTP plumbing lives in web.cc (see web_api.h). Single local game, bound to 127.0.0.1.
// Run: uw-constructor-server [--port N] [--web DIR] [--open]

import <cstdlib>;
import <functional>;
import <iostream>;
import <map>;
import <memory>;
import <mutex>;
import <optional>;
import <random>;
import <string>;
import <vector>;

#include "web_api.h"

import Board;
import BotPlayer;
import Builder;
import GameEngine;
import Player;
import RandomSetup;
import ResourceType;
import RNG;

namespace {

// ------------------------------------------------------------ tiny JSON reader
// Request bodies are flat objects: string / number / bool / null / array-of-string values.

struct JValue {
    enum class Kind { NUL, BOOL, NUM, STR, ARR } kind = Kind::NUL;
    bool b = false;
    double n = 0;
    std::string s;
    std::vector<std::string> arr;
};
using JObject = std::map<std::string, JValue>;

class JsonReader {
    const std::string &t;
    std::size_t i = 0;

    void ws() { while (i < t.size() && (t[i] == ' ' || t[i] == '\t' || t[i] == '\n' || t[i] == '\r')) ++i; }
    bool eat(char c) { ws(); if (i < t.size() && t[i] == c) { ++i; return true; } return false; }

    bool str(std::string &out) {
        if (!eat('"')) return false;
        out.clear();
        while (i < t.size() && t[i] != '"') {
            char c = t[i++];
            if (c == '\\') {
                if (i >= t.size()) return false;
                char e = t[i++];
                switch (e) {
                    case '"': case '\\': case '/': out += e; break;
                    case 'n': out += '\n'; break;
                    case 't': out += '\t'; break;
                    case 'r': out += '\r'; break;
                    default: return false; // \u escapes are not needed by this API
                }
            } else {
                out += c;
            }
        }
        if (i >= t.size()) return false;
        ++i; // closing quote
        return true;
    }

    bool literal(const char *word) {
        std::size_t len = std::char_traits<char>::length(word);
        if (t.compare(i, len, word) != 0) return false;
        i += len;
        return true;
    }

    bool value(JValue &v) {
        ws();
        if (i >= t.size()) return false;
        if (t[i] == '"') { v.kind = JValue::Kind::STR; return str(v.s); }
        if (t[i] == '[') {
            ++i;
            v.kind = JValue::Kind::ARR;
            if (eat(']')) return true;
            do {
                std::string item;
                if (!str(item)) return false;
                v.arr.push_back(item);
            } while (eat(','));
            return eat(']');
        }
        if (literal("true")) { v.kind = JValue::Kind::BOOL; v.b = true; return true; }
        if (literal("false")) { v.kind = JValue::Kind::BOOL; v.b = false; return true; }
        if (literal("null")) { v.kind = JValue::Kind::NUL; return true; }
        char *end = nullptr;
        v.n = std::strtod(t.c_str() + i, &end);
        if (end == t.c_str() + i) return false;
        i = static_cast<std::size_t>(end - t.c_str());
        v.kind = JValue::Kind::NUM;
        return true;
    }

  public:
    explicit JsonReader(const std::string &text) : t{text} {}

    bool parse(JObject &out) {
        out.clear();
        if (!eat('{')) return false;
        if (eat('}')) { ws(); return i == t.size(); }
        do {
            std::string key;
            JValue v;
            if (!str(key) || !eat(':') || !value(v)) return false;
            out[key] = std::move(v);
        } while (eat(','));
        if (!eat('}')) return false;
        ws();
        return i == t.size();
    }
};

const JValue *find(const JObject &o, const std::string &key) {
    auto it = o.find(key);
    return it == o.end() ? nullptr : &it->second;
}

bool getString(const JObject &o, const std::string &key, std::string &out) {
    const JValue *v = find(o, key);
    if (!v || v->kind != JValue::Kind::STR) return false;
    out = v->s;
    return true;
}

bool getInt(const JObject &o, const std::string &key, int &out) {
    const JValue *v = find(o, key);
    if (!v || v->kind != JValue::Kind::NUM) return false;
    if (v->n != static_cast<double>(static_cast<long long>(v->n)) || v->n < -1e9 || v->n > 1e9) return false;
    out = static_cast<int>(v->n);
    return true;
}

std::string quote(const std::string &s) {
    std::string out = "\"";
    for (char c : s) {
        if (c == '"' || c == '\\') { out += '\\'; out += c; }
        else if (c == '\n') out += "\\n";
        else if (c == '\t') out += "\\t";
        else if (c == '\r') out += "\\r";
        else if (static_cast<unsigned char>(c) < 0x20) out += ' ';
        else out += c;
    }
    return out + "\"";
}

// ------------------------------------------------------------------- the game

const char *COLOURS[] = {"Blue", "Red", "Orange", "Yellow"};

// the course project's campus layout (src/layout.txt): resource id + dice value per tile
const int CLASSIC_LAYOUT[19][2] = {{0, 3}, {1, 10}, {3, 5}, {1, 4}, {5, 7}, {3, 10}, {2, 11},
                                   {0, 3}, {3, 8},  {0, 2}, {0, 6}, {1, 8}, {4, 12}, {1, 5},
                                   {4, 11}, {2, 4}, {4, 6}, {2, 9}, {2, 9}};

struct Session {
    std::unique_ptr<GameEngine> engine;
    std::vector<std::unique_ptr<BotPlayer>> bots;
    std::vector<Player *> players; // nullptr = human
    std::vector<std::string> humans;
    std::string boardKind;
    unsigned seed = 0;
    std::string difficulty = "normal";
};

std::mutex gameMutex;
Session session; // engine == nullptr until /api/new-game

std::string error(const std::string &code, const std::string &message) {
    return "{\"ok\":false,\"error\":{\"code\":" + quote(code) + ",\"message\":" + quote(message) + "}}";
}

std::string humansJson() {
    std::string humans = "[";
    for (std::size_t i = 0; i < session.humans.size(); ++i)
        humans += (i ? "," : "") + quote(session.humans[i]);
    return humans + "]";
}

std::string stateJson() {
    return "\"state\":" + session.engine->toJson() + ",\"humans\":" + humansJson() +
           ",\"seed\":" + std::to_string(session.seed) + ",\"board\":" + quote(session.boardKind) +
           ",\"difficulty\":" + quote(session.difficulty);
}

WebResponse reply(int status, std::string body) {
    WebResponse r;
    r.status = status;
    r.body = std::move(body);
    return r;
}

// error body that also carries the current state, so the UI can resync
WebResponse replyEngineError(int status, const std::string &code, const std::string &message) {
    std::string body = error(code, message);
    body.pop_back(); // drop the closing brace
    return reply(status, body + "," + stateJson() + "}");
}

bool isHumanTurn() {
    int who = session.engine->deciderIndex();
    return !session.players[who];
}

// replace the running game: bots for every colour that is not human
void installSession(std::unique_ptr<GameEngine> engine, const std::vector<bool> &isHuman, unsigned seed,
                    const std::string &boardKind, const std::string &difficulty) {
    session = Session{};
    session.engine = std::move(engine);
    session.seed = seed;
    session.boardKind = boardKind;
    session.difficulty = difficulty;
    session.engine->setChooseDiscards(true); // after a 7 the owners pick which cards to drop
    const Difficulty level = difficulty == "easy" ? Difficulty::EASY : difficulty == "hard" ? Difficulty::HARD : Difficulty::NORMAL;
    for (int i = 0; i < 4; ++i) {
        session.bots.push_back(std::make_unique<BotPlayer>(i, level));
        session.players.push_back(isHuman[i] ? nullptr : session.bots.back().get());
        if (isHuman[i]) session.humans.push_back(COLOURS[i]);
    }
}

// reads "humans" (default just Blue) and "board" (default random) from a request body
std::optional<WebResponse> readRoster(const JObject &body, std::vector<bool> &isHuman, std::string &boardKind, std::string &difficulty) {
    std::vector<std::string> humans = {"Blue"};
    if (const JValue *h = find(body, "humans")) {
        if (h->kind != JValue::Kind::ARR) return reply(400, error("BAD_REQUEST", "humans must be an array of colours"));
        humans = h->arr;
    }
    isHuman.assign(4, false);
    for (const std::string &name : humans) {
        bool known = false;
        for (int i = 0; i < 4; ++i) if (name == COLOURS[i]) { known = true; isHuman[i] = true; }
        if (!known) return reply(400, error("BAD_REQUEST", "unknown colour: " + name));
    }
    difficulty = "normal";
    getString(body, "difficulty", difficulty);
    if (difficulty != "easy" && difficulty != "normal" && difficulty != "hard") {
        return reply(400, error("BAD_REQUEST", "difficulty must be \"easy\", \"normal\" or \"hard\""));
    }
    boardKind = "random";
    getString(body, "board", boardKind);
    if (boardKind != "random" && boardKind != "classic") {
        return reply(400, error("BAD_REQUEST", "board must be \"random\" or \"classic\""));
    }
    return std::nullopt;
}

// the game as a downloadable save: the engine's text plus who was human
WebResponse handleSave() {
    if (!session.engine) return reply(404, error("NO_GAME", "start a game first"));
    if (session.engine->phase() == Phase::SETUP) {
        return reply(409, error("SETUP_NOT_FINISHED", "Finish placing your starting basements before saving."));
    }
    return reply(200, "{\"ok\":true,\"save\":" + quote(session.engine->saveString()) + ",\"humans\":" + humansJson() +
                          ",\"seed\":" + std::to_string(session.seed) + ",\"board\":" + quote(session.boardKind) +
                          ",\"difficulty\":" + quote(session.difficulty) + "}");
}

WebResponse handleLoad(const std::string &text) {
    JObject body;
    if (!JsonReader{text}.parse(body)) return reply(400, error("BAD_REQUEST", "body must be a flat JSON object"));
    std::string save;
    if (!getString(body, "save", save)) return reply(400, error("BAD_REQUEST", "missing \"save\""));

    std::vector<bool> isHuman;
    std::string boardKind, difficulty;
    if (auto bad = readRoster(body, isHuman, boardKind, difficulty)) return *bad;
    unsigned seed = 0;
    int seedIn;
    if (getInt(body, "seed", seedIn) && seedIn >= 0) seed = static_cast<unsigned>(seedIn);

    std::unique_ptr<GameEngine> engine;
    try {
        engine = std::make_unique<GameEngine>(GameEngine::fromSave(save));
    } catch (const std::exception &e) {
        return reply(400, error("BAD_SAVE", std::string{"that save could not be read: "} + e.what()));
    }
    installSession(std::move(engine), isHuman, seed, boardKind, difficulty);
    return reply(200, "{\"ok\":true,\"events\":[]," + stateJson() + "}");
}

WebResponse handleNewGame(const std::string &text) {
    JObject body;
    if (!text.empty() && !JsonReader{text}.parse(body)) {
        return reply(400, error("BAD_REQUEST", "body must be a flat JSON object"));
    }

    std::vector<bool> isHuman;
    std::string boardKind, difficulty;
    if (auto bad = readRoster(body, isHuman, boardKind, difficulty)) return *bad;

    unsigned seed = std::random_device{}();
    int seedIn;
    if (find(body, "seed")) {
        if (!getInt(body, "seed", seedIn) || seedIn < 0) return reply(400, error("BAD_REQUEST", "seed must be a non-negative integer"));
        seed = static_cast<unsigned>(seedIn);
    }

    seedRNG(seed);
    std::unique_ptr<GameEngine> engine;
    if (boardKind == "random") {
        RandomSetup setup;
        engine = std::make_unique<GameEngine>(setup.createBoard());
    } else {
        std::vector<ResourceType> resources;
        std::vector<int> values;
        for (const auto &t : CLASSIC_LAYOUT) {
            resources.push_back(static_cast<ResourceType>(t[0]));
            values.push_back(t[1]);
        }
        engine = std::make_unique<GameEngine>(Board{resources, values});
    }

    installSession(std::move(engine), isHuman, seed, boardKind, difficulty);
    return reply(200, "{\"ok\":true,\"events\":[]," + stateJson() + "}");
}

bool needResource(const JObject &body, const char *key, ResourceType &out) {
    std::string name;
    if (!getString(body, key, name)) return false;
    auto r = resourceFromString(name);
    if (!r || *r == ResourceType::PARK) return false;
    out = *r;
    return true;
}

WebResponse handleCommand(const std::string &text) {
    JObject body;
    if (!JsonReader{text}.parse(body)) {
        return reply(400, error("BAD_REQUEST", "body must be a flat JSON object"));
    }
    std::string typeName;
    if (!getString(body, "type", typeName)) return reply(400, error("BAD_REQUEST", "missing \"type\""));
    auto type = commandTypeFromString(typeName);
    if (!type) return reply(400, error("BAD_REQUEST", "unknown command type: " + typeName));

    if (!session.engine) return reply(404, error("NO_GAME", "start a game first"));
    if (session.engine->phase() == Phase::GAME_OVER) return replyEngineError(409, "GAME_OVER", "the game is over");
    if (!isHumanTurn()) return replyEngineError(409, "NOT_HUMAN_TURN", "it is a bot's turn; call /api/bot-step");

    Command c;
    c.type = *type;
    bool ok = true;
    switch (c.type) {
        case CommandType::PLACE_BASEMENT:
        case CommandType::MOVE_GEESE:
        case CommandType::BUILD_ROAD:
        case CommandType::BUILD_RESIDENCE:
        case CommandType::IMPROVE:
            ok = getInt(body, "number", c.number);
            break;
        case CommandType::STEAL:
            ok = getString(body, "colour", c.colour);
            break;
        case CommandType::PROPOSE_TRADE:
            ok = getString(body, "colour", c.colour) && needResource(body, "give", c.give) &&
                 needResource(body, "take", c.take);
            break;
        case CommandType::BANK_TRADE:
            ok = needResource(body, "give", c.give) && needResource(body, "take", c.take);
            break;
        case CommandType::RESPOND_TRADE: {
            const JValue *a = find(body, "accept");
            ok = a && a->kind == JValue::Kind::BOOL;
            if (ok) c.accept = a->b;
            break;
        }
        case CommandType::PLAY_YEAR_OF_PLENTY:
            ok = needResource(body, "give", c.give) && needResource(body, "take", c.take);
            break;
        case CommandType::PLAY_MONOPOLY:
            ok = needResource(body, "give", c.give);
            break;
        case CommandType::DISCARD:
            for (int r = 0; r < 5; ++r) {
                ResourceType rt = static_cast<ResourceType>(r);
                int n = 0;
                if (find(body, toString(rt).c_str()) && !getInt(body, toString(rt).c_str(), n)) ok = false;
                if (n > 0) c.cards[rt] = n;
            }
            break;
        case CommandType::ROLL_FAIR:
        case CommandType::BUY_DEV_CARD:
        case CommandType::PLAY_KNIGHT:
        case CommandType::PLAY_ROAD_BUILDING:
        case CommandType::END_TURN:
            break;
    }
    if (!ok) return reply(400, error("BAD_REQUEST", "missing or invalid fields for " + typeName));

    Outcome o = apply(*session.engine, c);
    if (!o.ok()) return replyEngineError(400, toString(o.error), message(o.error));
    return reply(200, "{\"ok\":true,\"events\":" + eventsToJson(o.events) + "," + stateJson() + "}");
}

// run exactly one bot command (the UI calls this repeatedly, pacing the animation)
WebResponse handleBotStep() {
    if (!session.engine) return reply(404, error("NO_GAME", "start a game first"));
    if (session.engine->phase() == Phase::GAME_OVER) return replyEngineError(409, "GAME_OVER", "the game is over");
    if (isHumanTurn()) return replyEngineError(409, "NOT_BOT_TURN", "waiting for a human");

    int who = session.engine->deciderIndex();
    Command c = session.players[who]->nextCommand(*session.engine);
    Outcome o = apply(*session.engine, c);
    if (!o.ok()) return replyEngineError(500, "BOT_ERROR", "a bot issued a rejected command: " + message(o.error));
    return reply(200, "{\"ok\":true,\"events\":" + eventsToJson(o.events) + "," + stateJson() + "}");
}

WebResponse route(const WebRequest &req) {
    std::lock_guard<std::mutex> lock{gameMutex};
    if (req.method == "GET" && req.path == "/api/health") return reply(200, "{\"ok\":true}");
    if (req.method == "GET" && req.path == "/api/state") {
        if (!session.engine) return reply(404, error("NO_GAME", "start a game first"));
        return reply(200, "{\"ok\":true," + stateJson() + "}");
    }
    if (req.method == "GET" && req.path == "/api/topology")
        return reply(200, "{\"ok\":true,\"topology\":" + GameEngine::topologyJson() + "}");
    if (req.method == "GET" && req.path == "/api/save") return handleSave();
    if (req.method == "POST" && req.path == "/api/load") return handleLoad(req.body);
    if (req.method == "POST" && req.path == "/api/new-game") return handleNewGame(req.body);
    if (req.method == "POST" && req.path == "/api/command") return handleCommand(req.body);
    if (req.method == "POST" && req.path == "/api/bot-step") return handleBotStep();
    return reply(404, error("NOT_FOUND", "no such endpoint: " + req.method + " " + req.path));
}

} // namespace

int main(int argc, char *argv[]) {
    int port = 8080;
    std::string webDir;
    bool open = false;
    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--port" && i + 1 < argc) port = std::atoi(argv[++i]);
        else if (arg == "--web" && i + 1 < argc) webDir = argv[++i];
        else if (arg == "--open") open = true;
        else {
            std::cerr << "usage: " << argv[0] << " [--port N] [--web DIR] [--open]" << std::endl;
            return arg == "--help" ? 0 : 1;
        }
    }
    return runWebServer(port, webDir, open, route);
}
