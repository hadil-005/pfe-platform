// =====================================================
// backend/src/scripts/checkProduction.js
// npm run check:production
// Prints the problems of the current configuration, using the production rules.
// (On your development computer it will list problems: that is expected.)
// =====================================================

import { env } from "../config/env.js";
import { findProductionProblems } from "../config/productionCheck.js";

const { errors, warnings } = findProductionProblems(env);
for (const warning of warnings) console.log(`WARNING  ${warning}`);
for (const error of errors) console.log(`ERROR    ${error}`);
if (errors.length === 0) console.log("OK: the configuration passes the production rules.");
process.exit(errors.length > 0 ? 1 : 0);