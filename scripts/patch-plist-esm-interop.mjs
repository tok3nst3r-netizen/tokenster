import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const targets = [
  "node_modules/@electron/osx-sign/dist/util-provisioning-profiles.js",
  "node_modules/@electron/osx-sign/dist/util-entitlements.js",
  "node_modules/@electron/universal/dist/index.js",
];
const statement = "import plist from 'plist';";
const replacement = "import * as plist from 'plist';";

for (const relativePath of targets) {
  const filePath = path.join(root, relativePath);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Expected dependency entry point not found: ${relativePath}`);
  }
  const source = fs.readFileSync(filePath, "utf8");
  if (source.includes(statement)) {
    fs.writeFileSync(filePath, source.replaceAll(statement, replacement));
  } else if (!source.includes(replacement)) {
    throw new Error(`Unexpected plist import in ${relativePath}; refusing an unverified patch.`);
  }
}
