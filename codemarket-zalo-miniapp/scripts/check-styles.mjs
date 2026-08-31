import { existsSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const sourceRoot = resolve("src");
const forbiddenExtensions = new Set([".scss", ".sass"]);
const violations = [];

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (forbiddenExtensions.has(path.slice(path.lastIndexOf(".")))) {
      violations.push(relative(process.cwd(), path));
    }
  }
}

if (existsSync(sourceRoot)) walk(sourceRoot);

if (violations.length) {
  console.error(`App-owned Sass files are not allowed under src:\n${violations.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("No app-owned SCSS/Sass files found under src.");
}
