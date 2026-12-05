module Builder;

import <iostream>;
import <sstream>;

import LoadedDice;
import RNG;

Builder::Builder(std::string colour) : colour{colour}, dice{new LoadedDice()} {
    for (int r = 0; r < 5; ++r) resources[static_cast<ResourceType>(r)] = 0;
}

Builder::~Builder() {
    delete dice;
}

std::string Builder::getColour() const {
    return colour;
}

int Builder::getPoints() const {
    int sum = 0;
    for (const auto& owned : residences) {
        sum += owned.residence->buildingPoints();
    }
    
    return sum;
}

int Builder::rollDice() const {
    return dice->roll();
}

void Builder::setDice(Dice* newDice) {
    if (dice != newDice) delete dice;
    dice = newDice;
}

void Builder::addRoad(int edge) {
    roads.push_back(edge);
}

void Builder::addResidence(int vertex, Residence* residence) {
    residences.push_back(OwnedResidence{vertex, residence});
}

std::string Builder::dataString() const {
    std::ostringstream out;
    out << resources.at(ResourceType::BRICK) << " "
        << resources.at(ResourceType::ENERGY) << " "
        << resources.at(ResourceType::GLASS) << " "
        << resources.at(ResourceType::HEAT) << " "
        << resources.at(ResourceType::WIFI);
    out << " r";
    for (int e : roads) out << " " << e;
    out << " h";
    for (const auto& owned : residences) {
        out << " " << owned.vertex << " " << owned.residence->getType();
    }
    return out.str();
}

int Builder::getResource(ResourceType type) const {
    return resources.at(type);
}

void Builder::gainResource(ResourceType type, int amount) {
    resources[type] += amount;
}

void Builder::loseResource(ResourceType type, int amount) {
    resources[type] -= amount;

}

bool Builder::canAfford(const std::map<ResourceType, int>& cost) const {
    for (const auto& [type, amountNeeded] : cost) {
        if (resources.at(type) < amountNeeded) return false;
    }
    return true;
}

int Builder::totalResources() const {
    int total = 0;
    for (const auto& [type, amount] : resources) {
        total += amount;
    }
    return total;
}

ResourceType Builder::stealRandomResource() {
    int total = totalResources();
    if (total == 0) return ResourceType::BRICK; // callers must not steal from empty hands

    int pick = randomInt(0, total - 1);

    for (auto& [type, amount] : resources) {
        if (pick < amount) {
            amount -= 1;
            return type;
        }
        pick -= amount;
    }
    
    return ResourceType::BRICK;
}

void Builder::printStatus() const {
    std::cout << colour << " has " << getPoints() << " building points, ";
    std::cout << resources.at(ResourceType::BRICK) << " brick, ";
    std::cout << resources.at(ResourceType::ENERGY) << " energy, ";
    std::cout << resources.at(ResourceType::GLASS) << " glass, ";
    std::cout << resources.at(ResourceType::HEAT) << " heat, and ";
    std::cout << resources.at(ResourceType::WIFI) << " WiFi." << std::endl;
}

void Builder::printResidences() const {
    std::cout << colour << " has built:" << std::endl;
    for (const auto& owned : residences) {
        std::cout << owned.vertex << " " << owned.residence->getType() << std::endl;
    }
}

Residence::Residence(Builder* owner) : owner{owner}, tier{Tier::BASEMENT} {}

Builder* Residence::getOwner() const {
    return owner;
}

char Residence::getType() const {
    if (tier == Tier::BASEMENT) return 'B';
    if (tier == Tier::HOUSE) return 'H';
    return 'T';
}

bool Residence::improve() {
    if (tier == Tier::TOWER) return false;
    if (tier == Tier::BASEMENT) tier = Tier::HOUSE;
    else tier = Tier::TOWER;

    return true;
}

int Residence::resourceMultiplier() const {
    if (tier == Tier::BASEMENT) return 1;
    if (tier == Tier::HOUSE) return 2;
    return 3;
}

int Residence::buildingPoints() const {
    if (tier == Tier::BASEMENT) return 1;
    if (tier == Tier::HOUSE) return 2;
    return 3;
}
