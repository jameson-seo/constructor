module Edge;

Edge::Edge(int number) : number{number}, road{nullptr} {}

Edge::~Edge() {
    delete road;
}

void Edge::buildRoad(Road* newRoad) {
    road = newRoad;
}

int Edge::getNumber() const {
    return number;
}

bool Edge::canBuild(Builder* builder) const {
    return road == nullptr;
}

Road* Edge::getRoad() const {
    return road;
}
