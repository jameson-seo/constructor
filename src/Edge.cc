export module Edge;

import Road;
import Builder;

export class Edge {
    int number;
    Road* road;
  public:
    Edge(int number);
    ~Edge();
    int getNumber() const;
    bool canBuild(Builder* builder) const;
    void buildRoad(Road* newRoad);
    Road* getRoad() const;
};
