export module Builder;

import Dice;
import ResourceType;
import <string>;
import <map>;
import <vector>;

export class Builder;

export class Residence {
    Builder* owner;
    enum class Tier {BASEMENT, HOUSE, TOWER};
    Tier tier;
  public:
    Residence(Builder* owner);
    Builder* getOwner() const;
    char getType() const;
    bool improve();
    int resourceMultiplier() const;
    int buildingPoints() const;
};

export class Builder {
    struct OwnedResidence {
        int vertex;
        Residence* residence;
    };
    
    std::string colour;
    std::map<ResourceType, int> resources;
    Dice* dice;
    std::vector<int> roads;
    std::vector<OwnedResidence> residences;
  public:
    Builder(std::string colour);
    ~Builder();
    std::string getColour() const;
    int getPoints() const;
    int rollDice() const;
    void setDice(Dice* newDice);
    void addRoad(int edge);
    void addResidence(int vertex, Residence* residence);
    std::string dataString() const; // save-file line, without the colour
    int getResource(ResourceType type) const;
    void gainResource(ResourceType type, int amount);
    void loseResource(ResourceType type, int amount);
    bool canAfford(const std::map<ResourceType, int>& cost) const;
    int totalResources() const;
    ResourceType stealRandomResource();
    void printStatus() const;
    void printResidences() const;
};
