export module GameEngine;

// The rules of Constructor as a state machine with no console I/O.
// Every command validates the current phase, mutates state, and returns an
// Outcome: an error code, or the list of Events describing what happened.
// The CLI (Game) and the web server both drive this same class.

import Board;
import Builder;
import ResourceType;
import <map>;
import <memory>;
import <optional>;
import <string>;
import <vector>;

export enum class Phase {
    SETUP,           // placing the initial basements (B R O Y Y O R B)
    ROLL,            // active builder must roll
    MOVE_GEESE,      // a 7 was rolled: active builder must move the geese
    STEAL,           // geese moved next to victims: active builder must pick one
    ACTION,          // build, improve, trade, or end the turn
    TRADE_RESPONSE,  // a trade offer is waiting for the other builder's answer
    GAME_OVER        // someone reached 10 points
};

export enum class Error {
    NONE,
    WRONG_PHASE,             // command not allowed right now
    INVALID_LOCATION,        // illegal vertex / edge / residence
    INSUFFICIENT_RESOURCES,
    INVALID_ARGUMENT         // bad number, unknown colour, ...
};

export enum class EventKind {
    ROLLED,            // colour rolled `number`
    GAINED,            // colour received `resources`
    NO_GAIN,           // nobody received anything
    LOST_TO_GEESE,     // colour lost `number` cards (`resources`) to the geese
    GEESE_MOVED,       // geese now on tile `number`
    NO_VICTIM,         // nobody to steal from
    VICTIMS,           // colour may steal from the builders in `list`
    STOLE,             // colour stole `resources` from `other`
    BUILT_ROAD,        // colour built a road on edge `number`
    BUILT_RESIDENCE,   // colour built a basement at vertex `number`
    IMPROVED,          // colour improved the residence at vertex `number`
    TRADE_OFFERED,     // colour offers `other` `resources` for `requested`
    TRADE_ACCEPTED,
    TRADE_DECLINED,
    BANK_TRADED,       // colour gave `resources` (4 of one) to the bank for `requested` (1)
    TURN_ENDED,        // colour's turn ended; `other` is next
    GAME_WON           // colour won
};

export struct Event {
    EventKind kind;
    std::string colour;
    std::string other;
    int number = -1;
    std::map<ResourceType, int> resources;
    std::map<ResourceType, int> requested;
    std::vector<std::string> list;
};

export struct Outcome {
    Error error = Error::NONE;
    std::vector<Event> events;
    bool ok() const { return error == Error::NONE; }
};

export std::string toString(Phase p);
export std::string toString(EventKind k);
export std::string toString(Error e); // stable API code, e.g. "INVALID_LOCATION"
export std::string message(Error e);
// JSON array of events (resource names are UPPERCASE: "BRICK", "ENERGY", ...)
export std::string eventsToJson(const std::vector<Event> &events); // player-facing text, e.g. "You cannot build here."

// an outstanding trade offer: the active builder gives `give`, builder `to` gives `take`
export struct TradeOffer { int to; ResourceType give; ResourceType take; };

export class GameEngine {
    using PendingTrade = TradeOffer;

    Board board_;
    std::vector<std::unique_ptr<Builder>> builders_;
    Phase phase_ = Phase::SETUP;
    int curTurn = 0;
    int setupStep = 0;
    std::string winner_;
    std::vector<std::string> victims_;
    std::optional<PendingTrade> pending;

    void freshBuilders();
    Builder *byColour(const std::string &colour);
    Outcome checkWin(Outcome o);
    std::string legalJson() const; // what the deciding builder may do right now

  public:
    explicit GameEngine(Board board);

    // Restore from the text produced by saveString(); throws std::runtime_error if malformed.
    static GameEngine fromSave(const std::string &data);

    // The fixed board shape as JSON: {"tiles":[[6 vertex ids] x19],"edges":[[2 vertex ids] x72]}.
    // Tile corner order: topL, topR, midL, midR, botL, botR (see docs/api.md).
    static std::string topologyJson();

    // --- commands (each returns WRONG_PHASE if not allowed in the current phase) ---
    Outcome placeBasement(int vertex);
    Outcome roll(int value);   // 2..12; the caller supplies the dice
    Outcome rollFair();        // two fair dice from the shared seeded RNG
    Outcome moveGeese(int tile);
    Outcome steal(const std::string &colour);
    Outcome buildRoad(int edge);
    Outcome buildResidence(int vertex);
    Outcome improveResidence(int vertex);
    Outcome proposeTrade(const std::string &colour, ResourceType give, ResourceType take);
    Outcome respondTrade(bool accept);
    Outcome bankTrade(ResourceType give, ResourceType take); // 4:1 with the bank
    Outcome endTurn();
    void reset();              // new game on the same tile layout

    // --- state ---
    Phase phase() const { return phase_; }
    int turn() const { return curTurn; }
    const std::string &winner() const { return winner_; }
    const std::vector<std::string> &victims() const { return victims_; }
    int builderCount() const { return static_cast<int>(builders_.size()); }
    Builder &builder(int i) { return *builders_[i]; }
    const Builder &builder(int i) const { return *builders_[i]; }
    int activeIndex() const;   // index of active()
    // index of the builder who must act next: the trade target while an offer is
    // pending, otherwise the active builder
    int deciderIndex() const;
    std::optional<TradeOffer> pendingTrade() const { return pending; }
    Builder &active();         // placing builder in SETUP, otherwise the builder whose turn it is
    const Builder &active() const;
    Board &board() { return board_; }
    const Board &board() const { return board_; }

    // --- serialization ---
    // JSON snapshot of everything a UI needs (compact, single line).
    std::string toJson() const;
    // Save-file text. The turn marker names the builder who starts after loading:
    // the next builder once the active one has rolled, the same builder before the roll.
    std::string saveString() const;
};
