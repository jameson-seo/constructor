export module Player;

// A Player turns the current game state into the next Command. Bots implement
// it; a human is simply "no Player" because their commands arrive from the UI.
// Commands are plain values so the CLI, bots and the HTTP server all share one
// way of talking to the engine.

import GameEngine;
import ResourceType;
import <map>;
import <optional>;
import <string>;
import <vector>;

export enum class CommandType {
    PLACE_BASEMENT,   // number = vertex
    ROLL_FAIR,
    MOVE_GEESE,       // number = tile
    STEAL,            // colour = victim
    BUILD_ROAD,       // number = edge
    BUILD_RESIDENCE,  // number = vertex
    IMPROVE,          // number = vertex
    PROPOSE_TRADE,    // colour = partner, give / take
    RESPOND_TRADE,    // accept
    BANK_TRADE,       // give the bank rate of `give` (4, 3 or 2), receive 1 of `take`
    BUY_DEV_CARD,
    PLAY_KNIGHT,
    PLAY_ROAD_BUILDING,
    PLAY_YEAR_OF_PLENTY, // give = first resource, take = second
    PLAY_MONOPOLY,       // give = the resource to take from everyone
    DISCARD,             // cards = what to drop after a 7
    END_TURN
};

export struct Command {
    CommandType type = CommandType::END_TURN;
    int number = -1;
    std::string colour;
    ResourceType give = ResourceType::BRICK;
    ResourceType take = ResourceType::BRICK;
    bool accept = false;
    std::map<ResourceType, int> cards;
};

// "BUILD_ROAD" -> CommandType::BUILD_ROAD; nothing for an unknown name
export std::optional<CommandType> commandTypeFromString(const std::string &name);

export class Player {
  public:
    virtual ~Player() = default;
    // the next command for the builder who must act (GameEngine::deciderIndex())
    virtual Command nextCommand(const GameEngine &engine) = 0;
};

// run one command on the engine
export Outcome apply(GameEngine &engine, const Command &command);

export struct BotRun {
    std::vector<Event> events;  // everything that happened, in order
    int steps = 0;
    bool stuck = false;         // a bot issued a rejected command or maxSteps ran out
    std::string problem;        // what went wrong when stuck
};

// Let bots act until the next decision belongs to a human or the game ends.
// players[i] drives builder i; nullptr means a human.
export BotRun playBots(GameEngine &engine, const std::vector<Player *> &players,
                       int maxSteps = 1000);
