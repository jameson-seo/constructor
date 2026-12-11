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

// EASY never buys or plays blueprints, never trades with the bank or proposes trades, takes any offer,
// picks starting spots by dice odds alone and the Inspector's tile / victim carelessly.
// NORMAL is the original bot. HARD also hits the leader: it sends the Inspector at them, steals from them,
// and refuses trades with anyone at 6+ points.
export enum class Difficulty { EASY, NORMAL, HARD };

export class BotPlayer : public Player {
    int self; // builder index this bot plays
    Difficulty level;
  public:
    explicit BotPlayer(int self, Difficulty level = Difficulty::NORMAL);
    Command nextCommand(const GameEngine &engine) override;
};
