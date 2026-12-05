export module LoadedDice;

import Dice;

export class LoadedDice : public Dice {
public:
    int roll() override;
};
