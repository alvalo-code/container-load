const FONT = '"Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif';

const PALETTE = ["#1d4e89", "#1f7a45", "#d4652f", "#6b4c9a", "#8a5a2b", "#3d6b8a", "#a33b4a", "#3f6f4a"];

const SAMPLE = [
  { name: "藍", qty: 1, l: 120, w: 100, h: 250, weight: 1800, cbm: 3, x: 30, y: 70, z: 0, special: false, color: "#1d4e89" },
  { name: "綠", qty: 1, l: 140, w: 110, h: 250, weight: 2100, cbm: 3.85, x: 160, y: 70, z: 0, special: false, color: "#1f7a45" },
  { name: "橘", qty: 1, l: 130, w: 100, h: 240, weight: 1600, cbm: 3.12, x: 310, y: 70, z: 0, special: false, color: "#d4652f" },
  { name: "上疊板", qty: 1, l: 260, w: 42, h: 32.5, weight: 220, cbm: 0.355, x: 40, y: 70, z: 250, special: false, color: "#6b4c9a" }
];

const CONTAINERS = [
  { id: "20GP", name: "20GP", L: 589, W: 235, H: 239 },
  { id: "40GP", name: "40GP", L: 1203, W: 235, H: 239 },
  { id: "40HC", name: "40HC", L: 1203, W: 235, H: 269 }
];

const SPEED_MS = { 1: 900, 5: 180, 20: 45 };

const CAM = { x: 0.48, y: -1, z: 0.86 };

let pieces = [];
let containerId = "40HC";
let step = 1;
let mode = "3d";
let view = "iso";
let speed = 1;
let visibleCount = pieces.length;
let playing = false;
let timer = 0;

const warning = document.getElementById("warning");
const panels = {
  1: document.getElementById("panel-1"),
  2: document.getElementById("panel-2"),
  3: document.getElementById("panel-3"),
  4: document.getElementById("panel-4")
};
const canvas = document.getElementById("canvas");
const meta = document.getElementById("diagram-meta");
const counter = document.getElementById("counter");
const statusEl = document.getElementById("upload-status");
const fileInput = document.getElementById("file-input");
const ctx = canvas.getContext("2d");

function formatCm(n) {
  if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 10) / 10;
  if (Math.abs(r - Math.round(r)) < 1e-6) return String(Math.round(r));
  return r.toFixed(1);
}

function formatPct(n) {
  const r = Math.round(n * 10) / 10;
  const body = r.toFixed(1);
  return r > 0 ? `+${body}%` : `${body}%`;
}

function container() {
  return CONTAINERS.find((c) => c.id === containerId) || CONTAINERS[2];
}

function shownPieces() {
  const n = Math.max(0, Math.min(visibleCount, pieces.length));
  return pieces.slice(0, n);
}

function finiteBox(p) {
  const l = Number(p.l);
  const w = Number(p.w);
  const h = Number(p.h);
  const x = Number(p.x);
  const y = Number(p.y);
  const z = Number(p.z);
  if (![l, w, h, x, y, z].every((n) => Number.isFinite(n))) return null;
  if (l <= 0 || w <= 0 || h <= 0) return null;
  return { l, w, h, x, y, z };
}

function statsOf(list, innerW) {
  let vol = 0;
  let mx = 0;
  let my = 0;
  let mz = 0;
  let maxH = 0;
  for (const p of list) {
    const box = finiteBox(p);
    if (!box) continue;
    const v = Math.abs(box.l * box.w * box.h);
    vol += v;
    mx += v * (box.x + box.l / 2);
    my += v * (box.y + box.w / 2);
    mz += v * (box.z + box.h / 2);
    maxH = Math.max(maxH, box.z + box.h);
  }
  if (vol <= 0) return { vol: 0, cx: 0, cy: 0, cz: 0, maxH: 0, pct: 0 };
  const cy = my / vol;
  const half = innerW / 2;
  const pct = half === 0 ? 0 : ((cy - half) / half) * 100;
  return { vol, cx: mx / vol, cy, cz: mz / vol, maxH, pct };
}

function describe(st) {
  return {
    heightLabel: `含上疊總高 ${formatCm(st.maxH)} cm`,
    cogLabel: `重心 ${formatPct(st.pct)}`
  };
}

function stackListForWarning() {
  return step === 4 ? shownPieces() : pieces;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function stopPlay() {
  playing = false;
  if (timer) {
    clearTimeout(timer);
    timer = 0;
  }
  const btn = document.getElementById("btn-play");
  if (btn) btn.setAttribute("aria-pressed", "false");
}

function play() {
  stopPlay();
  if (!pieces.length) {
    render();
    return;
  }
  playing = true;
  visibleCount = 0;
  document.getElementById("btn-play").setAttribute("aria-pressed", "true");
  render();
  const tick = () => {
    if (!playing) return;
    if (visibleCount >= pieces.length) {
      stopPlay();
      render();
      return;
    }
    visibleCount += 1;
    render();
    if (visibleCount >= pieces.length) {
      stopPlay();
      return;
    }
    timer = setTimeout(tick, SPEED_MS[speed] || 900);
  };
  timer = setTimeout(tick, SPEED_MS[speed] || 900);
}

function showAll() {
  stopPlay();
  visibleCount = pieces.length;
  render();
}

function replacePieces(list) {
  stopPlay();
  pieces = list.map((p) => ({ ...p }));
  visibleCount = pieces.length;
  renderTable();
  render();
}

const FIELDS = {
  name: ["name", "名稱", "品名"],
  qty: ["qty", "件數", "quantity"],
  l: ["l", "長", "length"],
  w: ["w", "寬", "width"],
  h: ["h", "高", "height"],
  weight: ["weight", "重量", "kg"],
  cbm: ["cbm", "材積", "m3"],
  x: ["x"],
  y: ["y"],
  z: ["z"],
  special: ["special", "特殊", "特殊貨物"]
};

function headerIndex(header, names) {
  const lower = header.map((s) => s.toLowerCase());
  for (const name of names) {
    const at = lower.indexOf(name.toLowerCase());
    if (at >= 0) return at;
  }
  return -1;
}

function numOrBlank(value) {
  if (value === undefined || String(value).trim() === "") return "";
  const n = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : "";
}

function truthyFlag(value) {
  const s = String(value || "").trim().toLowerCase();
  return s === "1" || s === "y" || s === "yes" || s === "true" || s === "是" || s === "特殊";
}

function blankPiece(partial = {}) {
  return {
    name: "",
    qty: "",
    l: "",
    w: "",
    h: "",
    weight: "",
    cbm: "",
    x: 0,
    y: 0,
    z: 0,
    special: false,
    color: PALETTE[0],
    ...partial
  };
}

function parseCsv(text) {
  const lines = String(text)
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return [];
  const header = splitCsvLine(lines[0]);
  const map = {};
  let start = 0;
  const named = Object.entries(FIELDS).some(([, names]) => headerIndex(header, names) >= 0);
  if (named) {
    Object.entries(FIELDS).forEach(([key, names]) => {
      map[key] = headerIndex(header, names);
    });
    start = 1;
  } else {
    ["name", "qty", "l", "w", "h", "weight", "cbm", "x", "y", "z"].forEach((key, i) => {
      map[key] = i;
    });
    map.special = -1;
  }
  const out = [];
  for (let i = start; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const cell = (key) => (map[key] >= 0 ? cols[map[key]] : "");
    out.push(blankPiece({
      name: String(cell("name") || "").trim(),
      qty: numOrBlank(cell("qty")),
      l: numOrBlank(cell("l")),
      w: numOrBlank(cell("w")),
      h: numOrBlank(cell("h")),
      weight: numOrBlank(cell("weight")),
      cbm: numOrBlank(cell("cbm")),
      x: numOrBlank(cell("x")) === "" ? 0 : numOrBlank(cell("x")),
      y: numOrBlank(cell("y")) === "" ? 0 : numOrBlank(cell("y")),
      z: numOrBlank(cell("z")) === "" ? 0 : numOrBlank(cell("z")),
      special: truthyFlag(cell("special")),
      color: PALETTE[out.length % PALETTE.length]
    }));
  }
  return out;
}

function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function readFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const parsed = parseCsv(String(reader.result || ""));
    if (!parsed.length) {
      statusEl.textContent = "這份檔案沒有資料列。";
      return;
    }
    replacePieces(parsed);
    statusEl.textContent = `已讀取 ${file.name}，共 ${parsed.length} 筆。有問題的欄位會標在除錯。`;
  };
  reader.readAsText(file, "UTF-8");
}

function renderSamplePreview() {
  const lines = ["名稱,件數,長,寬,高,重量,材積,x,y,z,特殊"];
  for (const p of SAMPLE) {
    lines.push([p.name, p.qty, p.l, p.w, p.h, p.weight, p.cbm, p.x, p.y, p.z, p.special ? "是" : ""].join(","));
  }
  document.getElementById("csv-preview").textContent = lines.join("\n");
}

function missingNumber(value) {
  const n = Number(value);
  return !Number.isFinite(n) || n <= 0;
}

function collectIssues() {
  const found = [];
  const box = container();
  if (!pieces.length) {
    found.push({ i: -1, field: "", text: "尚未上傳裝箱單。" });
    return found;
  }
  pieces.forEach((p, i) => {
    const row = i + 1;
    if (!String(p.name || "").trim()) found.push({ i, field: "name", text: `第 ${row} 筆沒有名稱。` });
    if (missingNumber(p.qty) || Math.round(Number(p.qty)) !== Number(p.qty)) {
      found.push({ i, field: "qty", text: `第 ${row} 筆件數需為大於 0 的整數。` });
    } else if (Number(p.qty) > 1) {
      found.push({ i, field: "qty", text: `第 ${row} 筆件數是 ${p.qty}，這一列只畫一個位置，請確認要不要拆開。` });
    }
    [["l", "長"], ["w", "寬"], ["h", "高"], ["weight", "重量"], ["cbm", "材積"]].forEach(([key, label]) => {
      if (missingNumber(p[key])) found.push({ i, field: key, text: `第 ${row} 筆缺${label}。` });
    });
    const body = finiteBox(p);
    if (body) {
      if (body.x + body.l > box.L + 1e-6) found.push({ i, field: "l", text: `第 ${row} 筆沿櫃長超出 ${box.name}。` });
      if (body.y + body.w > box.W + 1e-6) found.push({ i, field: "w", text: `第 ${row} 筆沿櫃寬超出 ${box.name}。` });
      if (body.z + body.h > box.H + 1e-6) {
        found.push({ i, field: "h", text: `第 ${row} 筆含上疊高 ${formatCm(body.z + body.h)} cm，超過 ${box.name} 內高 ${box.H} cm。` });
      }
    }
    if (p.special) found.push({ i, field: "special", text: `第 ${row} 筆是特殊貨物，請你自行確認。` });
  });
  const groups = new Map();
  pieces.forEach((p, i) => {
    const name = String(p.name || "").trim();
    if (!name) return;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(i);
  });
  groups.forEach((idxs, name) => {
    if (idxs.length < 2) return;
    const sig = (p) => [p.l, p.w, p.h, p.weight, p.cbm].join("|");
    const first = sig(pieces[idxs[0]]);
    if (idxs.some((i) => sig(pieces[i]) !== first)) {
      found.push({ i: idxs[0], field: "name", text: `「${name}」有多筆，長寬高、重量或材積不一致。` });
    }
  });
  return found;
}

function renderIssues() {
  const list = document.getElementById("issue-list");
  const found = collectIssues();
  if (!pieces.length) {
    list.innerHTML = `<li><button type="button" class="issue is-clear" disabled>尚未上傳裝箱單。</button></li>`;
    return;
  }
  if (!found.length) {
    list.innerHTML = `<li><button type="button" class="issue is-clear" disabled>目前沒有標出的問題。可到配載圖看 3D。</button></li>`;
    return;
  }
  list.innerHTML = found.map((item) => `
    <li><button type="button" class="issue" data-go="${item.i}" data-field="${esc(item.field)}">${esc(item.text)}</button></li>
  `).join("");
}

function highlightCells() {
  const bad = new Set(collectIssues().filter((item) => item.i >= 0).map((item) => `${item.i}:${item.field}`));
  document.querySelectorAll("#review-body tr").forEach((tr) => {
    tr.querySelectorAll("[data-k]").forEach((el) => {
      el.classList.toggle("is-bad", bad.has(`${tr.dataset.i}:${el.dataset.k}`));
    });
  });
}

function renderTable() {
  const body = document.getElementById("review-body");
  if (!pieces.length) {
    body.innerHTML = '<tr><td colspan="13">尚未載入貨物。</td></tr>';
    return;
  }
  body.innerHTML = pieces.map((p, i) => `
    <tr data-i="${i}">
      <td><span class="swatch" style="background:${esc(p.color)}"></span></td>
      <td><input class="cell name" data-k="name" value="${esc(p.name)}"></td>
      <td><input class="cell" data-k="qty" type="number" step="1" value="${esc(p.qty)}"></td>
      <td><input class="cell" data-k="l" type="number" step="any" value="${esc(p.l)}"></td>
      <td><input class="cell" data-k="w" type="number" step="any" value="${esc(p.w)}"></td>
      <td><input class="cell" data-k="h" type="number" step="any" value="${esc(p.h)}"></td>
      <td><input class="cell" data-k="weight" type="number" step="any" value="${esc(p.weight)}"></td>
      <td><input class="cell" data-k="cbm" type="number" step="any" value="${esc(p.cbm)}"></td>
      <td><input class="cell" data-k="x" type="number" step="any" value="${esc(p.x)}"></td>
      <td><input class="cell" data-k="y" type="number" step="any" value="${esc(p.y)}"></td>
      <td><input class="cell" data-k="z" type="number" step="any" value="${esc(p.z)}"></td>
      <td><input data-k="special" type="checkbox" ${p.special ? "checked" : ""} aria-label="特殊貨物"></td>
      <td><button type="button" class="btn-tiny" data-del="${i}">刪除</button></td>
    </tr>
  `).join("");
  highlightCells();
}

function updateCards() {
  const st = statsOf(pieces, container().W);
  document.querySelectorAll(".ctype").forEach((btn) => {
    const ctn = CONTAINERS.find((c) => c.id === btn.dataset.ctn);
    btn.classList.toggle("is-selected", ctn.id === containerId);
    btn.setAttribute("aria-pressed", ctn.id === containerId ? "true" : "false");
    const fit = btn.querySelector(".ctype-fit");
    if (st.vol <= 0) {
      fit.textContent = "尚無貨物";
      fit.className = "ctype-fit";
      return;
    }
    const over = st.maxH - ctn.H;
    if (over > 1e-6) {
      fit.textContent = `貨物總高 ${formatCm(st.maxH)} cm · 超高 ${formatCm(over)} cm`;
      fit.className = "ctype-fit is-over";
    } else {
      fit.textContent = `貨物總高 ${formatCm(st.maxH)} cm · 未超出內高`;
      fit.className = "ctype-fit is-ok";
    }
  });
}

function updateChrome() {
  document.querySelectorAll(".step").forEach((btn) => {
    const on = Number(btn.dataset.step) === step;
    btn.classList.toggle("is-current", on);
    if (on) btn.setAttribute("aria-current", "step");
    else btn.removeAttribute("aria-current");
  });
  Object.entries(panels).forEach(([key, el]) => {
    el.hidden = Number(key) !== step;
  });

  const warnSt = statsOf(stackListForWarning(), container().W);
  warning.hidden = !(warnSt.vol > 0 && warnSt.maxH > container().H + 1e-6);

  counter.textContent = `${Math.min(visibleCount, pieces.length)} / ${pieces.length}`;

  const b2 = document.getElementById("btn-2d");
  const b3 = document.getElementById("btn-3d");
  b2.classList.toggle("is-selected", mode === "2d");
  b3.classList.toggle("is-selected", mode === "3d");
  b2.setAttribute("aria-pressed", mode === "2d" ? "true" : "false");
  b3.setAttribute("aria-pressed", mode === "3d" ? "true" : "false");

  document.getElementById("view-front").classList.toggle("is-selected", view === "front");
  document.getElementById("view-side").classList.toggle("is-selected", view === "side");
  document.getElementById("view-top").classList.toggle("is-selected", view === "top");

  [1, 5, 20].forEach((n) => {
    const el = document.getElementById(`speed-${n}`);
    const on = speed === n;
    el.classList.toggle("is-selected", on);
    el.setAttribute("aria-pressed", on ? "true" : "false");
  });

  updateCards();
  renderIssues();
  highlightCells();

  const drawn = shownPieces();
  const st = statsOf(drawn, container().W);
  if (!drawn.length) {
    meta.textContent = "";
    canvas.setAttribute("aria-label", "配載圖，尚無貨物");
  } else {
    const text = describe(st);
    meta.textContent = `${text.heightLabel}，${text.cogLabel}`;
    canvas.setAttribute("aria-label", meta.textContent);
  }
}

function render() {
  updateChrome();
  if (step === 4) {
    if (canvas.clientWidth < 2) requestAnimationFrame(resize);
    else draw();
  }
}

function resize() {
  if (step !== 4 || panels[4].hidden) return;
  draw();
}

function setStep(n) {
  step = n;
  if (n === 2) renderTable();
  render();
  if (n === 4) requestAnimationFrame(resize);
}

function projectRaw(x, y, z) {
  return {
    x: x * 0.94 + y * 0.2,
    y: -x * 0.15 - y * 0.86 - z,
    d: x * CAM.x + y * CAM.y + z * CAM.z
  };
}

function facing(normal) {
  return normal[0] * CAM.x + normal[1] * CAM.y + normal[2] * CAM.z > 0.05;
}

function segments(len) {
  if (len <= 20) return 1;
  return Math.max(2, Math.min(12, Math.round(len / 32)));
}

function lerp3(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
}

function shadeColor(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (amount >= 1) {
    const t = Math.min(0.65, amount - 1);
    r = Math.round(r + (255 - r) * t);
    g = Math.round(g + (255 - g) * t);
    b = Math.round(b + (255 - b) * t);
  } else {
    r = Math.round(r * amount);
    g = Math.round(g * amount);
    b = Math.round(b * amount);
  }
  return `rgb(${r},${g},${b})`;
}

function traceRound(x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawPill(text, x, y, opt) {
  ctx.font = `${opt.fontPx}px ${FONT}`;
  const tw = ctx.measureText(text).width;
  const padX = opt.padX;
  const padY = opt.padY;
  const h = opt.fontPx + padY * 2;
  const w = tw + padX * 2;
  let left = x - w / 2;
  let top = y - h / 2;
  if (opt.bounds) {
    left = Math.max(opt.bounds.x, Math.min(left, opt.bounds.x + opt.bounds.w - w));
    top = Math.max(opt.bounds.y, Math.min(top, opt.bounds.y + opt.bounds.h - h));
  }
  traceRound(left, top, w, h, h / 2);
  ctx.fillStyle = opt.fill;
  ctx.fill();
  ctx.lineWidth = opt.lineWidth || 1.5;
  ctx.strokeStyle = opt.stroke;
  ctx.stroke();
  ctx.fillStyle = opt.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + w / 2, top + h / 2 + 0.5);
  return { left, top, w, h };
}

function drawX(x, y, size, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - size, y - size);
  ctx.lineTo(x + size, y + size);
  ctx.moveTo(x + size, y - size);
  ctx.lineTo(x - size, y + size);
  ctx.stroke();
}

function anchorPiece(list, st) {
  if (!list.length) return null;
  const hits = list.filter((p) => st.cx >= p.x - 1e-6 && st.cx <= p.x + p.l + 1e-6 && st.cy >= p.y - 1e-6 && st.cy <= p.y + p.w + 1e-6);
  const pool = hits.length ? hits : list;
  const mid = pool.filter((p) => st.cz >= p.z - 1e-6 && st.cz <= p.z + p.h + 1e-6);
  const pick = (mid.length ? mid : pool).slice().sort((a, b) => (b.z + b.h) - (a.z + a.h));
  return pick[0];
}

function drawEmpty(w, h) {
  ctx.fillStyle = "#8a8174";
  ctx.font = `16px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("尚無貨物可顯示", w / 2, h / 2);
}

function boxFaces(p) {
  const x0 = p.x;
  const x1 = p.x + p.l;
  const y0 = p.y;
  const y1 = p.y + p.w;
  const z0 = p.z;
  const z1 = p.z + p.h;
  return [
    { normal: [0, -1, 0], corners: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], su: p.l, sv: p.h, shade: 1.02, kind: "front" },
    { normal: [0, 1, 0], corners: [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], su: p.l, sv: p.h, shade: 0.7, kind: "back" },
    { normal: [1, 0, 0], corners: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], su: p.w, sv: p.h, shade: 0.74, kind: "right" },
    { normal: [-1, 0, 0], corners: [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], su: p.w, sv: p.h, shade: 0.74, kind: "left" },
    { normal: [0, 0, 1], corners: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], su: p.l, sv: p.w, shade: 1.45, kind: "top" },
    { normal: [0, 0, -1], corners: [[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], su: p.l, sv: p.w, shade: 0.6, kind: "bottom" }
  ];
}

function drawIso(w, h, list, st, labels) {
  const raw = [];
  for (const p of list) {
    for (const face of boxFaces(p)) {
      if (!facing(face.normal)) continue;
      let sx = 0;
      let sy = 0;
      let sd = 0;
      const pts = face.corners.map((c) => {
        const q = projectRaw(c[0], c[1], c[2]);
        sx += q.x;
        sy += q.y;
        sd += q.d;
        raw.push(q);
        return q;
      });
      face._depth = sd / 4;
      face._piece = p;
      face._pts = pts;
    }
  }
  if (!raw.length) return;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const q of raw) {
    minX = Math.min(minX, q.x);
    maxX = Math.max(maxX, q.x);
    minY = Math.min(minY, q.y);
    maxY = Math.max(maxY, q.y);
  }
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const scale = Math.min((w * 0.8) / bw, (h * 0.66) / bh);
  const ox = w / 2 - ((minX + maxX) / 2) * scale;
  const oy = h * 0.6 - ((minY + maxY) / 2) * scale;
  const map = (x, y, z) => {
    const q = projectRaw(x, y, z);
    return { x: ox + q.x * scale, y: oy + q.y * scale, d: q.d };
  };

  const faces = [];
  let order = 0;
  for (const p of list) {
    for (const face of boxFaces(p)) {
      if (!facing(face.normal)) continue;
      let sd = 0;
      face.corners.forEach((c) => {
        sd += projectRaw(c[0], c[1], c[2]).d;
      });
      faces.push({ ...face, depth: sd / 4, order, piece: p });
      order += 1;
    }
  }
  faces.sort((a, b) => a.depth - b.depth || a.order - b.order);

  ctx.fillStyle = "rgba(80, 58, 36, 0.08)";
  ctx.beginPath();
  ctx.ellipse(w / 2, oy + maxY * scale + 12, Math.min(bw * scale * 0.42, 220), 11, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const face of faces) {
    const pts = face.corners.map((c) => map(c[0], c[1], c[2]));
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    const fill = shadeColor(face.piece.color, face.shade);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = fill;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(146, 68, 36, 0.78)";
    ctx.lineWidth = 1;
    const su = segments(face.su);
    const sv = segments(face.sv);
    const [c0, c1, c2, c3] = face.corners;
    for (let i = 1; i < su; i += 1) {
      const t = i / su;
      const a = lerp3(c0, c1, t);
      const b = lerp3(c3, c2, t);
      const pa = map(a[0], a[1], a[2]);
      const pb = map(b[0], b[1], b[2]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    for (let i = 1; i < sv; i += 1) {
      const t = i / sv;
      const a = lerp3(c0, c3, t);
      const b = lerp3(c1, c2, t);
      const pa = map(a[0], a[1], a[2]);
      const pb = map(b[0], b[1], b[2]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.strokeStyle = "rgba(92, 44, 24, 0.82)";
    ctx.lineWidth = 1.15;
    ctx.stroke();
  }

  for (const p of list) {
    const top = map(p.x + p.l * 0.62, p.y + p.w * 0.78, p.z + p.h);
    drawPill(p.name, top.x, top.y - 8, {
      fontPx: 10,
      padX: 5,
      padY: 1,
      fill: "rgba(255, 250, 243, 0.94)",
      stroke: "rgba(176, 146, 106, 0.85)",
      color: "#4a4036",
      lineWidth: 1
    });
  }

  if (st.vol > 0) {
    const mark = map(st.cx, st.cy, 0);
    drawX(mark.x, mark.y, 7, "#2f8f8a");
    const anchor = anchorPiece(list, st);
    if (anchor) {
      const spot = map(anchor.x + anchor.l / 2, anchor.y, anchor.z + anchor.h * 0.34);
      drawPill(labels.cogLabel, spot.x, spot.y, {
        fontPx: 13,
        padX: 10,
        padY: 5,
        fill: "#fffaf3",
        stroke: "#b08968",
        color: "#5c4632",
        lineWidth: 1.4,
        bounds: { x: 8, y: 8, w: w - 16, h: h - 16 }
      });
    }
    const topY = oy + minY * scale;
    drawPill(labels.heightLabel, w / 2, Math.max(26, topY - 34), {
      fontPx: 18,
      padX: 16,
      padY: 8,
      fill: "#fffaf3",
      stroke: "#8d5e32",
      color: "#5c4632",
      lineWidth: 1.6,
      bounds: { x: 8, y: 8, w: w - 16, h: h - 16 }
    });
  }
}

function drawOrtho(w, h, list, st, labels, kind) {
  const coord = (p) => {
    if (kind === "front") return { x: p.y, w: p.w, v: p.z, h: p.h, depth: -p.x };
    if (kind === "side") return { x: p.x, w: p.l, v: p.z, h: p.h, depth: -p.y };
    return { x: p.x, w: p.l, v: p.y, h: p.w, depth: p.z };
  };
  let minX = Infinity;
  let maxX = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of list) {
    const c = coord(p);
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x + c.w);
    minV = Math.min(minV, kind === "top" ? c.v : Math.min(0, c.v));
    maxV = Math.max(maxV, c.v + c.h);
  }
  const padX = (maxX - minX) * 0.08 + 10;
  const padV = (maxV - minV) * 0.1 + 10;
  minX -= padX;
  maxX += padX;
  minV -= padV;
  maxV += padV;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxV - minV);
  const scale = Math.min((w * 0.78) / bw, (h * 0.66) / bh);
  const drawW = bw * scale;
  const drawH = bh * scale;
  const ox = (w - drawW) / 2;
  const oy = h * 0.56 - drawH / 2;
  const sx = (x) => ox + (x - minX) * scale;
  const sv = (v) => (kind === "top" ? oy + (v - minV) * scale : oy + drawH - (v - minV) * scale);

  if (kind !== "top") {
    ctx.strokeStyle = "#d9cbb6";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx(minX + padX * 0.3), sv(0));
    ctx.lineTo(sx(maxX - padX * 0.3), sv(0));
    ctx.stroke();
  }

  const ordered = list.slice().sort((a, b) => coord(a).depth - coord(b).depth);
  for (const p of ordered) {
    const c = coord(p);
    const x = sx(c.x);
    const rw = c.w * scale;
    const rh = c.h * scale;
    const y = kind === "top" ? sv(c.v) : sv(c.v + c.h);
    ctx.fillStyle = p.color;
    ctx.fillRect(x, y, rw, rh);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, rw, rh);
    ctx.clip();
    ctx.strokeStyle = "rgba(120, 58, 32, 0.55)";
    ctx.lineWidth = 1;
    const stepPx = 32 * scale;
    if (stepPx > 7) {
      for (let i = stepPx; i < rw - 1; i += stepPx) {
        ctx.beginPath();
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i, y + rh);
        ctx.stroke();
      }
      for (let i = stepPx; i < rh - 1; i += stepPx) {
        ctx.beginPath();
        ctx.moveTo(x, y + i);
        ctx.lineTo(x + rw, y + i);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(70, 36, 18, 0.85)";
    ctx.lineWidth = 1.25;
    ctx.strokeRect(x, y, rw, rh);
    if (rw > 36 && rh > 18) {
      ctx.font = `12px ${FONT}`;
      ctx.fillStyle = "#fffaf3";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.name, x + rw / 2, y + rh / 2);
    }
  }

  const names = { front: "正面", side: "側面", top: "俯視" };
  ctx.fillStyle = "#8d867a";
  ctx.font = `14px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(names[kind], 16, 12);

  if (st.vol > 0) {
    const mx = kind === "front" ? st.cy : st.cx;
    const mv = kind === "top" ? st.cy : 0;
    drawX(sx(mx), sv(mv), 7, "#2f8f8a");
    const anchor = anchorPiece(list, st);
    if (anchor) {
      const c = coord(anchor);
      const x = sx(c.x);
      const rw = c.w * scale;
      const rh = c.h * scale;
      const y = kind === "top" ? sv(c.v) : sv(c.v + c.h);
      drawPill(labels.cogLabel, x + rw / 2, y + rh * 0.62, {
        fontPx: 13,
        padX: 10,
        padY: 5,
        fill: "#fffaf3",
        stroke: "#b08968",
        color: "#5c4632",
        lineWidth: 1.4,
        bounds: { x: 8, y: 8, w: w - 16, h: h - 16 }
      });
    }
    drawPill(labels.heightLabel, w / 2, Math.max(28, oy - 8), {
      fontPx: 18,
      padX: 16,
      padY: 8,
      fill: "#fffaf3",
      stroke: "#8d5e32",
      color: "#5c4632",
      lineWidth: 1.6,
      bounds: { x: 8, y: 8, w: w - 16, h: h - 16 }
    });
  }
}

function panelFrame(box, title, hot) {
  traceRound(box.x, box.y, box.w, box.h, 12);
  ctx.fillStyle = "#fbf8f2";
  ctx.fill();
  ctx.lineWidth = hot ? 2 : 1;
  ctx.strokeStyle = hot ? "#143e3a" : "#e4d9c8";
  ctx.stroke();
  ctx.fillStyle = "#143e3a";
  ctx.font = `600 15px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, box.x + 14, box.y + 20);
}

function hatch(x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1;
  const span = w + h;
  for (let i = -h; i < span; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, y);
    ctx.lineTo(x + i + h, y + h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlan(area, list, st, labels, ctn) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of list) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x + p.l);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y + p.w);
  }
  minX = Math.min(minX, st.cx);
  maxX = Math.max(maxX, st.cx);
  minY = Math.min(minY, st.cy);
  maxY = Math.max(maxY, st.cy);
  const padX = (maxX - minX) * 0.12 + 12;
  const padY = (maxY - minY) * 0.18 + 12;
  minX -= padX;
  maxX += padX;
  minY -= padY;
  maxY += padY;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const scale = Math.min(area.w / bw, area.h / bh);
  const ox = area.x + (area.w - bw * scale) / 2;
  const oy = area.y + (area.h - bh * scale) / 2;
  const sx = (x) => ox + (x - minX) * scale;
  const sy = (y) => oy + (y - minY) * scale;

  const ordered = list.slice().sort((a, b) => a.z - b.z);
  for (const p of ordered) {
    const x = sx(p.x);
    const y = sy(p.y);
    const rw = p.l * scale;
    const rh = p.w * scale;
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.z > 0 ? 0.92 : 1;
    ctx.fillRect(x, y, rw, rh);
    ctx.globalAlpha = 1;
    if (p.z > 0) hatch(x, y, rw, rh);
    const outside = p.x < -1e-6 || p.y < -1e-6 || p.x + p.l > ctn.L + 1e-6 || p.y + p.w > ctn.W + 1e-6;
    ctx.strokeStyle = outside ? "#b42318" : "rgba(40, 32, 24, 0.75)";
    ctx.lineWidth = outside ? 2 : 1.2;
    ctx.strokeRect(x, y, rw, rh);
    if (rw > 28 && rh > 16) {
      ctx.font = `12px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(20, 30, 24, 0.45)";
      const label = rh > 34 ? `${p.name}  ${formatCm(p.l)}×${formatCm(p.w)}` : p.name;
      ctx.strokeText(label, x + rw / 2, y + rh / 2);
      ctx.fillStyle = "#fffaf3";
      ctx.fillText(label, x + rw / 2, y + rh / 2);
    }
  }
  if (st.vol > 0) {
    drawX(sx(st.cx), sy(st.cy), 7, "#1f7f78");
    drawPill(labels.cogLabel, sx(st.cx), sy(st.cy) + 28, {
      fontPx: 13,
      padX: 8,
      padY: 4,
      fill: "#fffaf3",
      stroke: "#b08968",
      color: "#5c4632",
      lineWidth: 1.3,
      bounds: { x: area.x + 4, y: area.y + 4, w: area.w - 8, h: area.h - 8 }
    });
  }
  ctx.fillStyle = "#8d867a";
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText("長 →    寬 ↓", area.x + 4, area.y + area.h - 2);
}

function drawElevation(area, list, st, labels, ctn, kind) {
  const axis = (p) => (kind === "front" ? { x: p.y, w: p.w } : { x: p.x, w: p.l });
  let minX = Infinity;
  let maxX = -Infinity;
  let maxH = 0;
  for (const p of list) {
    const a = axis(p);
    minX = Math.min(minX, a.x);
    maxX = Math.max(maxX, a.x + a.w);
    maxH = Math.max(maxH, p.z + p.h);
  }
  const top = Math.max(maxH, ctn.H);
  const padX = (maxX - minX) * 0.1 + 12;
  minX -= padX;
  maxX += padX;
  const minZ = 0;
  const maxZ = top * 1.08 + 4;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxZ - minZ);
  const scale = Math.min(area.w / bw, area.h / bh);
  const ox = area.x + (area.w - bw * scale) / 2;
  const base = area.y + area.h - (area.h - bh * scale) / 2;
  const sx = (x) => ox + (x - minX) * scale;
  const sz = (z) => base - (z - minZ) * scale;

  ctx.strokeStyle = "#c9bba6";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(sx(minX + padX * 0.2), sz(0));
  ctx.lineTo(sx(maxX - padX * 0.2), sz(0));
  ctx.stroke();

  const ordered = list.slice().sort((a, b) => (kind === "front" ? b.x - a.x : a.y - b.y));
  for (const p of ordered) {
    const a = axis(p);
    const x = sx(a.x);
    const rw = a.w * scale;
    const y = sz(p.z + p.h);
    const rh = p.h * scale;
    ctx.fillStyle = p.color;
    ctx.globalAlpha = kind === "front" ? 0.92 : 1;
    ctx.fillRect(x, y, rw, rh);
    ctx.globalAlpha = 1;
    if (p.z + p.h > ctn.H + 1e-6) {
      const z0 = Math.max(p.z, ctn.H);
      const yTop = sz(p.z + p.h);
      const yCut = sz(z0);
      ctx.fillStyle = "rgba(176, 64, 32, 0.28)";
      ctx.fillRect(x, yTop, rw, Math.max(0, yCut - yTop));
    }
    ctx.strokeStyle = "rgba(40, 32, 24, 0.8)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x, y, rw, rh);
    if (rw > 26 && rh > 16) {
      ctx.font = `12px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "rgba(20, 30, 24, 0.4)";
      ctx.lineWidth = 3;
      const label = `${p.name}`;
      ctx.strokeText(label, x + rw / 2, y + Math.min(rh / 2, rh - 12));
      ctx.fillStyle = "#fffaf3";
      ctx.fillText(label, x + rw / 2, y + Math.min(rh / 2, rh - 12));
    }
  }

  ctx.save();
  ctx.strokeStyle = "#b5833a";
  ctx.fillStyle = "#8a7040";
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(area.x + 8, sz(ctn.H));
  ctx.lineTo(area.x + area.w - 8, sz(ctn.H));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(`內高 ${formatCm(ctn.H)} cm`, area.x + area.w - 8, sz(ctn.H) - 3);
  ctx.restore();

  if (st.vol > 0) {
    drawPill(labels.heightLabel, area.x + area.w / 2, area.y + 8, {
      fontPx: 14,
      padX: 10,
      padY: 5,
      fill: "#fffaf3",
      stroke: "#8d5e32",
      color: "#5c4632",
      lineWidth: 1.4,
      bounds: { x: area.x + 4, y: area.y + 2, w: area.w - 8, h: 36 }
    });
    const mx = kind === "front" ? st.cy : st.cx;
    drawX(sx(mx), sz(0), 6, "#2f8f8a");
  }
}

function draw2D(w, h, list, st, labels) {
  const ctn = container();
  const elevKind = view === "front" ? "front" : "side";
  const stacked = w < 780;
  const margin = 16;
  const gap = 16;
  let plan;
  let elev;
  if (stacked) {
    const ph = (h - margin * 2 - gap) * 0.46;
    plan = { x: margin, y: margin, w: w - margin * 2, h: ph };
    elev = { x: margin, y: margin + ph + gap, w: w - margin * 2, h: h - margin * 2 - gap - ph };
  } else {
    const pw = (w - margin * 2 - gap) * 0.5;
    plan = { x: margin, y: margin, w: pw, h: h - margin * 2 };
    elev = { x: margin + pw + gap, y: margin, w: w - margin * 2 - gap - pw, h: h - margin * 2 };
  }
  const planHot = view === "iso" || view === "top";
  const elevHot = view === "front" || view === "side";
  panelFrame(plan, "俯視平面", planHot);
  panelFrame(elev, elevKind === "front" ? "正面立面" : "側面立面", elevHot);
  const planArea = { x: plan.x + 12, y: plan.y + 36, w: plan.w - 24, h: plan.h - 52 };
  const elevArea = { x: elev.x + 12, y: elev.y + 40, w: elev.w - 24, h: elev.h - 56 };
  ctx.save();
  ctx.beginPath();
  ctx.rect(plan.x + 6, plan.y + 32, plan.w - 12, plan.h - 40);
  ctx.clip();
  drawPlan(planArea, list, st, labels, ctn);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(elev.x + 6, elev.y + 32, elev.w - 12, elev.h - 40);
  ctx.clip();
  drawElevation(elevArea, list, st, labels, ctn, elevKind);
  ctx.restore();
  ctx.fillStyle = "#8d867a";
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`${ctn.name} 內徑 ${ctn.L}×${ctn.W}×${ctn.H} cm`, 18, h - 8);
}

function draw() {
  const rect = canvas.getBoundingClientRect();
  const cssW = rect.width;
  const cssH = rect.height;
  if (cssW < 2 || cssH < 2) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.max(1, Math.round(cssW * dpr));
  const bh = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = "#f5f1e8";
  ctx.fillRect(0, 0, cssW, cssH);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const list = shownPieces().filter((p) => finiteBox(p));
  const st = statsOf(list, container().W);
  const labels = describe(st);
  if (!list.length) {
    drawEmpty(cssW, cssH);
    return;
  }
  if (mode === "2d") draw2D(cssW, cssH, list, st, labels);
  else if (view === "iso") drawIso(cssW, cssH, list, st, labels);
  else drawOrtho(cssW, cssH, list, st, labels, view);
}

function exportPng() {
  if (step !== 4) setStep(4);
  draw();
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "配載圖.png";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

document.querySelectorAll(".step").forEach((btn) => {
  btn.addEventListener("click", () => setStep(Number(btn.dataset.step)));
});

document.getElementById("btn-2d").addEventListener("click", () => {
  mode = "2d";
  render();
});
document.getElementById("btn-3d").addEventListener("click", () => {
  mode = "3d";
  render();
});
document.getElementById("view-front").addEventListener("click", () => {
  view = "front";
  render();
});
document.getElementById("view-side").addEventListener("click", () => {
  view = "side";
  render();
});
document.getElementById("view-top").addEventListener("click", () => {
  view = "top";
  render();
});
document.getElementById("view-reset").addEventListener("click", () => {
  view = "iso";
  render();
});
document.getElementById("btn-play").addEventListener("click", play);
document.getElementById("btn-all").addEventListener("click", showAll);
[1, 5, 20].forEach((n) => {
  document.getElementById(`speed-${n}`).addEventListener("click", () => {
    speed = n;
    updateChrome();
  });
});
document.getElementById("btn-export").addEventListener("click", exportPng);

document.querySelectorAll(".ctype").forEach((btn) => {
  btn.addEventListener("click", () => {
    containerId = btn.dataset.ctn;
    render();
  });
});

document.getElementById("btn-file").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  const file = fileInput.files && fileInput.files[0];
  if (file) readFile(file);
  fileInput.value = "";
});
document.getElementById("btn-sample").addEventListener("click", () => {
  replacePieces(SAMPLE.map((p) => ({ ...p })));
  statusEl.textContent = "已載入範例貨物，共 4 筆。範例總高超過 40HC，除錯會標出超高的那一筆。";
});

document.getElementById("btn-recalc").addEventListener("click", () => {
  stopPlay();
  visibleCount = pieces.length;
  setStep(4);
});

document.getElementById("issue-list").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-go]");
  if (!btn || btn.disabled) return;
  const i = Number(btn.dataset.go);
  if (!Number.isInteger(i) || i < 0) return;
  setStep(2);
  const tr = document.querySelector(`#review-body tr[data-i="${i}"]`);
  const field = btn.dataset.field;
  const input = tr && field ? tr.querySelector(`[data-k="${field}"]`) : null;
  if (input) input.focus();
});

const drop = document.getElementById("dropzone");
drop.addEventListener("dragover", (e) => {
  e.preventDefault();
  drop.classList.add("is-hot");
});
drop.addEventListener("dragleave", () => drop.classList.remove("is-hot"));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.classList.remove("is-hot");
  const file = e.dataTransfer.files && e.dataTransfer.files[0];
  if (file) readFile(file);
});

document.getElementById("review-body").addEventListener("input", (e) => {
  const el = e.target;
  if (!el.dataset || !el.dataset.k) return;
  const tr = el.closest("tr");
  if (!tr) return;
  const i = Number(tr.dataset.i);
  const p = pieces[i];
  if (!p) return;
  const key = el.dataset.k;
  if (key === "name") p.name = el.value.trim();
  else if (key === "special") p.special = el.checked;
  else p[key] = el.value === "" ? "" : Number(el.value);
  stopPlay();
  visibleCount = pieces.length;
  render();
});

document.getElementById("review-body").addEventListener("change", (e) => {
  const el = e.target;
  if (!el.dataset || el.dataset.k !== "special") return;
  const tr = el.closest("tr");
  if (!tr) return;
  const p = pieces[Number(tr.dataset.i)];
  if (!p) return;
  p.special = el.checked;
  render();
});

document.getElementById("review-body").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-del]");
  if (!btn) return;
  const i = Number(btn.dataset.del);
  pieces.splice(i, 1);
  stopPlay();
  visibleCount = pieces.length;
  renderTable();
  render();
});

document.getElementById("btn-add").addEventListener("click", () => {
  const x = pieces.reduce((m, p) => Math.max(m, p.x + p.l), 0);
  pieces.push(blankPiece({
    name: "新貨物",
    qty: 1,
    l: 100,
    w: 80,
    h: 80,
    x,
    color: PALETTE[pieces.length % PALETTE.length]
  }));
  stopPlay();
  visibleCount = pieces.length;
  renderTable();
  render();
});

window.addEventListener("resize", resize);
if (window.ResizeObserver) {
  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas.parentElement);
}

renderSamplePreview();
renderTable();
render();
