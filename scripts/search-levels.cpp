// Native graph enumeration for small puzzles with one powered vehicle.
// Both ends of every vehicle are interchangeable in this campaign. The
// independent JavaScript replay restores their orientations and couplings.
#include <algorithm>
#include <array>
#include <bit>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <stdexcept>
#include <string_view>
#include <unordered_map>
#include <unordered_set>
#include <vector>

namespace {
using Key = std::uint32_t;
using Mask = std::uint32_t;
constexpr int maxCells = 24;
constexpr int codes = 2 * maxCells + 1;
constexpr int maxStock = 4;

struct Rail {
    int segment, admits;
    Mask reserve;
};
struct Exit { int cell; Mask junction; };
struct Path {
    std::array<int, 5> cells{};
    int size = 0;
    int first() const { return cells[0]; }
    int last() const { return cells[size - 1]; }
    Key key() const {
        Key result = 0;
        for (int i = 0; i < size; ++i) result = (result << 6) | (cells[i] + maxCells + 1);
        return result;
    }
    Path reversed() const {
        Path result;
        result.size = size;
        for (int i = 0; i < size; ++i) result.cells[i] = -cells[size - 1 - i];
        return result;
    }
};
struct Footprint {
    Mask cells = 0, crossings = 0, reserved = 0, ends = 0, tracks = 0;
};
bool conflicts(const Footprint &a, const Footprint &b) {
    return (a.cells & b.cells) || (a.reserved & b.reserved)
        || (a.crossings & b.ends) || (a.ends & b.crossings);
}
void include(Footprint &a, const Footprint &b) {
    a.cells |= b.cells;
    a.crossings |= b.crossings;
    a.reserved |= b.reserved;
    a.ends |= b.ends;
    a.tracks |= b.tracks;
}
struct Pose { Path path; Footprint footprint; };
struct Block {
    Path path;
    std::array<int, maxStock> order{};
    unsigned members = 1;
    int count = 1, engineOffset = 0;
    Footprint footprint;
};
struct Edge { int node; Mask tracks; };
struct Candidate {
    int start, target, moves, goalSize;
    Key goal;
    Mask used, required;
};

struct Search {
    int cells, segments, engineLength, wagons, maxStates, maxGoals;
    bool consists;
    std::array<Rail, maxCells + 1> rails{};
    std::array<std::array<int, codes>, codes> routes;
    std::array<std::vector<Exit>, codes> exits;
    std::vector<Pose> engines;
    std::unordered_map<Key, int> engineIndex;
    std::array<Footprint, maxCells + 1> wagonPoses{};
    std::vector<Key> states;
    std::unordered_map<Key, int> stateIndex;
    std::vector<std::vector<Edge>> incoming;
    std::unordered_map<Key, std::vector<int>> goals;
    std::vector<Key> patterns;
    std::vector<int> starts;
    long long edges = 0;
    bool limit = false;

    static int idx(int cell) { return cell + maxCells; }
    int route(int from, int to) const { return routes[idx(from)][idx(to)]; }
    std::array<Mask, codes> ends{};

    explicit Search(std::istream &input, bool consists) : consists(consists) {
        input >> cells >> segments >> engineLength >> wagons >> maxStates >> maxGoals;
        if (!input || cells < 1 || cells > maxCells || segments < 1 || segments > 8 ||
            engineLength < 1 || engineLength > 2 || wagons < 1 || wagons > 3 || maxStates < 1 || maxGoals < 1) {
            throw std::runtime_error("Dimensions de recherche invalides.");
        }
        for (auto &row : routes) row.fill(-1);
        for (int i = 1; i <= cells; ++i) {
            auto &r = rails[i];
            Mask rear, front;
            input >> r.segment >> r.admits >> r.reserve >> rear >> front;
            ends[idx(i)] = rear;
            ends[idx(-i)] = front;
        }
        int count;
        input >> count;
        for (int i = 0, a, b, junction; i < count; ++i) {
            input >> a >> b >> junction;
            routes[idx(a)][idx(b)] = junction;
            exits[idx(a)].push_back({b, Mask(junction)});
        }
        if (!input) throw std::runtime_error("Grille exportée incomplète.");
    }

    bool describe(const Path &path, int engineOffset, Footprint &result) const {
        result = {};
        for (int i = 0; i < path.size; ++i) {
            const int cell = std::abs(path.cells[i]);
            const auto &r = rails[cell];
            const Mask bit = Mask(1) << cell;
            const bool engine = engineOffset <= i && i < engineOffset + engineLength;
            if ((result.cells & bit) || !(r.admits & (engine ? 1 : 2))) return false;
            result.cells |= bit;
            result.reserved |= r.reserve;
            result.tracks |= Mask(1) << r.segment;
            if (i) {
                const int crossing = route(path.cells[i - 1], path.cells[i]);
                if (crossing < 0 || (result.crossings & crossing)) return false;
                result.crossings |= crossing;
            }
        }
        result.reserved |= result.crossings;
        result.ends = ends[idx(path.first())] | ends[idx(-path.last())];
        return !(result.ends & result.crossings);
    }

    void addEngine(Path path) {
        const auto inverse = path.reversed();
        if (inverse.key() < path.key()) path = inverse;
        Footprint footprint;
        if (describe(path, 0, footprint) && engineIndex.emplace(path.key(), engines.size()).second) {
            engines.push_back({path, footprint});
        }
    }
    void buildPoses() {
        for (int cell = -cells; cell <= cells; ++cell) {
            if (!cell) continue;
            if (engineLength == 1) addEngine({{cell}, 1});
            else for (const auto next : exits[idx(cell)]) addEngine({{cell, next.cell}, 2});
        }
        for (int cell = 1; cell <= cells; ++cell) describe({{cell}, 1}, -engineLength, wagonPoses[cell]);
    }
    static int at(Key state, int vehicle) { return (state >> (8 * vehicle)) & 255; }
    static Key replace(Key state, int vehicle, int placement) {
        const int shift = 8 * vehicle;
        return (state & ~(Key(255) << shift)) | (Key(placement) << shift);
    }
    Key pattern(Key state) const {
        const auto &path = engines[at(state, 0)].path;
        const int segment = rails[std::abs(path.first())].segment;
        if (rails[std::abs(path.last())].segment != segment) return 0;
        Key result = segment + 1;
        for (int i = 1; i <= wagons; ++i) result |= Key(rails[at(state, i)].segment + 1) << (4 * i);
        return result;
    }

    void placeWagons(Key state, Footprint footprint, int vehicle) {
        if (limit) return;
        if (vehicle > wagons) {
            if (int(states.size()) >= maxStates) { limit = true; return; }
            const int index = states.size();
            stateIndex.emplace(state, index);
            states.push_back(state);
            const Key signature = pattern(state);
            patterns.push_back(signature);
            if (signature) {
                goals[signature].push_back(index);
                if (!footprint.ends) starts.push_back(index);
            }
            return;
        }
        for (int cell = 1; cell <= cells; ++cell) {
            const auto &pose = wagonPoses[cell];
            if (!pose.cells || conflicts(footprint, pose)) continue;
            auto combined = footprint;
            include(combined, pose);
            placeWagons(replace(state, vehicle, cell), combined, vehicle + 1);
        }
    }

    Footprint stationary(Key state, unsigned members) const {
        Footprint result;
        for (int i = 1; i <= wagons; ++i) if (!(members & (1u << i))) include(result, wagonPoses[at(state, i)]);
        return result;
    }
    Key detached(Key state, const Block &block, const Path &path) const {
        int offset = 0;
        for (int i = 0; i < block.count; ++i) {
            const int vehicle = block.order[i];
            if (vehicle) state = replace(state, vehicle, std::abs(path.cells[offset++]));
            else {
                Path engine;
                engine.size = engineLength;
                for (int j = 0; j < engineLength; ++j) engine.cells[j] = path.cells[offset++];
                state = replace(state, 0, engineIndex.at(std::min(engine.key(), engine.reversed().key())));
            }
        }
        return state;
    }
    void drive(Key state, Block block, const Footprint &fixed, std::vector<Edge> &next) const {
        struct Motion { Path path; Mask tracks; };
        if (conflicts(block.footprint, fixed)) return;
        for (int direction : {1, -1}) {
            if (consists && direction < 0) break;
            if (direction < 0) {
                block.path = block.path.reversed();
                std::reverse(block.order.begin(), block.order.begin() + block.count);
                block.engineOffset = block.path.size - block.engineOffset - engineLength;
            }
            std::vector<Motion> pending{{block.path, block.footprint.tracks}};
            std::unordered_set<std::uint64_t> seen{(std::uint64_t(block.path.key()) << 8) | block.footprint.tracks};
            for (std::size_t i = 0; i < pending.size(); ++i) {
                const auto current = pending[i];
                const auto advance = [&](Exit exit, bool backwards) {
                    if ((fixed.reserved | fixed.ends) & exit.junction) return;
                    auto path = current.path;
                    if (backwards) {
                        std::move_backward(path.cells.begin(), path.cells.begin() + path.size - 1, path.cells.begin() + path.size);
                        path.cells[0] = -exit.cell;
                    } else {
                        std::move(path.cells.begin() + 1, path.cells.begin() + path.size, path.cells.begin());
                        path.cells[path.size - 1] = exit.cell;
                    }
                    Footprint footprint;
                    if (!describe(path, block.engineOffset, footprint) || conflicts(footprint, fixed)) return;
                    const Mask tracks = current.tracks | footprint.tracks;
                    if (!seen.insert((std::uint64_t(path.key()) << 8) | tracks).second) return;
                    pending.push_back({path, tracks});
                    const Key result = detached(state, block, path);
                    const auto destination = stateIndex.find(result);
                    if (result != state && destination != stateIndex.end()) next.push_back({destination->second, tracks});
                };
                for (const auto exit : exits[idx(current.path.last())]) advance(exit, false);
                // Keep the coupled order and stationary stock fixed through reversals.
                if (consists) for (const auto exit : exits[idx(-current.path.first())]) advance(exit, true);
            }
        }
    }
    void attach(Key state, const Block &block, std::unordered_set<std::uint64_t> &seen, std::vector<Edge> &next) const {
        Key order = 0;
        for (int i = 0; i < block.count; ++i) order = (order << 3) | (block.order[i] + 1);
        if (!seen.insert((std::uint64_t(block.path.key()) << 12) | order).second) return;
        drive(state, block, stationary(state, block.members), next);
        for (int v = 1; v <= wagons; ++v) {
            if (block.members & (1u << v)) continue;
            for (const int cell : {at(state, v), -at(state, v)}) for (bool front : {true, false}) {
                if (front ? route(block.path.last(), cell) < 0 : route(cell, block.path.first()) < 0) continue;
                auto joined = block;
                if (!front) {
                    std::move_backward(joined.path.cells.begin(), joined.path.cells.begin() + joined.path.size,
                        joined.path.cells.begin() + joined.path.size + 1);
                    std::move_backward(joined.order.begin(), joined.order.begin() + joined.count, joined.order.begin() + joined.count + 1);
                    joined.engineOffset++;
                }
                joined.path.cells[front ? joined.path.size : 0] = cell;
                joined.order[front ? joined.count : 0] = v;
                joined.path.size++;
                joined.count++;
                joined.members |= 1u << v;
                if (describe(joined.path, joined.engineOffset, joined.footprint)) attach(state, joined, seen, next);
            }
        }
    }
    void buildGraph() {
        incoming.resize(states.size());
        std::vector<Edge> next;
        for (int i = 0; i < int(states.size()); ++i) {
            const Key state = states[i];
            const auto &pose = engines[at(state, 0)];
            Block block;
            block.path = pose.path;
            block.footprint = pose.footprint;
            std::unordered_set<std::uint64_t> seen;
            next.clear();
            attach(state, block, seen, next);
            std::sort(next.begin(), next.end(), [](auto a, auto b) {
                return a.node != b.node ? a.node < b.node : a.tracks < b.tracks;
            });
            next.erase(std::unique(next.begin(), next.end(), [](auto a, auto b) { return a.node == b.node && a.tracks == b.tracks; }), next.end());
            for (const auto edge : next) incoming[edge.node].push_back({i, edge.tracks});
            edges += next.size();
        }
    }

    int changedWagons(Key from, Key to) const {
        int changed = 0;
        for (int i = 1; i <= wagons; ++i) changed += (from & (15u << (4 * i))) != (to & (15u << (4 * i)));
        return changed;
    }
    std::vector<Candidate> candidates(int &tested) {
        std::vector<Key> signatures;
        for (const auto &[signature, group] : goals) signatures.push_back(signature);
        std::sort(signatures.begin(), signatures.end());
        std::vector<Candidate> result;
        std::vector<Candidate> fullRoutes;
        const Mask allTracks = (Mask(1) << segments) - 1;
        tested = std::min(int(signatures.size()), maxGoals);
        for (int sample = 0; sample < tested; ++sample) {
            const Key goal = signatures[std::size_t(sample) * signatures.size() / tested];
            const auto &targets = goals.at(goal);
            std::vector<int> distance(states.size(), -1), destination(states.size(), -1), queue = targets;
            std::vector<Mask> used(states.size()), required(states.size());
            for (const int target : targets) { distance[target] = 0; destination[target] = target; }
            for (std::size_t i = 0; i < queue.size(); ++i) {
                const int to = queue[i], cost = distance[to] + 1;
                for (const auto edge : incoming[to]) {
                    const int from = edge.node;
                    if (distance[from] < 0) {
                        distance[from] = cost;
                        destination[from] = destination[to];
                        used[from] = used[to] | edge.tracks;
                        required[from] = required[to] | edge.tracks;
                        queue.push_back(from);
                    } else if (distance[from] == cost) {
                        required[from] &= required[to] | edge.tracks;
                        if (std::popcount(used[to] | edge.tracks) > std::popcount(used[from])) {
                            used[from] = used[to] | edge.tracks;
                            destination[from] = destination[to];
                        }
                    }
                }
            }
            int best = -1, full = -1;
            for (const int start : starts) {
                if (distance[start] < (consists ? 2 : 4) || changedWagons(patterns[start], goal) < (consists ? 1 : std::min(wagons, 2))) continue;
                if (best < 0 || distance[start] > distance[best] ||
                    (distance[start] == distance[best] && std::popcount(required[start]) > std::popcount(required[best]))) best = start;
                if (required[start] == allTracks && (full < 0 || distance[start] > distance[full])) full = start;
            }
            const auto candidate = [&](int start) -> Candidate {
                return {start, destination[start], distance[start], int(targets.size()), goal, used[start], required[start]};
            };
            if (best >= 0) result.push_back(candidate(best));
            if (full >= 0) fullRoutes.push_back(candidate(full));
        }
        const auto stronger = [](const auto &a, const auto &b) {
            if (a.moves != b.moves) return a.moves > b.moves;
            return std::popcount(a.required) > std::popcount(b.required);
        };
        std::stable_sort(result.begin(), result.end(), stronger);
        if (result.size() > 5) result.resize(5);
        std::stable_sort(fullRoutes.begin(), fullRoutes.end(), stronger);
        if (!fullRoutes.empty()) {
            const auto &full = fullRoutes.front();
            if (std::none_of(result.begin(), result.end(), [&](const auto &c) { return c.start == full.start && c.goal == full.goal; }))
                result.push_back(full);
        }
        return result;
    }

    void printState(Key state) const {
        std::cout << '[';
        const auto &engine = engines[at(state, 0)].path;
        std::cout << '[' << engine.first();
        if (engine.size > 1) std::cout << ',' << engine.last();
        std::cout << ']';
        for (int i = 1; i <= wagons; ++i) std::cout << ",[" << at(state, i) << ']';
        std::cout << ']';
    }
    void run() {
        buildPoses();
        for (int i = 0; i < int(engines.size()) && !limit; ++i) placeWagons(Key(i), engines[i].footprint, 1);
        if (!limit) buildGraph();
        int tested = 0;
        const auto found = limit ? std::vector<Candidate>{} : candidates(tested);
        std::cout << "{\"status\":\"" << (limit ? "limit" : "complete") << "\",\"states\":" << states.size()
            << ",\"edges\":" << edges << ",\"goals\":" << tested << ",\"availableGoals\":" << goals.size() << ",\"candidates\":[";
        bool first = true;
        for (const auto &c : found) {
            if (!first) std::cout << ',';
            first = false;
            std::cout << "{\"moves\":" << c.moves << ",\"goalSize\":" << c.goalSize << ",\"used\":" << c.used
                << ",\"required\":" << c.required << ",\"goal\":[";
            for (int i = 0; i <= wagons; ++i) std::cout << (i ? "," : "") << ((c.goal >> (4 * i)) & 15) - 1;
            std::cout << "],\"start\":";
            printState(states[c.start]);
            std::cout << ",\"finish\":";
            printState(states[c.target]);
            std::cout << '}';
        }
        std::cout << "]}\n";
    }
};
}

int main(int argc, char **argv) {
    try {
        const bool consists = argc == 2 && std::string_view(argv[1]) == "--consists";
        if (argc != 1 && !consists) throw std::runtime_error("Usage: search-levels [--consists]");
        while (std::cin >> std::ws && std::cin.peek() != std::char_traits<char>::eof()) {
            Search(std::cin, consists).run();
        }
    }
    catch (const std::exception &error) { std::cerr << error.what() << '\n'; return 1; }
}
