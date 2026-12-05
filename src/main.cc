import Game;
import Board;
import BoardSetup;
import FileSetup;
import RandomSetup;
import RNG;
import <iostream>;
import <string>;
import <memory>;
import <stdexcept>;
import <random>;

int main(int argc, char *argv[]) {
    std::string boardFile = "layout.txt";
    std::string loadFile;
    bool boardGiven = false;
    bool randomBoard = false;
    unsigned int seed = std::random_device{}();

    try {
        for (int i = 1; i < argc; ++i) {
            std::string arg = argv[i];
            auto nextArg = [&]() -> std::string {
                if (i + 1 >= argc) throw std::runtime_error{arg + " requires an argument"};
                return argv[++i];
            };
            if (arg == "-seed") seed = std::stoul(nextArg());
            else if (arg == "-board") { boardFile = nextArg(); boardGiven = true; }
            else if (arg == "-random-board") randomBoard = true;
            else if (arg == "-load") loadFile = nextArg();
            else throw std::runtime_error{"unknown option " + arg};
        }

        seedRNG(seed);

        std::unique_ptr<Game> game;
        if (!loadFile.empty()) {
            game = std::make_unique<Game>(loadFile);
        } else {
            // -random-board is ignored when -board or -load is given
            std::unique_ptr<BoardSetup> setup;
            if (randomBoard && !boardGiven) setup = std::make_unique<RandomSetup>();
            else setup = std::make_unique<FileSetup>(boardFile);
            game = std::make_unique<Game>(setup->createBoard());
        }
        game->play();
    } catch (std::exception &e) {
        std::cerr << e.what() << std::endl;
        std::cerr << "usage: " << argv[0]
                  << " [-seed n] [-board file] [-random-board] [-load file]" << std::endl;
        return 1;
    }
}
