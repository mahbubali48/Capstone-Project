//cheapest retrofit tier that brings each building under its 2030 cap
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <fstream>

const double COST_INFLATION = 1.35;   // 2019 -> 2026 dollars (Turner Building Cost Index 1149 -> 1552)
const double PENALTY_YEARS  = 5.0;    // 2030-2034 compliance period