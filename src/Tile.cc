export module Tile;

import ResourceType;

export class Tile {
    int number;
    ResourceType resource;
    int value;
    bool geese;
  public:
    Tile(int number, ResourceType resource, int value);
    int getNumber() const;
    int getValue() const;
    ResourceType getResource() const;
    bool hasGeese() const;
    void setGeese(bool g);
};
