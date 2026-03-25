/* eslint-disable no-console */
const fs = require('node:fs');
const path = require('node:path');

const backendRoot = path.resolve(__dirname, '..');
const srcRoot = path.join(backendRoot, 'src');

// Ciclos conhecidos/aceitos no momento. Novos ciclos devem falhar o check.
const APPROVED_CYCLE_SETS = new Set([
  'AccountsModule|PolymarketModule',
  'DashboardModule|ExecutorModule|StrategiesModule',
]);

function walkDir(dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkDir(fullPath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.module.ts')) {
      files.push(fullPath);
    }
  }

  return files;
}

function extractModuleName(fileContent) {
  const match = fileContent.match(/export\s+class\s+([A-Za-z0-9_]+Module)\b/);
  return match ? match[1] : null;
}

function extractImportsArray(fileContent) {
  const moduleDecoratorMatch = fileContent.match(/@Module\s*\(\s*\{([\s\S]*?)\}\s*\)/m);
  if (!moduleDecoratorMatch) {
    return '';
  }

  const body = moduleDecoratorMatch[1];
  const importsMatch = body.match(/imports\s*:\s*\[([\s\S]*?)\]/m);
  if (!importsMatch) {
    return '';
  }

  return importsMatch[1];
}

function parseModules() {
  const moduleFiles = walkDir(srcRoot);
  const modules = new Map();

  for (const filePath of moduleFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    const moduleName = extractModuleName(content);

    if (!moduleName) {
      continue;
    }

    modules.set(moduleName, {
      name: moduleName,
      filePath,
      importsRaw: extractImportsArray(content),
      imports: [],
    });
  }

  for (const moduleData of modules.values()) {
    const importedModuleNames = new Set();
    const matches = moduleData.importsRaw.matchAll(/([A-Z][A-Za-z0-9_]*Module)\b/g);

    for (const match of matches) {
      const imported = match[1];
      if (imported === moduleData.name) {
        continue;
      }

      if (modules.has(imported)) {
        importedModuleNames.add(imported);
      }
    }

    moduleData.imports = Array.from(importedModuleNames);
  }

  return modules;
}

function tarjanScc(modulesMap) {
  const nodes = Array.from(modulesMap.keys());
  const indexMap = new Map();
  const lowLinkMap = new Map();
  const onStack = new Set();
  const stack = [];
  const components = [];
  let index = 0;

  function strongConnect(node) {
    indexMap.set(node, index);
    lowLinkMap.set(node, index);
    index += 1;
    stack.push(node);
    onStack.add(node);

    const edges = modulesMap.get(node).imports;
    for (const next of edges) {
      if (!indexMap.has(next)) {
        strongConnect(next);
        lowLinkMap.set(node, Math.min(lowLinkMap.get(node), lowLinkMap.get(next)));
      } else if (onStack.has(next)) {
        lowLinkMap.set(node, Math.min(lowLinkMap.get(node), indexMap.get(next)));
      }
    }

    if (lowLinkMap.get(node) === indexMap.get(node)) {
      const component = [];
      while (stack.length > 0) {
        const popped = stack.pop();
        onStack.delete(popped);
        component.push(popped);
        if (popped === node) {
          break;
        }
      }
      components.push(component);
    }
  }

  for (const node of nodes) {
    if (!indexMap.has(node)) {
      strongConnect(node);
    }
  }

  return components;
}

function hasSelfLoop(modulesMap, moduleName) {
  const moduleData = modulesMap.get(moduleName);
  return moduleData ? moduleData.imports.includes(moduleName) : false;
}

function run() {
  const modules = parseModules();

  if (modules.size === 0) {
    console.error('Nenhum arquivo *.module.ts encontrado em apps/backend/src.');
    process.exitCode = 1;
    return;
  }

  const sccs = tarjanScc(modules);
  const cycleSets = [];

  for (const component of sccs) {
    if (component.length > 1) {
      cycleSets.push(component.slice().sort());
      continue;
    }

    const single = component[0];
    if (hasSelfLoop(modules, single)) {
      cycleSets.push([single]);
    }
  }

  console.log('=== Verificacao de ciclos de modulos NestJS ===');
  console.log(`Modulos analisados: ${modules.size}`);

  if (cycleSets.length === 0) {
    console.log('Nenhum ciclo de modulo detectado.');
    return;
  }

  console.log(`Ciclos detectados: ${cycleSets.length}`);

  const unexpected = [];

  for (const cycleSet of cycleSets) {
    const signature = cycleSet.join('|');
    const humanReadable = cycleSet.join(' <-> ');

    if (APPROVED_CYCLE_SETS.has(signature)) {
      console.log(`APROVADO: ${humanReadable}`);
    } else {
      unexpected.push(cycleSet);
      console.error(`NAO APROVADO: ${humanReadable}`);
    }
  }

  if (unexpected.length > 0) {
    console.error('Falha: foram detectados ciclos nao aprovados.');
    console.error('Atualize arquitetura para remover o ciclo ou revise a allowlist do script conscientemente.');
    process.exitCode = 1;
    return;
  }

  console.log('Check concluido: somente ciclos aprovados encontrados.');
}

run();


