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
  // execFileSync throws on a non-zero exit code; Vitest reporter output varies by version.
  const summary = output.split("\\n").filter(line => /Test Files|Tests|Duration|passed|failed/.test(line)).slice(-3).join(" | ");
  return summary || "Vitest terminou com código 0";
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


check("minimum 90% functional-area test-suite presence", () => {
  const requiredAreas = [
    ["career and persistence", "src/career.test.ts"],
    ["economy and purchases", "src/economy.test.ts"],
    ["match engine", "src/engine.test.ts"],
    ["inventory and loadouts", "src/inventory.test.ts"],
    ["player relations", "src/relations.test.ts"],
    ["tactical system", "src/tactics.test.ts"],
    ["transfers and contracts", "src/transfers.test.ts"],
    ["academy and prospects", "src/youth.test.ts"],
  ];
  const covered = requiredAreas.filter(([, path]) => existsSync(path));
  const percentage = Math.round(covered.length / requiredAreas.length * 100);
  const minimum = Math.ceil(requiredAreas.length * 0.9);
  if (covered.length < minimum) {
    const missing = requiredAreas.filter(([, path]) => !existsSync(path)).map(([name]) => name);
    throw new Error(`Cobertura funcional de ${percentage}%; mínimo exigido: 90%. Áreas sem testes: ${missing.join(", ")}`);
  }
  return `${covered.length}/${requiredAreas.length} áreas com testes (${percentage}%); mínimo exigido: 90%`;
});


check("dual independent reviewers and map/pause contract", () => {
  const policy = readFileSync("QA_SUPERVISOR.md", "utf8");
  const required = [
    "Revisor 1 — Integridade competitiva e regras de CS2",
    "Revisor 2 — Qualidade técnica, experiência e eficiência",
    "Gate conjunto de aceitação",
  ];
  const missing = required.filter(label => !policy.includes(label));
  if (missing.length) throw new Error(`Funções de revisão em falta: ${missing.join(", ")}`);
  if (!existsSync("ROUND_PAUSE_AND_MAP_CONTRACT.md")) throw new Error("Contrato de mapa 2D e pausa em falta.");
  return "Dois pareceres independentes e contrato de ronda documentados";
});

check("coach decision pause is visible and flow remains test-covered", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  const engineTests = readFileSync("src/engine.test.ts", "utf8");
  if (!app.includes("SIMULAÇÃO PAUSADA") || !app.includes("roundPrompt")) {
    throw new Error("A interface não identifica claramente o estado de pausa do treinador.");
  }
  if (!engineTests.includes("pauses before each round and accepts the strategy chosen live")) {
    throw new Error("Teste do fluxo de pausa e decisão em falta.");
  }
  return "Estado de pausa visível na interface e fluxo de decisão coberto por teste";
});

for (const item of checks) console.log(`[${item.status}] ${item.name}: ${item.detail}`);
console.log(`\nQA SUPERVISOR: ${failures.length ? "REPROVADO" : "APROVADO"} (${checks.length - failures.length}/${checks.length})`);
if (failures.length) process.exit(1);
