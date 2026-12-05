module Tile;

Tile::Tile(int number, ResourceType resource, int value) : number{number}, 
    resource{resource}, value{value}, geese{false} {}

int Tile::getNumber() const {
    return number;
}

int Tile::getValue() const {
    return value;
}

ResourceType Tile::getResource() const {
    return resource;
}

bool Tile::hasGeese() const {
    return geese;
}

void Tile::setGeese(bool g) {
    geese = g;
}
