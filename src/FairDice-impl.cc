module FairDice;

import RNG;

int FairDice::roll() {
    int d1 = randomInt(1, 6);
    int d2 = randomInt(1, 6);
    return d1 + d2;
}
