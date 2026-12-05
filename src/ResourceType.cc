export module ResourceType;

import <string>;

export enum class ResourceType { BRICK, ENERGY, GLASS, HEAT, WIFI, PARK};

export std::string toString(ResourceType r) {
    switch (r) {
        case ResourceType::BRICK: return "BRICK";
        case ResourceType::ENERGY: return "ENERGY";
        case ResourceType::GLASS: return "GLASS";
        case ResourceType::HEAT: return "HEAT";
        case ResourceType::WIFI: return "WIFI";
        case ResourceType::PARK: return "PARK";
    }
    return "";
}
