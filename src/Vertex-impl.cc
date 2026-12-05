module Vertex;

Vertex::Vertex(int number) : number{number}, residence{nullptr} {}

Vertex::~Vertex() {
    delete residence;
}

void Vertex::buildResidence(Residence* newResidence) {
    residence = newResidence;
}

int Vertex::getNumber() const {
    return number;
}

bool Vertex::canBuild(Builder* builder) const {
    return residence == nullptr;
}

Residence* Vertex::getResidence() const {
    return residence;
}
