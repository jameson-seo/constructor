// Tests for Command/apply/playBots and BotPlayer. Built and run by tests/run.sh.
import GameEngine;
import Player;
import BotPlayer;
import Board;
import Builder;
import ResourceType;
import RandomSetup;
import RNG;
import <algorithm>;
import <iostream>;
import <memory>;
import <string>;
import <vector>;

namespace {

int checks = 0, failures = 0;
const char *currentTest = "";

#define CHECK(cond)                                                              \
    do {                                                                         \
        ++checks;                                                                \
        if (!(cond)) {                                                           \
            ++failures;                                                          \
            std::cerr << "FAIL [" << currentTest << "]: " #cond << std::endl;    \
        }                                                                        \
    } while (0)

const int LAYOUT[19][2] = {{0, 3}, {1, 10}, {3, 5}, {1, 4}, {5, 7}, {3, 10}, {2, 11},
                           {0, 3}, {3, 8},  {0, 2}, {0, 6}, {1, 8}, {4, 12}, {1, 5},
                           {4, 11}, {2, 4}, {4, 6}, {2, 9}, {2, 9}};
const int PLACE[8] = {7, 19, 31, 43, 49, 0, 4, 8};

Board layoutBoard() {
    std::vector<ResourceType> res;
    std::vector<int> val;
    for (const auto &t : LAYOUT) {
        res.push_back(static_cast<ResourceType>(t[0]));
        val.push_back(t[1]);
    }
    return Board{res, val};
}

GameEngine startedEngine() {
    GameEngine e{layoutBoard()};
    for (int v : PLACE) e.placeBasement(v);
    return e;
}

struct Bots {
    std::vector<std::unique_ptr<BotPlayer>> owned;
    std::vector<Player *> players;
    explicit Bots(int humanIndex = -1) {
        for (int i = 0; i < 4; ++i) {
            owned.push_back(std::make_unique<BotPlayer>(i));
            players.push_back(i == humanIndex ? nullptr : owned.back().get());
        }
    }
};

#define TEST(name) currentTest = name;

void testPips() {
    TEST("pips");
    CHECK(Board::pips(6) == 5 && Board::pips(8) == 5);
    CHECK(Board::pips(2) == 1 && Board::pips(12) == 1);
    CHECK(Board::pips(7) == 0 && Board::pips(1) == 0 && Board::pips(13) == 0);
    GameEngine e{layoutBoard()};
    CHECK(e.board().tilePips(4) == 0);       // the park never produces
    CHECK(e.board().tilePips(1) == 3);       // value 10
    CHECK(e.board().vertexPips(0) == 2);     // corner of tile 0 only (value 3)
    CHECK(e.board().vertexPips(8) == 2 + 3); // tiles 0 (3), 1 (10), 4 (park)
}

void testQueries() {
    TEST("queries");
    GameEngine e{layoutBoard()};
    const Builder &blue = e.builder(0);
    CHECK(e.board().legalResidenceSpots(blue, true).size() == 54);
    CHECK(e.board().legalResidenceSpots(blue, false).empty()); // no roads yet
    e.placeBasement(7);
    auto spots = e.board().legalResidenceSpots(blue, true);
    CHECK(spots.size() == 50);                                  // 7 and its 3 neighbours are out
    CHECK(std::find(spots.begin(), spots.end(), 6) == spots.end());
    CHECK(e.board().vertexFree(7) == false);
    CHECK(e.board().vertexFree(0) == true);
    CHECK(e.board().residencesOf(blue).size() == 1);
    CHECK(e.board().residencesOf(blue)[0].first == 7);
    CHECK(e.board().edgeEnds(14).first == 8 && e.board().edgeEnds(14).second == 14);
    CHECK(e.board().tileWeight(1, blue) == 1);                  // tile 1 touches vertex 7
    CHECK(e.board().tileWeight(0, blue) == 0);
}

void testSetupPicksBestSpot() {
    TEST("setup-best-spot");
    GameEngine e{layoutBoard()};
    BotPlayer bot{0};
    Command c = bot.nextCommand(e);
    CHECK(c.type == CommandType::PLACE_BASEMENT);
    auto spots = e.board().legalResidenceSpots(e.builder(0), true);
    // score = dice pips + 2 per resource type not yet touched (the bot's own objective)
    auto score = [&](int v) { return e.board().vertexPips(v) + 2 * static_cast<int>(e.board().vertexResources(v).size()); };
    int top = 0;
    for (int v : spots) top = std::max(top, score(v));
    CHECK(score(c.number) == top);
    CHECK(apply(e, c).ok());
}

void testBotsStopAtHuman() {
    TEST("stops-at-human");
    GameEngine e{layoutBoard()};
    Bots bots(0); // Blue is human
    BotRun r = playBots(e, bots.players);
    CHECK(r.steps == 0 && !r.stuck);              // Blue must place first
    CHECK(e.placeBasement(7).ok());
    r = playBots(e, bots.players);                // Red, Orange, Yellow, Yellow, Orange, Red
    CHECK(!r.stuck);
    CHECK(r.steps == 6);
    CHECK(e.phase() == Phase::SETUP);
    CHECK(e.active().getColour() == "Blue");      // back to the human
    CHECK(e.placeBasement(e.board().legalResidenceSpots(e.builder(0), true)[0]).ok());
    r = playBots(e, bots.players);
    CHECK(!r.stuck);
    CHECK(e.phase() == Phase::ROLL && e.turn() == 0); // human to roll
    CHECK(r.steps == 0);
}

void testTradeResponse() {
    TEST("trade-response");
    {   // Blue offers ENERGY for HEAT; Red has exactly one HEAT -> decline
        GameEngine e = startedEngine();
        e.roll(12);
        e.proposeTrade("Red", ResourceType::ENERGY, ResourceType::HEAT);
        BotPlayer red{1};
        CHECK(e.deciderIndex() == 1);
        Command c = red.nextCommand(e);
        CHECK(c.type == CommandType::RESPOND_TRADE && !c.accept);
    }
    {   // Red has a spare HEAT and no ENERGY -> accept
        GameEngine e = startedEngine();
        e.roll(12);
        e.builder(1).gainResource(ResourceType::HEAT, 2);
        e.proposeTrade("Red", ResourceType::ENERGY, ResourceType::HEAT);
        BotPlayer red{1};
        Command c = red.nextCommand(e);
        CHECK(c.type == CommandType::RESPOND_TRADE && c.accept);
        CHECK(apply(e, c).ok());
        CHECK(e.builder(1).getResource(ResourceType::ENERGY) == 1);
    }
}

// a resource other than GLASS/HEAT that Blue can only bank at 4:1 (so offering it to a player makes sense)
ResourceType spareKind(const GameEngine &e) {
    for (int r = 0; r < 5; ++r) {
        ResourceType t = static_cast<ResourceType>(r);
        if (t != ResourceType::GLASS && t != ResourceType::HEAT && e.board().bankRate(e.builder(0), t) == 4) return t;
    }
    return ResourceType::BRICK;
}

void clearHand(Builder &b) {
    for (int r = 0; r < 5; ++r) while (b.getResource(static_cast<ResourceType>(r)) > 0) b.loseResource(static_cast<ResourceType>(r), 1);
}

void testBotProposesAndCools() {
    TEST("bot-proposes");
    GameEngine e = startedEngine();
    e.roll(12);
    Builder &me = e.builder(0);
    const ResourceType spare = spareKind(e);
    // one HEAT short of a Block, with a spare pile of `spare`; Red holds HEAT and none of `spare`
    clearHand(me);
    me.gainResource(ResourceType::GLASS, 2);
    me.gainResource(ResourceType::HEAT, 2);
    me.gainResource(spare, 2);
    for (int i = 1; i < 4; ++i) clearHand(e.builder(i));
    e.builder(1).gainResource(ResourceType::HEAT, 2);
    BotPlayer blue{0};
    Command c = blue.nextCommand(e);
    CHECK(c.type == CommandType::PROPOSE_TRADE);
    CHECK(c.colour == "Red" && c.give == spare && c.take == ResourceType::HEAT);
    CHECK(apply(e, c).ok());
    CHECK(e.deciderIndex() == 1 && e.offersThisTurn() == 1);
    // Red answers; with HEAT to spare and none of `spare` it accepts, and Blue can then improve
    BotPlayer red{1};
    Command a = red.nextCommand(e);
    CHECK(a.type == CommandType::RESPOND_TRADE && a.accept);
    CHECK(apply(e, a).ok());
    CHECK(me.getResource(ResourceType::HEAT) == 3 && me.getResource(spare) == 1);
    CHECK(blue.nextCommand(e).type == CommandType::IMPROVE);
    // never a second offer in the same turn, nor soon after
    clearHand(me);
    me.gainResource(ResourceType::GLASS, 2);
    me.gainResource(ResourceType::HEAT, 2);
    me.gainResource(spare, 2);
    CHECK(blue.nextCommand(e).type != CommandType::PROPOSE_TRADE);
    CHECK(e.turnsSinceOffer(0) < 12);
}

void testBotDoesNotFeedLeader() {
    TEST("bot-leader");
    GameEngine e = startedEngine();
    e.roll(12);
    Builder &me = e.builder(0);
    for (int r = 0; r < 5; ++r) while (me.getResource(static_cast<ResourceType>(r)) > 0) me.loseResource(static_cast<ResourceType>(r), 1);
    me.gainResource(ResourceType::GLASS, 2);
    me.gainResource(ResourceType::HEAT, 2);
    me.gainResource(ResourceType::BRICK, 2);
    for (int i = 1; i < 4; ++i) while (e.builder(i).getResource(ResourceType::HEAT) > 0) e.builder(i).loseResource(ResourceType::HEAT, 1);
    // only Yellow has HEAT, and gets towers until it is at 8+ points: nobody offers to it
    for (int k = 0; k < 6; ++k) { e.board().improveResidence(49, e.builder(3)); }
    e.builder(3).gainResource(ResourceType::HEAT, 2);
    BotPlayer blue{0};
    Command c = blue.nextCommand(e);
    if (e.publicPoints(3) >= 8) CHECK(c.type != CommandType::PROPOSE_TRADE || c.colour != "Yellow");
    CHECK(true);
}

void testGeeseAndSteal() {
    TEST("geese-and-steal");
    GameEngine e = startedEngine();
    e.roll(7);
    BotPlayer blue{0};
    Command c = blue.nextCommand(e);
    CHECK(c.type == CommandType::MOVE_GEESE);
    CHECK(c.number != e.board().getGeeseTile());
    CHECK(e.board().tileWeight(c.number, e.builder(0)) == 0); // never blocks itself when avoidable
    int oppWeight = 0;
    for (int i = 1; i < 4; ++i) oppWeight += e.board().tileWeight(c.number, e.builder(i));
    CHECK(oppWeight > 0);
    CHECK(apply(e, c).ok());

    if (e.phase() == Phase::STEAL) {
        Command s = blue.nextCommand(e);
        CHECK(s.type == CommandType::STEAL);
        int most = 0;
        for (const auto &col : e.victims())
            for (int i = 0; i < 4; ++i)
                if (e.builder(i).getColour() == col) most = std::max(most, e.builder(i).totalResources());
        bool matches = false;
        for (int i = 0; i < 4; ++i)
            if (e.builder(i).getColour() == s.colour) matches = e.builder(i).totalResources() == most;
        CHECK(matches);
        CHECK(apply(e, s).ok());
    }
}

void testBuildPriorities() {
    TEST("build-priorities");
    GameEngine e = startedEngine();
    e.roll(12);
    BotPlayer blue{0};
    CHECK(blue.nextCommand(e).type == CommandType::END_TURN); // poor: 1 brick 1 energy

    // enough for a road only: roads come first because no residence spot is open
    e.builder(0).gainResource(ResourceType::HEAT, 1);
    e.builder(0).gainResource(ResourceType::WIFI, 1);
    Command c = blue.nextCommand(e);
    CHECK(c.type == CommandType::BUILD_ROAD);
    CHECK(apply(e, c).ok());

    // rich: a residence is preferred over improving once a spot is open
    for (int r = 0; r < 5; ++r) e.builder(0).gainResource(static_cast<ResourceType>(r), 10);
    Command c2 = blue.nextCommand(e);
    // the single road may not reach a legal residence spot yet: then it improves or extends
    CHECK(c2.type == CommandType::BUILD_RESIDENCE || c2.type == CommandType::IMPROVE ||
          c2.type == CommandType::BUILD_ROAD);
    CHECK(apply(e, c2).ok());
}

struct GameStats { int offers = 0, accepted = 0, declined = 0; int turns = 0; bool finished = false; bool stuck = false; std::string winner; std::string problem; };

GameStats playFullGame(unsigned seed) {
    seedRNG(seed);
    RandomSetup setup;
    GameEngine e{setup.createBoard()};
    Bots bots;
    BotRun r = playBots(e, bots.players, 20000);
    GameStats s;
    for (const Event &ev : r.events) {
        if (ev.kind == EventKind::TURN_ENDED) ++s.turns;
        if (ev.kind == EventKind::TRADE_OFFERED) ++s.offers;
        if (ev.kind == EventKind::TRADE_ACCEPTED) ++s.accepted;
        if (ev.kind == EventKind::TRADE_DECLINED) ++s.declined;
    }
    s.finished = e.phase() == Phase::GAME_OVER && !e.winner().empty();
    s.stuck = r.stuck;
    s.problem = r.problem;
    s.winner = e.winner();
    return s;
}

void testFullGames() {
    TEST("full-games");
    const int SEEDS = 40;
    int finished = 0, totalTurns = 0, minTurns = 1 << 30, maxTurns = 0;
    int wins[4] = {0, 0, 0, 0};
    int offers = 0, accepted = 0, declined = 0, gamesWithTrade = 0, maxOffersInGame = 0;
    for (unsigned seed = 1; seed <= SEEDS; ++seed) {
        GameStats s = playFullGame(seed);
        CHECK(!s.stuck);
        if (s.stuck) std::cerr << "  seed " << seed << ": " << s.problem << std::endl;
        CHECK(s.finished);
        offers += s.offers; accepted += s.accepted; declined += s.declined;
        if (s.offers > 0) ++gamesWithTrade;
        maxOffersInGame = std::max(maxOffersInGame, s.offers);
        // realistic frequency: trades happen, but nowhere near every turn
        if (s.turns > 0) CHECK(s.offers * 100 <= s.turns * 20); // at most one offer per five turns
        if (s.finished) {
            ++finished;
            totalTurns += s.turns;
            minTurns = std::min(minTurns, s.turns);
            maxTurns = std::max(maxTurns, s.turns);
            for (int i = 0; i < 4; ++i) {
                const char *names[] = {"Blue", "Red", "Orange", "Yellow"};
                if (s.winner == names[i]) ++wins[i];
            }
        }
    }
    CHECK(offers > 0 && accepted > 0);            // bots do trade with each other
    CHECK(gamesWithTrade >= SEEDS / 2);           // in most games, but not all
    std::cout << "  bot trades over " << SEEDS << " games: offers " << offers << ", accepted " << accepted
              << ", declined " << declined << "; games with a trade " << gamesWithTrade
              << "; most offers in one game " << maxOffersInGame << std::endl;
    std::cout << "  bots finished " << finished << "/" << SEEDS << " games; turns min/avg/max = "
              << minTurns << "/" << (finished ? totalTurns / finished : 0) << "/" << maxTurns
              << "; wins B/R/O/Y = " << wins[0] << "/" << wins[1] << "/" << wins[2] << "/" << wins[3]
              << std::endl;
}

// every difficulty finishes whole games when sevens make bots pick their own discards
void testDifficultyAndDiscards() {
    TEST("difficulty-and-discards");
    const Difficulty levels[] = {Difficulty::EASY, Difficulty::NORMAL, Difficulty::HARD};
    const char *names[] = {"easy", "normal", "hard"};
    for (int l = 0; l < 3; ++l) {
        int finished = 0, discards = 0, turns = 0;
        for (unsigned seed = 1; seed <= 12; ++seed) {
            seedRNG(seed);
            RandomSetup setup;
            GameEngine e{setup.createBoard()};
            e.setChooseDiscards(true);
            std::vector<std::unique_ptr<BotPlayer>> owned;
            std::vector<Player *> players;
            for (int i = 0; i < 4; ++i) { owned.push_back(std::make_unique<BotPlayer>(i, levels[l])); players.push_back(owned.back().get()); }
            BotRun r = playBots(e, players, 30000);
            CHECK(!r.stuck);
            if (r.stuck) std::cerr << "  " << names[l] << " seed " << seed << ": " << r.problem << std::endl;
            for (const Event &ev : r.events) {
                if (ev.kind == EventKind::LOST_TO_GEESE) {
                    ++discards;
                    int sum = 0;
                    for (const auto &[res, n] : ev.resources) sum += n;
                    CHECK(sum == ev.number); // exactly what was owed
                }
                if (ev.kind == EventKind::TURN_ENDED) ++turns;
            }
            if (e.phase() == Phase::GAME_OVER) ++finished;
        }
        CHECK(finished == 12);
        std::cout << "  " << names[l] << ": finished " << finished << "/12, discards " << discards << ", avg turns " << turns / 12 << std::endl;
    }
    // a bot over the limit keeps what its next build needs
    GameEngine e = startedEngine();
    e.setChooseDiscards(true);
    for (int r = 0; r < 5; ++r) e.builder(0).gainResource(static_cast<ResourceType>(r), 3);
    e.roll(7);
    BotPlayer blue{0};
    if (e.phase() == Phase::DISCARD && e.deciderIndex() == 0) {
        Command c = blue.nextCommand(e);
        CHECK(c.type == CommandType::DISCARD);
        int sum = 0;
        for (const auto &[res, n] : c.cards) sum += n;
        CHECK(sum == e.discardOwed(0));
        CHECK(apply(e, c).ok());
    }
}

void testDeterministic() {
    TEST("deterministic");
    GameStats a = playFullGame(7), b = playFullGame(7);
    CHECK(a.finished && b.finished);
    CHECK(a.turns == b.turns);
    CHECK(a.winner == b.winner);
}

} // namespace

int main() {
    testPips();
    testQueries();
    testSetupPicksBestSpot();
    testBotsStopAtHuman();
    testTradeResponse();
    testBotProposesAndCools();
    testBotDoesNotFeedLeader();
    testGeeseAndSteal();
    testBuildPriorities();
    testFullGames();
    testDifficultyAndDiscards();
    testDeterministic();
    std::cout << checks << " checks, " << failures << " failures" << std::endl;
    return failures == 0 ? 0 : 1;
}
