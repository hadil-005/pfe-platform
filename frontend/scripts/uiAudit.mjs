// =====================================================
// frontend/scripts/uiAudit.mjs
// Run with:  npm run audit:ui
// Reads the source code (it changes nothing) and reports:
//   1. CSS classes used in the pages but defined in no style sheet
//   2. pages that load data without a loading / error / empty state
//   3. wording: missing accents, English words, inconsistent terms
// It is a REPORT: read it, then send it to me.
// =====================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ---------- CONFIGURATION ----------
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IGNORED_FOLDERS = ["node_modules", "dist"];

// Missing accents: [wrong, right]. Only lines that contain a quote or ">" are checked.
const ACCENTS = [
  ["Etudiant", "Étudiant"], ["etudiant", "étudiant"], ["Prenom", "Prénom"], ["Telecharg", "Télécharg"],
  ["Selectionn", "Sélectionn"], ["Reinitialis", "Réinitialis"], ["Memoire", "Mémoire"],
  ["Evenement", "Événement"], ["Resultat", "Résultat"], ["Deconnexion", "Déconnexion"],
  ["Creneau", "Créneau"], ["Periode", "Période"], ["Annee", "Année"], ["Verifi", "Vérifi"],
  ["Desactiv", "Désactiv"], ["Reactiv", "Réactiv"], ["Probleme", "Problème"], ["Numero", "Numéro"],
  ["Telephone", "Téléphone"], ["Apres", "Après"], ["Deja ", "Déjà "], ["Systeme", "Système"],
  ["Echec", "Échec"], ["Ecole", "École"], ["Definitiv", "Définitiv"], ["Equipe", "Équipe"],
];
// Terms of the application: use the right-hand word everywhere
const TERMS = [
  [/encadreur|superviseur/i, "encadrant"],
  [/professeur/i, "enseignant"],
  [/\bmail\b/i, "e-mail"],
];
// English words that must not appear in the visible text
const ENGLISH = /["'`>]\s*(Loading|Submit|Cancel|Delete|Save|Search|Error|Close|Next|Previous|Back|Welcome|Password|Username|Login|Logout|Home|Settings|Upload|Edit|Add|Remove)\b/;
// -----------------------------------

function listFiles(dir, extensions) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_FOLDERS.includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listFiles(full, extensions));
    else if (extensions.includes(path.extname(entry.name))) found.push(full);
  }
  return found;
}
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");
const read = (file) => fs.readFileSync(file, "utf8");
const sourceFiles = listFiles(path.join(ROOT, "src"), [".js", ".jsx"]);
const cssFiles = listFiles(path.join(ROOT, "src/styles"), [".css"]);

function title(text) {
  console.log(`\n${"=".repeat(64)}\n${text}\n${"=".repeat(64)}`);
}

// ---------- 1. CSS classes ----------
function classFragments(expression, out = []) {
  for (const match of expression.matchAll(/"([^"]*)"|'([^']*)'|`([^`]*)`/g)) {
    const raw = match[1] ?? match[2] ?? match[3] ?? "";
    if (match[3] !== undefined) {
      for (const inner of raw.matchAll(/\$\{([^}]*)\}/g)) classFragments(inner[1], out);
      out.push(raw.replace(/\$\{[^}]*\}/g, " "));
    } else {
      out.push(raw);
    }
  }
  return out;
}

function classNameExpressions(source) {
  const results = [];
  const finder = /className\s*=\s*/g;
  let match;
  while ((match = finder.exec(source))) {
    const start = finder.lastIndex;
    const first = source[start];
    if (first === '"' || first === "'") {
      results.push(source.slice(start + 1, source.indexOf(first, start + 1)));
    } else if (first === "{") {
      let depth = 0;
      let end = start;
      for (; end < source.length; end++) {
        if (source[end] === "{") depth += 1;
        if (source[end] === "}") { depth -= 1; if (depth === 0) break; }
      }
      results.push(...classFragments(source.slice(start + 1, end)));
    }
  }
  return results;
}

function checkClasses() {
  title("1. CSS classes used but not defined");
  const defined = new Set();
  for (const file of cssFiles) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const match of css.matchAll(/\.([A-Za-z_][\w-]*)/g)) defined.add(match[1]);
  }
  const missing = new Map();
  for (const file of sourceFiles.filter((name) => name.endsWith(".jsx"))) {
    for (const fragment of classNameExpressions(read(file))) {
      for (const token of fragment.split(/\s+/).filter((item) => /^[a-z][a-z0-9_-]*$/.test(item))) {
        const known = token.endsWith("-") || token.endsWith("_")
          ? [...defined].some((name) => name.startsWith(token))   // "alert--" + a variable
          : defined.has(token);
        if (!known) missing.set(token, [...(missing.get(token) ?? new Set()), rel(file)]);
      }
    }
  }
  if (missing.size === 0) return console.log("OK: every class used is defined.");
  for (const [token, files] of missing) console.log(`- ${token}   (${[...new Set(files)].join(", ")})`);
}

// ---------- 2. Page states ----------
function checkStates() {
  title("2. Pages that load data: loading / error / empty / retry");
  const rows = [];
  for (const file of sourceFiles.filter((name) => rel(name).startsWith("src/pages/") && name.endsWith(".jsx"))) {
    const source = read(file);
    if (!source.includes("useApiQuery(")) continue;
    rows.push({
      page: rel(file).replace("src/pages/", ""),
      loading: /Spinner|page-loading/.test(source),
      error: /toFrenchMessage\(|tone="error"/.test(source),
      empty: /EmptyState/.test(source),
      retry: /Réessayer/.test(source),
    });
  }
  const mark = (value) => (value ? "yes" : "NO ");
  console.log("page".padEnd(46) + "loading  error    empty    retry");
  for (const row of rows) {
    console.log(`${row.page.padEnd(46)}${mark(row.loading)}      ${mark(row.error)}      ${mark(row.empty)}      ${mark(row.retry)}`);
  }
  console.log("\n(An 'empty' NO is normal for a dashboard or a single record. Any 'loading' or 'error' NO is a gap.)");
}

// ---------- 3. French wording ----------
function checkWording() {
  title("3. Wording");
  const report = [];
  for (const file of sourceFiles) {
    read(file).split(/\r?\n/).forEach((line, index) => {
      const trimmed = line.trim();
      if (/^(import|export \{|\/\/|\/\*|\*)/.test(trimmed)) return;
      const at = `${rel(file)}:${index + 1}`;
      if (/["'`>]/.test(line)) {
        for (const [wrong, right] of ACCENTS) {
          if (line.includes(wrong)) report.push(`${at}  accent: "${wrong}" -> "${right}"   | ${trimmed.slice(0, 90)}`);
        }
        for (const [pattern, right] of TERMS) {
          if (pattern.test(line)) report.push(`${at}  term: use "${right}"   | ${trimmed.slice(0, 90)}`);
        }
      }
      if (ENGLISH.test(line)) report.push(`${at}  English text   | ${trimmed.slice(0, 90)}`);
      if (/"[^"]*[A-Za-zéè]\.\.\.[^"]*"/.test(line) && !/\{\s*\.\.\./.test(line)) {
        report.push(`${at}  use the ellipsis character "…" instead of "..."   | ${trimmed.slice(0, 90)}`);
      }
    });
  }
  if (report.length === 0) return console.log("OK: nothing to report.");
  console.log(report.join("\n"));
}

checkClasses();
checkStates();
checkWording();
console.log("\nDone. Send me this report.");