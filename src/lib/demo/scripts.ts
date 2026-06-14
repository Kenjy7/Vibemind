// Gescripte "terminal-sessies" voor de demo-modus (productvideo's). Elk script
// is een reeks chunks die de nep-PTY met realistische cadans naar de échte
// xterm-terminal streamt, zodat een browser-opname eruitziet als een live
// Claude Code- of shell-sessie. Niets hiervan draait een echt proces — zie
// ./index.ts (demoInvoke → startPtyStream).

export interface Chunk {
  // Wachttijd (ms) vóór deze chunk wordt geschreven.
  delay: number;
  text: string;
}

export type Script = Chunk[];

// ANSI-kleuren; xterm interpreteert deze escapes net als een echte terminal.
const R = "\x1b[0m";
const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const CYAN = "\x1b[36m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const MAGENTA = "\x1b[35m";

// Korte helper: één regel met newline in terminal-stijl (\r\n).
const ln = (delay: number, text = ""): Chunk => ({ delay, text: `${text}\r\n` });

function header(cwd: string): Script {
  return [
    ln(120, `${DIM}~ ${cwd}${R}`),
    ln(90, ""),
    ln(120, `${CYAN}✻ Welcome to Claude Code${R}`),
    ln(80, `${DIM}  /help for help · ${cwd}${R}`),
    ln(120, ""),
  ];
}

function prompt(delay: number, text: string): Chunk {
  return ln(delay, `${BOLD}❯${R} ${text}`);
}

function bullet(delay: number, text: string): Chunk {
  return ln(delay, `${CYAN}●${R} ${text}`);
}

function tool(delay: number, text: string): Chunk {
  return ln(delay, `${DIM}  ⎿  ${text}${R}`);
}

function added(delay: number, text: string): Chunk {
  return ln(delay, `${GREEN}     + ${text}${R}`);
}

function removed(delay: number, text: string): Chunk {
  return ln(delay, `\x1b[31m     - ${text}${R}`);
}

// ── Script 1: async/await refactor ─────────────────────────────────────────
const REFACTOR_AUTH: Script = [
  ...header("code/acme-web"),
  prompt(300, "Refactor the auth module to async/await and add error handling"),
  ln(500, ""),
  bullet(600, "I'll modernise the auth module. Let me read the current code first."),
  tool(500, "Read src/auth/login.ts (84 lines)"),
  ln(250, ""),
  bullet(700, "Converting the promise chains to async/await with try/catch:"),
  tool(500, "Update src/auth/login.ts"),
  removed(180, "function login(email, password) {"),
  removed(120, "  return api.post('/login', { email, password })"),
  removed(120, "    .then(res => res.data.token)"),
  added(180, "async function login(email, password) {"),
  added(120, "  try {"),
  added(120, "    const res = await api.post('/login', { email, password })"),
  added(120, "    return res.data.token"),
  added(120, "  } catch (err) {"),
  added(120, "    throw new AuthError('Login failed', { cause: err })"),
  added(120, "  }"),
  added(120, "}"),
  ln(300, ""),
  tool(600, "Ran tests · 14 passed in 1.2s"),
  ln(300, ""),
  bullet(700, `Done. ${GREEN}auth/login.ts${R} now uses async/await with a typed`),
  ln(120, "  AuthError on failure. All 14 tests pass."),
  ln(400, ""),
  prompt(900, ""),
];

// ── Script 2: nieuwe feature bouwen ────────────────────────────────────────
const BUILD_FEATURE: Script = [
  ...header("code/api-server"),
  prompt(300, "Add a /healthz endpoint that checks the database connection"),
  ln(500, ""),
  bullet(650, "Adding a health-check route with a DB ping. Planning the change:"),
  tool(450, "Read src/server/routes/index.ts"),
  tool(450, "Read src/server/db.ts"),
  ln(250, ""),
  bullet(700, "Creating the endpoint:"),
  tool(450, "Write src/server/routes/healthz.ts"),
  added(160, "export async function healthz(req, res) {"),
  added(120, "  const ok = await db.ping()"),
  added(120, "  res.status(ok ? 200 : 503)"),
  added(120, "     .json({ status: ok ? 'up' : 'down' })"),
  added(120, "}"),
  ln(250, ""),
  tool(500, "Update src/server/routes/index.ts"),
  added(160, "router.get('/healthz', healthz)"),
  ln(300, ""),
  tool(700, `curl localhost:3000/healthz → ${GREEN}200 {\"status\":\"up\"}${R}`),
  ln(300, ""),
  bullet(700, "The /healthz endpoint is live and returns 503 when the DB is down."),
  ln(400, ""),
  prompt(900, ""),
];

// ── Script 3: bug fix ──────────────────────────────────────────────────────
const FIX_BUG: Script = [
  ...header("code/mobile-app"),
  prompt(300, "Users report the cart total is wrong when a coupon is applied"),
  ln(500, ""),
  bullet(650, "Let me trace how the total is computed."),
  tool(450, "Grep \"applyCoupon\" (3 matches)"),
  tool(450, "Read src/cart/total.ts (52 lines)"),
  ln(250, ""),
  bullet(750, `Found it — the discount is applied ${YELLOW}before${R} tax instead`),
  ln(120, "  of after. Fixing the order of operations:"),
  tool(450, "Update src/cart/total.ts"),
  removed(160, "const total = (subtotal - discount) * (1 + taxRate)"),
  added(160, "const taxed = subtotal * (1 + taxRate)"),
  added(120, "const total = Math.max(0, taxed - discount)"),
  ln(300, ""),
  tool(650, "Added regression test · cart/total.test.ts"),
  tool(500, `Ran tests · ${GREEN}28 passed${R}, 0 failed`),
  ln(300, ""),
  bullet(700, "Fixed. Coupons now discount the tax-inclusive total, and a"),
  ln(120, "  regression test locks the behaviour in."),
  ln(400, ""),
  prompt(900, ""),
];

// Vervolg-script dat afspeelt nadat een skill/taak in een pane is geïnjecteerd
// (zie demoInvoke write_pty). Kort: de agent pikt de geplakte prompt op.
export const INJECT_ACK: Script = [
  ln(450, ""),
  bullet(250, "Got it — picking up that task now."),
  tool(500, "Read project files…"),
  tool(700, "Working…"),
  ln(500, ""),
];

// ── Shell-script ───────────────────────────────────────────────────────────
const SHELL: Script = [
  ln(150, `${DIM}~ code/acme-web${R}`),
  ln(120, `${GREEN}➜${R}  ${CYAN}acme-web${R} ${MAGENTA}git:(${YELLOW}main${MAGENTA})${R} pnpm test`),
  ln(600, ""),
  ln(300, `${DIM}> acme-web@1.4.0 test${R}`),
  ln(200, `${DIM}> vitest run${R}`),
  ln(500, ""),
  ln(300, ` ${GREEN}✓${R} src/auth/login.test.ts ${DIM}(14 tests) 1.2s${R}`),
  ln(350, ` ${GREEN}✓${R} src/cart/total.test.ts ${DIM}(28 tests) 0.8s${R}`),
  ln(350, ` ${GREEN}✓${R} src/server/routes.test.ts ${DIM}(9 tests) 0.4s${R}`),
  ln(500, ""),
  ln(300, ` ${GREEN}Test Files  3 passed (3)${R}`),
  ln(150, `      ${GREEN}Tests  51 passed (51)${R}`),
  ln(150, `   ${DIM}Duration  2.41s${R}`),
  ln(600, ""),
  ln(200, `${GREEN}➜${R}  ${CYAN}acme-web${R} ${MAGENTA}git:(${YELLOW}main${MAGENTA})${R} `),
];

export const CLAUDE_SCRIPTS: Script[] = [REFACTOR_AUTH, BUILD_FEATURE, FIX_BUG];
export const SHELL_SCRIPT: Script = SHELL;
