export module Game;

// Terminal front end: reads commands from std::cin, calls GameEngine, prints
// what happened. All game rules live in GameEngine.

import Board;
import GameEngine;
import <string>;

export class Game {
    GameEngine engine;
    bool loaded = false;

    static GameEngine loadEngine(const std::string &loadFile);
    bool placeInitialBasements(); // false if EOF hit during placement
    bool playOne();               // one full game; true if the players want another
    bool trade();                 // false if EOF hit mid-trade
    void handleRoll(int roll);
    void moveGeese();             // geese + steal prompts after a 7
    void reset();                 // fresh builders and a clean board with the same layout
  public:
    Game(Board board);
    Game(const std::string &loadFile); // restore a saved game
    void play();
    void save(const std::string &filename);
};
