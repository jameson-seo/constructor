module BotPlayer;

import Board;
import Builder;
import ResourceType;
import <algorithm>;
import <map>;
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

    Command placeBasement(const GameEngine &e, const Builder &me, Difficulty lvl) {
        const Board &board = e.board();
        // resource types my existing residences already touch
        bool have[5] = {false, false, false, false, false};
        for (auto [v, type] : board.residencesOf(me))
            for (ResourceType r : board.vertexResources(v)) have[static_cast<int>(r)] = true;

        int v = best(board.legalResidenceSpots(me, true), [&](int vertex) {
            int bonus = 0;
            for (ResourceType r : board.vertexResources(vertex))
                if (!have[static_cast<int>(r)] && lvl != Difficulty::EASY) bonus += 2;
            return board.vertexPips(vertex) + bonus;
        });
        return make(CommandType::PLACE_BASEMENT, v);
    }

    int leader(const GameEngine &e, int selfIdx) {
        int lead = -1;
        for (int i = 0; i < e.builderCount(); ++i)
            if (i != selfIdx && (lead < 0 || e.publicPoints(i) > e.publicPoints(lead))) lead = i;
        return lead;
    }

    Command moveGeese(const GameEngine &e, int selfIdx, Difficulty lvl) {
        const Board &board = e.board();
        const Builder &me = e.builder(selfIdx);
        int bestTile = -1, bestScore = 0;
        for (int t = 0; t < NUM_TILES; ++t) {
            if (t == board.getGeeseTile()) continue;
            int opp = 0;
            for (int i = 0; i < e.builderCount(); ++i)
                if (i != selfIdx) opp += board.tileWeight(t, e.builder(i));
            int mine = lvl == Difficulty::EASY ? 0 : 2 * board.tileWeight(t, me);
            int hit = lvl == Difficulty::HARD ? 3 * board.tileWeight(t, e.builder(leader(e, selfIdx))) : 0;
            int score = (opp + hit - mine) * board.tilePips(t);
            if (bestTile < 0 || score > bestScore) { bestTile = t; bestScore = score; }
        }
        return make(CommandType::MOVE_GEESE, bestTile);
    }

    Command steal(const GameEngine &e, Difficulty lvl) {
        Command c = make(CommandType::STEAL);
        if (lvl == Difficulty::EASY && !e.victims().empty()) { c.colour = e.victims().front(); return c; }
        int most = -1;
        for (const std::string &colour : e.victims()) {
            for (int i = 0; i < e.builderCount(); ++i) {
                if (e.builder(i).getColour() != colour) continue;
                int score = e.builder(i).totalResources() + (lvl == Difficulty::HARD ? 100 * e.publicPoints(i) : 0);
                if (score > most) {
                    most = score;
                    c.colour = colour;
                }
            }
        }
        return c;
    }

    using Cost = std::map<ResourceType, int>;

    // what the bot is saving up for, most wanted first: a cabin if there is room, then an upgrade, then a blueprint
    std::vector<Cost> goals(const GameEngine &e, int selfIdx) {
        const Board &board = e.board();
        const Builder &me = e.builder(selfIdx);
        std::vector<Cost> out;
        if (!board.legalResidenceSpots(me, false).empty()) out.push_back(BASEMENT_COST);
        bool house = false, tower = false;
        for (auto [v, type] : board.residencesOf(me)) { house = house || type == 'B'; tower = tower || type == 'H'; }
        if (tower) out.push_back(TOWER_COST);
        if (house) out.push_back(HOUSE_COST);
        if (e.devDeckRemaining() > 0) out.push_back(DEV_COST);
        return out;
    }

    int need(const Cost &cost, ResourceType r) {
        auto it = cost.find(r);
        return it == cost.end() ? 0 : it->second;
    }

    // cards still missing for a goal
    int missing(const Builder &me, const Cost &cost) {
        int total = 0;
        for (const auto &[type, amount] : cost) total += std::max(0, amount - me.getResource(type));
        return total;
    }

    bool wouldAccept(const GameEngine &e, int meIdx, int proposer, ResourceType give, ResourceType take, Difficulty lvl);

    // Offer a swap when one card short of the next build and holding a spare of something else.
    // Rare on purpose: at most one offer a turn, and not again for 12 finished turns (three rounds).
    bool wantsToTrade(const GameEngine &e, int selfIdx, Command &out, Difficulty lvl) {
        if (lvl == Difficulty::EASY) return false;
        if (e.offersThisTurn() > 0 || e.turnsSinceOffer(selfIdx) < 12) return false;
        const Builder &me = e.builder(selfIdx);
        for (const Cost &goal : goals(e, selfIdx)) {
            if (missing(me, goal) != 1) continue;
            ResourceType want = ResourceType::BRICK;
            for (const auto &[type, amount] : goal) if (me.getResource(type) < amount) want = type;
            // the biggest spare pile (more than the goal needs) is what we offer
            int spare = 0;
            ResourceType offer = want;
            for (int r = 0; r < 5; ++r) {
                ResourceType t = static_cast<ResourceType>(r);
                if (t == want) continue;
                int extra = me.getResource(t) - need(goal, t);
                if (extra > spare) { spare = extra; offer = t; }
            }
            if (spare < 1) continue;
            // ask the weakest builder who has the card and would plausibly say yes
            int partner = -1;
            for (int i = 0; i < e.builderCount(); ++i) {
                if (i == selfIdx || e.builder(i).getResource(want) < 1 || !wouldAccept(e, i, selfIdx, offer, want, lvl)) continue;
                if (partner < 0 || e.publicPoints(i) < e.publicPoints(partner)) partner = i;
            }
            if (partner < 0) continue;
            out = make(CommandType::PROPOSE_TRADE);
            out.colour = e.builder(partner).getColour();
            out.give = offer;
            out.take = want;
            return true;
        }
        return false;
    }

    // would builder `me` accept receiving `give` for `take` from `proposer`?
    // yes if it moves them towards a build and costs nothing they need
    bool wouldAccept(const GameEngine &e, int meIdx, int proposer, ResourceType give, ResourceType take, Difficulty lvl) {
        const Builder &me = e.builder(meIdx);
        if (lvl == Difficulty::EASY) return me.getResource(take) >= 1; // takes any deal it can pay
        if (e.publicPoints(proposer) >= (lvl == Difficulty::HARD ? 6 : 8)) return false; // not feeding the leader
        for (const Cost &goal : goals(e, meIdx)) {
            if (me.getResource(give) < need(goal, give) && me.getResource(take) - need(goal, take) >= 1) return true;
        }
        // no plan in mind: swap a card we hold twice over for one we lack entirely
        return me.getResource(give) == 0 && me.getResource(take) >= 2;
    }

    Command respondToTrade(const GameEngine &e, int selfIdx, Difficulty lvl) {
        Command c = make(CommandType::RESPOND_TRADE);
        auto offer = e.pendingTrade();
        if (!offer) return c;
        c.accept = wouldAccept(e, selfIdx, e.activeIndex(), offer->give, offer->take, lvl);
        return c;
    }

    // the road that reaches the best unclaimed corner
    int bestRoad(const GameEngine &e, int selfIdx) {
        const Board &board = e.board();
        const Builder &me = e.builder(selfIdx);
        return best(board.legalRoadEdges(me), [&](int eIdx) {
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
    }

    // after a 7: drop the cards that matter least. Cards the next build needs go last; of the rest, drop from the biggest pile.
    Command discard(const GameEngine &e, int selfIdx) {
        const Builder &me = e.builder(selfIdx);
        Command c = make(CommandType::DISCARD);
        int owed = e.discardOwed(selfIdx);
        const std::vector<Cost> wants = goals(e, selfIdx);
        int held[5];
        for (int r = 0; r < 5; ++r) held[r] = me.getResource(static_cast<ResourceType>(r));
        for (int k = 0; k < owed; ++k) {
            int pick = -1;
            double worst = -1e9;
            for (int r = 0; r < 5; ++r) {
                if (held[r] <= 0) continue;
                ResourceType t = static_cast<ResourceType>(r);
                int needed = wants.empty() ? 0 : need(wants.front(), t);
                // surplus beyond the first goal counts most; ties go to the larger pile
                double score = (held[r] - needed) * 10 + held[r];
                if (score > worst) { worst = score; pick = r; }
            }
            --held[pick];
            c.cards[static_cast<ResourceType>(pick)] += 1;
        }
        return c;
    }

    // before the roll the only useful card is a knight, and only to unblock our own tile
    Command beforeRoll(const GameEngine &e, int selfIdx, Difficulty lvl) {
        const Board &board = e.board();
        if (lvl != Difficulty::EASY && e.canPlayDev(DevCard::KNIGHT) && e.devCardsHeld(selfIdx, DevCard::KNIGHT) > 0 &&
            board.tileWeight(board.getGeeseTile(), e.builder(selfIdx)) > 0) {
            return make(CommandType::PLAY_KNIGHT);
        }
        return make(CommandType::ROLL_FAIR);
    }

    Command act(const GameEngine &e, int selfIdx, Difficulty lvl) {
        const Board &board = e.board();
        const Builder &me = e.builder(selfIdx);
        const bool cards = lvl != Difficulty::EASY; // easy bots ignore blueprints

        // roads from a Road Building card are free: spend them
        if (e.freeRoads() > 0) {
            int edge = bestRoad(e, selfIdx);
            if (edge >= 0) return make(CommandType::BUILD_ROAD, edge);
        }
        // development cards: play what helps, one per turn
        if (cards && e.canPlayDev(DevCard::KNIGHT) && e.devCardsHeld(selfIdx, DevCard::KNIGHT) > 0) return make(CommandType::PLAY_KNIGHT);
        if (cards && e.canPlayDev(DevCard::ROAD_BUILDING) && e.devCardsHeld(selfIdx, DevCard::ROAD_BUILDING) > 0 &&
            !board.legalRoadEdges(me).empty() && board.roadCount(me) <= MAX_ROADS - 2) {
            return make(CommandType::PLAY_ROAD_BUILDING);
        }
        if (cards && e.canPlayDev(DevCard::YEAR_OF_PLENTY) && e.devCardsHeld(selfIdx, DevCard::YEAR_OF_PLENTY) > 0) {
            // ask for the two cards we are shortest of for the next building
            Command c = make(CommandType::PLAY_YEAR_OF_PLENTY);
            std::vector<ResourceType> need;
            for (const auto &[type, amount] : BASEMENT_COST) if (me.getResource(type) < amount) need.push_back(type);
            for (const auto &[type, amount] : TOWER_COST) if (me.getResource(type) < amount) need.push_back(type);
            if (need.empty()) need = {ResourceType::GLASS, ResourceType::HEAT};
            c.give = need[0];
            c.take = need.size() > 1 ? need[1] : need[0];
            return c;
        }
        if (cards && e.canPlayDev(DevCard::MONOPOLY) && e.devCardsHeld(selfIdx, DevCard::MONOPOLY) > 0) {
            // take the resource the others hold the most of
            Command c = make(CommandType::PLAY_MONOPOLY);
            int mostHeld = -1;
            for (int r = 0; r < 5; ++r) {
                int held = 0;
                for (int i = 0; i < e.builderCount(); ++i)
                    if (i != selfIdx) held += e.builder(i).getResource(static_cast<ResourceType>(r));
                if (held > mostHeld) { mostHeld = held; c.give = static_cast<ResourceType>(r); }
            }
            return c;
        }

        // stuck without one resource type but holding a hoard of another: use the bank
        int most = 0, fewest = 0;
        const ResourceType order[] = {ResourceType::BRICK, ResourceType::ENERGY, ResourceType::GLASS,
                                      ResourceType::WIFI, ResourceType::HEAT};
        for (int i = 1; i < 5; ++i) {
            if (me.getResource(order[i]) > me.getResource(order[most])) most = i;
            if (me.getResource(order[i]) < me.getResource(order[fewest])) fewest = i;
        }
        if (cards && me.getResource(order[most]) >= board.bankRate(me, order[most]) && me.getResource(order[fewest]) == 0) {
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
            int edge = bestRoad(e, selfIdx);
            if (edge >= 0) return make(CommandType::BUILD_ROAD, edge);
        }
        Command offer;
        if (wantsToTrade(e, selfIdx, offer, lvl)) return offer;
        // nothing to build: a development card is the best use of spare cards
        if (cards && me.canAfford(DEV_COST) && e.devDeckRemaining() > 0) return make(CommandType::BUY_DEV_CARD);
        return make(CommandType::END_TURN);
    }
}

BotPlayer::BotPlayer(int self, Difficulty level) : self{self}, level{level} {}

Command BotPlayer::nextCommand(const GameEngine &e) {
    switch (e.phase()) {
        case Phase::SETUP: return placeBasement(e, e.builder(self), level);
        case Phase::ROLL: return beforeRoll(e, self, level);
        case Phase::DISCARD: return discard(e, self);
        case Phase::MOVE_GEESE: return moveGeese(e, self, level);
        case Phase::STEAL: return steal(e, level);
        case Phase::ACTION: return act(e, self, level);
        case Phase::TRADE_RESPONSE: return respondToTrade(e, self, level);
        case Phase::GAME_OVER: break;
    }
    return make(CommandType::END_TURN);
}
