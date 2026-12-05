// Unit tests for the I/O-free GameEngine. Built and run by tests/run.sh.
import GameEngine;
import Board;
import Builder;
import ResourceType;
import RNG;
import Player;
import <iostream>;
import <fstream>;
import <sstream>;
import <string>;
import <vector>;

namespace {

int checks = 0, failures = 0;

#define CHECK(cond)                                                          \
    do {                                                                     \
        ++checks;                                                            \
        if (!(cond)) {                                                       \
            ++failures;                                                      \
            std::cerr << "FAIL line " << __LINE__ << ": " #cond << std::endl; \
        }                                                                    \
    } while (0)

// layout.txt: resource id + value for each of the 19 tiles
const int LAYOUT[19][2] = {{0, 3}, {1, 10}, {3, 5}, {1, 4}, {5, 7}, {3, 10}, {2, 11},
                           {0, 3}, {3, 8},  {0, 2}, {0, 6}, {1, 8}, {4, 12}, {1, 5},
                           {4, 11}, {2, 4}, {4, 6}, {2, 9}, {2, 9}};

// basement spots in setup order B R O Y Y O R B (all legal and non-adjacent)
const int PLACE[8] = {7, 19, 31, 43, 49, 0, 4, 8};

Board makeBoard() {
    std::vector<ResourceType> res;
    std::vector<int> val;
    for (const auto &t : LAYOUT) {
        res.push_back(static_cast<ResourceType>(t[0]));
        val.push_back(t[1]);
    }
    return Board{res, val};
}

GameEngine makeEngine() { return GameEngine{makeBoard()}; }

void finishSetup(GameEngine &e) {
    for (int v : PLACE) {
        Outcome o = e.placeBasement(v);
        if (!o.ok()) std::cerr << "setup placement " << v << " rejected" << std::endl;
    }
}

GameEngine startedEngine() {
    GameEngine e = makeEngine();
    finishSetup(e);
    return e;
}

void giveAll(GameEngine &e, int who, int amount) {
    for (int r = 0; r < 5; ++r)
        e.builder(who).gainResource(static_cast<ResourceType>(r), amount);
}

bool has(const Outcome &o, EventKind k) {
    for (const auto &ev : o.events) if (ev.kind == k) return true;
    return false;
}

const Event *find(const Outcome &o, EventKind k, const std::string &colour = "") {
    for (const auto &ev : o.events)
        if (ev.kind == k && (colour.empty() || ev.colour == colour)) return &ev;
    return nullptr;
}

int res(GameEngine &e, int who, ResourceType t) { return e.builder(who).getResource(t); }

void testSetup() {
    GameEngine e = makeEngine();
    CHECK(e.phase() == Phase::SETUP);
    CHECK(e.active().getColour() == "Blue");
    CHECK(e.placeBasement(7).ok());
    CHECK(e.active().getColour() == "Red");
    // 7 is taken, so the same vertex is rejected
    CHECK(e.placeBasement(7).error == Error::INVALID_LOCATION);
    CHECK(e.placeBasement(-1).error == Error::INVALID_LOCATION);
    CHECK(e.placeBasement(54).error == Error::INVALID_LOCATION);
    CHECK(e.roll(5).error == Error::WRONG_PHASE);
    CHECK(e.buildRoad(0).error == Error::WRONG_PHASE);
}

void testSetupCompletes() {
    GameEngine e = makeEngine();
    // wrong the first step on purpose: 6 neighbours 7 (edge {6,7}), so it must be refused
    CHECK(e.placeBasement(7).ok());
    CHECK(e.placeBasement(6).error == Error::INVALID_LOCATION);
    CHECK(e.placeBasement(19).ok()); // Red
    CHECK(e.placeBasement(31).ok()); // Orange
    CHECK(e.placeBasement(43).ok()); // Yellow
    CHECK(e.phase() == Phase::SETUP);
    CHECK(e.active().getColour() == "Yellow"); // snake order
    CHECK(e.placeBasement(49).ok());
    CHECK(e.active().getColour() == "Orange");
    CHECK(e.placeBasement(0).ok());
    CHECK(e.placeBasement(4).ok());  // Red
    CHECK(e.placeBasement(8).ok());  // Blue, last
    CHECK(e.phase() == Phase::ROLL);
    CHECK(e.turn() == 0);
    // second basements pay one resource per adjacent non-park tile
    CHECK(res(e, 0, ResourceType::BRICK) == 1);   // Blue @8: tiles 0,1,4(park)
    CHECK(res(e, 0, ResourceType::ENERGY) == 1);
    CHECK(res(e, 1, ResourceType::BRICK) == 1);   // Red @4: tiles 0,2
    CHECK(res(e, 1, ResourceType::HEAT) == 1);
    CHECK(res(e, 2, ResourceType::BRICK) == 1);   // Orange @0: tile 0
    CHECK(res(e, 3, ResourceType::WIFI) == 1);    // Yellow @49: tiles 16,18
    CHECK(res(e, 3, ResourceType::GLASS) == 1);
    CHECK(e.builder(0).getPoints() == 2);
}

void testRoll() {
    GameEngine e = startedEngine();
    CHECK(e.roll(1).error == Error::INVALID_ARGUMENT);
    CHECK(e.roll(13).error == Error::INVALID_ARGUMENT);
    CHECK(e.phase() == Phase::ROLL);

    Outcome o = e.roll(3); // tile 0 (BRICK, 3): Blue@8, Red@4, Orange@0
    CHECK(o.ok());
    CHECK(e.phase() == Phase::ACTION);
    CHECK(has(o, EventKind::ROLLED));
    const Event *g = find(o, EventKind::GAINED, "Blue");
    CHECK(g != nullptr);
    if (g) CHECK(g->resources.at(ResourceType::BRICK) == 1);
    CHECK(find(o, EventKind::GAINED, "Red") != nullptr);
    CHECK(find(o, EventKind::GAINED, "Orange") != nullptr);
    CHECK(find(o, EventKind::GAINED, "Yellow") == nullptr);
    CHECK(res(e, 0, ResourceType::BRICK) == 2);
    CHECK(e.roll(3).error == Error::WRONG_PHASE); // already rolled

    GameEngine f = startedEngine();
    Outcome none = f.roll(12); // tile 12 value 12: no residences
    CHECK(has(none, EventKind::NO_GAIN));
    CHECK(!has(none, EventKind::GAINED));
}

void testGeese() {
    GameEngine e = startedEngine();
    Outcome o = e.roll(7);
    CHECK(o.ok());
    CHECK(e.phase() == Phase::MOVE_GEESE);
    CHECK(e.moveGeese(4).error == Error::INVALID_ARGUMENT);  // geese already on tile 4
    CHECK(e.moveGeese(-1).error == Error::INVALID_ARGUMENT);
    CHECK(e.moveGeese(19).error == Error::INVALID_ARGUMENT);
    CHECK(e.steal("Red").error == Error::WRONG_PHASE);

    Outcome m = e.moveGeese(0); // Red and Orange both have a residence and cards
    CHECK(m.ok());
    CHECK(e.phase() == Phase::STEAL);
    const Event *vic = find(m, EventKind::VICTIMS);
    CHECK(vic != nullptr);
    if (vic) {
        CHECK(vic->list.size() == 2);
        if (vic->list.size() == 2) CHECK(vic->list[0] == "Red" && vic->list[1] == "Orange");
    }
    CHECK(e.steal("Yellow").error == Error::INVALID_ARGUMENT); // not a victim
    CHECK(e.steal("Blue").error == Error::INVALID_ARGUMENT);   // can't steal from yourself
    int blueBefore = e.builder(0).totalResources();
    int redBefore = e.builder(1).totalResources();
    Outcome s = e.steal("Red");
    CHECK(s.ok());
    CHECK(has(s, EventKind::STOLE));
    CHECK(e.builder(0).totalResources() == blueBefore + 1);
    CHECK(e.builder(1).totalResources() == redBefore - 1);
    CHECK(e.phase() == Phase::ACTION);

    // a tile with no opposing residences just continues
    GameEngine f = startedEngine();
    f.roll(7);
    Outcome n = f.moveGeese(17);
    CHECK(n.ok());
    CHECK(has(n, EventKind::NO_VICTIM));
    CHECK(f.phase() == Phase::ACTION);
}

void testGeeseBlocksPayout() {
    GameEngine e = startedEngine();
    e.roll(7);
    e.moveGeese(0); // sit on tile 0 (value 3)
    e.steal("Red");
    e.endTurn();
    Outcome o = e.roll(3);
    CHECK(has(o, EventKind::NO_GAIN)); // geese block tile 0 and nobody else has a 3
}

void testDiscardOnSeven() {
    GameEngine e = startedEngine();
    giveAll(e, 1, 4); // Red now holds 22 cards
    int before = e.builder(1).totalResources();
    CHECK(before >= 10);
    Outcome o = e.roll(7);
    const Event *lost = find(o, EventKind::LOST_TO_GEESE, "Red");
    CHECK(lost != nullptr);
    CHECK(e.builder(1).totalResources() == before - before / 2);
    CHECK(find(o, EventKind::LOST_TO_GEESE, "Blue") == nullptr); // only 2 cards
}

void testBuilding() {
    GameEngine e = startedEngine();
    e.roll(12); // nothing
    CHECK(e.buildRoad(6).error == Error::INSUFFICIENT_RESOURCES);
    CHECK(e.buildRoad(70).error == Error::INVALID_LOCATION); // far from Blue
    giveAll(e, 0, 6); // enough for 2 roads, a residence and a house
    CHECK(e.buildRoad(14).ok());   // {8,14}
    CHECK(has(e.buildRoad(22), EventKind::BUILT_ROAD)); // {14,20}
    CHECK(e.buildRoad(14).error == Error::INVALID_LOCATION); // occupied
    CHECK(e.buildResidence(14).error == Error::INVALID_LOCATION); // next to own 8
    Outcome r = e.buildResidence(20);
    CHECK(r.ok());
    CHECK(has(r, EventKind::BUILT_RESIDENCE));
    CHECK(e.builder(0).getPoints() == 3);
    CHECK(e.improveResidence(20).ok());   // house
    CHECK(e.builder(0).getPoints() == 4);
    CHECK(e.improveResidence(31).error == Error::INVALID_LOCATION); // Orange's, not Blue's
    CHECK(e.phase() == Phase::ACTION);
}

void testWinning() {
    GameEngine e = startedEngine();
    e.roll(12);
    giveAll(e, 0, 40);
    CHECK(e.buildRoad(14).ok());
    CHECK(e.buildRoad(22).ok());
    CHECK(e.buildResidence(20).ok());
    CHECK(e.buildRoad(31).ok());  // {20,26}
    CHECK(e.buildRoad(39).ok());  // {26,32}
    CHECK(e.buildResidence(32).ok());
    CHECK(e.builder(0).getPoints() == 4);
    CHECK(e.improveResidence(7).ok());
    CHECK(e.improveResidence(7).ok());   // tower
    CHECK(e.improveResidence(8).ok());
    CHECK(e.improveResidence(8).ok());
    CHECK(e.phase() == Phase::ACTION);   // 3+3+1+1 = 8
    CHECK(e.improveResidence(20).ok());
    Outcome w = e.improveResidence(20);  // 3+3+3+1 = 10
    CHECK(w.ok());
    CHECK(has(w, EventKind::GAME_WON));
    CHECK(e.phase() == Phase::GAME_OVER);
    CHECK(e.winner() == "Blue");
    CHECK(e.endTurn().error == Error::WRONG_PHASE);
    CHECK(e.buildRoad(60).error == Error::WRONG_PHASE);
    e.reset();
    CHECK(e.phase() == Phase::SETUP);
    CHECK(e.winner().empty());
    CHECK(e.builder(0).getPoints() == 0);
}

void testTrade() {
    GameEngine e = startedEngine();
    e.roll(12);
    // Blue has BRICK+ENERGY, Red has BRICK+HEAT
    CHECK(e.proposeTrade("Blue", ResourceType::ENERGY, ResourceType::HEAT).error == Error::INVALID_ARGUMENT);
    CHECK(e.proposeTrade("Purple", ResourceType::ENERGY, ResourceType::HEAT).error == Error::INVALID_ARGUMENT);
    CHECK(e.proposeTrade("Red", ResourceType::WIFI, ResourceType::HEAT).error == Error::INSUFFICIENT_RESOURCES);
    CHECK(e.proposeTrade("Red", ResourceType::ENERGY, ResourceType::WIFI).error == Error::INSUFFICIENT_RESOURCES);
    CHECK(e.respondTrade(true).error == Error::WRONG_PHASE); // nothing pending

    Outcome p = e.proposeTrade("Red", ResourceType::ENERGY, ResourceType::HEAT);
    CHECK(p.ok());
    CHECK(has(p, EventKind::TRADE_OFFERED));
    CHECK(e.phase() == Phase::TRADE_RESPONSE);
    CHECK(e.endTurn().error == Error::WRONG_PHASE);          // must answer first
    Outcome d = e.respondTrade(false);
    CHECK(has(d, EventKind::TRADE_DECLINED));
    CHECK(e.phase() == Phase::ACTION);
    CHECK(res(e, 0, ResourceType::ENERGY) == 1);

    e.proposeTrade("Red", ResourceType::ENERGY, ResourceType::HEAT);
    Outcome a = e.respondTrade(true);
    CHECK(has(a, EventKind::TRADE_ACCEPTED));
    CHECK(res(e, 0, ResourceType::ENERGY) == 0);
    CHECK(res(e, 0, ResourceType::HEAT) == 1);
    CHECK(res(e, 1, ResourceType::ENERGY) == 1);
    CHECK(res(e, 1, ResourceType::HEAT) == 0);
    CHECK(e.phase() == Phase::ACTION);
}

void testBankTrade() {
    GameEngine e = startedEngine();
    CHECK(e.bankTrade(ResourceType::BRICK, ResourceType::HEAT).error == Error::WRONG_PHASE); // must roll first
    e.roll(12);
    CHECK(e.bankTrade(ResourceType::BRICK, ResourceType::BRICK).error == Error::INVALID_ARGUMENT);
    CHECK(e.bankTrade(ResourceType::PARK, ResourceType::BRICK).error == Error::INVALID_ARGUMENT);
    CHECK(e.bankTrade(ResourceType::BRICK, ResourceType::HEAT).error == Error::INSUFFICIENT_RESOURCES); // only 1
    e.builder(0).gainResource(ResourceType::BRICK, 3); // now 4
    Outcome o = e.bankTrade(ResourceType::BRICK, ResourceType::HEAT);
    CHECK(o.ok());
    CHECK(has(o, EventKind::BANK_TRADED));
    CHECK(res(e, 0, ResourceType::BRICK) == 0);
    CHECK(res(e, 0, ResourceType::HEAT) == 1);
    CHECK(e.phase() == Phase::ACTION);
}

void testTurns() {
    GameEngine e = startedEngine();
    CHECK(e.endTurn().error == Error::WRONG_PHASE); // must roll first
    e.roll(12);
    CHECK(e.endTurn().ok());
    CHECK(e.turn() == 1);
    CHECK(e.phase() == Phase::ROLL);
    for (int i = 0; i < 3; ++i) { e.roll(12); e.endTurn(); }
    CHECK(e.turn() == 0); // wraps after four builders
}

void testFairRollDeterministic() {
    seedRNG(1234);
    GameEngine a = startedEngine();
    Outcome oa = a.rollFair();
    seedRNG(1234);
    GameEngine b = startedEngine();
    Outcome ob = b.rollFair();
    CHECK(oa.ok() && ob.ok());
    const Event *ra = find(oa, EventKind::ROLLED), *rb = find(ob, EventKind::ROLLED);
    CHECK(ra && rb);
    if (ra && rb) {
        CHECK(ra->number == rb->number);
        CHECK(ra->number >= 2 && ra->number <= 12);
    }
}

void testSaveLoad() {
    GameEngine e = startedEngine();
    e.roll(12);
    giveAll(e, 0, 5);
    e.buildRoad(14);
    e.buildResidence(20); // fails (needs road 22); state still must round-trip
    e.buildRoad(22);
    e.buildResidence(20);
    e.improveResidence(7);
    std::string saved = e.saveString();
    GameEngine f = GameEngine::fromSave(saved);
    CHECK(f.phase() == Phase::ROLL);
    CHECK(f.turn() == 1); // the save marks the NEXT builder as the one to start
    for (int i = 0; i < 4; ++i) {
        CHECK(f.builder(i).totalResources() == e.builder(i).totalResources());
        CHECK(f.builder(i).getPoints() == e.builder(i).getPoints());
    }
    // everything after the turn-marker line must be identical
    std::string tailA = saved.substr(saved.find('\n'));
    std::string savedAgain = f.saveString();
    std::string tailB = savedAgain.substr(savedAgain.find('\n'));
    CHECK(tailA == tailB);
}

void testJson() {
    GameEngine e = startedEngine();
    e.roll(3);
    std::string j = e.toJson();
    CHECK(j.find("\"phase\":\"ACTION\"") != std::string::npos);
    CHECK(j.find("\"currentBuilder\":\"Blue\"") != std::string::npos);
    CHECK(j.find("\"tiles\":[") != std::string::npos);
    CHECK(j.find("\"builders\":[") != std::string::npos);
    CHECK(j.find("\"winner\":null") != std::string::npos);
    CHECK(j.find("\"geese\":4") != std::string::npos);
    CHECK(j.find('\n') == std::string::npos); // compact single line
    std::ofstream out{"state.json"};
    out << j;
    GameEngine setup = makeEngine();
    std::ofstream out2{"state_setup.json"};
    out2 << setup.toJson();
    std::ofstream out3{"topology.json"};
    out3 << GameEngine::topologyJson();
}

void testLegalAndParsing() {
    GameEngine setup = makeEngine();
    CHECK(setup.toJson().find("\"legal\":{\"vertices\":[0,1,2") != std::string::npos); // all 54 open
    GameEngine e = startedEngine();
    CHECK(e.toJson().find("\"legal\":{\"roll\":true}") != std::string::npos);
    CHECK(e.toJson().find("\"awaiting\":\"Blue\"") != std::string::npos);
    e.roll(12);
    auto legalPart = [](const std::string &json) {   // just the "legal":{...} section
        std::size_t from = json.find("\"legal\":");
        return json.substr(from, json.find(",\"costs\"") - from);
    };
    std::string a = e.toJson();
    CHECK(legalPart(a).find("\"endTurn\":true") != std::string::npos);
    CHECK(legalPart(a).find("\"roads\":[]") != std::string::npos);   // Blue can't afford a road
    CHECK(legalPart(a).find("\"bank\":[]") != std::string::npos);
    giveAll(e, 0, 4);
    std::string b = e.toJson();
    CHECK(legalPart(b).find("\"roads\":[]") == std::string::npos);   // now there are road edges
    CHECK(b.find("\"bank\":[\"BRICK\",\"ENERGY\",\"GLASS\",\"HEAT\",\"WIFI\"]") != std::string::npos);
    CHECK(b.find("\"BRICK\":5") != std::string::npos);           // uppercase resource keys
    CHECK(b.find("\"costs\":{\"road\":{\"HEAT\":1,\"WIFI\":1}") != std::string::npos);

    // pending trade: the trade target is who we wait on
    e.proposeTrade("Red", ResourceType::ENERGY, ResourceType::HEAT);
    CHECK(e.toJson().find("\"awaiting\":\"Red\"") != std::string::npos);
    CHECK(e.deciderIndex() == 1 && e.activeIndex() == 0);

    CHECK(resourceFromString("brick").value() == ResourceType::BRICK);
    CHECK(resourceFromString("WIFI").value() == ResourceType::WIFI);
    CHECK(!resourceFromString("gold").has_value());
    CHECK(commandTypeFromString("BUILD_ROAD").value() == CommandType::BUILD_ROAD);
    CHECK(commandTypeFromString("ROLL").value() == CommandType::ROLL_FAIR);
    CHECK(!commandTypeFromString("roll_fair").has_value());

    GameEngine f = startedEngine();
    Outcome o = f.roll(3);
    std::ofstream out{"events.json"};
    out << eventsToJson(o.events);
}

} // namespace

int main() {
    seedRNG(1);
    testSetup();
    testSetupCompletes();
    testRoll();
    testGeese();
    testGeeseBlocksPayout();
    testDiscardOnSeven();
    testBuilding();
    testWinning();
    testTrade();
    testBankTrade();
    testTurns();
    testFairRollDeterministic();
    testSaveLoad();
    testJson();
    testLegalAndParsing();
    std::cout << checks << " checks, " << failures << " failures" << std::endl;
    return failures == 0 ? 0 : 1;
}
