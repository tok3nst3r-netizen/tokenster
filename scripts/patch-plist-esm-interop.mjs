import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dependencyRoots = [
  "node_modules/@electron/osx-sign/dist",
  "node_modules/@electron/universal/dist",
  "node_modules/app-builder-lib/dist",
];
const importPattern = /import\s+plist\s+from\s+['"]plist['"];?/g;
const replacement = "import * as plist from 'plist';";
let patched = 0;
let inspected = 0;

function visit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      visit(filePath);
      continue;
    }
    if (!entry.isFile() || !filePath.endsWith(".js")) continue;
    inspected++;
    const source = fs.readFileSync(filePath, "utf8");
    const updated = source.replace(importPattern, replacement);
    if (updated !== source) {
      fs.writeFileSync(filePath, updated);
      patched++;
    }
    if (/import\s+plist\s+from\s+['"]plist['"]/.test(updated)) {
      throw new Error(`Unpatched default plist import remains in ${filePath}`);
    }
  }
}

for (const relativePath of dependencyRoots) {
  const directory = path.join(root, relativePath);
  if (!fs.existsSync(directory)) {
    throw new Error(`Expected dependency directory not found: ${relativePath}`);
  }
  visit(directory);
}

if (patched === 0) {
  throw new Error("No plist default imports were patched; dependency layout may have changed.");
}
console.log(`Patched ${patched} plist imports across ${inspected} Electron dependency files.`);
