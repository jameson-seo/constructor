module Player;

import <utility>;

std::optional<CommandType> commandTypeFromString(const std::string &name) {
    static const std::pair<const char *, CommandType> NAMES[] = {
        {"PLACE_BASEMENT", CommandType::PLACE_BASEMENT}, {"ROLL", CommandType::ROLL_FAIR},
        {"MOVE_GEESE", CommandType::MOVE_GEESE},         {"STEAL", CommandType::STEAL},
        {"BUILD_ROAD", CommandType::BUILD_ROAD},         {"BUILD_RESIDENCE", CommandType::BUILD_RESIDENCE},
        {"IMPROVE", CommandType::IMPROVE},               {"PROPOSE_TRADE", CommandType::PROPOSE_TRADE},
        {"RESPOND_TRADE", CommandType::RESPOND_TRADE},   {"BANK_TRADE", CommandType::BANK_TRADE},
        {"BUY_DEV_CARD", CommandType::BUY_DEV_CARD},     {"PLAY_KNIGHT", CommandType::PLAY_KNIGHT},
        {"PLAY_ROAD_BUILDING", CommandType::PLAY_ROAD_BUILDING},
        {"PLAY_YEAR_OF_PLENTY", CommandType::PLAY_YEAR_OF_PLENTY},
        {"PLAY_MONOPOLY", CommandType::PLAY_MONOPOLY}, {"DISCARD", CommandType::DISCARD}, {"END_TURN", CommandType::END_TURN}};
    for (const auto &[n, t] : NAMES) if (name == n) return t;
    return std::nullopt;
}

Outcome apply(GameEngine &engine, const Command &c) {
    switch (c.type) {
        case CommandType::PLACE_BASEMENT: return engine.placeBasement(c.number);
        case CommandType::ROLL_FAIR: return engine.rollFair();
        case CommandType::MOVE_GEESE: return engine.moveGeese(c.number);
        case CommandType::STEAL: return engine.steal(c.colour);
        case CommandType::BUILD_ROAD: return engine.buildRoad(c.number);
        case CommandType::BUILD_RESIDENCE: return engine.buildResidence(c.number);
        case CommandType::IMPROVE: return engine.improveResidence(c.number);
        case CommandType::PROPOSE_TRADE: return engine.proposeTrade(c.colour, c.give, c.take);
        case CommandType::RESPOND_TRADE: return engine.respondTrade(c.accept);
        case CommandType::BANK_TRADE: return engine.bankTrade(c.give, c.take);
        case CommandType::BUY_DEV_CARD: return engine.buyDevCard();
        case CommandType::PLAY_KNIGHT: return engine.playKnight();
        case CommandType::PLAY_ROAD_BUILDING: return engine.playRoadBuilding();
        case CommandType::PLAY_YEAR_OF_PLENTY: return engine.playYearOfPlenty(c.give, c.take);
        case CommandType::PLAY_MONOPOLY: return engine.playMonopoly(c.give);
        case CommandType::DISCARD: return engine.discard(c.cards);
        case CommandType::END_TURN: return engine.endTurn();
    }
    Outcome bad;
    bad.error = Error::INVALID_ARGUMENT;
    return bad;
}

BotRun playBots(GameEngine &engine, const std::vector<Player *> &players, int maxSteps) {
    BotRun run;
    while (engine.phase() != Phase::GAME_OVER) {
        int who = engine.deciderIndex();
        if (who < 0 || who >= static_cast<int>(players.size()) || !players[who]) break; // human
        if (run.steps >= maxSteps) {
            run.stuck = true;
            run.problem = "step limit reached";
            break;
        }
        ++run.steps;
        Command c = players[who]->nextCommand(engine);
        Outcome o = apply(engine, c);
        if (!o.ok()) {
            run.stuck = true;
            run.problem = "bot " + engine.builder(who).getColour() + " issued a rejected command (" +
                          message(o.error) + ") in phase " + toString(engine.phase());
            break;
        }
        for (Event &e : o.events) run.events.push_back(std::move(e));
    }
    return run;
}
