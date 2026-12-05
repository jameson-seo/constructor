module RandomSetup;

import ResourceType;
import RNG;
import <vector>;

namespace {
    // 4 BRICK, 4 ENERGY, 4 GLASS, 3 HEAT, 3 WIFI, 1 PARK (enum order)
    const int RESOURCE_COUNTS[] = {4, 4, 4, 3, 3, 1};
    // 2 and 12 once, 3-6 and 8-11 twice; PARK stores 7 but never displays it
    const int VALUE_POOL[] = {2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12};

    // Fisher-Yates using the shared RNG so -seed makes boards reproducible
    template <typename T> void shuffle(std::vector<T> &v) {
        for (int i = v.size() - 1; i > 0; --i) {
            int j = randomInt(0, i);
            T tmp = v[i]; v[i] = v[j]; v[j] = tmp;
        }
    }
}

Board RandomSetup::createBoard() {
    std::vector<ResourceType> resources;
    for (int r = 0; r < 6; ++r) {
        for (int i = 0; i < RESOURCE_COUNTS[r]; ++i) {
            resources.push_back(static_cast<ResourceType>(r));
        }
    }
    shuffle(resources);

    std::vector<int> pool{VALUE_POOL, VALUE_POOL + 18};
    shuffle(pool);

    std::vector<int> values;
    int next = 0;
    for (int t = 0; t < 19; ++t) {
        if (resources[t] == ResourceType::PARK) values.push_back(7);
        else values.push_back(pool[next++]);
    }
    return Board{resources, values};
}
