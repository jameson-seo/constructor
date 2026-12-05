export module Dice;

export class Dice {
  public:
    virtual int roll() = 0;
    virtual ~Dice() {}
};
