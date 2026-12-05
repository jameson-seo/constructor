export module Game;

import Board;
import Builder;
import <string>;
import <vector>;
import <memory>;

export class Game {
    Board board;
    std::vector<std::unique_ptr<Builder>> builders;
    int curTurn = 0;
    bool loaded = false;

    bool placeInitialBasements(); // false if EOF hit during placement
    bool playOne(); // one full game; true if the players want another
    bool trade(Builder &active); // false if EOF hit mid-trade
    void reset(); // fresh builders and a clean board with the same layout
    static Board boardFromSave(const std::string &loadFile);
  public:
    Game(Board board);
    Game(const std::string &loadFile); // restore a saved game
    void play();
    void save(const std::string &filename);
    void nextTurn();
    void handleRoll(int roll);
    void moveGeese();
};
