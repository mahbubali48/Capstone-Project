//cheapest retrofit tier that brings each building under its 2030 cap
#include <algorithm>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
 
const double COST_INFLATION = 1.35;   // 2019 -> 2026 dollars (Turner Building Cost Index 1149 -> 1552)
const double PENALTY_YEARS  = 5.0;    // 2030-2034 compliance period
const double PENALTY_PER_TON = 268.0; // LL97 penalty, $ per tCO2e over the cap
 
struct Tier {
    std::string name;
    double savings;        // fraction of emissions saved, e.g. 0.20
    double res_cost;       // $/sq ft, residential (2019 dollars, mid)
    double com_cost;       // $/sq ft, commercial  (2019 dollars, mid)
};
 
struct Building {
    std::string id, cls;   // cls = "residential" or "commercial"
    double gfa, baseline, cap, excess, penalty;
};
 
struct Result {
    std::string id, tier, effort;   // effort: low / medium / high / not achievable
    double cost, avoided_penalty, remaining_penalty;
    bool complies;
};
 
// split one CSV line on commas (fine here: these files have no quoted text)
std::vector<std::string> split(const std::string& line) {
    std::vector<std::string> out;
    std::stringstream ss(line);
    std::string cell;
    while (std::getline(ss, cell, ',')) out.push_back(cell);
    return out;
}
 
// open a file and return its data lines (header skipped, Windows line endings removed)
std::vector<std::string> data_lines(const std::string& path) {
    std::ifstream in(path);
    if (!in) throw std::runtime_error("cannot open " + path);
    std::vector<std::string> lines;
    std::string line;
    std::getline(in, line);                        // skip header
    while (std::getline(in, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        if (!line.empty()) lines.push_back(line);
    }
    return lines;
}
 
std::vector<Tier> read_tiers(const std::string& path) {
    // columns: tier, savings_pct, res_low, res_high, res_mid, com_low, com_high, com_mid
    std::vector<Tier> tiers;
    for (const auto& line : data_lines(path)) {
        auto c = split(line);
        tiers.push_back({c[0], std::stod(c[1]), std::stod(c[4]), std::stod(c[7])});
    }
    // cheapest first, so the first tier that is big enough is the cheapest
    std::sort(tiers.begin(), tiers.end(),
              [](const Tier& a, const Tier& b) { return a.savings < b.savings; });
    return tiers;
}
 
std::vector<Building> read_buildings(const std::string& path) {
    // columns: property_id, building_class, gfa_sqft, baseline_tco2e, cap_tco2e, excess_tco2e, penalty_usd
    std::vector<Building> buildings;
    for (const auto& line : data_lines(path)) {
        auto c = split(line);
        buildings.push_back({c[0], c[1], std::stod(c[2]), std::stod(c[3]),
                             std::stod(c[4]), std::stod(c[5]), std::stod(c[6])});
    }
    return buildings;
}
 
// group the five tiers into three effort levels
//   low = Operational, Light   medium = Medium   high = Heavy, Deep
std::string effort_level(const std::string& tier, bool complies) {
    if (!complies) return "not achievable";
    if (tier == "Operational" || tier == "Light") return "low";
    if (tier == "Medium") return "medium";
    return "high";
}
 
Result choose_tier(const Building& b, const std::vector<Tier>& tiers) {
    double required = b.excess / b.baseline;       // fraction of emissions that must be cut
    bool residential = (b.cls == "residential");
 
    // first (cheapest) tier whose savings cover the required cut; fall back to the deepest
    const Tier* chosen = &tiers.back();
    bool complies = false;
    for (const auto& t : tiers) {
        if (t.savings >= required) { chosen = &t; complies = true; break; }
    }
 
    double cost_per_sqft = residential ? chosen->res_cost : chosen->com_cost;
    double cost = cost_per_sqft * b.gfa * COST_INFLATION;
 
    // penalty still owed per year after the retrofit (0 if it complies)
    double after = b.baseline * (1.0 - chosen->savings);
    double remaining = std::max(0.0, after - b.cap) * PENALTY_PER_TON;
    double avoided = PENALTY_YEARS * (b.penalty - remaining);
 
    return {b.id, chosen->name, effort_level(chosen->name, complies), cost, avoided, remaining, complies};
}
 

int main() {
    try {
        auto tiers = read_tiers("reference/retrofit_tiers.csv");
        auto buildings = read_buildings("cleaned/optimizer_input.csv");
 
        std::ofstream out("cleaned/retrofit_results.csv");
        out << "property_id,tier,effort,cost_usd,avoided_penalty_5yr,remaining_penalty_yr,complies,retrofit_pays_off\n";
        out << std::fixed << std::setprecision(2);
 
        int n_comply = 0, n_pays = 0;
        std::map<std::string, int> per_tier, per_effort;
        for (const auto& b : buildings) {
            Result r = choose_tier(b, tiers);
            bool pays_off = r.avoided_penalty >= r.cost;   // avoided penalties cover the retrofit cost
            n_comply += r.complies;
            n_pays += pays_off;
            per_tier[r.complies ? r.tier : "Deep (not enough)"]++;
            per_effort[r.effort]++;
            out << r.id << ',' << r.tier << ',' << r.effort << ',' << r.cost << ',' << r.avoided_penalty << ','
                << r.remaining_penalty << ',' << r.complies << ',' << pays_off << '\n';
        }
        //just to check how many buildings can comply at all with any of the three tiers of retrofits, low, mid, or high

        std::cout << "buildings:                  " << buildings.size() << '\n'
                  << "can comply with a tier:     " << n_comply << '\n'
                  << "retrofit pays off (5 yrs):  " << n_pays << '\n'
                  << "wrote cleaned/retrofit_results.csv\n";
 
        std::cout << "\nby tier:\n";
        for (const auto& t : tiers)
            std::cout << "  " << std::left << std::setw(20) << t.name << per_tier[t.name] << '\n';
        std::cout << "  " << std::left << std::setw(20) << "Deep (not enough)" << per_tier["Deep (not enough)"] << '\n';
 
        std::cout << "\nby effort:\n";
        for (const std::string e : {"low", "medium", "high", "not achievable"})
            std::cout << "  " << std::left << std::setw(20) << e << per_effort[e] << '\n';
    } catch (const std::exception& e) {
        std::cerr << "error: " << e.what() << '\n';
        return 1;
    }
}