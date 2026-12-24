/**
 * dsh-file-shelf 宿主半
 *
 * 提供三件事：
 *  1) HTTP 路由（挂在 /plugins/dsh-file-shelf/ 下）：list / add / remove / open
 *  2) 数据文件 ~/.dsh/shelf.json（按会话分组）
 *  3) 工具 shelf_add：我可以在对话里直接把文件放进中转站
 *
 * 设计原则：宁可什么都不做，也不能让 DSH 起不来 —— 所有副作用都在 try/catch 里；
 * 存在 ~/.dsh/shelf.disabled 时 apply() 立即返回（一键停用）。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

export const name = "dsh-file-shelf";
export const inject = ["webServer"];

const P = {
  json: path.join(os.homedir(), ".dsh", "shelf.json"),
  flag: path.join(os.homedir(), ".dsh", "shelf.disabled"),
  log: path.join(os.homedir(), ".dsh", "shelf.log"),
};

// 模块一被 import 就留一行：用来区分"没被加载"和"加载了但 apply 没跑"
try {
  fs.appendFileSync(P.log, `${new Date().toISOString()} MODULE-IMPORTED\n`, "utf8");
} catch {}

function blank() {
  return { items: [] };
}

// 全 DSH 共用一个中转站：只存一个扁平列表。
// 兼容旧格式：以前按会话存成 { sessions: { 会话名: [ {path,note}, ... ] } }，
// 读的时候自动摊平、按路径去重，写回新格式（sessions 字段丢弃）。
function readStore() {
  try {
    const d = JSON.parse(fs.readFileSync(P.json, "utf8"));
    if (!d || typeof d !== "object") return blank();
    const out = { items: [] };
    const seen = Object.create(null);
    const push = (x) => {
      const p = String((x && x.path) || "").trim();
      if (!p) return;
      const k = p.toLowerCase();
      if (seen[k]) return;
      seen[k] = 1;
      out.items.push({ path: p, note: String((x && x.note) || ""), added: (x && x.added) || "" });
    };
    if (Array.isArray(d.items)) d.items.forEach(push);
    if (d.sessions && typeof d.sessions === "object") {
      for (const k of Object.keys(d.sessions)) {
        const v = d.sessions[k];
        const list = Array.isArray(v) ? v : v && Array.isArray(v.items) ? v.items : [];
        list.forEach(push);
      }
    }
    return out;
  } catch {
    return blank();
  }
}

function writeStore(d) {
  try {
    fs.mkdirSync(path.dirname(P.json), { recursive: true });
    fs.writeFileSync(P.json, JSON.stringify({ items: d.items || [] }, null, 1), "utf8");
    return true;
  } catch {
    return false;
  }
}

function now() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 只收绝对路径。历史上客户端拿不到 File.path 时会退回 file.name，
// 存进去的是 "代码清单.md" 这种纯文件名 —— 之后 open 会去进程 cwd（profile 目录）
// 里找，必然失败，reveal 更是直接打开 profile 目录。这里拦住，不再产生这种条目。
function isAbs(p) {
  try {
    return typeof p === "string" && p.length > 0 && path.isAbsolute(p);
  } catch {
    return false;
  }
}

function addItem(_session, filePath, note) {
  const fp = String(filePath || "").trim();
  if (!fp) return { ok: false, error: "path 为空" };
  if (!isAbs(fp)) {
    return {
      ok: false,
      error:
        "只接受绝对路径，收到的是「" + fp + "」。纯文件名定位不到磁盘文件，" +
        "请用「+ 文件」重新挑选（桌面版会取到完整路径），或直接传 E:\\目录\\文件。",
    };
  }
  const d = readStore();
  const hit = d.items.find((x) => String(x.path || "").toLowerCase() === fp.toLowerCase());
  if (hit) {
    if (note) hit.note = String(note);
  } else {
    d.items.push({ path: fp, note: String(note || ""), added: now() });
  }
  writeStore(d);
  return { ok: true, path: fp, total: d.items.length };
}

function removeItem(_session, filePath) {
  const d = readStore();
  const fp = String(filePath || "").trim().toLowerCase();
  const before = d.items.length;
  d.items = d.items.filter((x) => String((x && x.path) || "").toLowerCase() !== fp);
  writeStore(d);
  return { ok: true, removed: before - d.items.length };
}

function sendJson(res, code, obj) {
  try {
    const body = JSON.stringify(obj);
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader("Cache-Control", "no-store");
    res.end(body);
  } catch {}
}

async function readBody(req) {
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    return Buffer.concat(chunks).toString("utf8");
  } catch {
    return "";
  }
}

function shellOpen(fp) {
  try {
    const raw = String(fp || "");
    if (!isAbs(raw)) return { ok: false, error: "不是绝对路径，无法定位：" + raw };
    const full = path.resolve(raw);
    // 先确认存在：否则 `cmd /c start` 只会"叮"一声（系统错误音），什么也不说
    if (!fs.existsSync(full)) return { ok: false, error: "文件不存在：" + full };
    const child = spawn("cmd", ["/c", "start", "", full], { detached: true, stdio: "ignore", windowsHide: true });
    child.unref();
    return { ok: true, path: full };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

// 在资源管理器里"定位"到该文件（打开它所在文件夹并选中它）。
// 文件已被移动/删除时，退一步打开它所在的目录；目录也不存在就返回失败。
function shellReveal(fp) {
  try {
    const raw = String(fp || "");
    if (!isAbs(raw)) return { ok: false, error: "不是绝对路径，无法定位：" + raw };
    const full = path.resolve(raw);
    if (fs.existsSync(full)) {
      const child = spawn("explorer.exe", ["/select," + full], { detached: true, stdio: "ignore", windowsHide: false });
      child.unref();
      return { ok: true, path: full, mode: "select" };
    }
    const dir = path.dirname(full);
    if (fs.existsSync(dir)) {
      const child = spawn("explorer.exe", [dir], { detached: true, stdio: "ignore", windowsHide: false });
      child.unref();
      return { ok: true, path: dir, mode: "dir" };
    }
    return { ok: false, error: "文件和它所在的目录都不存在：" + full };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

// 用 Windows 原生对话框选文件：**立刻返回**，结果由 PowerShell 写到临时文件，
// 前端轮询 /pending 取结果（避免 HTTP 请求挂在对话框上被浏览器/网关掐断）。
const PICK_TMP = path.join(os.tmpdir(), "dsh-file-shelf-pick");
const PICK_DONE = "__DONE__";

function pickStart(kind) {
  const folder = String(kind || "file") === "folder";
  const stamp = Date.now();
  const out = PICK_TMP + "-" + stamp + ".txt";
  const ps1 = PICK_TMP + "-" + stamp + ".ps1";
  // 用 topmost 的隐形 owner 窗体当父窗口：对话框永远浮在 DSH 之上，不会被主窗口盖住
  const lines = [
    "Add-Type -AssemblyName System.Windows.Forms",
    "Add-Type -AssemblyName System.Drawing",
    "$owner = New-Object System.Windows.Forms.Form",
    "$owner.TopMost = $true",
    "$owner.ShowInTaskbar = $false",
    "$owner.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None",
    "$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen",
    "$owner.Size = New-Object System.Drawing.Size(1,1)",
    "$owner.Show()",
    "$owner.Activate()",
    folder ? "$d = New-Object System.Windows.Forms.FolderBrowserDialog"
           : "$d = New-Object System.Windows.Forms.OpenFileDialog",
  ];
  if (!folder) {
    lines.push("$d.Multiselect = $true");
    lines.push("$d.Title = '选择要放进中转站的文件（可多选）'");
  } else {
    lines.push("$d.Description = '选择要放进中转站的文件夹'");
  }
  lines.push("$r = $d.ShowDialog($owner)");
  lines.push("$owner.Close()");
  lines.push("$ps = @()");
  lines.push("$ok = [System.Windows.Forms.DialogResult]::OK");
  lines.push(folder ? "if ($r -eq $ok) { $ps = @($d.SelectedPath) }"
                    : "if ($r -eq $ok) { $ps = @($d.FileNames) }");
  lines.push("$enc = New-Object System.Text.UTF8Encoding($false)");
  lines.push("[IO.File]::WriteAllLines('" + out.replace(/'/g, "''") + "', ($ps + @('" + PICK_DONE + "')), $enc)");
  try {
    fs.writeFileSync(ps1, "\ufeff" + lines.join("\r\n") + "\r\n", "utf8");
    const child = spawn("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", ps1], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
    return out;
  } catch {
    return "";
  }
}

function pickPoll(out) {
  if (!out) return { paths: [], done: true };
  try {
    const txt = fs.readFileSync(out, "utf8");
    const lines = txt.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return { paths: [], done: false };
    const done = lines[lines.length - 1] === PICK_DONE;
    const paths = lines.filter((s) => s !== PICK_DONE);
    if (done) {
      try { fs.unlinkSync(out); } catch {}
    }
    return { paths, done };
  } catch {
    return { paths: [], done: false };
  }
}

function routeTable() {
  return [
    ["/plugins/dsh-file-shelf/list", async (req, res) => sendJson(res, 200, readStore())],
    ["/plugins/dsh-file-shelf/add", async (req, res) => {
      let body = {};
      try { body = JSON.parse((await readBody(req)) || "{}"); } catch {}
      const r = addItem(body.session, body.path, body.note);
      sendJson(res, r.ok ? 200 : 400, r);
    }],
    ["/plugins/dsh-file-shelf/remove", async (req, res) => {
      let body = {};
      try { body = JSON.parse((await readBody(req)) || "{}"); } catch {}
      sendJson(res, 200, removeItem(body.session, body.path));
    }],
    ["/plugins/dsh-file-shelf/open", async (req, res) => {
      let body = {};
      try { body = JSON.parse((await readBody(req)) || "{}"); } catch {}
      const fp = String(body.path || "");
      const r = fp ? shellOpen(fp) : { ok: false, error: "path 为空" };
      sendJson(res, r.ok ? 200 : 400, r);
    }],
    ["/plugins/dsh-file-shelf/reveal", async (req, res) => {
      let body = {};
      try { body = JSON.parse((await readBody(req)) || "{}"); } catch {}
      const fp = String(body.path || "");
      const r = fp ? shellReveal(fp) : { ok: false, error: "path 为空" };
      sendJson(res, r.ok ? 200 : 400, r);
    }],
    ["/plugins/dsh-file-shelf/pick", async (req, res) => {
      let body = {};
      try { body = JSON.parse((await readBody(req)) || "{}"); } catch {}
      const token = pickStart(body.kind);
      sendJson(res, 200, { ok: true, token });
    }],
    ["/plugins/dsh-file-shelf/pending", async (req, res) => {
      let token = "";
      try {
        const u = new URL(req.url, "http://127.0.0.1");
        token = u.searchParams.get("token") || "";
      } catch {}
      const out = pickPoll(token);
      const added = [];
      if (out.done && out.paths.length) {
        let sess = "";
        try {
          const u = new URL(req.url, "http://127.0.0.1");
          sess = u.searchParams.get("session") || "";
        } catch {}
        for (const p of out.paths) {
          try { addItem(sess, p, ""); added.push(p); } catch {}
        }
      }
      sendJson(res, 200, { ok: true, done: out.done, paths: out.paths, added });
    }],
  ];
}

function mount(web, ctx) {
  const offs = [];
  const wrap = (h) => async (req, res) => {
    try {
      if (req && req.method === "OPTIONS") return sendJson(res, 204, {});
    } catch {}
    return h(req, res);
  };
  for (const [p, h0] of routeTable()) {
    try {
      const off = web.register({ kind: "exact", path: p, handler: wrap(h0) });
      if (typeof off === "function") offs.push(off);
    } catch {
      // 同路径已注册时 register 会 throw，忽略
    }
  }
  if (ctx && typeof ctx.effect === "function" && offs.length) {
    try {
      ctx.effect(() => () => { for (const off of offs) { try { off(); } catch {} } }, "dsh-file-shelf routes");
    } catch {}
  }
  return offs.length;
}

function registerTool(ctx) {
  try {
    const tool = ctx && ctx.tool;
    if (!tool || typeof tool.transform !== "function") return false;
    tool.transform((editor) => {
      try {
        editor.add({
          name: "shelf_add",
          description: "把一个文件或文件夹放进「中转站」，按当前会话分组。",
          input: { path: "string", note: "string?", session: "string?" },
          options: { codemode: false, permission: "allow" },
          execute: async (args) => addItem(args && args.session, args && args.path, args && args.note),
        });
      } catch {}
    });
    return true;
  } catch {
    return false;
  }
}

export function apply(ctx) {
  const log = (m) => {
    try {
      fs.mkdirSync(path.dirname(P.log), { recursive: true });
      fs.appendFileSync(P.log, `${now()} ${m}\n`, "utf8");
    } catch {}
  };
  const api = {
    list: async () => readStore(),
    add: async (args) => addItem(args && args.session, args && args.path, args && args.note),
    remove: async (args) => removeItem(args && args.session, args && args.path),
    open: async (args) => {
      const fp = String((args && args.path) || "");
      return fp ? shellOpen(fp) : { ok: false, error: "path 为空" };
    },
  };
  try {
    if (fs.existsSync(P.flag)) { log("disabled flag present, skip"); return api; }
    try { ctx.provide("shelf", api); log("service shelf provided"); } catch (e) { log("provide fail: " + e); }
    const web = ctx && ctx.webServer;
    const hasWeb = !!(web && typeof web.register === "function");
    let hasTool = false;
    try { hasTool = !!(ctx && ctx.tool); } catch { hasTool = false; }
    log(`apply: webServer=${hasWeb} tool=${hasTool}`);
    if (hasWeb) {
      log(`mounted ${mount(web, ctx)} routes`);
    }
    log(`tool registered=${registerTool(ctx)}`);
  } catch (e) {
    log("apply threw: " + e);
  }
  return api;
}
