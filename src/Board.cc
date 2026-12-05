export module Board;

import Tile;
import Vertex;
import Edge;
import Road;
import Builder; 
import ResourceType;
import <vector>;
import <memory>;
import <iostream>;
import <string>;
import <sstream>;
import <iomanip>;
import <utility>;
import <map>;


const int NUM_TILES = 19, NUM_VERTICES = 54, NUM_EDGES = 72;

// 6 vertices per tile: {topL, topR, midL, midR, botL, botR}
const int TILE_VERTICES[NUM_TILES][6] = {
        {0, 1, 3, 4, 8, 9},    
        {2, 3, 7, 8, 13, 14},   
        {4, 5, 9, 10, 15, 16},
        {6, 7, 12, 13, 18, 19},
        {8, 9, 14, 15, 20, 21}, 
        {10, 11, 16, 17, 22, 23},
        {13, 14, 19, 20, 25, 26},
        {15, 16, 21, 22, 27, 28},
        {18, 19, 24, 25, 30, 31},
        {20, 21, 26, 27, 32, 33},
        {22, 23, 28, 29, 34, 35},
        {25, 26, 31, 32, 37, 38},
        {27, 28, 33, 34, 39, 40},
        {30, 31, 36, 37, 42, 43},
        {32, 33, 38, 39, 44, 45},
        {34, 35, 40, 41, 46, 47},
        {37, 38, 43, 44, 48, 49},
        {39, 40, 45, 46, 50, 51},
        {44, 45, 49, 50, 52, 53}
};

// 6 edges per tile: {top, upperL, upperR, lowerL, lowerR, bottom}
const int TILE_EDGES[NUM_TILES][6] = {
    {0, 1, 2, 6, 7, 10},   
    {3, 5, 6, 13, 14, 18},  
    {4, 7, 8, 15, 16, 19},
    {9, 12, 13, 20, 21, 26},
    {10, 14, 15, 22, 23, 27},
    {11, 16, 17, 24, 25, 28},
    {18, 21, 22, 30, 31, 35},
    {19, 23, 24, 32, 33, 36},
    {26, 29, 30, 37, 38, 43},
    {27, 31, 32, 39, 40, 44},
    {28, 33, 34, 41, 42, 45},
    {35, 38, 39, 47, 48, 52},
    {36, 40, 41, 49, 50, 53},
    {43, 46, 47, 54, 55, 60},
    {44, 48, 49, 56, 57, 61},
    {45, 50, 51, 58, 59, 62},
    {52, 55, 56, 63, 64, 67},
    {53, 57, 58, 65, 66, 68},
    {61, 64, 65, 69, 70, 71}
};

// endpoints of each edge {vertexA, vertexB}
const int EDGE_VERTICES[NUM_EDGES][2] = {
    {0, 1},  {0, 3},  {1, 4},  {2, 3},  {4, 5},  {2, 7},  {3, 8},  {4, 9},
    {5, 10}, {6, 7},  {8, 9},  {10, 11},{6, 12}, {7, 13}, {8, 14}, {9, 15},
    {10, 16},{11, 17},{13, 14},{15, 16},{12, 18},{13, 19},{14, 20},{15, 21},
    {16, 22},{17, 23},{18, 19},{20, 21},{22, 23},{18, 24},{19, 25},{20, 26},
    {21, 27},{22, 28},{23, 29},{25, 26},{27, 28},{24, 30},{25, 31},{26, 32},
    {27, 33},{28, 34},{29, 35},{30, 31},{32, 33},{34, 35},{30, 36},{31, 37},
    {32, 38},{33, 39},{34, 40},{35, 41},{37, 38},{39, 40},{36, 42},{37, 43},
    {38, 44},{39, 45},{40, 46},{41, 47},{42, 43},{44, 45},{46, 47},{43, 48},
    {44, 49},{45, 50},{46, 51},{48, 49},{50, 51},{49, 52},{50, 53},{52, 53}
};
// edges touching each vertex, -1 = unused slot (corner vertices have 2)
const int VERTEX_EDGES[NUM_VERTICES][3] = {
    {0, 1, -1},  {0, 2, -1},  {3, 5, -1},  {1, 3, 6},   {2, 4, 7},
    {4, 8, -1},  {9, 12, -1}, {5, 9, 13},  {6, 10, 14}, {7, 10, 15},
    {8, 11, 16}, {11, 17, -1},{12, 20, -1},{13, 18, 21},{14, 18, 22},
    {15, 19, 23},{16, 19, 24},{17, 25, -1},{20, 26, 29},{21, 26, 30},
    {22, 27, 31},{23, 27, 32},{24, 28, 33},{25, 28, 34},{29, 37, -1},
    {30, 35, 38},{31, 35, 39},{32, 36, 40},{33, 36, 41},{34, 42, -1},
    {37, 43, 46},{38, 43, 47},{39, 44, 48},{40, 44, 49},{41, 45, 50},
    {42, 45, 51},{46, 54, -1},{47, 52, 55},{48, 52, 56},{49, 53, 57},
    {50, 53, 58},{51, 59, -1},{54, 60, -1},{55, 60, 63},{56, 61, 64},
    {57, 61, 65},{58, 62, 66},{59, 62, -1},{63, 67, -1},{64, 67, 69},
    {65, 68, 70},{66, 68, -1},{69, 71, -1},{70, 71, -1}
};

struct RowSpec { int indent, firstV, count; };
const RowSpec ROWS[] = {
    {26, 0, 2}, {16, 2, 4}, {6, 6, 6}, {6, 12, 6}, {6, 18, 6}, {6, 24, 6},
    {6, 30, 6}, {6, 36, 6}, {6, 42, 6}, {16, 48, 4}, {26, 52, 2}
};

std::string pad2(int n) { std::ostringstream o; o << std::setw(2) << n; return o.str(); }

const std::map<ResourceType, int> ROAD_COST = {
    {ResourceType::HEAT, 1}, {ResourceType::WIFI, 1}};
const std::map<ResourceType, int> BASEMENT_COST = {
    {ResourceType::BRICK, 1}, {ResourceType::ENERGY, 1},
    {ResourceType::GLASS, 1}, {ResourceType::WIFI, 1}};
const std::map<ResourceType, int> HOUSE_COST = {
    {ResourceType::GLASS, 2}, {ResourceType::HEAT, 3}};
const std::map<ResourceType, int> TOWER_COST = {
    {ResourceType::BRICK, 3}, {ResourceType::ENERGY, 2},
    {ResourceType::GLASS, 2}, {ResourceType::WIFI, 1}, {ResourceType::HEAT, 2}};

// output involving multiple builders is always in builder-number order
const std::string COLOUR_ORDER[] = {"Blue", "Red", "Orange", "Yellow"};

export class Board { 
    std::vector<std::unique_ptr<Tile>> tiles; // 19 tiles
    std::vector<std::unique_ptr<Vertex>> vertices; // 54 vertices
    std::vector<std::unique_ptr<Edge>> edges; // 72 edges
    int geeseTile = -1;

    bool hasAdjacentResidence(int vertexNum) const;
    bool hasOwnRoadAdjacent(int vertexNum, const Builder &b) const;
    bool roadConnects(int edgeNum, const Builder &b) const;

    public:
        // BoardSetup (FileSetup/RandomSetup) supplies resources + values
        Board(const std::vector<ResourceType> &resources, const std::vector<int> &values) {
            for (int t = 0; t < NUM_TILES; t++) {
                tiles.push_back(std::make_unique<Tile>(t, resources[t], values[t]));

                if (resources[t] == ResourceType::PARK) {
                    geeseTile = t;
                    tiles.back()->setGeese(true);
                }
            }
            for (int v = 0; v < NUM_VERTICES; ++v)
                vertices.push_back(std::make_unique<Vertex>(v));
            for (int e = 0; e < NUM_EDGES; ++e)
                edges.push_back(std::make_unique<Edge>(e));

        }

        bool buildRoad(int edgeNum, Builder &b);
        bool buildResidence(int vertexNum, Builder &b, bool initial = false);
        bool improveResidence(int vertexNum, Builder &b);
        void grantInitialResources(int vertexNum, Builder &b);
        void loadRoad(int edgeNum, Builder &b);
        void loadResidence(int vertexNum, Builder &b, char type);

        bool hasResidenceOnTile(int tileNum, const Builder &b) const {
            for (int i = 0; i < 6; ++i) {
                Residence *res = vertices[TILE_VERTICES[tileNum][i]]->getResidence();
                if (res && res->getOwner() == &b) return true;
            }
            return false;
        }
        std::string layoutString() const;

        void distributeResources(int roll) {
            if (roll == 7) return; // 7 is geese, never a payout (PARK stores 7)
            std::map<std::string, std::map<ResourceType, int>> gained;
            for (int t = 0; t < NUM_TILES; ++t){
                Tile &tile = *tiles[t];
                if (tile.getValue() != roll || tile.hasGeese()) continue;
                for(int i = 0; i < 6; ++i) {
                    Residence *res = vertices[TILE_VERTICES[t][i]]->getResidence();
                    if (!res) continue;
                    int amount = res->resourceMultiplier();
                    res->getOwner()->gainResource(tile.getResource(), amount);
                    gained[res->getOwner()->getColour()][tile.getResource()] += amount;
                }
            }
            for (const auto &colour : COLOUR_ORDER) {
                auto it = gained.find(colour);
                if (it == gained.end()) continue;
                std::cout << "Builder " << colour << " gained:" << std::endl;
                for (const auto &[type, amount] : it->second)
                    std::cout << amount << " " << toString(type) << std::endl;
            }
            if (gained.empty())
                std::cout << "No builders gained resources." << std::endl;
        }

        void moveGeese(int tileNum) {
            if (geeseTile >= 0) tiles[geeseTile]->setGeese(false);
            geeseTile = tileNum;
            tiles[tileNum]->setGeese(true);
        }

        // accessors Game will want
        int getGeeseTile() const {return geeseTile;}
        Tile &getTile(int t) {return *tiles[t];}
        Vertex &getVertex(int v) {return *vertices[v];}
        Edge &getEdge(int e) {return *edges[e];}

        void print() const;
};

void Board::print() const {
    //building the coordinate grid
    const int W = 62, H = 43;
    std::vector<std::string> g(H, std::string(W, ' '));
    auto stamp = [&](int r, int c, const std::string &s) {
        for (std::size_t i = 0; i < s.size(); ++i) g[r][c + i] = s[i];
    };


    // vertices, horizontal edges, vertical edges, driven by adjacency tables
    std::vector<std::pair<int,int>> vpos(NUM_VERTICES); 
    for (int row = 0; row < 11; ++row) {
        int r = row * 4;
        for (int i = 0; i < ROWS[row].count; ++i) {
            int v = ROWS[row].firstV + i;
            int c = ROWS[row].indent + i * 10;
            vpos[v] = {r, c};
            if (Residence *res = vertices[v]->getResidence()) {
                // built vertices show owner initial + tier, e.g. |BB| |RH|
                std::string label{res->getOwner()->getColour()[0]};
                label += res->getType();
                stamp(r, c, "|" + label + "|");
            } else {
                stamp(r, c, "|" + pad2(v) + "|");
            }
        }
    }

    for (int e = 0; e < NUM_EDGES; ++e) {
        auto [a, b] = std::pair{EDGE_VERTICES[e][0], EDGE_VERTICES[e][1]};
        auto [ra, ca] = vpos[a]; auto [rb, cb] = vpos[b];
        std::string label = pad2(e);
        if (Road *road = edges[e]->getRoad()) {
            // built edges show owner initial + R, e.g. --BR--
            label = std::string{road->getOwner()->getColour()[0]} + "R";
        }
        if (ra == rb) {                       // horizontal
            stamp(ra, ca + 4, "--" + label + "--");
        } else {                              // vertical
            stamp(ra + 1, ca + 1, "|");
            stamp(ra + 2, ca,     " " + label + " ");
            stamp(ra + 3, ca + 1, "|");
        }
    }

    // tiles: number, resource, value (+ GEESE)
    for (int t = 0; t < NUM_TILES; ++t) {
        auto [r, c] = vpos[TILE_VERTICES[t][0]];      
        std::string res = toString(tiles[t]->getResource());
        stamp(r + 2, c + 5, pad2(t));
        stamp(r + 3, c + 4 - (res.size() > 5), " " + res);
        if (tiles[t]->getResource() != ResourceType::PARK)
            stamp(r + 4, c + 5, pad2(tiles[t]->getValue()));
        if (tiles[t]->hasGeese())
            stamp(r + 5, c + 4, "GEESE");
    }

    for (auto &line : g) {
        while (!line.empty() && line.back() == ' ') line.pop_back();
        std::cout << line << '\n';
    }
}

bool Board::hasAdjacentResidence(int vertexNum) const {
    for (int i = 0; i < 3; ++i) {
        int e = VERTEX_EDGES[vertexNum][i];
        if (e < 0) continue;
        int other = EDGE_VERTICES[e][0] == vertexNum ? EDGE_VERTICES[e][1]
                                                     : EDGE_VERTICES[e][0];
        if (vertices[other]->getResidence()) return true;
    }
    return false;
}

bool Board::hasOwnRoadAdjacent(int vertexNum, const Builder &b) const {
    for (int i = 0; i < 3; ++i) {
        int e = VERTEX_EDGES[vertexNum][i];
        if (e < 0) continue;
        Road *road = edges[e]->getRoad();
        if (road && road->getOwner() == &b) return true;
    }
    return false;
}

bool Board::roadConnects(int edgeNum, const Builder &b) const {
    for (int side = 0; side < 2; ++side) {
        int v = EDGE_VERTICES[edgeNum][side];
        if (Residence *res = vertices[v]->getResidence()) {
            if (res->getOwner() == &b) return true;
            continue; // cannot build a road through another colour's residence
        }
        for (int i = 0; i < 3; ++i) {
            int e = VERTEX_EDGES[v][i];
            if (e < 0 || e == edgeNum) continue;
            Road *road = edges[e]->getRoad();
            if (road && road->getOwner() == &b) return true;
        }
    }
    return false;
}

bool Board::buildRoad(int edgeNum, Builder &b) {
    if (edgeNum < 0 || edgeNum >= NUM_EDGES || edges[edgeNum]->getRoad()
        || !roadConnects(edgeNum, b)) {
        std::cout << "You cannot build here." << std::endl;
        return false;
    }
    if (!b.canAfford(ROAD_COST)) {
        std::cout << "You do not have enough resources." << std::endl;
        return false;
    }
    for (const auto &[type, amount] : ROAD_COST) b.loseResource(type, amount);
    edges[edgeNum]->buildRoad(new Road{&b});
    b.addRoad(edgeNum);
    return true;
}

// load-time placement: saved games are assumed valid, so no cost or rules
void Board::loadRoad(int edgeNum, Builder &b) {
    edges[edgeNum]->buildRoad(new Road{&b});
    b.addRoad(edgeNum);
}

void Board::loadResidence(int vertexNum, Builder &b, char type) {
    Residence *res = new Residence{&b};
    if (type == 'H') res->improve();
    else if (type == 'T') { res->improve(); res->improve(); }
    vertices[vertexNum]->buildResidence(res);
    b.addResidence(vertexNum, res);
}

bool Board::buildResidence(int vertexNum, Builder &b, bool initial) {
    if (vertexNum < 0 || vertexNum >= NUM_VERTICES
        || vertices[vertexNum]->getResidence()
        || hasAdjacentResidence(vertexNum)
        || (!initial && !hasOwnRoadAdjacent(vertexNum, b))) {
        std::cout << "You cannot build here." << std::endl;
        return false;
    }
    if (!initial && !b.canAfford(BASEMENT_COST)) {
        std::cout << "You do not have enough resources." << std::endl;
        return false;
    }
    if (!initial) {
        for (const auto &[type, amount] : BASEMENT_COST) b.loseResource(type, amount);
    }
    Residence *res = new Residence{&b};
    vertices[vertexNum]->buildResidence(res);
    b.addResidence(vertexNum, res);
    return true;
}

bool Board::improveResidence(int vertexNum, Builder &b) {
    Residence *res = vertexNum >= 0 && vertexNum < NUM_VERTICES
                         ? vertices[vertexNum]->getResidence() : nullptr;
    if (!res || res->getOwner() != &b || res->getType() == 'T') {
        std::cout << "You cannot build here." << std::endl;
        return false;
    }
    const auto &cost = res->getType() == 'B' ? HOUSE_COST : TOWER_COST;
    if (!b.canAfford(cost)) {
        std::cout << "You do not have enough resources." << std::endl;
        return false;
    }
    for (const auto &[type, amount] : cost) b.loseResource(type, amount);
    res->improve();
    return true;
}

std::string Board::layoutString() const {
    std::ostringstream out;
    for (int t = 0; t < NUM_TILES; ++t) {
        if (t > 0) out << " ";
        out << static_cast<int>(tiles[t]->getResource()) << " " << tiles[t]->getValue();
    }
    return out.str();
}

// the second initial basement pays one resource per adjacent non-PARK tile
void Board::grantInitialResources(int vertexNum, Builder &b) {
    for (int t = 0; t < NUM_TILES; ++t) {
        for (int i = 0; i < 6; ++i) {
            if (TILE_VERTICES[t][i] != vertexNum) continue;
            if (tiles[t]->getResource() != ResourceType::PARK)
                b.gainResource(tiles[t]->getResource(), 1);
        }
    }
}

