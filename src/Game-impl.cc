module Game;

import Builder;
import ResourceType;
import Dice;
import LoadedDice;
import FairDice;
import <iostream>;
import <utility>;
import <fstream>;
import <sstream>;
import <stdexcept>;
import <map>;
import <vector>;
import <cctype>;

namespace {
    void printHelp() {
        std::cout << "Valid commands:" << std::endl;
        std::cout << "board" << std::endl;
        std::cout << "status" << std::endl;
        std::cout << "residences" << std::endl;
        std::cout << "build-road <edge#>" << std::endl;
        std::cout << "build-res <housing#>" << std::endl;
        std::cout << "improve <housing#>" << std::endl;
        std::cout << "trade <colour> <give> <take>" << std::endl;
        std::cout << "next" << std::endl;
        std::cout << "save <file>" << std::endl;
        std::cout << "help" << std::endl;
    }

    void discardLine() {
        std::string rest;
        std::getline(std::cin, rest);
    }

    int resourceIndex(std::string name) {
        for (char &c : name) c = std::toupper(static_cast<unsigned char>(c));
        const std::string names[] = {"BRICK", "ENERGY", "GLASS", "HEAT", "WIFI"};
        for (int i = 0; i < 5; ++i) {
            if (name == names[i]) return i;
        }
        return -1;
    }

    char playAgainAnswer() { // 'y', 'n', or 'e' for EOF
        std::cout << "Would you like to play again?" << std::endl;
        while (true) {
            std::cout << "> ";
            std::string ans;
            if (!(std::cin >> ans)) return 'e';
            if (ans == "yes") return 'y';
            if (ans == "no") return 'n';
        }
    }

    void printResources(const std::map<ResourceType, int> &resources) {
        for (const auto &[type, amount] : resources)
            std::cout << amount << " " << toString(type) << std::endl;
    }

    // turns the engine's structured events into the CLI's text
    void printEvents(const Outcome &o) {
        for (const Event &e : o.events) {
            switch (e.kind) {
                case EventKind::GAINED:
                    std::cout << "Builder " << e.colour << " gained:" << std::endl;
                    printResources(e.resources);
                    break;
                case EventKind::NO_GAIN:
                    std::cout << "No builders gained resources." << std::endl;
                    break;
                case EventKind::LOST_TO_GEESE:
                    std::cout << "Builder " << e.colour << " loses " << e.number
                              << " resources to the geese. They lose:" << std::endl;
                    printResources(e.resources);
                    break;
                case EventKind::NO_VICTIM:
                    std::cout << "Builder " << e.colour
                              << " has no builders to steal from." << std::endl;
                    break;
                case EventKind::VICTIMS:
                    std::cout << "Builder " << e.colour << " can choose to steal from ";
                    for (std::size_t i = 0; i < e.list.size(); ++i) {
                        if (i > 0) std::cout << ", ";
                        std::cout << e.list[i];
                    }
                    std::cout << "." << std::endl;
                    break;
                case EventKind::STOLE:
                    std::cout << "Builder " << e.colour << " steals "
                              << toString(e.resources.begin()->first) << " from builder "
                              << e.other << "." << std::endl;
                    break;
                case EventKind::TRADE_OFFERED:
                    std::cout << e.colour << " offers " << e.other << " one "
                              << toString(e.resources.begin()->first) << " for one "
                              << toString(e.requested.begin()->first) << "." << std::endl;
                    break;
                default:
                    break; // the UI shows these; the terminal does not
            }
        }
    }
}

GameEngine Game::loadEngine(const std::string &loadFile) {
    std::ifstream in{loadFile};
    if (!in) throw std::runtime_error{"cannot open saved game: " + loadFile};
    std::ostringstream data;
    data << in.rdbuf();
    return GameEngine::fromSave(data.str());
}

Game::Game(Board board) : engine{std::move(board)} {}

Game::Game(const std::string &loadFile) : engine{loadEngine(loadFile)}, loaded{true} {}

bool Game::placeInitialBasements() {
    while (engine.phase() == Phase::SETUP) {
        Builder &b = engine.active();
        std::cout << "Builder " << b.getColour()
                  << ", where do you want to build a basement?" << std::endl;
        std::cout << "> ";
        int v;
        if (!(std::cin >> v)) {
            if (std::cin.eof()) return false;
            std::cin.clear();
            std::cin.ignore(10000, '\n');
            std::cout << "You cannot build here." << std::endl;
            continue;
        }
        Outcome o = engine.placeBasement(v);
        if (!o.ok()) std::cout << message(o.error) << std::endl;
    }
    return true;
}

void Game::play() {
    while (playOne()) reset();
}

bool Game::playOne() {
    if (!loaded) {
        if (!placeInitialBasements()) { // EOF during setup
            save("backup.sv");
            return false;
        }
    }
    while (true) {
        Builder &b = engine.active();
        engine.board().print();
        std::cout << "Builder " << b.getColour() << "'s turn." << std::endl;
        b.printStatus();

        // roll phase: only load, fair, roll are valid
        int roll = -1;
        while (roll < 0) {
            std::cout << "> ";
            std::string cmd;
            if (!(std::cin >> cmd)) { save("backup.sv"); return false; }
            if (cmd == "roll") {
                roll = b.rollDice();
                if (std::cin.eof()) { save("backup.sv"); return false; }
            }
            else if (cmd == "load") b.setDice(new LoadedDice{});
            else if (cmd == "fair") b.setDice(new FairDice{});
            else std::cout << "Invalid command." << std::endl;
        }
        handleRoll(roll);

        // action phase
        bool turnDone = false;
        while (!turnDone) {
            std::cout << "> ";
            std::string cmd;
            if (!(std::cin >> cmd)) { save("backup.sv"); return false; }
            if (cmd == "next") {
                engine.endTurn();
                turnDone = true;
            } else if (cmd == "board") {
                engine.board().print();
            } else if (cmd == "status") {
                for (int i = 0; i < engine.builderCount(); ++i) engine.builder(i).printStatus();
            } else if (cmd == "residences") {
                b.printResidences();
            } else if (cmd == "save") {
                std::string filename;
                if (!(std::cin >> filename)) { save("backup.sv"); return false; }
                save(filename);
            } else if (cmd == "build-road" || cmd == "build-res" || cmd == "improve") {
                int n;
                if (std::cin >> n) {
                    Outcome o = cmd == "build-road" ? engine.buildRoad(n)
                              : cmd == "build-res" ? engine.buildResidence(n)
                                                   : engine.improveResidence(n);
                    if (!o.ok()) std::cout << message(o.error) << std::endl;
                    else if (engine.phase() == Phase::GAME_OVER) return playAgainAnswer() == 'y';
                } else if (std::cin.eof()) {
                    save("backup.sv");
                    return false;
                } else {
                    std::cin.clear();
                    discardLine();
                    std::cout << "Invalid command." << std::endl;
                }
            } else if (cmd == "trade") {
                if (!trade()) { save("backup.sv"); return false; }
            } else if (cmd == "help") {
                printHelp();
            } else {
                std::cout << "Invalid command." << std::endl;
            }
        }
    }
}

bool Game::trade() {
    std::string colour, give, take;
    if (!(std::cin >> colour >> give >> take)) {
        if (std::cin.eof()) return false;
        std::cin.clear();
        discardLine();
        std::cout << "Invalid command." << std::endl;
        return true;
    }
    int giveIdx = resourceIndex(give), takeIdx = resourceIndex(take);
    if (giveIdx < 0 || takeIdx < 0) {
        std::cout << "Invalid command." << std::endl;
        return true;
    }
    Outcome offer = engine.proposeTrade(colour, static_cast<ResourceType>(giveIdx),
                                        static_cast<ResourceType>(takeIdx));
    if (!offer.ok()) {
        std::cout << message(offer.error) << std::endl;
        return true;
    }
    printEvents(offer);
    std::cout << "Does " << colour << " accept this offer?" << std::endl;
    while (true) {
        std::cout << "> ";
        std::string ans;
        if (!(std::cin >> ans)) return false;
        if (ans == "yes") { engine.respondTrade(true); return true; }
        if (ans == "no") { engine.respondTrade(false); return true; }
    }
}

void Game::reset() {
    engine.reset();
    loaded = false;
}

void Game::save(const std::string &filename) {
    std::ofstream out{filename};
    out << engine.saveString();
}

void Game::handleRoll(int roll) {
    Outcome o = engine.roll(roll);
    printEvents(o);
    if (engine.phase() == Phase::MOVE_GEESE) moveGeese();
}

// after a 7: the active builder chooses a tile, then (maybe) someone to steal from
void Game::moveGeese() {
    std::cout << "Choose where to place the GEESE." << std::endl;
    while (true) {
        std::cout << "> ";
        int t;
        if (!(std::cin >> t)) {
            if (std::cin.eof()) return;
            std::cin.clear();
            std::cin.ignore(10000, '\n');
            continue;
        }
        Outcome o = engine.moveGeese(t);
        if (!o.ok()) continue; // out of range or same tile: ask again
        printEvents(o);
        break;
    }
    if (engine.phase() != Phase::STEAL) return;

    std::cout << "Choose a builder to steal from." << std::endl;
    while (true) {
        std::cout << "> ";
        std::string colour;
        if (!(std::cin >> colour)) return;
        Outcome o = engine.steal(colour);
        if (o.ok()) {
            printEvents(o);
            return;
        }
    }
}
