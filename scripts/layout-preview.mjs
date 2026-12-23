/**
 * Prévia de layout: abre o app inteiro em Chromium, sem Tauri, e fotografa as telas.
 *
 * Por que existe, ao lado do `pnpm visual`: aquele mede componente contra wireframe; este mostra a
 * **tela montada** em qualquer tamanho de janela, que é onde aparecem corte e quebra. O IPC do
 * Tauri é simulado sobre um SQLite em memória, com as migrations reais e dados fictícios.
 *
 *   node scripts/layout-preview.mjs                   # 1100x700
 *   node scripts/layout-preview.mjs 920x560 800x600   # outros tamanhos
 *
 * PNG em `.visual/layout/`. No terminal, os botões que passam da borda direita. Pede Node 22+
 * (`node:sqlite`). Se o Playwright não achar o browser dele, aponte outro em `CHROMIUM_PATH`.
 * O rail de integrações não aparece (nada conectado): some 52px ao julgar largura mínima.
 */
import { chromium } from "playwright";
import { createServer } from "vite";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, ".visual/layout");
const MIGRATIONS = resolve(ROOT, "src-tauri/migrations");
const PORT = 5391;
const NOW = new Date("2026-12-22T15:42:00-03:00");

const SCREENS = [
  ["tarefas", "Tarefas"],
  ["manual", "Lançamento manual"],
  ["planejamento", "Planejamento"],
  ["historico", "Histórico"],
  ["dados", "Dados"],
  ["configuracoes", "Configurações"],
];
const TOURS = [
  "clockify-detail",
  "data",
  "google-detail",
  "integrations",
  "monday-detail",
  "planning",
  "retroactive",
  "tasks",
  "zendesk-detail",
];
const PROJECTS = ["Portal do Cliente", "Migração de Dados", "Aplicativo Mobile", "Suporte Interno"];
const CATEGORIES = [
  ["Desenvolvimento", 1],
  ["Reunião", 1],
  ["Administrativo", 0],
];
/** nome, projeto, categoria, início, fim */
const ENTRIES = [
  ["Daily do time", 0, 1, [9, 0], [9, 20]],
  ["Tela de login com SSO", 0, 0, [9, 20], [11, 5]],
  ["Revisar PR do módulo de faturamento e ajustar a paginação", 1, 0, [11, 5], [12, 10]],
  ["Responder e-mails", 3, 2, [14, 30], [15, 10]],
];
const PLANNED = ["Homologar relatório mensal", "Alinhar escopo", "Atualizar documentação"];

function at(offset, [hour, minute]) {
  const date = new Date(NOW);
  date.setDate(date.getDate() + offset);
  date.setHours(hour, minute, 0, 0);
  return date;
}

function isoDay(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function insert(db, table, row) {
  const keys = Object.keys(row);
  const marks = keys.map(() => "?").join(",");
  db.prepare(`insert or replace into ${table}(${keys.join(",")}) values(${marks})`).run(
    ...Object.values(row)
  );
}

function migrationFiles() {
  return readdirSync(MIGRATIONS).sort((a, b) => parseInt(a) - parseInt(b));
}

function createDb(mode) {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "PRAGMA foreign_keys=OFF; create table _sqlx_migrations(version integer, success integer)"
  );
  for (const file of migrationFiles()) {
    db.exec(readFileSync(resolve(MIGRATIONS, file), "utf8"));
    insert(db, "_sqlx_migrations", { version: parseInt(file), success: 1 });
  }
  const workspace_id = db.prepare("select id from workspaces").get().id;
  const config = { setupCompleted: true, userName: "Ana", mode, accent: "azul", toursSeen: TOURS };
  for (const [key, value] of Object.entries(config)) {
    insert(db, "config", { key, value: JSON.stringify(value) });
  }
  PROJECTS.forEach((name, i) =>
    insert(db, "projects", { id: `p${i}`, workspace_id, name, color_index: i })
  );
  CATEGORIES.forEach(([name, billable], i) =>
    db.prepare("insert into categories values(?,?,?,?)").run(`c${i}`, workspace_id, name, billable)
  );

  const task = (id, name, project, category, start, end) =>
    insert(db, "tasks", {
      id,
      workspace_id,
      name,
      project_id: `p${project}`,
      category_id: `c${category}`,
      billable: CATEGORIES[category][1],
      start_time: start.toISOString(),
      end_time: end?.toISOString() ?? null,
      duration_seconds: end ? (end - start) / 1000 : 0,
      status: end ? "completed" : "running",
      created_at: start.toISOString(),
      updated_at: start.toISOString(),
    });
  for (let day = 0; day > -5; day--) {
    ENTRIES.forEach(([name, project, category, start, end], i) =>
      task(`t${day}-${i}`, name, project, category, at(day, start), at(day, end))
    );
  }
  task("running", "Ajustar validação do formulário", 0, 0, at(0, [15, 14]), null);

  for (let day = 0; day < 4; day++) {
    PLANNED.forEach((name, i) =>
      insert(db, "planned_tasks", {
        id: `pl${day}-${i}`,
        workspace_id,
        name,
        project_id: `p${i}`,
        category_id: `c${i}`,
        billable: CATEGORIES[i][1],
        schedule_type: "specific_date",
        schedule_date: isoDay(at(day, [9, 0])),
        completed_dates: "[]",
        actions: "[]",
        sort_order: day * 10 + i,
        created_at: NOW.toISOString(),
      })
    );
  }
  return db;
}

function runSql(db, cmd, { query, values = [] }) {
  const params = values.map((v) => (typeof v === "boolean" ? Number(v) : v));
  // O SQLite do Node só aceita `$1` como parâmetro nomeado, e recusa nome que a query não usa.
  const args = /\$\d/.test(query)
    ? [
        Object.fromEntries(
          params
            .map((v, i) => [`$${i + 1}`, v])
            .filter(([name]) => new RegExp(`\\${name}(?!\\d)`).test(query))
        ),
      ]
    : params;
  const statement = db.prepare(query);
  if (cmd.endsWith("select")) return statement.all(...args).map((row) => ({ ...row }));
  const result = statement.run(...args);
  return [Number(result.changes), Number(result.lastInsertRowid)];
}

function answerIpc(db, size, cmd, args) {
  if (cmd === "plugin:sql|select" || cmd === "plugin:sql|execute") return runSql(db, cmd, args);
  const fixed = {
    get_db_bootstrap: {
      url: "sqlite:preview",
      expectedVersion: Math.max(...migrationFiles().map((f) => parseInt(f))),
      isDev: false,
    },
    "plugin:sql|load": "sqlite:preview",
    get_platform: "windows",
    get_display_server: "windows",
    "plugin:app|version": "0.0.0",
    get_local_api_status: { running: false, port: 27420, token: "" },
    update_shortcuts: [],
    "plugin:window|get_all_windows": [],
    "plugin:webview|get_all_webviews": [],
  };
  if (cmd in fixed) return fixed[cmd];
  if (cmd.includes("scale_factor")) return 1;
  if (cmd.includes("outer_size") || cmd.includes("inner_size")) return size;
  if (cmd.includes("position") && !cmd.includes("set_")) return { x: 100, y: 100 };
  if (cmd.includes("monitor")) {
    const area = { position: { x: 0, y: 0 }, size: { width: 1920, height: 1040 } };
    return { name: "preview", scaleFactor: 1, ...area, workArea: area };
  }
  if (cmd.includes("is_")) return false;
  return null;
}

/** Roda dentro da página: o mínimo de `__TAURI_INTERNALS__` que o app usa. */
function installTauriMock(label) {
  const callbacks = {};
  const listeners = {};
  let nextId = 1;
  globalThis.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  globalThis.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label }, currentWebview: { label, windowLabel: label } },
    plugins: {},
    transformCallback(callback) {
      callbacks[nextId] = callback;
      return nextId++;
    },
    unregisterCallback() {},
    convertFileSrc: (path) => path,
    async invoke(cmd, args) {
      if (cmd === "plugin:event|listen") {
        (listeners[args.event] ??= []).push(args.handler);
        return args.handler;
      }
      if (cmd === "plugin:event|emit") {
        const { event, payload } = args;
        for (const id of listeners[event] ?? []) callbacks[id]?.({ event, id, payload });
        return undefined;
      }
      if (cmd.startsWith("plugin:event")) return undefined;
      return globalThis.__ipc(cmd, JSON.parse(JSON.stringify(args ?? {})));
    },
  };
}

async function openWindow(browser, label, size, mode) {
  const context = await browser.newContext({
    viewport: size,
    timezoneId: "America/Sao_Paulo",
    locale: "pt-BR",
  });
  const page = await context.newPage();
  const origin = `http://localhost:${PORT}`;
  await context.route("**/*", (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort()
  );
  page.on("pageerror", (error) => console.log(`[${label}] erro na página: ${error.message}`));
  await page.clock.install({ time: NOW });
  const db = createDb(mode);
  await page.exposeFunction("__ipc", (cmd, args) => answerIpc(db, size, cmd, args));
  await page.addInitScript(installTauriMock, label);
  await page.goto(origin);
  await page.waitForTimeout(2500);
  return page;
}

function buttonsPastRightEdge() {
  return [...document.querySelectorAll("main button")]
    .filter((button) => button.getBoundingClientRect().right > globalThis.innerWidth + 1)
    .map((button) => button.title || button.textContent.trim());
}

async function captureMain(browser, size, mode) {
  const name = `${size.width}x${size.height}`;
  const page = await openWindow(browser, "main", size, mode);
  for (const [file, title] of SCREENS) {
    await page.locator(`nav button[title="${title}"]`).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: resolve(OUT, `${file}-${name}-${mode}.png`) });
    const cut = await page.evaluate(buttonsPastRightEdge);
    if (cut.length > 0) console.log(`${file} ${name} ${mode}: cortados: ${cut.join(", ")}`);
  }
}

async function captureOverlay(browser, label, size) {
  const page = await openWindow(browser, label, size, "escuro");
  await page.screenshot({ path: resolve(OUT, `${label}-${size.width}x${size.height}.png`) });
}

const sizes = (process.argv.length > 2 ? process.argv.slice(2) : ["1100x700"]).map((arg) => {
  const [width, height] = arg.split("x").map(Number);
  if (!width || !height) throw new Error(`Tamanho inválido: "${arg}". Use LARGURAxALTURA.`);
  return { width, height };
});

mkdirSync(OUT, { recursive: true });
const server = await createServer({
  root: ROOT,
  server: { port: PORT, strictPort: true, hmr: false },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  await Promise.all([
    ...sizes.flatMap((size) => [
      captureMain(browser, size, "escuro"),
      captureMain(browser, size, "claro"),
    ]),
    captureOverlay(browser, "overlay-popup", { width: 288, height: 380 }),
    captureOverlay(browser, "overlay-popup", { width: 320, height: 440 }),
    captureOverlay(browser, "overlay-compact", { width: 68, height: 44 }),
  ]);
} finally {
  await browser.close();
  await server.close();
}
console.log(`Capturas em ${OUT}`);
