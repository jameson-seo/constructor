export module Road;

import Builder;

export class Road {
    Builder* owner;
  public:
    Road(Builder* owner);
    Builder* getOwner() const;
};
