import fs from "node:fs";
import path from "node:path";

const root = path.join(process.cwd(), "node_modules");
const importPattern = /import\s+([A-Za-z_$][\w$]*)\s+from\s+(['"])plist\2;?/g;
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
    const updated = source.replace(importPattern, (_match, binding) => `import * as ${binding} from 'plist';`);
    if (updated !== source) {
      fs.writeFileSync(filePath, updated);
      patched++;
    }
    if (/import\s+[A-Za-z_$][\w$]*\s+from\s+(['"])plist\1/.test(updated)) {
      throw new Error(`Unpatched default plist import remains in ${filePath}`);
    }
  }
}

if (!fs.existsSync(root)) throw new Error("node_modules directory not found; run npm install first.");
visit(root);
if (patched === 0) {
  throw new Error("No plist default imports were patched; dependency layout may have changed.");
}
console.log(`Patched ${patched} plist imports across ${inspected} dependency files.`);
