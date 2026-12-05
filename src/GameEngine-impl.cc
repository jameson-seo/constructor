module GameEngine;

import FairDice;
import Tile;
import Vertex;
import Edge;
import Road;
import <sstream>;
import <stdexcept>;
import <utility>;

namespace {
    const std::string COLOURS[] = {"Blue", "Red", "Orange", "Yellow"};
    const int NUM_BUILDERS = 4;
    const int SETUP_ORDER[] = {0, 1, 2, 3, 3, 2, 1, 0}; // B-R-O-Y-Y-O-R-B
    const int WIN_POINTS = 10;
    const int DISCARD_LIMIT = 10; // holding this many on a 7 loses half
    const int BANK_RATE = 4;      // cards of one kind the bank takes for one of any other

    Event makeEvent(EventKind kind, std::string colour = "", int number = -1) {
        Event e;
        e.kind = kind;
        e.colour = std::move(colour);
        e.number = number;
        return e;
    }

    Outcome fail(Error err) {
        Outcome o;
        o.error = err;
        return o;
    }

    Error toError(BuildResult r) {
        switch (r) {
            case BuildResult::OK: return Error::NONE;
            case BuildResult::CANNOT_BUILD_HERE: return Error::INVALID_LOCATION;
            case BuildResult::NOT_ENOUGH_RESOURCES: return Error::INSUFFICIENT_RESOURCES;
        }
        return Error::INVALID_ARGUMENT;
    }

    bool isPlayable(ResourceType t) { return t != ResourceType::PARK; }

    std::string quote(const std::string &s) {
        std::string out = "\"";
        for (char c : s) {
            if (c == '"' || c == '\\') { out += '\\'; out += c; }
            else if (c == '\n') out += "\\n";
            else if (static_cast<unsigned char>(c) < 0x20) out += ' ';
            else out += c;
        }
        return out + "\"";
    }

    std::string resourcesJson(const std::map<ResourceType, int> &m) {
        std::string out = "{";
        bool first = true;
        for (const auto &[type, amount] : m) {
            out += (first ? "" : ",") + quote(toString(type)) + ":" + std::to_string(amount);
            first = false;
        }
        return out + "}";
    }

    template <typename It> std::string intsJson(It begin, It end) {
        std::string out = "[";
        for (It it = begin; it != end; ++it) out += (it == begin ? "" : ",") + std::to_string(*it);
        return out + "]";
    }

    std::string intsJson(const std::vector<int> &v) { return intsJson(v.begin(), v.end()); }

    std::string stringsJson(const std::vector<std::string> &v) {
        std::string out = "[";
        for (std::size_t i = 0; i < v.size(); ++i) out += (i ? "," : "") + quote(v[i]);
        return out + "]";
    }

    // parses the 19 "resource value" pairs of a layout / save file
    Board readLayout(std::istream &in) {
        std::vector<ResourceType> resources;
        std::vector<int> values;
        for (int t = 0; t < NUM_TILES; ++t) {
            int r, v;
            if (!(in >> r >> v) || r < 0 || r > 5) {
                throw std::runtime_error{"saved game has a malformed board"};
            }
            resources.push_back(static_cast<ResourceType>(r));
            values.push_back(v);
        }
        return Board{resources, values};
    }
}

std::string toString(Phase p) {
    switch (p) {
        case Phase::SETUP: return "SETUP";
        case Phase::ROLL: return "ROLL";
        case Phase::MOVE_GEESE: return "MOVE_GEESE";
        case Phase::STEAL: return "STEAL";
        case Phase::ACTION: return "ACTION";
        case Phase::TRADE_RESPONSE: return "TRADE_RESPONSE";
        case Phase::GAME_OVER: return "GAME_OVER";
    }
    return "";
}

std::string toString(EventKind k) {
    switch (k) {
        case EventKind::ROLLED: return "ROLLED";
        case EventKind::GAINED: return "GAINED";
        case EventKind::NO_GAIN: return "NO_GAIN";
        case EventKind::LOST_TO_GEESE: return "LOST_TO_GEESE";
        case EventKind::GEESE_MOVED: return "GEESE_MOVED";
        case EventKind::NO_VICTIM: return "NO_VICTIM";
        case EventKind::VICTIMS: return "VICTIMS";
        case EventKind::STOLE: return "STOLE";
        case EventKind::BUILT_ROAD: return "BUILT_ROAD";
        case EventKind::BUILT_RESIDENCE: return "BUILT_RESIDENCE";
        case EventKind::IMPROVED: return "IMPROVED";
        case EventKind::TRADE_OFFERED: return "TRADE_OFFERED";
        case EventKind::TRADE_ACCEPTED: return "TRADE_ACCEPTED";
        case EventKind::TRADE_DECLINED: return "TRADE_DECLINED";
        case EventKind::BANK_TRADED: return "BANK_TRADED";
        case EventKind::TURN_ENDED: return "TURN_ENDED";
        case EventKind::GAME_WON: return "GAME_WON";
    }
    return "";
}

std::string toString(Error e) {
    switch (e) {
        case Error::NONE: return "NONE";
        case Error::WRONG_PHASE: return "WRONG_PHASE";
        case Error::INVALID_LOCATION: return "INVALID_LOCATION";
        case Error::INSUFFICIENT_RESOURCES: return "INSUFFICIENT_RESOURCES";
        case Error::INVALID_ARGUMENT: return "INVALID_ARGUMENT";
    }
    return "";
}

std::string message(Error e) {
    switch (e) {
        case Error::NONE: return "";
        case Error::INVALID_LOCATION: return "You cannot build here.";
        case Error::INSUFFICIENT_RESOURCES: return "You do not have enough resources.";
        case Error::WRONG_PHASE:
        case Error::INVALID_ARGUMENT: return "Invalid command.";
    }
    return "";
}

GameEngine::GameEngine(Board board) : board_{std::move(board)} {
    freshBuilders();
}

void GameEngine::freshBuilders() {
    builders_.clear();
    for (const auto &colour : COLOURS) builders_.push_back(std::make_unique<Builder>(colour));
}

Builder *GameEngine::byColour(const std::string &colour) {
    for (const auto &b : builders_) if (b->getColour() == colour) return b.get();
    return nullptr;
}

int GameEngine::activeIndex() const {
    return phase_ == Phase::SETUP ? SETUP_ORDER[setupStep] : curTurn;
}

int GameEngine::deciderIndex() const {
    return (phase_ == Phase::TRADE_RESPONSE && pending) ? pending->to : activeIndex();
}

Builder &GameEngine::active() { return *builders_[activeIndex()]; }

const Builder &GameEngine::active() const { return *builders_[activeIndex()]; }

// ---------------------------------------------------------------- commands

Outcome GameEngine::placeBasement(int vertex) {
    if (phase_ != Phase::SETUP) return fail(Error::WRONG_PHASE);
    Builder &b = active();
    if (board_.buildResidence(vertex, b, true) != BuildResult::OK) {
        return fail(Error::INVALID_LOCATION);
    }
    if (setupStep >= 4) board_.grantInitialResources(vertex, b); // second basement pays
    Outcome o;
    o.events.push_back(makeEvent(EventKind::BUILT_RESIDENCE, b.getColour(), vertex));
    if (++setupStep == 8) {
        phase_ = Phase::ROLL;
        curTurn = 0;
    }
    return o;
}

Outcome GameEngine::roll(int value) {
    if (phase_ != Phase::ROLL) return fail(Error::WRONG_PHASE);
    if (value < 2 || value > 12) return fail(Error::INVALID_ARGUMENT);
    Outcome o;
    o.events.push_back(makeEvent(EventKind::ROLLED, active().getColour(), value));

    if (value == 7) {
        // builders holding too many cards lose half, drawn at random
        for (const auto &p : builders_) {
            int total = p->totalResources();
            if (total < DISCARD_LIMIT) continue;
            int lost = total / 2;
            Event e = makeEvent(EventKind::LOST_TO_GEESE, p->getColour(), lost);
            for (int i = 0; i < lost; ++i) e.resources[p->stealRandomResource()] += 1;
            o.events.push_back(std::move(e));
        }
        phase_ = Phase::MOVE_GEESE;
    } else {
        const Payout gained = board_.distributeResources(value);
        for (const auto &p : builders_) {
            auto it = gained.find(p->getColour());
            if (it == gained.end()) continue;
            Event e = makeEvent(EventKind::GAINED, p->getColour());
            e.resources = it->second;
            o.events.push_back(std::move(e));
        }
        if (gained.empty()) o.events.push_back(makeEvent(EventKind::NO_GAIN));
        phase_ = Phase::ACTION;
    }
    return o;
}

Outcome GameEngine::rollFair() {
    if (phase_ != Phase::ROLL) return fail(Error::WRONG_PHASE);
    FairDice dice;
    return roll(dice.roll());
}

Outcome GameEngine::moveGeese(int tile) {
    if (phase_ != Phase::MOVE_GEESE) return fail(Error::WRONG_PHASE);
    if (tile < 0 || tile >= NUM_TILES || tile == board_.getGeeseTile()) {
        return fail(Error::INVALID_ARGUMENT);
    }
    board_.moveGeese(tile);
    Builder &me = active();
    Outcome o;
    o.events.push_back(makeEvent(EventKind::GEESE_MOVED, me.getColour(), tile));

    victims_.clear();
    for (const auto &p : builders_) {
        if (p.get() == &me) continue;
        if (p->totalResources() > 0 && board_.hasResidenceOnTile(tile, *p)) {
            victims_.push_back(p->getColour());
        }
    }
    if (victims_.empty()) {
        o.events.push_back(makeEvent(EventKind::NO_VICTIM, me.getColour()));
        phase_ = Phase::ACTION;
    } else {
        Event e = makeEvent(EventKind::VICTIMS, me.getColour());
        e.list = victims_;
        o.events.push_back(std::move(e));
        phase_ = Phase::STEAL;
    }
    return o;
}

Outcome GameEngine::steal(const std::string &colour) {
    if (phase_ != Phase::STEAL) return fail(Error::WRONG_PHASE);
    Builder *victim = nullptr;
    for (const auto &v : victims_) if (v == colour) victim = byColour(v);
    if (!victim) return fail(Error::INVALID_ARGUMENT);

    ResourceType stolen = victim->stealRandomResource();
    Builder &me = active();
    me.gainResource(stolen, 1);
    Event e = makeEvent(EventKind::STOLE, me.getColour());
    e.other = victim->getColour();
    e.resources[stolen] = 1;
    Outcome o;
    o.events.push_back(std::move(e));
    victims_.clear();
    phase_ = Phase::ACTION;
    return o;
}

// after a build that can add points
Outcome GameEngine::checkWin(Outcome o) {
    Builder &me = active();
    if (me.getPoints() >= WIN_POINTS) {
        phase_ = Phase::GAME_OVER;
        winner_ = me.getColour();
        o.events.push_back(makeEvent(EventKind::GAME_WON, winner_));
    }
    return o;
}

Outcome GameEngine::buildRoad(int edge) {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    Builder &me = active();
    Error err = toError(board_.buildRoad(edge, me));
    if (err != Error::NONE) return fail(err);
    Outcome o;
    o.events.push_back(makeEvent(EventKind::BUILT_ROAD, me.getColour(), edge));
    return o;
}

Outcome GameEngine::buildResidence(int vertex) {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    Builder &me = active();
    Error err = toError(board_.buildResidence(vertex, me));
    if (err != Error::NONE) return fail(err);
    Outcome o;
    o.events.push_back(makeEvent(EventKind::BUILT_RESIDENCE, me.getColour(), vertex));
    return checkWin(std::move(o));
}

Outcome GameEngine::improveResidence(int vertex) {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    Builder &me = active();
    Error err = toError(board_.improveResidence(vertex, me));
    if (err != Error::NONE) return fail(err);
    Outcome o;
    o.events.push_back(makeEvent(EventKind::IMPROVED, me.getColour(), vertex));
    return checkWin(std::move(o));
}

Outcome GameEngine::proposeTrade(const std::string &colour, ResourceType give, ResourceType take) {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    Builder &me = active();
    Builder *other = byColour(colour);
    if (!other || other == &me || !isPlayable(give) || !isPlayable(take)) {
        return fail(Error::INVALID_ARGUMENT);
    }
    if (!me.canAfford({{give, 1}}) || !other->canAfford({{take, 1}})) {
        return fail(Error::INSUFFICIENT_RESOURCES);
    }
    for (int i = 0; i < builderCount(); ++i) {
        if (builders_[i].get() == other) pending = PendingTrade{i, give, take};
    }
    Event e = makeEvent(EventKind::TRADE_OFFERED, me.getColour());
    e.other = other->getColour();
    e.resources[give] = 1;
    e.requested[take] = 1;
    Outcome o;
    o.events.push_back(std::move(e));
    phase_ = Phase::TRADE_RESPONSE;
    return o;
}

Outcome GameEngine::respondTrade(bool accept) {
    if (phase_ != Phase::TRADE_RESPONSE || !pending) return fail(Error::WRONG_PHASE);
    Builder &me = active();
    Builder &other = *builders_[pending->to];
    Event e = makeEvent(accept ? EventKind::TRADE_ACCEPTED : EventKind::TRADE_DECLINED,
                        me.getColour());
    e.other = other.getColour();
    e.resources[pending->give] = 1;
    e.requested[pending->take] = 1;
    if (accept) {
        me.loseResource(pending->give, 1);
        me.gainResource(pending->take, 1);
        other.gainResource(pending->give, 1);
        other.loseResource(pending->take, 1);
    }
    pending.reset();
    phase_ = Phase::ACTION;
    Outcome o;
    o.events.push_back(std::move(e));
    return o;
}

Outcome GameEngine::bankTrade(ResourceType give, ResourceType take) {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    if (!isPlayable(give) || !isPlayable(take) || give == take) {
        return fail(Error::INVALID_ARGUMENT);
    }
    Builder &me = active();
    if (!me.canAfford({{give, BANK_RATE}})) return fail(Error::INSUFFICIENT_RESOURCES);
    me.loseResource(give, BANK_RATE);
    me.gainResource(take, 1);
    Event e = makeEvent(EventKind::BANK_TRADED, me.getColour());
    e.resources[give] = BANK_RATE;
    e.requested[take] = 1;
    Outcome o;
    o.events.push_back(std::move(e));
    return o;
}

Outcome GameEngine::endTurn() {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    Event e = makeEvent(EventKind::TURN_ENDED, active().getColour());
    curTurn = (curTurn + 1) % NUM_BUILDERS;
    e.other = active().getColour();
    phase_ = Phase::ROLL;
    Outcome o;
    o.events.push_back(std::move(e));
    return o;
}

// rebuild the same tile layout with fresh builders for a new game
void GameEngine::reset() {
    std::istringstream ss{board_.layoutString()};
    board_ = readLayout(ss);
    freshBuilders();
    phase_ = Phase::SETUP;
    curTurn = 0;
    setupStep = 0;
    winner_.clear();
    victims_.clear();
    pending.reset();
}

// ----------------------------------------------------------- serialization

std::string eventsToJson(const std::vector<Event> &events) {
    std::string out = "[";
    for (std::size_t i = 0; i < events.size(); ++i) {
        const Event &e = events[i];
        out += (i ? "," : "");
        out += "{\"kind\":" + quote(toString(e.kind)) + ",\"colour\":" + quote(e.colour) +
               ",\"other\":" + quote(e.other) + ",\"number\":" + std::to_string(e.number) +
               ",\"resources\":" + resourcesJson(e.resources) +
               ",\"requested\":" + resourcesJson(e.requested) +
               ",\"list\":" + stringsJson(e.list) + "}";
    }
    return out + "]";
}

std::string GameEngine::legalJson() const {
    const Builder &me = *builders_[deciderIndex()];
    switch (phase_) {
        case Phase::SETUP:
            return "{\"vertices\":" + intsJson(board_.legalResidenceSpots(me, true)) + "}";
        case Phase::ROLL:
            return "{\"roll\":true}";
        case Phase::MOVE_GEESE: {
            std::vector<int> tiles;
            for (int t = 0; t < NUM_TILES; ++t) if (t != board_.getGeeseTile()) tiles.push_back(t);
            return "{\"tiles\":" + intsJson(tiles) + "}";
        }
        case Phase::STEAL:
            return "{\"victims\":" + stringsJson(victims_) + "}";
        case Phase::TRADE_RESPONSE:
            return "{\"respond\":true}";
        case Phase::GAME_OVER:
            return "{}";
        case Phase::ACTION: {
            std::vector<int> residences, roads, improve;
            if (me.canAfford(BASEMENT_COST)) residences = board_.legalResidenceSpots(me, false);
            if (me.canAfford(ROAD_COST)) roads = board_.legalRoadEdges(me);
            for (const auto &[v, type] : board_.residencesOf(me)) {
                if (type == 'T') continue;
                if (me.canAfford(type == 'B' ? HOUSE_COST : TOWER_COST)) improve.push_back(v);
            }
            std::vector<std::string> bank, partners;
            for (int r = 0; r < 5; ++r) {
                ResourceType t = static_cast<ResourceType>(r);
                if (me.getResource(t) >= BANK_RATE) bank.push_back(toString(t));
            }
            for (const auto &b : builders_) if (b.get() != &me) partners.push_back(b->getColour());
            return "{\"residences\":" + intsJson(residences) + ",\"roads\":" + intsJson(roads) +
                   ",\"improve\":" + intsJson(improve) + ",\"bank\":" + stringsJson(bank) +
                   ",\"tradePartners\":" + stringsJson(partners) + ",\"endTurn\":true}";
        }
    }
    return "{}";
}

std::string GameEngine::saveString() const {
    // the marker names the builder who starts after loading: the next one once
    // the active builder has already rolled this turn
    bool rolled = phase_ != Phase::ROLL && phase_ != Phase::SETUP;
    std::ostringstream out;
    out << (rolled ? (curTurn + 1) % NUM_BUILDERS : curTurn) << "\n";
    for (const auto &b : builders_) out << b->dataString() << "\n";
    out << board_.layoutString() << "\n";
    out << board_.getGeeseTile() << "\n";
    return out.str();
}

GameEngine GameEngine::fromSave(const std::string &data) {
    std::istringstream head{data};
    std::string line;
    for (int i = 0; i < 5; ++i) std::getline(head, line); // turn marker + 4 builders
    GameEngine e{readLayout(head)};

    std::istringstream in{data};
    int turn;
    if (!(in >> turn) || turn < 0 || turn >= NUM_BUILDERS) {
        throw std::runtime_error{"saved game has an invalid turn"};
    }
    e.curTurn = turn;
    std::getline(in, line);
    for (int i = 0; i < NUM_BUILDERS; ++i) {
        std::getline(in, line);
        std::istringstream ss{line};
        Builder &b = *e.builders_[i];
        for (int r = 0; r < 5; ++r) {
            int amount;
            if (!(ss >> amount) || amount < 0) {
                throw std::runtime_error{"saved game has invalid resources"};
            }
            b.gainResource(static_cast<ResourceType>(r), amount);
        }
        std::string tok;
        ss >> tok; // "r"
        try {
            while (ss >> tok && tok != "h") {
                int edge = std::stoi(tok);
                if (edge < 0 || edge >= NUM_EDGES) throw std::runtime_error{"bad edge"};
                e.board_.loadRoad(edge, b);
            }
        } catch (const std::invalid_argument &) {
            throw std::runtime_error{"saved game has an invalid road"};
        }
        int v;
        char type;
        while (ss >> v >> type) {
            if (v < 0 || v >= NUM_VERTICES || (type != 'B' && type != 'H' && type != 'T')) {
                throw std::runtime_error{"saved game has an invalid residence"};
            }
            e.board_.loadResidence(v, b, type);
        }
    }
    std::getline(in, line); // layout line, already read above
    int geese;
    if (in >> geese) {
        if (geese < 0 || geese >= NUM_TILES) throw std::runtime_error{"saved game has an invalid geese tile"};
        e.board_.moveGeese(geese);
    }
    e.phase_ = Phase::ROLL;
    e.setupStep = 8;
    return e;
}

std::string GameEngine::topologyJson() {
    std::string out = "{\"tiles\":[";
    for (int t = 0; t < NUM_TILES; ++t) {
        std::vector<int> v(Board::tileVertices(t), Board::tileVertices(t) + 6);
        out += (t ? "," : "") + intsJson(v);
    }
    out += "],\"edges\":[";
    for (int e = 0; e < NUM_EDGES; ++e) {
        std::vector<int> v(Board::edgeVertices(e), Board::edgeVertices(e) + 2);
        out += (e ? "," : "") + intsJson(v);
    }
    return out + "]}";
}

std::string GameEngine::toJson() const {
    std::ostringstream j;
    j << "{\"phase\":" << quote(toString(phase_));
    j << ",\"currentBuilder\":" << quote(active().getColour());
    j << ",\"turn\":" << curTurn;
    j << ",\"awaiting\":" << quote(builders_[deciderIndex()]->getColour());
    j << ",\"legal\":" << legalJson();
    j << ",\"costs\":{\"road\":" << resourcesJson(ROAD_COST)
      << ",\"basement\":" << resourcesJson(BASEMENT_COST)
      << ",\"house\":" << resourcesJson(HOUSE_COST)
      << ",\"tower\":" << resourcesJson(TOWER_COST) << ",\"bankRate\":" << BANK_RATE << "}";
    j << ",\"winner\":" << (winner_.empty() ? "null" : quote(winner_));
    j << ",\"geese\":" << board_.getGeeseTile();

    j << ",\"victims\":[";
    for (std::size_t i = 0; i < victims_.size(); ++i) j << (i ? "," : "") << quote(victims_[i]);
    j << "]";

    j << ",\"pendingTrade\":";
    if (pending) {
        j << "{\"from\":" << quote(active().getColour())
          << ",\"to\":" << quote(builders_[pending->to]->getColour())
          << ",\"give\":" << quote(toString(pending->give))
          << ",\"take\":" << quote(toString(pending->take)) << "}";
    } else {
        j << "null";
    }

    j << ",\"tiles\":[";
    for (int t = 0; t < NUM_TILES; ++t) {
        const Tile &tile = board_.getTile(t);
        bool park = tile.getResource() == ResourceType::PARK;
        j << (t ? "," : "") << "{\"id\":" << t
          << ",\"resource\":" << quote(toString(tile.getResource()))
          << ",\"value\":" << (park ? std::string{"null"} : std::to_string(tile.getValue())) << "}";
    }
    j << "]";

    j << ",\"vertices\":[";
    bool first = true;
    for (int v = 0; v < NUM_VERTICES; ++v) {
        const Residence *res = board_.getVertex(v).getResidence();
        if (!res) continue;
        j << (first ? "" : ",") << "{\"id\":" << v
          << ",\"owner\":" << quote(res->getOwner()->getColour())
          << ",\"type\":" << quote(std::string{res->getType()}) << "}";
        first = false;
    }
    j << "]";

    j << ",\"roads\":[";
    first = true;
    for (int e = 0; e < NUM_EDGES; ++e) {
        const Road *road = board_.getEdge(e).getRoad();
        if (!road) continue;
        j << (first ? "" : ",") << "{\"id\":" << e
          << ",\"owner\":" << quote(road->getOwner()->getColour()) << "}";
        first = false;
    }
    j << "]";

    j << ",\"builders\":[";
    for (int i = 0; i < builderCount(); ++i) {
        const Builder &b = *builders_[i];
        j << (i ? "," : "") << "{\"colour\":" << quote(b.getColour())
          << ",\"points\":" << b.getPoints() << ",\"resources\":{";
        for (int r = 0; r < 5; ++r) {
            j << (r ? "," : "") << quote(toString(static_cast<ResourceType>(r))) << ":"
              << b.getResource(static_cast<ResourceType>(r));
        }
        j << "}}";
    }
    j << "]}";
    return j.str();
}
