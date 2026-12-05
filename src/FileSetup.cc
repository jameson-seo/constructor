export module FileSetup;

import BoardSetup;
import Board;
import <string>;

export class FileSetup : public BoardSetup {
    std::string filename;
  public:
    FileSetup(std::string filename);
    Board createBoard() override;
};
