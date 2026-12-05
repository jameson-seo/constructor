module FileSetup;

import ResourceType;
import <fstream>;
import <vector>;
import <stdexcept>;
import <string>;

FileSetup::FileSetup(std::string filename) : filename{std::move(filename)} {}

Board FileSetup::createBoard() {
    std::ifstream in{filename};
    if (!in) throw std::runtime_error{"cannot open board file: " + filename};

    std::vector<ResourceType> resources;
    std::vector<int> values;
    for (int t = 0; t < 19; ++t) {
        int r, v;
        if (!(in >> r >> v)) {
            throw std::runtime_error{"board file " + filename +
                " is malformed at tile " + std::to_string(t)};
        }
        if (r < 0 || r > 5) {
            throw std::runtime_error{"board file " + filename +
                " has invalid resource " + std::to_string(r)};
        }
        resources.push_back(static_cast<ResourceType>(r));
        values.push_back(v);
    }
    return Board{resources, values};
}
