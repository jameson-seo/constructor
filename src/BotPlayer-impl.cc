module BotPlayer;

import Board;
import Builder;
import ResourceType;
import <algorithm>;
import <string>;
import <vector>;

namespace {
    const int MAX_ROADS = 15;

    Command make(CommandType type, int number = -1) {
        Command c;
        c.type = type;
        c.number = number;
        return c;
    }

    // best vertex by score; ties go to the lowest number
    template <typename Score>
    int best(const std::vector<int> &candidates, Score score) {
        int bestV = -1, bestS = 0;
        for (int v : candidates) {
            int s = score(v);
            if (bestV < 0 || s > bestS) { bestV = v; bestS = s; }
        }
        return bestV;
    }

    Command placeBasement(const GameEngine &e, const Builder &me) {
        const Board &board = e.board();
        // resource types my existing residences already touch
        bool have[5] = {false, false, false, false, false};
        for (auto [v, type] : board.residencesOf(me))
            for (ResourceType r : board.vertexResources(v)) have[static_cast<int>(r)] = true;

        int v = best(board.legalResidenceSpots(me, true), [&](int vertex) {
            int bonus = 0;
            for (ResourceType r : board.vertexResources(vertex))
                if (!have[static_cast<int>(r)]) bonus += 2;
            return board.vertexPips(vertex) + bonus;
        });
        return make(CommandType::PLACE_BASEMENT, v);
    }

    Command moveGeese(const GameEngine &e, int selfIdx) {
        const Board &board = e.board();
        const Builder &me = e.builder(selfIdx);
        int bestTile = -1, bestScore = 0;
        for (int t = 0; t < NUM_TILES; ++t) {
            if (t == board.getGeeseTile()) continue;
            int opp = 0;
            for (int i = 0; i < e.builderCount(); ++i)
                if (i != selfIdx) opp += board.tileWeight(t, e.builder(i));
            int score = (opp - 2 * board.tileWeight(t, me)) * board.tilePips(t);
            if (bestTile < 0 || score > bestScore) { bestTile = t; bestScore = score; }
        }
        return make(CommandType::MOVE_GEESE, bestTile);
    }

    Command steal(const GameEngine &e) {
        Command c = make(CommandType::STEAL);
        int most = -1;
        for (const std::string &colour : e.victims()) {
            for (int i = 0; i < e.builderCount(); ++i) {
                if (e.builder(i).getColour() != colour) continue;
                if (e.builder(i).totalResources() > most) {
                    most = e.builder(i).totalResources();
                    c.colour = colour;
                }
            }
        }
        return c;
    }

    Command respondToTrade(const GameEngine &e, int selfIdx) {
        Command c = make(CommandType::RESPOND_TRADE);
        auto offer = e.pendingTrade();
        if (!offer) return c;
        const Builder &me = e.builder(selfIdx);
        // I receive `give` and hand over `take`
        c.accept = me.getResource(offer->give) == 0 && me.getResource(offer->take) >= 2;
        return c;
    }

    Command act(const GameEngine &e, int selfIdx) {
        const Board &board = e.board();
        const Builder &me = e.builder(selfIdx);

        // stuck without one resource type but holding a hoard of another: use the bank
        int most = 0, fewest = 0;
        const ResourceType order[] = {ResourceType::BRICK, ResourceType::ENERGY, ResourceType::GLASS,
                                      ResourceType::WIFI, ResourceType::HEAT};
        for (int i = 1; i < 5; ++i) {
            if (me.getResource(order[i]) > me.getResource(order[most])) most = i;
            if (me.getResource(order[i]) < me.getResource(order[fewest])) fewest = i;
        }
        if (me.getResource(order[most]) >= 4 && me.getResource(order[fewest]) == 0) {
            Command c = make(CommandType::BANK_TRADE);
            c.give = order[most];
            c.take = order[fewest];
            return c;
        }

        std::vector<int> spots = board.legalResidenceSpots(me, false);
        if (!spots.empty() && me.canAfford(BASEMENT_COST)) {
            int v = best(spots, [&](int vertex) { return board.vertexPips(vertex); });
            return make(CommandType::BUILD_RESIDENCE, v);
        }

        // improve the most productive residence we can afford to
        int improveV = -1, improveScore = 0;
        for (auto [v, type] : board.residencesOf(me)) {
            if (type == 'T') continue;
            if (!me.canAfford(type == 'B' ? HOUSE_COST : TOWER_COST)) continue;
            int score = board.vertexPips(v);
            if (improveV < 0 || score > improveScore) { improveV = v; improveScore = score; }
        }
        if (improveV >= 0) return make(CommandType::IMPROVE, improveV);

        // only extend the road network when there is nowhere left to build
        if (spots.empty() && me.canAfford(ROAD_COST) && board.roadCount(me) < MAX_ROADS) {
            int edge = best(board.legalRoadEdges(me), [&](int eIdx) {
                auto [a, b] = board.edgeEnds(eIdx);
                int s = 0;
                for (int v : {a, b}) {
                    bool mine = false;
                    for (auto [rv, type] : board.residencesOf(me)) mine = mine || rv == v;
                    if (mine) continue;
                    s = std::max(s, board.vertexPips(v) * (board.vertexFree(v) ? 2 : 1));
                }
                return s;
            });
            if (edge >= 0) return make(CommandType::BUILD_ROAD, edge);
        }
        return make(CommandType::END_TURN);
    }
}

BotPlayer::BotPlayer(int self) : self{self} {}

Command BotPlayer::nextCommand(const GameEngine &e) {
    switch (e.phase()) {
        case Phase::SETUP: return placeBasement(e, e.builder(self));
        case Phase::ROLL: return make(CommandType::ROLL_FAIR);
        case Phase::MOVE_GEESE: return moveGeese(e, self);
        case Phase::STEAL: return steal(e);
        case Phase::ACTION: return act(e, self);
        case Phase::TRADE_RESPONSE: return respondToTrade(e, self);
        case Phase::GAME_OVER: break;
    }
    return make(CommandType::END_TURN);
}
