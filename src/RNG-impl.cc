module RNG;

import <random>;

namespace {
    std::default_random_engine rng;
}

void seedRNG(unsigned int seed) {
    rng = std::default_random_engine{seed};
}

int randomInt(int min, int max) {
    int range = max - min + 1;
    return (rng() % range) + min;
}
