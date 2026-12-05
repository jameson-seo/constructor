export module BoardSetup;

import Board;

export class BoardSetup {
  public:
    virtual Board createBoard() = 0;
    virtual ~BoardSetup() = default;
};
