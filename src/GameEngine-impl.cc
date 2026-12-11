module GameEngine;

import FairDice;
import RNG;
import <algorithm>;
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
    const int BANK_RATE = 4;      // cards of one kind the bank takes for one of any other (no harbour)
    const int BONUS_POINTS = 2;   // longest road and largest army
    const int LONGEST_ROAD_MIN = 5;
    const int LARGEST_ARMY_MIN = 3;
    const int DEV_DECK[NUM_DEV_KINDS] = {14, 5, 2, 2, 2}; // knights, points, road building, plenty, monopoly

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
        case Phase::DISCARD: return "DISCARD";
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
        case EventKind::DEV_BOUGHT: return "DEV_BOUGHT";
        case EventKind::DEV_PLAYED: return "DEV_PLAYED";
        case EventKind::LONGEST_ROAD: return "LONGEST_ROAD";
        case EventKind::LARGEST_ARMY: return "LARGEST_ARMY";
    }
    return "";
}

std::string toString(DevCard c) {
    switch (c) {
        case DevCard::KNIGHT: return "KNIGHT";
        case DevCard::VICTORY_POINT: return "VICTORY_POINT";
        case DevCard::ROAD_BUILDING: return "ROAD_BUILDING";
        case DevCard::YEAR_OF_PLENTY: return "YEAR_OF_PLENTY";
        case DevCard::MONOPOLY: return "MONOPOLY";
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
    hands_.assign(NUM_BUILDERS, DevHand{});
    deck_.clear();
    deckReady_ = false;
    longestHolder_ = armyHolder_ = -1;
    freeRoads_ = 0;
    devPlayed_ = false;
    afterGeese_ = Phase::ACTION;
}

// the deck is shuffled the first time it is needed, so games that never touch it
// leave the shared random sequence alone
void GameEngine::ensureDeck() {
    if (deckReady_) return;
    deck_.clear();
    for (int k = 0; k < NUM_DEV_KINDS; ++k)
        for (int i = 0; i < DEV_DECK[k]; ++i) deck_.push_back(static_cast<DevCard>(k));
    for (int i = static_cast<int>(deck_.size()) - 1; i > 0; --i) std::swap(deck_[i], deck_[randomInt(0, i)]);
    deckReady_ = true;
}

int GameEngine::publicPoints(int i) const {
    return builders_[i]->getPoints() + (longestHolder_ == i ? BONUS_POINTS : 0) + (armyHolder_ == i ? BONUS_POINTS : 0);
}

int GameEngine::totalPoints(int i) const {
    return publicPoints(i) + hands_[i].cards[static_cast<int>(DevCard::VICTORY_POINT)];
}

int GameEngine::devCardCount(int i) const {
    int n = 0;
    for (int k = 0; k < NUM_DEV_KINDS; ++k) n += hands_[i].cards[k];
    return n;
}

bool GameEngine::canPlay(DevCard c) const {
    int k = static_cast<int>(c), who = activeIndex();
    return !devPlayed_ && hands_[who].cards[k] - hands_[who].fresh[k] > 0;
}

// longest road and largest army can change hands after any build or knight
void GameEngine::refreshBonuses(Outcome &o) {
    int len[NUM_BUILDERS], maxLen = 0;
    for (int i = 0; i < NUM_BUILDERS; ++i) { len[i] = board_.longestRoad(*builders_[i]); maxLen = std::max(maxLen, len[i]); }
    int holder = -1;
    if (maxLen >= LONGEST_ROAD_MIN) {
        if (longestHolder_ >= 0 && len[longestHolder_] == maxLen) holder = longestHolder_;
        else {
            int count = 0;
            for (int i = 0; i < NUM_BUILDERS; ++i) if (len[i] == maxLen) { ++count; holder = i; }
            if (count != 1) holder = -1; // a tie that nobody already held
        }
    }
    if (holder != longestHolder_) {
        int prev = longestHolder_;
        longestHolder_ = holder;
        if (holder >= 0) {
            Event e = makeEvent(EventKind::LONGEST_ROAD, builders_[holder]->getColour(), maxLen);
            if (prev >= 0) e.other = builders_[prev]->getColour();
            o.events.push_back(std::move(e));
        }
    }
    int army = armyHolder_;
    for (int i = 0; i < NUM_BUILDERS; ++i) {
        if (hands_[i].knights < LARGEST_ARMY_MIN) continue;
        if (army < 0 || hands_[i].knights > hands_[army].knights) army = i;
    }
    if (army != armyHolder_) {
        int prev = armyHolder_;
        armyHolder_ = army;
        Event e = makeEvent(EventKind::LARGEST_ARMY, builders_[army]->getColour(), hands_[army].knights);
        if (prev >= 0) e.other = builders_[prev]->getColour();
        o.events.push_back(std::move(e));
    }
}

Outcome GameEngine::afterBuild(Outcome o) {
    refreshBonuses(o);
    return checkWin(std::move(o));
}

Builder *GameEngine::byColour(const std::string &colour) {
    for (const auto &b : builders_) if (b->getColour() == colour) return b.get();
    return nullptr;
}

int GameEngine::activeIndex() const {
    return phase_ == Phase::SETUP ? SETUP_ORDER[setupStep] : curTurn;
}

int GameEngine::deciderIndex() const {
    if (phase_ == Phase::DISCARD) {
        for (int i = 0; i < NUM_BUILDERS; ++i) if (owed_[i] > 0) return i;
    }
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
        afterGeese_ = Phase::ACTION;
        if (chooseDiscards_) {
            // builders holding too many cards must choose which half to drop
            bool any = false;
            for (int i = 0; i < NUM_BUILDERS; ++i) {
                int total = builders_[i]->totalResources();
                owed_[i] = total >= DISCARD_LIMIT ? total / 2 : 0;
                any = any || owed_[i] > 0;
            }
            if (any) {
                phase_ = Phase::DISCARD;
                return o;
            }
            phase_ = Phase::MOVE_GEESE;
            return o;
        }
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
        afterGeese_ = Phase::ACTION;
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

Outcome GameEngine::discard(const std::map<ResourceType, int> &cards) {
    if (phase_ != Phase::DISCARD) return fail(Error::WRONG_PHASE);
    const int who = deciderIndex();
    Builder &b = *builders_[who];
    int sum = 0;
    for (const auto &[r, n] : cards) {
        if (n < 0) return fail(Error::INVALID_ARGUMENT);
        if (b.getResource(r) < n) return fail(Error::INSUFFICIENT_RESOURCES);
        sum += n;
    }
    if (sum != owed_[who]) return fail(Error::INVALID_ARGUMENT);
    Event e = makeEvent(EventKind::LOST_TO_GEESE, b.getColour(), sum);
    for (const auto &[r, n] : cards) {
        if (n == 0) continue;
        b.loseResource(r, n);
        e.resources[r] += n;
    }
    owed_[who] = 0;
    Outcome o;
    o.events.push_back(std::move(e));
    bool more = false;
    for (int i = 0; i < NUM_BUILDERS; ++i) more = more || owed_[i] > 0;
    if (!more) phase_ = Phase::MOVE_GEESE;
    return o;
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
        phase_ = afterGeese_;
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
    phase_ = afterGeese_;
    return o;
}

// after a build that can add points
Outcome GameEngine::checkWin(Outcome o) {
    Builder &me = active();
    if (totalPoints(activeIndex()) >= WIN_POINTS) {
        phase_ = Phase::GAME_OVER;
        winner_ = me.getColour();
        o.events.push_back(makeEvent(EventKind::GAME_WON, winner_));
    }
    return o;
}

Outcome GameEngine::buildRoad(int edge) {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    Builder &me = active();
    bool free = freeRoads_ > 0;
    Error err = toError(board_.buildRoad(edge, me, free));
    if (err != Error::NONE) return fail(err);
    if (free && (--freeRoads_ > 0) && board_.legalRoadEdges(me).empty()) freeRoads_ = 0;
    Outcome o;
    o.events.push_back(makeEvent(EventKind::BUILT_ROAD, me.getColour(), edge));
    return afterBuild(std::move(o));
}

Outcome GameEngine::buildResidence(int vertex) {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    Builder &me = active();
    Error err = toError(board_.buildResidence(vertex, me));
    if (err != Error::NONE) return fail(err);
    Outcome o;
    o.events.push_back(makeEvent(EventKind::BUILT_RESIDENCE, me.getColour(), vertex));
    return afterBuild(std::move(o));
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
    ++offersThisTurn_;
    lastOffer_[activeIndex()] = turnsPlayed_;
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
    const int rate = board_.bankRate(me, give);
    if (!me.canAfford({{give, rate}})) return fail(Error::INSUFFICIENT_RESOURCES);
    me.loseResource(give, rate);
    me.gainResource(take, 1);
    Event e = makeEvent(EventKind::BANK_TRADED, me.getColour());
    e.resources[give] = rate;
    e.requested[take] = 1;
    Outcome o;
    o.events.push_back(std::move(e));
    return o;
}

Outcome GameEngine::buyDevCard() {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    ensureDeck();
    if (deck_.empty()) return fail(Error::INVALID_ARGUMENT);
    Builder &me = active();
    if (!me.canAfford(DEV_COST)) return fail(Error::INSUFFICIENT_RESOURCES);
    for (const auto &[type, amount] : DEV_COST) me.loseResource(type, amount);
    DevCard card = deck_.back();
    deck_.pop_back();
    DevHand &h = hands_[activeIndex()];
    ++h.cards[static_cast<int>(card)];
    ++h.fresh[static_cast<int>(card)];
    Outcome o;
    o.events.push_back(makeEvent(EventKind::DEV_BOUGHT, me.getColour(), static_cast<int>(deck_.size())));
    return checkWin(std::move(o)); // a point card can finish the game
}

Outcome GameEngine::playKnight() {
    if (phase_ != Phase::ROLL && phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    if (!canPlay(DevCard::KNIGHT)) return fail(devPlayed_ ? Error::WRONG_PHASE : Error::INVALID_ARGUMENT);
    DevHand &h = hands_[activeIndex()];
    --h.cards[static_cast<int>(DevCard::KNIGHT)];
    ++h.knights;
    devPlayed_ = true;
    afterGeese_ = phase_;
    phase_ = Phase::MOVE_GEESE;
    Outcome o;
    o.events.push_back(makeEvent(EventKind::DEV_PLAYED, active().getColour(), static_cast<int>(DevCard::KNIGHT)));
    refreshBonuses(o);
    return checkWin(std::move(o));
}

Outcome GameEngine::playRoadBuilding() {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    if (!canPlay(DevCard::ROAD_BUILDING)) return fail(devPlayed_ ? Error::WRONG_PHASE : Error::INVALID_ARGUMENT);
    if (board_.legalRoadEdges(active()).empty()) return fail(Error::INVALID_LOCATION);
    --hands_[activeIndex()].cards[static_cast<int>(DevCard::ROAD_BUILDING)];
    devPlayed_ = true;
    freeRoads_ = 2;
    Outcome o;
    o.events.push_back(makeEvent(EventKind::DEV_PLAYED, active().getColour(), static_cast<int>(DevCard::ROAD_BUILDING)));
    return o;
}

Outcome GameEngine::playYearOfPlenty(ResourceType first, ResourceType second) {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    if (!isPlayable(first) || !isPlayable(second)) return fail(Error::INVALID_ARGUMENT);
    if (!canPlay(DevCard::YEAR_OF_PLENTY)) return fail(devPlayed_ ? Error::WRONG_PHASE : Error::INVALID_ARGUMENT);
    --hands_[activeIndex()].cards[static_cast<int>(DevCard::YEAR_OF_PLENTY)];
    devPlayed_ = true;
    Builder &me = active();
    me.gainResource(first, 1);
    me.gainResource(second, 1);
    Event e = makeEvent(EventKind::DEV_PLAYED, me.getColour(), static_cast<int>(DevCard::YEAR_OF_PLENTY));
    e.resources[first] += 1;
    e.resources[second] += 1;
    Outcome o;
    o.events.push_back(std::move(e));
    return o;
}

Outcome GameEngine::playMonopoly(ResourceType resource) {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    if (!isPlayable(resource)) return fail(Error::INVALID_ARGUMENT);
    if (!canPlay(DevCard::MONOPOLY)) return fail(devPlayed_ ? Error::WRONG_PHASE : Error::INVALID_ARGUMENT);
    --hands_[activeIndex()].cards[static_cast<int>(DevCard::MONOPOLY)];
    devPlayed_ = true;
    Builder &me = active();
    int total = 0;
    for (const auto &b : builders_) {
        if (b.get() == &me) continue;
        int n = b->getResource(resource);
        b->loseResource(resource, n);
        total += n;
    }
    me.gainResource(resource, total);
    Event e = makeEvent(EventKind::DEV_PLAYED, me.getColour(), static_cast<int>(DevCard::MONOPOLY));
    e.resources[resource] = total;
    Outcome o;
    o.events.push_back(std::move(e));
    return o;
}

Outcome GameEngine::endTurn() {
    if (phase_ != Phase::ACTION) return fail(Error::WRONG_PHASE);
    Event e = makeEvent(EventKind::TURN_ENDED, active().getColour());
    for (auto &h : hands_) for (int k = 0; k < NUM_DEV_KINDS; ++k) h.fresh[k] = 0; // bought cards can be played from now on
    devPlayed_ = false;
    freeRoads_ = 0;
    offersThisTurn_ = 0;
    ++turnsPlayed_;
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
    for (int &n : owed_) n = 0;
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

// names of the cards the active builder may play right now
static std::string playableJson(const GameEngine &e, bool afterRoll, const std::vector<int> &hand, const std::vector<int> &fresh, bool devPlayed) {
    std::string out = "[";
    bool first = true;
    for (int k = 0; k < NUM_DEV_KINDS; ++k) {
        DevCard c = static_cast<DevCard>(k);
        if (devPlayed || c == DevCard::VICTORY_POINT || hand[k] - fresh[k] <= 0) continue;
        if (!afterRoll && c != DevCard::KNIGHT) continue; // only a knight before the roll
        (void)e;
        out += (first ? "" : ",") + quote(toString(c));
        first = false;
    }
    return out + "]";
}

std::string GameEngine::legalJson() const {
    const Builder &me = *builders_[deciderIndex()];
    switch (phase_) {
        case Phase::SETUP:
            return "{\"vertices\":" + intsJson(board_.legalResidenceSpots(me, true)) + "}";
        case Phase::ROLL: {
            const DevHand &h = hands_[activeIndex()];
            std::vector<int> hand(h.cards, h.cards + NUM_DEV_KINDS), fresh(h.fresh, h.fresh + NUM_DEV_KINDS);
            return "{\"roll\":true,\"play\":" + playableJson(*this, false, hand, fresh, devPlayed_) + "}";
        }
        case Phase::MOVE_GEESE: {
            std::vector<int> tiles;
            for (int t = 0; t < NUM_TILES; ++t) if (t != board_.getGeeseTile()) tiles.push_back(t);
            return "{\"tiles\":" + intsJson(tiles) + "}";
        }
        case Phase::DISCARD:
            return "{\"discard\":" + std::to_string(owed_[deciderIndex()]) + "}";
        case Phase::STEAL:
            return "{\"victims\":" + stringsJson(victims_) + "}";
        case Phase::TRADE_RESPONSE:
            return "{\"respond\":true}";
        case Phase::GAME_OVER:
            return "{}";
        case Phase::ACTION: {
            std::vector<int> residences, roads, improve;
            if (me.canAfford(BASEMENT_COST)) residences = board_.legalResidenceSpots(me, false);
            if (freeRoads_ > 0 || me.canAfford(ROAD_COST)) roads = board_.legalRoadEdges(me);
            for (const auto &[v, type] : board_.residencesOf(me)) {
                if (type == 'T') continue;
                if (me.canAfford(type == 'B' ? HOUSE_COST : TOWER_COST)) improve.push_back(v);
            }
            std::vector<std::string> bank, partners;
            std::string rates = "{";
            for (int r = 0; r < 5; ++r) {
                ResourceType t = static_cast<ResourceType>(r);
                int rate = board_.bankRate(me, t);
                rates += (r ? "," : "") + quote(toString(t)) + ":" + std::to_string(rate);
                if (me.getResource(t) >= rate) bank.push_back(toString(t));
            }
            rates += "}";
            const DevHand &h = hands_[activeIndex()];
            std::vector<int> hand(h.cards, h.cards + NUM_DEV_KINDS), fresh(h.fresh, h.fresh + NUM_DEV_KINDS);
            bool canBuy = me.canAfford(DEV_COST) && (!deckReady_ || !deck_.empty());
            for (const auto &b : builders_) if (b.get() != &me) partners.push_back(b->getColour());
            return "{\"residences\":" + intsJson(residences) + ",\"roads\":" + intsJson(roads) +
                   ",\"improve\":" + intsJson(improve) + ",\"bank\":" + stringsJson(bank) +
                   ",\"tradePartners\":" + stringsJson(partners) + ",\"bankRates\":" + rates +
                   ",\"devBuy\":" + (canBuy ? "true" : "false") + ",\"play\":" + playableJson(*this, true, hand, fresh, devPlayed_) +
                   ",\"freeRoads\":" + std::to_string(freeRoads_) + ",\"endTurn\":true}";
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
    // development cards: the deck (if it has been shuffled) and each builder's hand
    out << "dev " << (deckReady_ ? 1 : 0) << " " << deck_.size();
    for (DevCard c : deck_) out << " " << static_cast<int>(c);
    out << "\n";
    for (const DevHand &h : hands_) {
        for (int k = 0; k < NUM_DEV_KINDS; ++k) out << h.cards[k] << " ";
        out << h.knights << "\n";
    }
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
    std::string tag;
    if (in >> tag && tag == "dev") {
        int ready, n;
        if (!(in >> ready >> n) || n < 0 || n > 25) throw std::runtime_error{"saved game has an invalid deck"};
        e.deckReady_ = ready != 0;
        for (int i = 0; i < n; ++i) {
            int c;
            if (!(in >> c) || c < 0 || c >= NUM_DEV_KINDS) throw std::runtime_error{"saved game has an invalid deck"};
            e.deck_.push_back(static_cast<DevCard>(c));
        }
        for (DevHand &h : e.hands_) {
            for (int k = 0; k < NUM_DEV_KINDS; ++k) if (!(in >> h.cards[k]) || h.cards[k] < 0) throw std::runtime_error{"saved game has invalid cards"};
            if (!(in >> h.knights) || h.knights < 0) throw std::runtime_error{"saved game has invalid cards"};
        }
    }
    Outcome quiet;
    e.refreshBonuses(quiet); // who holds the longest road / largest army follows from the board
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
      << ",\"tower\":" << resourcesJson(TOWER_COST) << ",\"devCard\":" << resourcesJson(DEV_COST)
      << ",\"bankRate\":" << BANK_RATE << "}";
    j << ",\"winner\":" << (winner_.empty() ? "null" : quote(winner_));
    j << ",\"geese\":" << board_.getGeeseTile();
    j << ",\"longestRoad\":" << (longestHolder_ < 0 ? "null" : quote(builders_[longestHolder_]->getColour()));
    j << ",\"largestArmy\":" << (armyHolder_ < 0 ? "null" : quote(builders_[armyHolder_]->getColour()));
    j << ",\"devDeck\":" << (deckReady_ ? static_cast<int>(deck_.size()) : 25) << ",\"freeRoads\":" << freeRoads_;
    j << ",\"ports\":[";
    for (std::size_t i = 0; i < board_.ports().size(); ++i) {
        const Port &p = board_.ports()[i];
        j << (i ? "," : "") << "{\"edge\":" << p.edge << ",\"a\":" << p.a << ",\"b\":" << p.b << ",\"rate\":" << p.rate
          << ",\"resource\":" << (p.resource < 0 ? std::string{"null"} : quote(toString(static_cast<ResourceType>(p.resource)))) << "}";
    }
    j << "]";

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
          << ",\"points\":" << publicPoints(i) << ",\"hiddenPoints\":" << hands_[i].cards[static_cast<int>(DevCard::VICTORY_POINT)]
          << ",\"roadLength\":" << board_.longestRoad(b) << ",\"knights\":" << hands_[i].knights
          << ",\"devCount\":" << devCardCount(i) << ",\"devCards\":{";
        for (int k = 0; k < NUM_DEV_KINDS; ++k) j << (k ? "," : "") << quote(toString(static_cast<DevCard>(k))) << ":" << hands_[i].cards[k];
        j << "},\"resources\":{";
        for (int r = 0; r < 5; ++r) {
            j << (r ? "," : "") << quote(toString(static_cast<ResourceType>(r))) << ":"
              << b.getResource(static_cast<ResourceType>(r));
        }
        j << "}}";
    }
    j << "]}";
    return j.str();
}
