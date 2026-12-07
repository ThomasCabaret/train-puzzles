// Offline exact solver for the three published crossings. Rail cells are
// numbered toward the right-hand buffer. Each wagon's orientation relative
// to this direction stays fixed because there is no circuit or turntable.
// Attaching and cutting are free. Each edge moves one powered block in one
// direction. The color heuristic drops wagon order only in its lower bound.
// The exact search still requires every wagon to reach its original place.
#include <algorithm>
#include <array>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <queue>
#include <string_view>
#include <unordered_map>
#include <unordered_set>
#include <vector>

using Key = std::uint64_t;
using Mask = std::uint64_t;
constexpr int N = 8, Max = 64;

struct Problem {
    int west, east, approach, branch, wagons, size, count, countCells;
    Mask reserve = 0;
    std::array<int, Max> next{};
    std::array<std::array<int, 2>, Max> prev{};
    std::array<int, N> length{};
    bool atSwitch(int tail, int head) const { return (tail == west - 1 || tail == countCells - 1) && head == west; }
    bool endOnSwitch(int tail, int head) const { return tail == west || head == west - 1 || head == countCells - 1; }
    Problem(int n, int w, int e, int a, int garage, int wagonLength) : west(w), east(e), approach(a), branch(a + garage), wagons(n),
     size(wagonLength*n+1), count(2*(n+1)), countCells(w+e+branch) {
        next.fill(-1);
        for (auto &p: prev) p.fill(-1);
        length.fill(wagonLength); length[0] = length[n+1] = 1;
        int branchStart = west + east;
        for (int i = branchStart + garage; i < countCells; ++i) reserve |= Mask(1) << i;
        for (int i = 0; i < countCells; ++i) {
            if (i == branchStart - 1) continue;
            int j = i == countCells - 1 ? west : i+1;
            next[i] = j;
            prev[j][prev[j][0] >= 0] = i;
        }
    }

    Key train(int engine, int start) const {
        Key result = 0;
        bool pointsRight = engine == 0;
        int offset = start + (pointsRight ? size - 1 : 0);
        result |= Key(offset) << (6 * engine);
        for (int i = 1; i <= wagons; ++i) {
            int anchor = pointsRight ? offset - length[engine+i]*i : offset + (length[engine+i]*(i - 1) + 1);
            result |= Key(anchor) << (6 * (engine+i));
        }
        return result;
    }

    struct Layout {
        const Problem &p;
        Key key;
        int tail[N], head[N], at[Max];
        Mask footprint[N], all = 0;
        unsigned locks = 0, crossings = 0, endpoints = 0;
        Layout(const Problem &problem, Key code) : p(problem), key(code) {
            std::fill_n(at, p.countCells, -1);
            for (int i = 0; i < p.count; ++i) {
                tail[i] = int((key >> (6*i)) & 63);
                head[i] = p.length[i] == 1 ? tail[i] : p.next[tail[i]];
                footprint[i] = (Mask(1) << tail[i]) | (Mask(1) << head[i]);
                if (footprint[i] & p.reserve) locks |= 1U << i;
                if (p.atSwitch(tail[i], head[i])) crossings |= 1U << i;
                if (p.endOnSwitch(tail[i], head[i])) endpoints |= 1U << i;
                all |= footprint[i];
                at[tail[i]] = at[head[i]] = i;
            }
        }

        template<class Offer>
        void drive(const int *members, const int *path, int amount, int units,
                   bool reserved, bool crossed, bool endOccupied,
                   Mask occupied, Key fixed, int direction, Offer &offer) const {
            int last = direction > 0 ? path[units-1] : path[0];
            std::array<int, 2> next = direction > 0 ? std::array<int, 2>{p.next[last], -1} : p.prev[last];
            for (const int cell : next) {
                if (cell < 0 || (occupied & (Mask(1) << cell))) continue;
                if ((reserved || crossed) && (p.reserve & (Mask(1) << cell))) continue;
                if ((reserved || crossed || endOccupied) &&
                    (direction > 0 ? p.atSwitch(last, cell) : p.atSwitch(cell, last))) continue;
                int shifted[2*N];
                if (direction > 0) { std::copy_n(path+1, units-1, shifted); shifted[units-1] = cell; }
                else { shifted[0] = cell; std::copy_n(path, units-1, shifted+1); }
                if (crossed && p.endOnSwitch(shifted[0], shifted[units-1])) continue;
                Key target = fixed;
                for (int i = 0, offset = 0; i < amount; ++i) {
                    int member = members[i];
                    target |= Key(shifted[offset]) << (6*member);
                    offset += p.length[member];
                }
                offer(target);
                drive(members, shifted, amount, units, reserved, crossed, endOccupied, occupied, fixed, direction, offer);
            }
        }

        template<class Offer>
        void poweredBlock(int lowest, int highest, unsigned included, bool *visited, Offer &offer) const {
            if (visited[included]) return;
            visited[included] = true;
            int members[N], path[2*N], amount = 0, units = 0;
            Mask occupied = all;
            Key fixed = key;
            const bool reserved = locks & ~included, crossed = crossings & ~included, endOccupied = endpoints & ~included;
            bool spans = crossings & included, reserves = locks & included;
            for (int i = lowest; ; i = at[p.next[head[i]]]) {
                if (units && p.atSwitch(path[units-1], tail[i])) spans = true;
                members[amount++] = i; path[units++] = tail[i];
                if (p.length[i] == 2) path[units++] = head[i];
                occupied ^= footprint[i];
                fixed &= ~(Key(63) << (6*i));
                if (i == highest) break;
            }
            if (!((reserved || crossed || endOccupied) && spans) &&
                !((reserved || crossed) && reserves) &&
                !(crossed && p.endOnSwitch(path[0], path[units-1]))) {
                drive(members, path, amount, units, reserved, crossed, endOccupied, occupied, fixed, 1, offer);
                drive(members, path, amount, units, reserved, crossed, endOccupied, occupied, fixed, -1, offer);
            }
            for (const int prev : p.prev[tail[lowest]]) if (prev >= 0 && at[prev] >= 0 && head[at[prev]] == prev)
                poweredBlock(at[prev], highest, included | (1U << at[prev]), visited, offer);
            const int next = p.next[head[highest]];
            if (next >= 0 && at[next] >= 0 && tail[at[next]] == next)
                poweredBlock(lowest, at[next], included | (1U << at[next]), visited, offer);
        }

        template<class Offer>
        void neighbors(Offer &&offer) const {
            bool visited[1 << N] = {};
            poweredBlock(0, 0, 1, visited, offer);
            int b = p.wagons + 1;
            poweredBlock(b, b, 1U << b, visited, offer);
        }
    };
};

struct Side {
    std::unordered_map<Key,Key> parents;
    std::vector<Key> frontier;
    int depth = 0;
    void start(Key key) { parents.emplace(key, key); frontier.push_back(key); }
};

Key colors(Key key, int wagons) {
    for (int engine : {0, wagons+1}) {
        std::array<Key, 3> positions{};
        for (int i = 0; i < wagons; ++i) {
            int shift = 6 * (engine + 1 + i);
            positions[i] = (key >> shift) & 63;
            key &= ~(Key(63) << shift);
        }
        std::sort(positions.begin(), positions.begin() + wagons);
        for (int i = 0; i < wagons; ++i) key |= positions[i] << (6 * (engine + 1 + i));
    }
    return key;
}

void printRoute(const Problem &puzzle, const std::vector<Key> &route) {
    std::cout << "solved " << route.size()-1 << "\n";
    for (Key key : route) {
        for (int i = 0; i < puzzle.count; ++i) std::cout << (i ? " " : "") << ((key >> (6*i)) & 63);
        std::cout << "\n";
    }
}

int solveWithColors(const Problem &puzzle, Key start, const Side &end) {
    std::unordered_map<Key, unsigned char> distance;
    std::vector<Key> layer;
    for (Key goal : end.frontier) {
        Key known = colors(goal, puzzle.wagons);
        if (distance.emplace(known, 0).second) layer.push_back(known);
    }
    const Key startPattern = colors(start, puzzle.wagons);
    int depth = 0;
    // Unknown patterns have distance greater than the last completed layer.
    // Bounding the table keeps the heuristic usable on wider layouts.
    constexpr std::size_t colorBudget = 36'000'000;
    while (!layer.empty() && !distance.contains(startPattern) && distance.size() < colorBudget) {
        ++depth;
        std::vector<Key> next;
        for (Key key : layer) Problem::Layout(puzzle, key).neighbors([&](Key candidate) {
            Key pattern = colors(candidate, puzzle.wagons);
            if (distance.emplace(pattern, depth).second) next.push_back(pattern);
        });
        std::cerr << "Color depth " << depth << ": " << distance.size() << "\n";
        layer.swap(next);
    }
    if (layer.empty() && !distance.contains(startPattern)) { std::cout << "exhausted\n"; return 0; }
    const auto estimate = [&](Key key) {
        auto entry = distance.find(colors(key, puzzle.wagons));
        return entry == distance.end() ? depth + 1 : int(entry->second);
    };
    struct Prefix { Key parent; int cost; };
    struct Candidate {
        Key key;
        int f, g;
        bool operator<(const Candidate &other) const { return f == other.f ? g < other.g : f > other.f; }
    };
    const int first = estimate(start);
    std::unordered_map<Key, Prefix> parents{{start, {start, 0}}};
    std::priority_queue<Candidate> queue;
    queue.push({start, first, 0});
    int bound = -1;
    while (!queue.empty()) {
        auto [key, f, g] = queue.top();
        queue.pop();
        if (parents.at(key).cost != g) continue;
        if (f > bound) {
            bound = f;
            std::cerr << "Exact bound " << bound << " · states " << parents.size() << "\n";
        }
        if (end.parents.contains(key)) {
            std::vector<Key> route{key};
            while (key != start) { key = parents.at(key).parent; route.push_back(key); }
            std::reverse(route.begin(), route.end());
            printRoute(puzzle, route);
            return 0;
        }
        Problem::Layout(puzzle, key).neighbors([&](Key candidate) {
            auto seen = parents.find(candidate);
            if (seen != parents.end() && seen->second.cost <= g+1) return;
            const int h = estimate(candidate);
            parents[candidate] = {key, g+1};
            queue.push({candidate, g+1+h, g+1});
        });
        if (parents.size() >= 35'000'000) return 3;
    }
    std::cout << "exhausted\n";
    return 0;
}

std::size_t countLayouts(const Problem &puzzle, Key start) {
    std::vector<int> wagons;
    for (int i = 0; i < puzzle.count; ++i) if (puzzle.length[i] == 2) wagons.push_back(i);
    const int size = int(wagons.size());
    using Perm = std::array<unsigned, N>;
    const auto offset = [](Key key, int index) { return unsigned((key >> (6 * index)) & 63); };
    const auto quotient = [&](Key key) {
        Perm positions{};
        for (int i = 0; i < size; ++i) {
            positions[i] = offset(key, wagons[i]);
            key &= ~(Key(63) << (6 * wagons[i]));
        }
        std::sort(positions.begin(), positions.begin() + size);
        for (int i = 0; i < size; ++i) key |= Key(positions[i]) << (6 * wagons[i]);
        return key;
    };
    const auto encode = [&](const Perm &perm) {
        unsigned value = 0;
        for (int i = 0; i < size; ++i) value = value * N + perm[i];
        return value;
    };
    const auto permutation = [&](Key representative, Key other) {
        Perm result{};
        std::array<unsigned, Max> indices{};
        for (int i = 0; i < size; ++i) indices[offset(representative, wagons[i])] = i;
        for (int i = 0; i < size; ++i) result[i] = indices[offset(other, wagons[i])];
        return result;
    };
    Perm identity{};
    std::size_t full = 1;
    for (int i = 0; i < size; ++i) { identity[i] = i; full *= i + 1; }
    std::vector<Perm> generators, permutations{identity};
    std::unordered_set<unsigned> subgroup{encode(identity)};
    const auto addGenerator = [&](const Perm &generator) {
        if (subgroup.contains(encode(generator))) return;
        generators.push_back(generator);
        for (std::size_t cursor = 0; cursor < permutations.size(); ++cursor) {
            const auto prior = permutations[cursor];
            for (const auto &step : generators) {
                Perm product{};
                for (int i = 0; i < size; ++i) product[i] = prior[step[i]];
                if (subgroup.insert(encode(product)).second) permutations.push_back(product);
            }
        }
    };
    // Enumerate occupied positions with the identical wagons unlabelled.
    // Cycles in this quotient induce wagon permutations. Because moves are
    // reversible, each quotient layout has exactly |subgroup| labelled lifts.
    std::unordered_map<Key, Key> seen{{quotient(start), start}};
    std::vector<Key> queue{start};
    for (std::size_t cursor = 0; cursor < queue.size(); ++cursor) {
        Problem::Layout(puzzle, queue[cursor]).neighbors([&](Key candidate) {
            auto [entry, added] = seen.emplace(quotient(candidate), candidate);
            if (added) queue.push_back(candidate);
            else if (permutations.size() < full) addGenerator(permutation(entry->second, candidate));
        });
    }
    return seen.size() * permutations.size();
}

int main(int argc, char **argv) {
    if (argc != 7 && (argc != 8 || std::string_view(argv[7]) != "clear")) {
        std::cerr << "Usage: solve-crossings wagons west east approach bfs|colors|count siding [clear]\n";
        return 2;
    }
    const int wagons = std::atoi(argv[1]), west = std::atoi(argv[2]), east = std::atoi(argv[3]);
    const int approach = std::atoi(argv[4]), siding = std::atoi(argv[6]);
    if (wagons < 1 || wagons > 3 || west < 2*wagons+1 || east < 2*wagons+1 ||
        approach != 1 || siding < 1 || west+east+approach+siding >= Max) {
        std::cerr << "Dimensions incompatibles avec les croisements de ce catalogue.\n";
        return 2;
    }
    const Problem puzzle(wagons, west, east, approach, siding, 2);
    Side begin, end;
    Key start = puzzle.train(0, 0) | puzzle.train(puzzle.wagons+1, puzzle.west+puzzle.east-puzzle.size);
    if (std::string_view(argv[5]) == "count") {
        std::cout << countLayouts(puzzle, start) << '\n';
        return 0;
    }
    begin.start(start);
    const int clearance = argc == 8 ? 1 : 0;
    for (int w = 0; w <= puzzle.west - puzzle.size - clearance; ++w) for (int e = clearance; e <= puzzle.east-puzzle.size; ++e)
        end.start(puzzle.train(puzzle.wagons+1, w) | puzzle.train(0, puzzle.west+e));
    if (argv[5][0] == 'c') return solveWithColors(puzzle, start, end);
    Key meet = std::numeric_limits<Key>::max();
    while (!begin.frontier.empty() && !end.frontier.empty() && meet == std::numeric_limits<Key>::max()) {
        Side &side = begin.frontier.size() <= end.frontier.size() ? begin : end;
        Side &other = &side == &begin ? end : begin;
        std::vector<Key> next;
        for (Key key : side.frontier) {
            Problem::Layout(puzzle, key).neighbors([&](Key candidate) {
                if (meet != std::numeric_limits<Key>::max() || !side.parents.emplace(candidate, key).second) return;
                if (other.parents.contains(candidate)) meet = candidate;
                next.push_back(candidate);
            });
            if (meet != std::numeric_limits<Key>::max()) break;
        }
        side.frontier.swap(next);
        ++side.depth;
        std::cerr << "Depths " << begin.depth << "/" << end.depth << " · states " << begin.parents.size() << "/" << end.parents.size() << "\n";
        if (begin.parents.size() + end.parents.size() >= 20000000) return 3;
    }
    if (meet == std::numeric_limits<Key>::max()) { std::cout << "exhausted\n"; return 0; }
    std::vector<Key> route{meet};
    for (Key key = meet; begin.parents.at(key) != key;) { key = begin.parents.at(key); route.push_back(key); }
    std::reverse(route.begin(), route.end());
    for (Key key = meet; end.parents.at(key) != key;) { key = end.parents.at(key); route.push_back(key); }
    printRoute(puzzle, route);
}
