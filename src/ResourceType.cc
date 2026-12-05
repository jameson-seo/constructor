export module ResourceType;

import <optional>;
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

// "brick" / "BRICK" -> ResourceType::BRICK; nothing for an unknown name
export std::optional<ResourceType> resourceFromString(const std::string &name) {
    std::string up;
    for (char c : name) up += (c >= 'a' && c <= 'z') ? static_cast<char>(c - 'a' + 'A') : c;
    for (int r = 0; r <= static_cast<int>(ResourceType::PARK); ++r) {
        ResourceType t = static_cast<ResourceType>(r);
        if (toString(t) == up) return t;
    }
    return std::nullopt;
}
