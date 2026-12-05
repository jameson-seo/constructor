export module RandomSetup;

import BoardSetup;
import Board;

export class RandomSetup : public BoardSetup {
  public:
    Board createBoard() override;
};
