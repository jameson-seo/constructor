module Game;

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
    const std::string COLOURS[] = {"Blue", "Red", "Orange", "Yellow"};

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

    // Board reports why a build failed; the CLI turns that into a message
    bool report(BuildResult r) {
        if (r == BuildResult::CANNOT_BUILD_HERE) std::cout << "You cannot build here." << std::endl;
        if (r == BuildResult::NOT_ENOUGH_RESOURCES) std::cout << "You do not have enough resources." << std::endl;
        return r == BuildResult::OK;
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
}

Game::Game(Board board) : board{std::move(board)} {
    for (const auto &colour : COLOURS) {
        builders.push_back(std::make_unique<Builder>(colour));
    }
}

// reads only the board line so the Board member can be built first
Board Game::boardFromSave(const std::string &loadFile) {
    std::ifstream in{loadFile};
    if (!in) throw std::runtime_error{"cannot open saved game: " + loadFile};
    std::string line;
    for (int i = 0; i < 5; ++i) std::getline(in, line); // curTurn + 4 builders
    std::vector<ResourceType> resources;
    std::vector<int> values;
    for (int t = 0; t < 19; ++t) {
        int r, v;
        if (!(in >> r >> v)) {
            throw std::runtime_error{"saved game " + loadFile + " has a malformed board"};
        }
        resources.push_back(static_cast<ResourceType>(r));
        values.push_back(v);
    }
    return Board{resources, values};
}

Game::Game(const std::string &loadFile)
    : board{boardFromSave(loadFile)}, loaded{true} {
    for (const auto &colour : COLOURS) {
        builders.push_back(std::make_unique<Builder>(colour));
    }
    std::ifstream in{loadFile};
    std::string line;
    in >> curTurn;
    std::getline(in, line);
    for (int i = 0; i < 4; ++i) {
        std::getline(in, line);
        std::istringstream ss{line};
        Builder &b = *builders[i];
        for (int r = 0; r < 5; ++r) {
            int amount;
            ss >> amount;
            b.gainResource(static_cast<ResourceType>(r), amount);
        }
        std::string tok;
        ss >> tok; // "r"
        while (ss >> tok && tok != "h") board.loadRoad(std::stoi(tok), b);
        int v;
        char type;
        while (ss >> v >> type) board.loadResidence(v, b, type);
    }
    std::getline(in, line); // board line, consumed by boardFromSave
    int geese;
    if (in >> geese) board.moveGeese(geese);
}

bool Game::placeInitialBasements() {
    const int order[] = {0, 1, 2, 3, 3, 2, 1, 0}; // B-R-O-Y-Y-O-R-B
    for (int i = 0; i < 8; ++i) {
        Builder &b = *builders[order[i]];
        while (true) {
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
            if (!report(board.buildResidence(v, b, true))) continue;
            if (i >= 4) board.grantInitialResources(v, b); // second basement pays
            break;
        }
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
        Builder &b = *builders[curTurn];
        board.print();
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
                nextTurn();
                turnDone = true;
            } else if (cmd == "board") {
                board.print();
            } else if (cmd == "status") {
                for (const auto &p : builders) p->printStatus();
            } else if (cmd == "residences") {
                b.printResidences();
            } else if (cmd == "save") {
                std::string filename;
                if (!(std::cin >> filename)) { save("backup.sv"); return false; }
                save(filename);
            } else if (cmd == "build-road" || cmd == "build-res" || cmd == "improve") {
                int n;
                if (std::cin >> n) {
                    bool built = false;
                    if (cmd == "build-road") report(board.buildRoad(n, b));
                    else if (cmd == "build-res") built = report(board.buildResidence(n, b));
                    else built = report(board.improveResidence(n, b));
                    if (built && b.getPoints() >= 10) return playAgainAnswer() == 'y';
                } else if (std::cin.eof()) {
                    save("backup.sv");
                    return false;
                } else {
                    std::cin.clear();
                    discardLine();
                    std::cout << "Invalid command." << std::endl;
                }
            } else if (cmd == "trade") {
                if (!trade(b)) { save("backup.sv"); return false; }
            } else if (cmd == "help") {
                printHelp();
            } else {
                std::cout << "Invalid command." << std::endl;
            }
        }
    }
}

bool Game::trade(Builder &active) {
    std::string colour, give, take;
    if (!(std::cin >> colour >> give >> take)) {
        if (std::cin.eof()) return false;
        std::cin.clear();
        discardLine();
        std::cout << "Invalid command." << std::endl;
        return true;
    }
    Builder *other = nullptr;
    for (const auto &p : builders) {
        if (p->getColour() == colour && p.get() != &active) other = p.get();
    }
    int giveIdx = resourceIndex(give), takeIdx = resourceIndex(take);
    if (!other || giveIdx < 0 || takeIdx < 0) {
        std::cout << "Invalid command." << std::endl;
        return true;
    }
    ResourceType giveType = static_cast<ResourceType>(giveIdx);
    ResourceType takeType = static_cast<ResourceType>(takeIdx);
    if (!active.canAfford({{giveType, 1}}) || !other->canAfford({{takeType, 1}})) {
        std::cout << "You do not have enough resources." << std::endl;
        return true;
    }
    std::cout << active.getColour() << " offers " << other->getColour() << " one "
              << toString(giveType) << " for one " << toString(takeType) << "."
              << std::endl;
    std::cout << "Does " << other->getColour() << " accept this offer?" << std::endl;
    while (true) {
        std::cout << "> ";
        std::string ans;
        if (!(std::cin >> ans)) return false;
        if (ans == "yes") {
            active.loseResource(giveType, 1);
            active.gainResource(takeType, 1);
            other->gainResource(giveType, 1);
            other->loseResource(takeType, 1);
            return true;
        }
        if (ans == "no") return true;
    }
}

// rebuild the same tile layout with fresh builders for a new game
void Game::reset() {
    std::istringstream ss{board.layoutString()};
    std::vector<ResourceType> resources;
    std::vector<int> values;
    for (int t = 0; t < 19; ++t) {
        int r, v;
        ss >> r >> v;
        resources.push_back(static_cast<ResourceType>(r));
        values.push_back(v);
    }
    board = Board{resources, values};
    builders.clear();
    for (const auto &colour : COLOURS) {
        builders.push_back(std::make_unique<Builder>(colour));
    }
    curTurn = 0;
    loaded = false;
}

void Game::save(const std::string &filename) {
    std::ofstream out{filename};
    // the save marks the next builder as the one whose turn starts on load
    out << (curTurn + 1) % 4 << std::endl;
    for (const auto &b : builders) out << b->dataString() << std::endl;
    out << board.layoutString() << std::endl;
    out << board.getGeeseTile() << std::endl;
}

void Game::nextTurn() {
    curTurn = (curTurn + 1) % 4;
}

void Game::handleRoll(int roll) {
    if (roll == 7) {
        moveGeese();
    } else {
        const Payout gained = board.distributeResources(roll);
        const std::string order[] = {"Blue", "Red", "Orange", "Yellow"};
        for (const auto &colour : order) {
            auto it = gained.find(colour);
            if (it == gained.end()) continue;
            std::cout << "Builder " << colour << " gained:" << std::endl;
            for (const auto &[type, amount] : it->second)
                std::cout << amount << " " << toString(type) << std::endl;
        }
        if (gained.empty()) std::cout << "No builders gained resources." << std::endl;
    }
}

void Game::moveGeese() {
    // builders holding 10+ resources lose half, drawn at random
    for (const auto &p : builders) {
        int total = p->totalResources();
        if (total < 10) continue;
        int lost = total / 2;
        std::map<ResourceType, int> lostCounts;
        for (int i = 0; i < lost; ++i) lostCounts[p->stealRandomResource()] += 1;
        std::cout << "Builder " << p->getColour() << " loses " << lost
                  << " resources to the geese. They lose:" << std::endl;
        for (const auto &[type, amount] : lostCounts)
            std::cout << amount << " " << toString(type) << std::endl;
    }

    std::cout << "Choose where to place the GEESE." << std::endl;
    int t;
    while (true) {
        std::cout << "> ";
        if (!(std::cin >> t)) {
            if (std::cin.eof()) return;
            std::cin.clear();
            std::cin.ignore(10000, '\n');
            continue;
        }
        if (t >= 0 && t < 19 && t != board.getGeeseTile()) break;
    }
    board.moveGeese(t);

    // steal from one builder with a residence on the tile and resources in hand
    Builder &active = *builders[curTurn];
    std::vector<Builder *> victims;
    for (const auto &p : builders) {
        if (p.get() == &active) continue;
        if (p->totalResources() > 0 && board.hasResidenceOnTile(t, *p))
            victims.push_back(p.get());
    }
    if (victims.empty()) {
        std::cout << "Builder " << active.getColour()
                  << " has no builders to steal from." << std::endl;
        return;
    }
    std::cout << "Builder " << active.getColour() << " can choose to steal from ";
    for (std::size_t i = 0; i < victims.size(); ++i) {
        if (i > 0) std::cout << ", ";
        std::cout << victims[i]->getColour();
    }
    std::cout << "." << std::endl;
    std::cout << "Choose a builder to steal from." << std::endl;
    while (true) {
        std::cout << "> ";
        std::string colour;
        if (!(std::cin >> colour)) return;
        for (Builder *v : victims) {
            if (v->getColour() != colour) continue;
            ResourceType stolen = v->stealRandomResource();
            active.gainResource(stolen, 1);
            std::cout << "Builder " << active.getColour() << " steals "
                      << toString(stolen) << " from builder " << v->getColour()
                      << "." << std::endl;
            return;
        }
    }
}
