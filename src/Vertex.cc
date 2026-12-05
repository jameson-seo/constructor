export module Vertex;

import Builder;

export class Vertex {
    int number;
    Residence* residence;
  public:
    Vertex(int number);
    ~Vertex();
    int getNumber() const;
    bool canBuild(Builder* builder) const;
    void buildResidence(Residence* newResidence);
    Residence* getResidence() const;
};
