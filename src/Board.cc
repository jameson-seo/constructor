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
import <algorithm>;


export const int NUM_TILES = 19, NUM_VERTICES = 54, NUM_EDGES = 72;

// why a build action was refused; the caller decides how to report it
export enum class BuildResult { OK, CANNOT_BUILD_HERE, NOT_ENOUGH_RESOURCES };

// resources gained per builder colour from one roll
export using Payout = std::map<std::string, std::map<ResourceType, int>>;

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

export const std::map<ResourceType, int> ROAD_COST = {
    {ResourceType::HEAT, 1}, {ResourceType::WIFI, 1}};
export const std::map<ResourceType, int> BASEMENT_COST = {
    {ResourceType::BRICK, 1}, {ResourceType::ENERGY, 1},
    {ResourceType::GLASS, 1}, {ResourceType::WIFI, 1}};
export const std::map<ResourceType, int> HOUSE_COST = {
    {ResourceType::GLASS, 2}, {ResourceType::HEAT, 3}};
export const std::map<ResourceType, int> TOWER_COST = {
    {ResourceType::BRICK, 3}, {ResourceType::ENERGY, 2},
    {ResourceType::GLASS, 2}, {ResourceType::WIFI, 1}, {ResourceType::HEAT, 2}};

// a harbour on the coast: builders with a residence on either end trade with the bank at `rate`:1.
// resource < 0 means any resource (3:1); otherwise only that resource (2:1)
export struct Port { int edge; int a; int b; int rate; int resource; };

export const std::map<ResourceType, int> DEV_COST = {
    {ResourceType::ENERGY, 1}, {ResourceType::GLASS, 1}, {ResourceType::HEAT, 1}};

export class Board { 
    std::vector<std::unique_ptr<Tile>> tiles; // 19 tiles
    std::vector<std::unique_ptr<Vertex>> vertices; // 54 vertices
    std::vector<std::unique_ptr<Edge>> edges; // 72 edges
    int geeseTile = -1;
    std::vector<Port> ports_;

    void placePorts(const std::vector<ResourceType> &resources, const std::vector<int> &values);
    int longestFrom(int vertex, std::vector<bool> &used, const Builder &b) const;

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
            placePorts(resources, values);

        }

        BuildResult buildRoad(int edgeNum, Builder &b, bool free = false);
        BuildResult buildResidence(int vertexNum, Builder &b, bool initial = false);
        BuildResult improveResidence(int vertexNum, Builder &b);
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

        // ---- harbours and the longest road ----
        const std::vector<Port> &ports() const { return ports_; }
        // cards of `give` the bank wants from `b` for one card: 4, or 3 / 2 with a harbour
        int bankRate(const Builder &b, ResourceType give) const;
        // length of the longest unbroken chain of b's roads (an opponent's residence cuts it)
        int longestRoad(const Builder &b) const;

        Payout distributeResources(int roll) {
            Payout gained;
            if (roll == 7) return gained; // 7 is geese, never a payout (PARK stores 7)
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
            return gained;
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
        const Tile &getTile(int t) const {return *tiles[t];}
        const Vertex &getVertex(int v) const {return *vertices[v];}
        const Edge &getEdge(int e) const {return *edges[e];}

        void print() const;

        // ---- static topology (the UI computes screen positions from these) ----
        // vertex ids of a tile's corners: {topL, topR, midL, midR, botL, botR}
        static const int *tileVertices(int tile) { return TILE_VERTICES[tile]; }
        // the two vertex ids at the ends of an edge
        static const int *edgeVertices(int edge) { return EDGE_VERTICES[edge]; }

        // ---- read-only queries (used by bots and the UI) ----
        // dice probability in 36ths: 2/12 -> 1 ... 6/8 -> 5; 0 for anything else
        static int pips(int value) {
            if (value < 2 || value > 12 || value == 7) return 0;
            return 6 - (value > 7 ? value - 7 : 7 - value);
        }
        int tilePips(int tile) const {
            return tiles[tile]->getResource() == ResourceType::PARK ? 0
                                                                    : pips(tiles[tile]->getValue());
        }
        int vertexPips(int vertex) const {
            int sum = 0;
            for (int t = 0; t < NUM_TILES; ++t)
                for (int i = 0; i < 6; ++i)
                    if (TILE_VERTICES[t][i] == vertex) sum += tilePips(t);
            return sum;
        }
        // distinct resource types produced next to a vertex (PARK excluded)
        std::vector<ResourceType> vertexResources(int vertex) const {
            std::vector<ResourceType> out;
            for (int t = 0; t < NUM_TILES; ++t)
                for (int i = 0; i < 6; ++i) {
                    if (TILE_VERTICES[t][i] != vertex) continue;
                    ResourceType r = tiles[t]->getResource();
                    if (r == ResourceType::PARK) continue;
                    bool seen = false;
                    for (ResourceType x : out) seen = seen || x == r;
                    if (!seen) out.push_back(r);
                }
            return out;
        }
        // empty and not next to any residence (the distance rule)
        bool vertexFree(int vertex) const {
            return !vertices[vertex]->getResidence() && !hasAdjacentResidence(vertex);
        }
        // vertices where `b` could place a residence (cost not considered)
        std::vector<int> legalResidenceSpots(const Builder &b, bool initial) const {
            std::vector<int> out;
            for (int v = 0; v < NUM_VERTICES; ++v)
                if (vertexFree(v) && (initial || hasOwnRoadAdjacent(v, b))) out.push_back(v);
            return out;
        }
        // edges where `b` could place a road (cost not considered)
        std::vector<int> legalRoadEdges(const Builder &b) const {
            std::vector<int> out;
            for (int e = 0; e < NUM_EDGES; ++e)
                if (!edges[e]->getRoad() && roadConnects(e, b)) out.push_back(e);
            return out;
        }
        std::pair<int, int> edgeEnds(int edge) const {
            return {EDGE_VERTICES[edge][0], EDGE_VERTICES[edge][1]};
        }
        int roadCount(const Builder &b) const {
            int n = 0;
            for (int e = 0; e < NUM_EDGES; ++e) {
                Road *road = edges[e]->getRoad();
                if (road && road->getOwner() == &b) ++n;
            }
            return n;
        }
        // (vertex, 'B'/'H'/'T') for each of b's residences
        std::vector<std::pair<int, char>> residencesOf(const Builder &b) const {
            std::vector<std::pair<int, char>> out;
            for (int v = 0; v < NUM_VERTICES; ++v) {
                Residence *res = vertices[v]->getResidence();
                if (res && res->getOwner() == &b) out.push_back({v, res->getType()});
            }
            return out;
        }
        // sum of resource multipliers of b's residences on a tile (0 = not on it)
        int tileWeight(int tile, const Builder &b) const {
            int w = 0;
            for (int i = 0; i < 6; ++i) {
                Residence *res = vertices[TILE_VERTICES[tile][i]]->getResidence();
                if (res && res->getOwner() == &b) w += res->resourceMultiplier();
            }
            return w;
        }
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

BuildResult Board::buildRoad(int edgeNum, Builder &b, bool free) {
    if (edgeNum < 0 || edgeNum >= NUM_EDGES || edges[edgeNum]->getRoad()
        || !roadConnects(edgeNum, b)) {
        return BuildResult::CANNOT_BUILD_HERE;
    }
    if (!free && !b.canAfford(ROAD_COST)) return BuildResult::NOT_ENOUGH_RESOURCES;
    if (!free) for (const auto &[type, amount] : ROAD_COST) b.loseResource(type, amount);
    edges[edgeNum]->buildRoad(new Road{&b});
    b.addRoad(edgeNum);
    return BuildResult::OK;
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

BuildResult Board::buildResidence(int vertexNum, Builder &b, bool initial) {
    if (vertexNum < 0 || vertexNum >= NUM_VERTICES
        || vertices[vertexNum]->getResidence()
        || hasAdjacentResidence(vertexNum)
        || (!initial && !hasOwnRoadAdjacent(vertexNum, b))) {
        return BuildResult::CANNOT_BUILD_HERE;
    }
    if (!initial && !b.canAfford(BASEMENT_COST)) return BuildResult::NOT_ENOUGH_RESOURCES;
    if (!initial) {
        for (const auto &[type, amount] : BASEMENT_COST) b.loseResource(type, amount);
    }
    Residence *res = new Residence{&b};
    vertices[vertexNum]->buildResidence(res);
    b.addResidence(vertexNum, res);
    return BuildResult::OK;
}

BuildResult Board::improveResidence(int vertexNum, Builder &b) {
    Residence *res = vertexNum >= 0 && vertexNum < NUM_VERTICES
                         ? vertices[vertexNum]->getResidence() : nullptr;
    if (!res || res->getOwner() != &b || res->getType() == 'T') {
        return BuildResult::CANNOT_BUILD_HERE;
    }
    const auto &cost = res->getType() == 'B' ? HOUSE_COST : TOWER_COST;
    if (!b.canAfford(cost)) return BuildResult::NOT_ENOUGH_RESOURCES;
    for (const auto &[type, amount] : cost) b.loseResource(type, amount);
    res->improve();
    return BuildResult::OK;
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


// ---------------------------------------------------------------- harbours

// nine harbours spread round the coast: the boundary edges in order, picked 3-4 apart.
// Which resources get the 2:1 harbours depends on the tile layout, so each board differs
// but a layout always gets the same harbours (saves do not need to store them).
void Board::placePorts(const std::vector<ResourceType> &resources, const std::vector<int> &values) {
    int tileCount[NUM_EDGES] = {0};
    for (int t = 0; t < NUM_TILES; ++t)
        for (int i = 0; i < 6; ++i) ++tileCount[TILE_EDGES[t][i]];
    std::vector<int> boundary;
    for (int e = 0; e < NUM_EDGES; ++e) if (tileCount[e] == 1) boundary.push_back(e);
    if (boundary.empty()) return;

    // walk the coast: from each boundary edge to the other one that shares an end vertex
    std::vector<int> ring{boundary[0]};
    std::vector<bool> seen(NUM_EDGES, false);
    seen[boundary[0]] = true;
    bool grew = true;
    while (grew) {
        grew = false;
        int last = ring.back();
        for (int e : boundary) {
            if (seen[e]) continue;
            bool touches = EDGE_VERTICES[e][0] == EDGE_VERTICES[last][0] || EDGE_VERTICES[e][0] == EDGE_VERTICES[last][1] ||
                           EDGE_VERTICES[e][1] == EDGE_VERTICES[last][0] || EDGE_VERTICES[e][1] == EDGE_VERTICES[last][1];
            if (!touches) continue;
            seen[e] = true;
            ring.push_back(e);
            grew = true;
            break;
        }
    }

    int hash = 0;
    for (int t = 0; t < NUM_TILES; ++t) hash += (static_cast<int>(resources[t]) + 1) * (values[t] + 3) * (t + 1);
    const int n = static_cast<int>(ring.size());
    const int SPOTS[9] = {0, 3, 7, 10, 14, 17, 21, 24, 27};
    const bool GENERIC[9] = {true, false, true, false, false, true, false, true, false};
    int specific = 0;
    for (int p = 0; p < 9; ++p) {
        int idx = SPOTS[p] * n / 30;
        int e = ring[idx % n];
        Port port{e, EDGE_VERTICES[e][0], EDGE_VERTICES[e][1], 3, -1};
        if (!GENERIC[p]) {
            port.rate = 2;
            port.resource = (specific++ + (hash % 5)) % 5;
        }
        ports_.push_back(port);
    }
}

int Board::bankRate(const Builder &b, ResourceType give) const {
    int rate = 4;
    for (const Port &p : ports_) {
        bool mine = false;
        for (int v : {p.a, p.b}) {
            Residence *res = vertices[v]->getResidence();
            if (res && res->getOwner() == &b) mine = true;
        }
        if (!mine) continue;
        if (p.resource < 0) rate = std::min(rate, 3);
        else if (p.resource == static_cast<int>(give)) rate = std::min(rate, 2);
    }
    return rate;
}

// depth-first over b's roads from `vertex`; `used` marks edges already on the path
int Board::longestFrom(int vertex, std::vector<bool> &used, const Builder &b) const {
    int best = 0;
    for (int i = 0; i < 3; ++i) {
        int e = VERTEX_EDGES[vertex][i];
        if (e < 0 || used[e]) continue;
        Road *road = edges[e]->getRoad();
        if (!road || road->getOwner() != &b) continue;
        int other = EDGE_VERTICES[e][0] == vertex ? EDGE_VERTICES[e][1] : EDGE_VERTICES[e][0];
        used[e] = true;
        Residence *res = vertices[other]->getResidence();
        bool cut = res && res->getOwner() != &b; // an opponent's residence ends the chain
        int len = 1 + (cut ? 0 : longestFrom(other, used, b));
        used[e] = false;
        best = std::max(best, len);
    }
    return best;
}

int Board::longestRoad(const Builder &b) const {
    int best = 0;
    for (int v = 0; v < NUM_VERTICES; ++v) {
        std::vector<bool> used(NUM_EDGES, false);
        best = std::max(best, longestFrom(v, used, b));
    }
    return best;
}
