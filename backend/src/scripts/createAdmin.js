// =====================================================
// backend/src/scripts/createAdmin.js
// npm run create-admin -- --email admin@univ.dz
// Asks for the password twice WITHOUT showing it. Nothing is stored in clear text
// and the password is never written in the terminal history.
// =====================================================

import readline from "node:readline";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { createAdminAccount } from "../services/adminBootstrap.service.js";

function readArgument(name) {
  const index = process.argv.indexOf(name);
  return index > -1 ? process.argv[index + 1] : undefined;
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.stdoutMuted = false;
    rl._writeToOutput = function writeToOutput(text) {
      rl.output.write(rl.stdoutMuted ? "*" : text); // one star per key
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    rl.stdoutMuted = hidden;
  });
}

const email = readArgument("--email") ?? (await ask("E-mail of the administrator: "));
const password = await ask("Password (hidden): ", { hidden: true });
const repeated = await ask("Repeat the password: ", { hidden: true });

if (password !== repeated) {
  console.error("[ADMIN] The two passwords are different.");
  process.exit(1);
}

await connectDatabase();
try {
  const admin = await createAdminAccount({ email, password });
  console.log(`[ADMIN] Account created: ${admin.email}`);
} catch (error) {
  console.error(`[ADMIN] ${error.isOperational ? error.message : "The account could not be created."}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}