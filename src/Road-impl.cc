module Road;

Road::Road(Builder* owner) : owner{owner} {}

Builder* Road::getOwner() const {
    return owner;
}
