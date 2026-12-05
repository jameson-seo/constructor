export module FairDice;

import Dice;

export class FairDice : public Dice {
public:
    int roll() override;
};
