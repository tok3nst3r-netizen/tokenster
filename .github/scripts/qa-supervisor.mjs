import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const run = (command, args) => execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const failures = [];
const checks = [];
const check = (name, fn) => {
  try { const detail = fn(); checks.push({ name, status: "PASS", detail }); }
  catch (error) { failures.push({ name, error: error.message }); checks.push({ name, status: "FAIL", detail: error.message }); }
};

check("working tree and project manifest", () => {
  if (!existsSync("package.json") || !existsSync("src")) throw new Error("Estrutura base do projecto em falta.");
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  for (const script of ["test", "build"]) if (!pkg.scripts?.[script]) throw new Error(`Script obrigatório ausente: ${script}`);
  return "Manifesto e estrutura presentes";
});

check("automated test suite", () => {
  const output = run("npm", ["test", "--", "--reporter=dot"]);
  const summary = output.split("\n").filter(line => /Test Files|Tests\s|Duration/.test(line)).slice(-3).join(" | ");
  if (!/Tests\s+\d+/.test(output) || /Tests\s+\d+ failed/.test(output)) throw new Error("Resumo de testes não confirma execução integral.");
  return summary || "Vitest terminou sem erro";
});

check("production build", () => {
  run("npm", ["run", "build"]);
  if (!existsSync("dist/index.html")) throw new Error("Build não gerou dist/index.html.");
  const html = readFileSync("dist/index.html", "utf8");
  if (!html.includes("<div") && !html.includes("root")) throw new Error("HTML de entrada não contém estrutura de aplicação.");
  return "TypeScript e Vite concluídos; dist/index.html existe";
});

check("critical source hygiene", () => {
  const files = run("git", ["ls-files", "src"]).trim().split("\n").filter(Boolean);
  if (!files.length) throw new Error("Nenhum ficheiro de código versionado em src.");
  const source = files.filter(path => /\.(ts|tsx)$/.test(path) && !path.endsWith(".test.ts") && !path.endsWith(".test.tsx"));
  const tests = files.filter(path => /\.test\.(ts|tsx)$/.test(path));
  if (!source.length || !tests.length) throw new Error("Código ou testes automatizados não encontrados.");
  return `${source.length} módulos de código e ${tests.length} ficheiros de teste versionados`;
});

for (const item of checks) console.log(`[${item.status}] ${item.name}: ${item.detail}`);
console.log(`\nQA SUPERVISOR: ${failures.length ? "REPROVADO" : "APROVADO"} (${checks.length - failures.length}/${checks.length})`);
if (failures.length) process.exit(1);
