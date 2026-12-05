export module BotPlayer;

// A deterministic heuristic bot: it never uses randomness, so a seeded game
// replays identically. Strategy (v1):
//   setup   - best dice-probability spot, with a bonus for new resource types
//   build   - residence > improve > road (roads only when no residence spot is open)
//   geese   - the tile where opponents gain the most and the bot the least
//   steal   - from the builder holding the most cards
//   trades  - accepts only if it gets a resource it lacks for one it has spare
//             (bots do not propose trades yet)

import GameEngine;
import Player;

export class BotPlayer : public Player {
    int self; // builder index this bot plays
  public:
    explicit BotPlayer(int self);
    Command nextCommand(const GameEngine &engine) override;
};
