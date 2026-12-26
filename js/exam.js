// Ôn thi học kỳ 1 và 2: thi thử (60 phút) và luyện theo dạng. Tiến độ chỉ nằm trong localStorage.
import * as core from "./exam-core.js";
const { TERMS, ADV, typesOf, FIXED, MINUTES, SECTIONS, shuffle, buildExam, practiceBlocks, grade, isRight, isWritten, questionsOf, checkWritten, hintTexts, cutOrder } = core;

const KEY = "english10.exam.v1";
const ABCD = "ABCD";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<mark>$1</mark>").replace(/\{(.+?)\}/g, '<span class="e" lang="en">$1</span>');

const fresh = () => ({ attempt: null, history: {}, seen: {}, clock: true, hints: true, hinted: {}, hintStats: {} });
let store = fresh();
try { store = { ...store, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* dữ liệu hỏng thì bắt đầu lại */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* chế độ ẩn danh */ } };

const banks = {};
let ready = ["hk1"], term = "hk1", bank, TYPES, lessonsIdx, notes, cards;
async function load(t) {
  const get = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };
  if (!banks[t]) banks[t] = core.prepare(Object.fromEntries(await Promise.all(core.FILES.map(async (f) => [f, await get(`data/exam/${t}/${f}.json`)]))));
  if (!lessonsIdx) { const idx = await get("data/index.json"); lessonsIdx = idx.lessons; ready = idx.terms; }
  notes ||= await get("data/exam/notes.json");
  cards ||= await get("data/exam/hints.json");
}
const url = (rest = "") => `#/exam/${term}${rest}`;
const testUrl = (k) => url(`/test/${k === "rand" ? "rand" : k + 1}`);
const hkey = (k) => `${term}:${k}`;
const info = (t = term) => TERMS[t] || ADV[t];
const testCount = () => ADV[term]?.count ?? FIXED;
const cardsName = (u) => (Number(u) ? `Thẻ từ Unit ${u}` : "Thẻ từ khó");

// Khung "kiến thức liên quan" dưới mỗi lời giải.
function noteHTML(q) {
  const n = notes[q.k];
  if (!n) return "";
  const lesson = lessonsIdx.find((l) => l.id === n.l);
  return `<details class="note"><summary>📌 Kiến thức liên quan: ${esc(n.t)}</summary>` +
    `<p>${rich(n.r)}</p><p>💡 <b>Mẹo:</b> ${rich(n.tip)}</p><p>✏️ <b>Ví dụ:</b> ${rich(n.ex)}</p><p>⚠️ <b>Hay sai:</b> ${rich(n.err)}</p><p>🔤 <b>Nhớ kèm:</b> ${rich(n.w)}</p>` +
    `<div>${lesson ? `<a class="chiplink" href="#/lesson/${lesson.id}">${lesson.emoji} Bài: ${esc(lesson.title)} ➜</a>` : ""}` +
    (n.u ? `<a class="chiplink" href="#/cards/${n.u}">🃏 ${cardsName(n.u)} ➜</a>` : "") + `</div></details>`;
}

let timer = null, root = null, onSheetKey = null;
export function unmount() {
  clearInterval(timer); timer = null;
  closeSheet?.();
  document.querySelectorAll(".exbar, .sheet").forEach((el) => el.remove());
  document.body.classList.remove("has-exbar");
  if (onSheetKey) removeEventListener("keydown", onSheetKey);
  onSheetKey = null;
}

const lessonChips = (ids) => ids.map((id) => lessonsIdx.find((l) => l.id === id)).filter(Boolean)
  .map((l) => `<a class="chiplink" href="#/lesson/${l.id}">${l.emoji} ${esc(l.title)} ➜</a>`).join("");
const tile = (href, ico, title, sub, color, end = "") =>
  `<a class="tile" href="${href}" style="--c:${color}"><span class="ico">${ico}</span><span><b>${esc(title)}</b><span class="sub">${esc(sub)}</span></span><span class="end">${end}</span></a>`;
const fmt = (n) => String(n).replace(".", ",");

const allItems = (type) => {
  if (type === "grammar" || type === "vocab") return bank.single.filter((q) => q.type === type).map((q) => q.id);
  if (type === "error") return bank.errors.map((q) => q.id);
  if (type === "cloze" || type === "reading") return bank[type].flatMap((p) => (p.gaps || p.qs).map((_, i) => `${p.id}:${i}`));
  return bank[type].map((q) => q.id);
};

// ---------- trang chính ----------
// Mục đề Nâng cao trong trang của học kỳ gốc.
function advHTML() {
  return Object.entries(ADV).filter(([, v]) => v.base === term).map(([id, v]) => {
    const tiles = [...Array(v.count).keys()].map((k) => {
      const h = store.history[`${id}:${k}`];
      return tile(`#/exam/${id}/test/${k + 1}`, "🔥", `Đề Nâng cao ${k + 1}`, "Khó hơn đề thường · 50 câu · 60 phút", "var(--red)", h ? `${fmt(h.best)}đ` : "");
    }).join("");
    const again = practiceBlocksAll(banks[id]).flatMap((b) => b.qs).filter((q) => store.hinted[q.id]).length;
    return `<section class="adv" id="adv"><h2>🔥 Đề Nâng cao</h2><p class="sub">Từ vựng khó hơn, đoạn đọc dài hơn, nhiều bẫy ngữ pháp. Làm vững đề thường rồi hãy thử sức.</p>${tiles}` +
      `<a class="chiplink" href="#/cards/nc">🃏 Thẻ từ khó ➜</a>` + (again ? `<a class="chiplink" href="#/exam/${id}/practice/hinted">🔁 Ôn ${again} câu đã xem gợi ý ➜</a>` : "") + `</section>`;
  }).join("");
}
const practiceBlocksAll = (b) => Object.keys(typesOf(term)).flatMap((t) => practiceBlocks(b, t));

function menu() {
  const a = store.attempt;
  const tests = [...Array(FIXED).keys(), "rand"].map((k) => {
    const h = store.history[hkey(k)];
    return tile(testUrl(k), k === "rand" ? "🎲" : "📝", k === "rand" ? "Đề bốc ngẫu nhiên" : `Đề thi thử số ${k + 1}`,
      "40 trắc nghiệm + 10 tự luận · 60 phút", k === "rand" ? "var(--purple)" : "var(--orange)", h ? `${fmt(h.best)}đ` : "");
  }).join("");
  const tabs = `<div class="seg terms">` + Object.entries(TERMS).filter(([id]) => ready.includes(id)).map(([id, t]) => `<a class="${id === term ? "on" : ""}" href="#/exam/${id}">${t.name}</a>`).join("") + `</div>`;
  root.innerHTML = `<h1>🏁 Ôn thi ${TERMS[term].name.toLowerCase()}</h1>${tabs}<p class="sub">${TERMS[term].units}. Câu hỏi do Mèo Bơ tự soạn theo dạng đề quen thuộc, không phải đề của trường nào.</p>` +
    (a && !a.done && (a.term === term || ADV[a.term]?.base === term) ? `<a class="btn green" href="#/exam/${a.term}/test/${a.k === "rand" ? "rand" : a.k + 1}">⏳ Làm tiếp bài đang dở (${testName(a.k, a.term)})</a>` : "") +
    `<h2>Thi thử</h2>${tests}${advHTML()}<h2>Luyện theo dạng</h2><p class="sub">Không tính giờ, chấm và giải thích ngay từng câu.</p>` +
    Object.entries(TYPES).map(([id, t]) => {
      const ids = allItems(id), ok = ids.filter((i) => store.seen[i]).length;
      const n = store.hintStats[`${term}:${id}`];
      return tile(url(`/practice/${id}`), t.ico, t.name, `${ids.length} câu${n ? ` · 💡 ${n} lượt gợi ý` : ""}`, t.color, `${ok}/${ids.length}`);
    }).join("") + hintCard() +
    `<button class="btn ghost" id="ex-reset">🗑️ Xoá tiến độ ôn thi trên máy này</button>`;
  root.querySelector("#ex-reset").addEventListener("click", () => {
    if (!confirm("Xoá điểm và bài đang làm dở trên máy này?")) return;
    store = fresh(); save(); menu();
  });
}

const hintedBlocks = () => Object.keys(TYPES).flatMap((id) => practiceBlocks(bank, id)).filter((b) => b.qs.some((q) => store.hinted[q.id]));
const hintedCount = () => hintedBlocks().reduce((n, b) => n + b.qs.filter((q) => store.hinted[q.id]).length, 0);
function hintCard() {
  const top = Object.entries(TYPES).map(([id, t]) => [t, store.hintStats[`${term}:${id}`] || 0]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const n = hintedCount();
  if (!top.length && !n) return "";
  return `<div class="card" id="hinted"><h2>💡 Dạng hay phải xem gợi ý</h2><p>${top.map(([t, c]) => `${t.ico} ${t.name}: <b>${c}</b>`).join(" · ")}</p>` +
    (n ? `<a class="btn green" href="${url("/practice/hinted")}">🔁 Ôn lại ${n} câu đã xem gợi ý</a>` : `<p class="sub">Đã ôn xong các câu từng cần gợi ý. Đỉnh!</p>`) + `</div>`;
}

// ---------- vẽ câu hỏi ----------
function passageHTML(p, filled) {
  if (p.kind === "cloze") {
    const text = esc(p.text).replace(/\((\d)\) ___/g, (_, i) => {
      const n = p.start + Number(i) - 1;
      return `<b class="gap">(${n}) ${filled?.[i - 1] ? esc(filled[i - 1]) : "______"}</b>`;
    });
    return `<div class="passage" lang="en"><b>${esc(p.title)}</b><p>${text}</p></div>`;
  }
  return `<div class="passage" lang="en"><b>${esc(p.title)}</b>` + p.paras.map((x, i) => `<p><span class="pnum">${i + 1}</span> ${esc(x).replace(/\*\*(.+?)\*\*/g, "<u><b>$1</b></u>")}</p>`).join("") + `</div>`;
}

function stemHTML(q) {
  if (q.type === "error") {
    return `<div class="q-text" lang="en">${esc(q.sentence).replace(/\[(.+?)\]/g, "<u>$1</u>")}</div>`;
  }
  if (q.type === "order") {
    return `<div class="q-text vi-stem">${esc(q.q)}</div><div class="lines" lang="en">` + (q.head ? `<div>${esc(q.head)}</div>` : "") +
      q.lines.map(([k, t]) => `<div><b>${k}.</b> ${esc(t)}</div>`).join("") + (q.foot ? `<div>${esc(q.foot)}</div>` : "") + `</div>`;
  }
  if (q.type === "forms") return `<div class="q-text" lang="en">${esc(q.q)} <b>(${esc(q.root)})</b></div>`;
  if (q.type === "rewrite") return `<div class="q-text" lang="en">${esc(q.src)}</div><div class="second" lang="en">→ ${esc(q.pre)} <span class="blank">__________</span>${q.post.length > 1 ? " " : ""}${esc(q.post)}</div>`;
  return `<div class="q-text" lang="en">${esc(q.q)}</div>`;
}

function questionEl(q, n, value, onInput) {
  const el = document.createElement("div");
  el.className = "exq";
  el.id = `q${n}`;
  const num = `<span class="qnum">Câu ${n}</span>`;
  if (isWritten(q)) {
    el.innerHTML = num + stemHTML(q) + `<input class="write" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${q.type === "forms" ? "Viết từ vào đây" : "Viết phần còn thiếu"}" aria-label="Câu trả lời ${n}"><div class="after" aria-live="polite"></div>`;
    const input = el.querySelector("input");
    input.value = value || "";
    input.addEventListener("input", () => onInput(input.value));
  } else {
    el.innerHTML = num + (q.type === "cloze" ? "" : stemHTML(q)) +
      `<div class="opts${q.type === "cloze" ? " two" : ""}">` + q.o.map((o, i) => `<button class="opt${value === o ? " picked" : ""}" data-i="${i}" lang="en"><b>${ABCD[i]}.</b> ${esc(o)}</button>`).join("") + `</div><div class="after" aria-live="polite"></div>`;
    el.querySelectorAll(".opt").forEach((b, i) => b.addEventListener("click", () => onInput(q.o[i])));
  }
  return el;
}

// ---------- gợi ý theo bậc ----------
// used = {lv: số bậc đã mở, cut: số phương án đã loại}; onUse lưu lại mỗi khi mở thêm.
function hintUI(el, q, used, onUse) {
  const [h1, h2] = hintTexts(q, cards);
  const box = document.createElement("div");
  box.className = "hint";
  box.innerHTML = `<button class="hint-btn" aria-expanded="false">💡 Gợi ý${used.lv ? " (đã xem)" : ""}</button><div class="hint-box" hidden></div>`;
  el.querySelector(".after").before(box);
  const toggle = box.querySelector(".hint-btn"), panel = box.querySelector(".hint-box");
  const strike = () => {
    const gone = cutOrder(q).slice(0, used.cut);
    el.querySelectorAll(".opt").forEach((b, i) => b.classList.toggle("cut", gone.includes(q.o[i])));
  };
  const draw = () => {
    panel.innerHTML = `<p><b>Bậc 1.</b> ${rich(h1)}</p>` + (used.lv > 1 ? `<p><b>Bậc 2.</b> ${rich(h2)}</p>` : "") +
      (used.cut ? `<p class="sub">✂️ Đã gạch mờ ${used.cut} phương án sai.</p>` : "") + `<div class="hint-acts">` +
      (used.lv < 2 ? `<button data-h="more">💡 Gợi ý thêm</button>` : "") +
      (used.lv > 1 && used.cut < cutOrder(q).length ? `<button data-h="cut">✂️ Loại bớt đáp án</button>` : "") +
      `<button data-h="lesson">📖 Xem bài giảng liên quan</button></div>`;
  };
  toggle.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
    if (panel.hidden) return;
    if (!used.lv) { used.lv = 1; onUse(used); toggle.textContent = "💡 Gợi ý (đã xem)"; }
    draw();
    panel.scrollIntoView({ block: "nearest" }); // đừng để hộp gợi ý nằm khuất sau thanh thi
  });
  panel.addEventListener("click", (e) => {
    const act = e.target.closest("[data-h]")?.dataset.h;
    if (!act) return;
    if (act === "lesson") return lessonSheet(q);
    if (act === "more") used.lv = 2;
    if (act === "cut") used.cut++;
    onUse(used); strike(); draw();
    panel.scrollIntoView({ block: "nearest" });
  });
  strike();
}

// Ghi thống kê "dạng nào hay phải xem gợi ý" (chỉ trên máy này), mỗi câu tính một lần mỗi lượt làm.
function countHint(q) {
  const key = `${term}:${q.type}`;
  store.hintStats[key] = (store.hintStats[key] || 0) + 1;
  store.hinted[q.id] = 1;
}

// Bài giảng / thẻ từ mở trong tờ nổi (iframe của chính web), nên bài đang làm và đồng hồ không mất.
let closeSheet = null;
function lessonSheet(q) {
  const n = notes[q.k];
  const tabs = [...new Set([n?.l, q.l].filter(Boolean))].map((id) => lessonsIdx.find((l) => l.id === id)).filter(Boolean)
    .map((l) => ({ hash: `#/lesson/${l.id}`, label: `${l.emoji} ${l.title}` }));
  if (n?.u) tabs.push({ hash: `#/cards/${n.u}`, label: `🃏 ${cardsName(n.u)}` });
  if (!tabs.length) return;
  const wrap = document.createElement("div");
  wrap.className = "lsheet";
  wrap.innerHTML = `<div class="lsheet-box" role="dialog" aria-label="Bài giảng liên quan"><div class="lsheet-head"><button class="lsheet-close">⬅️ Quay lại bài làm</button></div>` +
    (tabs.length > 1 ? `<div class="lsheet-tabs">${tabs.map((t, i) => `<button data-tab="${i}" class="${i ? "" : "on"}">${esc(t.label)}</button>`).join("")}</div>` : "") +
    `<iframe title="Bài giảng"></iframe></div>`;
  const frame = wrap.querySelector("iframe");
  frame.src = `?embed=1${tabs[0].hash}`;
  wrap.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    wrap.querySelectorAll("[data-tab]").forEach((x) => x.classList.toggle("on", x === b));
    frame.contentWindow.location.replace(`?embed=1${tabs[b.dataset.tab].hash}`);
  }));
  // nút Back của điện thoại chỉ đóng tờ này, không rời bài
  history.pushState({ lsheet: true }, "");
  const onPop = () => closeSheet?.();
  const onKey = (e) => { if (e.key === "Escape") history.back(); };
  closeSheet = () => { wrap.remove(); removeEventListener("popstate", onPop); removeEventListener("keydown", onKey); closeSheet = null; };
  addEventListener("popstate", onPop);
  addEventListener("keydown", onKey);
  wrap.addEventListener("click", (e) => { if (e.target === wrap || e.target.closest(".lsheet-close")) history.back(); });
  document.body.appendChild(wrap);
}

// Tô đáp án và giải thích một câu đã chấm.
function reveal(el, q, value, ok, extra = "") {
  el.querySelectorAll(".opt").forEach((b, i) => {
    b.disabled = true;
    b.classList.remove("picked", "cut");
    if (q.o[i] === q.a) b.classList.add("right");
    else if (q.o[i] === value) b.classList.add("wrong");
  });
  el.querySelector(".hint")?.remove();
  const input = el.querySelector("input");
  if (input) { input.disabled = true; input.classList.add(ok ? "right" : "wrong"); }
  const model = isWritten(q) ? `<div class="model">Đáp án mẫu: <b lang="en">${esc(q.type === "rewrite" ? `${q.pre} ${q.a[0]}${q.post.length > 1 ? " " : ""}${q.post}` : q.a[0])}</b></div>` : "";
  el.querySelector(".after").innerHTML = `<div class="why ${ok ? "good-why" : "bad-why"}"><b class="head">${ok ? "✅ Chuẩn!" : value ? "❌ Chưa đúng" : "⚪ Chưa trả lời"}</b>${model}${rich(q.why)}${noteHTML(q)}${extra}</div>`;
}

// ---------- thi thử ----------
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const newAttempt = (k) => ({ k, term, seed: (Math.random() * 2 ** 31) | 0, answers: {}, self: {}, hinted: {}, hintsOn: store.hints, used: 0, last: Date.now(), done: false });
const blocksOf = (a) => buildExam(bank, a.k, rng(a.seed));
const testName = (k, t = term) => (k === "rand" ? "Đề ngẫu nhiên" : ADV[t] ? `Đề Nâng cao ${k + 1}` : `Đề số ${k + 1}`);

function intro(k) {
  const h = store.history[hkey(k)];
  root.innerHTML = `<h1>📝 ${testName(k)} · ${info().short}</h1><div class="card"><p><b>40 câu trắc nghiệm + 10 câu tự luận</b>, mỗi câu 0,2 điểm, thang 10.</p>` +
    `<p>Làm trên một trang dài như tờ đề. Nút <b>Phiếu đáp án</b> ở dưới để tô nhanh và xem câu nào còn trống. Lỡ đóng trang vẫn làm tiếp được.</p>` +
    (h ? `<p class="sub">Điểm cao nhất: ${fmt(h.best)} · đã làm ${h.times} lần</p>` : "") +
    `<label class="check"><input type="checkbox" id="hints" ${store.hints ? "checked" : ""}> Cho phép gợi ý (không trừ điểm, cuối bài báo câu nào cần gợi ý)</label>` +
    `<label class="check"><input type="checkbox" id="clock" ${store.clock ? "checked" : ""}> Tính giờ ${MINUTES} phút (hết giờ tự nộp)</label>` +
    `<button class="btn" id="start">🚀 Bắt đầu làm bài</button><a class="btn ghost" href="${url()}">Quay lại</a></div>`;
  root.querySelector("#hints").addEventListener("change", (e) => { store.hints = e.target.checked; save(); });
  root.querySelector("#clock").addEventListener("change", (e) => { store.clock = e.target.checked; save(); });
  root.querySelector("#start").addEventListener("click", () => { store.attempt = newAttempt(k); save(); unmount(); paper(); });
}

function paper() {
  const a = store.attempt;
  const blocks = blocksOf(a);
  const qs = questionsOf(blocks);
  const num = new Map(qs.map((q, i) => [q.id, i + 1]));
  const els = new Map();
  root.innerHTML = `<h1>📝 ${testName(a.k)} · ${info().short}</h1>`;
  let lastSection = "";

  const paint = (q) => { // đồng bộ tờ đề với phiếu
    const v = a.answers[q.id];
    els.get(q.id).querySelectorAll(".opt").forEach((b, i) => b.classList.toggle("picked", q.o[i] === v));
    sheet.querySelectorAll(`[data-q="${num.get(q.id)}"] button`).forEach((b, i) => b.classList.toggle("on", q.o?.[i] === v));
    sheet.querySelector(`[data-q="${num.get(q.id)}"]`).classList.toggle("filled", !!String(v || "").trim());
    const left = qs.filter((x) => !String(a.answers[x.id] || "").trim()).length;
    bar.querySelector(".ex-count").textContent = `${qs.length - left}/${qs.length}`;
  };
  const answer = (q, v) => { a.answers[q.id] = v; save(); paint(q); };

  for (const b of blocks) {
    if (b.section !== lastSection) root.insertAdjacentHTML("beforeend", `<h2 class="section">${esc(SECTIONS[b.section])}</h2>`);
    lastSection = b.section;
    const card = document.createElement("section");
    card.className = "card";
    if (b.passage) card.innerHTML = passageHTML(b.passage);
    for (const q of b.qs) {
      const el = questionEl(q, num.get(q.id), a.answers[q.id], (v) => answer(q, v));
      els.set(q.id, el);
      card.appendChild(el);
      if (a.hintsOn !== false) hintUI(el, q, { ...(a.hinted?.[q.id] || { lv: 0, cut: 0 }) }, (u) => {
        a.hinted ||= {};
        if (!a.hinted[q.id]) countHint(q);
        a.hinted[q.id] = { ...u };
        save();
      });
    }
    root.appendChild(card);
  }
  root.insertAdjacentHTML("beforeend", `<button class="btn green" id="submit">✅ Nộp bài</button>`);

  const bar = document.createElement("div");
  bar.className = "exbar";
  bar.innerHTML = `<button class="ex-time" aria-label="Ẩn hiện đồng hồ"></button><button class="ex-sheet">🗒️ Phiếu đáp án <span class="ex-count"></span></button><button class="ex-submit">Nộp</button>`;
  const sheet = document.createElement("div");
  sheet.className = "sheet";
  sheet.hidden = true;
  sheet.innerHTML = `<div class="sheet-box" role="dialog" aria-label="Phiếu đáp án"><div class="sheet-head"><b>Phiếu đáp án</b><button class="sheet-close">✕ Đóng</button></div><div class="sheet-grid">` +
    qs.map((q, i) => `<div class="sheet-row" data-q="${i + 1}"><a href="#" data-go="${i + 1}">${i + 1}</a>` +
      (isWritten(q) ? `<span class="sheet-w">tự luận</span>` : q.o.map((_, j) => `<button data-j="${j}">${ABCD[j]}</button>`).join("")) + `</div>`).join("") + `</div></div>`;
  document.body.append(sheet, bar);
  document.body.classList.add("has-exbar");

  const open = (on) => { sheet.hidden = !on; };
  bar.querySelector(".ex-sheet").addEventListener("click", () => open(sheet.hidden));
  sheet.addEventListener("click", (e) => {
    if (e.target === sheet || e.target.closest(".sheet-close")) return open(false);
    const go = e.target.closest("[data-go]");
    if (go) { e.preventDefault(); open(false); document.getElementById(`q${go.dataset.go}`).scrollIntoView({ block: "start" }); return; }
    const btn = e.target.closest("button[data-j]");
    if (btn) { const q = qs[Number(btn.parentElement.dataset.q) - 1]; answer(q, q.o[Number(btn.dataset.j)]); }
  });
  onSheetKey = (e) => { if (e.key === "Escape") open(false); };
  addEventListener("keydown", onSheetKey);
  qs.forEach(paint);

  const submit = (auto) => {
    const left = qs.filter((q) => !String(a.answers[q.id] || "").trim()).length;
    if (!auto && !confirm(left ? `Còn ${left} câu chưa làm. Nộp luôn nhé?` : "Nộp bài nhé?")) return;
    a.done = true;
    const g = grade(blocks, a);
    const h = store.history[hkey(a.k)] || { best: 0, times: 0 };
    store.history[hkey(a.k)] = { best: Math.max(h.best, g.score), times: h.times + 1 };
    for (const q of qs) {
      store.seen[q.id] = isRight(q, a);
      if (a.hinted?.[q.id]) store.hinted[q.id] = 1;
      else if (store.seen[q.id]) delete store.hinted[q.id]; // tự làm đúng thì khỏi ôn lại
    }
    save();
    unmount();
    result();
    scrollTo(0, 0);
  };
  bar.querySelector(".ex-submit").addEventListener("click", () => submit(false));
  root.querySelector("#submit").addEventListener("click", () => submit(false));

  // đồng hồ chỉ chạy khi trang đang mở
  const time = bar.querySelector(".ex-time");
  a.last = Date.now();
  const tick = () => {
    const now = Date.now();
    a.used += Math.min(now - a.last, MINUTES * 60000); a.last = now;
    if (!store.clock) { time.textContent = "⏱️ tắt"; return; }
    const left = Math.max(0, Math.ceil((MINUTES * 60000 - a.used) / 1000));
    time.textContent = `⏱️ ${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
    time.classList.toggle("hurry", left <= 300);
    if (!left) { alert("Hết giờ! Bơ thu bài nha."); submit(true); }
    else if (left % 5 === 0) save();
  };
  time.addEventListener("click", () => { store.clock = !store.clock; save(); tick(); });
  tick();
  timer = setInterval(tick, 1000);
}

function result() {
  const a = store.attempt;
  const blocks = blocksOf(a);
  const qs = questionsOf(blocks);
  const g = grade(blocks, a);
  const names = { ...TYPES, written: { name: "Tự luận", ico: "✍️" } };
  const face = g.score >= 9 ? "🏆" : g.score >= 7 ? "😻" : g.score >= 5 ? "😼" : "🙀";
  const rows = ["grammar", "vocab", "error", "order", "cloze", "reading", "written"].filter((t) => g.by[t]);
  // "phần yếu": đúng dưới 70%, xếp yếu nhất lên đầu
  const weak = ["grammar", "vocab", "error", "order", "cloze", "reading", "forms", "rewrite"].map((t) => {
    const mine = qs.filter((q) => q.type === t);
    return [t, mine.filter((q) => isRight(q, a)).length / mine.length, mine];
  }).filter(([, r]) => r < 0.7).sort((x, y) => x[1] - y[1]);

  root.innerHTML = `<div class="card center"><p class="sub">${testName(a.k)} · ${info().short}</p><div class="score" id="score">${face}<br>${fmt(g.score)}/10</div><p>Đúng <b>${g.right}/${g.total}</b> câu</p></div>` +
    `<div class="card"><h2>Bảng điểm theo dạng</h2><table class="scores">` + rows.map((t) => {
      const [ok, n] = g.by[t];
      return `<tr><td>${names[t].ico} ${names[t].name}${g.hintBy[t] ? `<span class="hcount">💡 ${g.hintBy[t]} câu cần gợi ý</span>` : ""}</td><td><div class="bar"><i style="width:${(100 * ok) / n}%;${ok / n < 0.7 ? "background:var(--red)" : ""}"></i></div></td><td><b>${ok}/${n}</b></td></tr>`;
    }).join("") + `</table>` + (g.hinted ? `<p><b>💡 ${g.hinted} câu cần gợi ý</b> (vẫn tính điểm bình thường).</p><a class="btn alt" id="redo-hinted" href="${url("/practice/hinted")}">🔁 Ôn lại câu đã xem gợi ý</a>` : "") + `</div>` +
    (weak.length ? `<div class="card" id="weak"><h2>🎯 Ôn lại phần yếu</h2>` + weak.map(([t, , mine]) => {
      // ưu tiên đúng bài giảng gắn với những câu vừa sai
      const missed = [...new Set(mine.filter((q) => !isRight(q, a)).map((q) => q.l).filter(Boolean))];
      const ids = [...new Set([...missed, ...TYPES[t].lessons])].slice(0, 4);
      return `<div class="weak"><b>${TYPES[t].ico} ${TYPES[t].name}</b><div>${lessonChips(ids)}${TYPES[t].cards ? `<a class="chiplink" href="#/cards">🃏 Thẻ từ ➜</a>` : ""}<a class="chiplink" href="${url(`/practice/${t}`)}">🔁 Luyện dạng này ➜</a></div></div>`;
    }).join("") + `</div>` : `<div class="card center"><p>Không phần nào dưới 70%. Bơ xin ngả mũ! 🎩</p></div>`) +
    `<a class="btn" id="retry" href="${testUrl(a.k)}">🔁 Làm lại đề</a><a class="btn ghost" href="${url()}">Về trang ôn thi</a>` +
    `<h2 class="section">Xem lại từng câu</h2><div class="seg"><button class="on" data-f="all">Tất cả</button><button data-f="bad">Chỉ câu sai</button>${g.hinted ? `<button data-f="hint">💡 Đã gợi ý</button>` : ""}</div><div id="review"></div>`;

  const review = root.querySelector("#review");
  let n = 0;
  for (const b of blocks) {
    const card = document.createElement("section");
    card.className = "card";
    if (b.passage) card.innerHTML = passageHTML(b.passage, b.passage.kind === "cloze" ? b.qs.map((q) => q.a) : null);
    for (const q of b.qs) {
      n++;
      const value = a.answers[q.id];
      const ok = isRight(q, a);
      const el = questionEl(q, n, value, () => {});
      el.dataset.ok = ok ? "1" : "0";
      el.dataset.hint = a.hinted?.[q.id] ? "1" : "0";
      const self = isWritten(q) && String(value || "").trim() && !checkWritten(q, value);
      reveal(el, q, value, ok, self ? `<label class="check"><input type="checkbox" class="self" ${a.self[q.id] ? "checked" : ""}> Em đã so với đáp án mẫu: câu của em cũng đúng (tính điểm)</label>` : "");
      el.querySelector(".self")?.addEventListener("change", (e) => {
        const y = scrollY;
        a.self[q.id] = e.target.checked;
        store.seen[q.id] = isRight(q, a);
        const h = store.history[hkey(a.k)];
        h.best = Math.max(h.best, grade(blocks, a).score);
        save(); result(); scrollTo(0, y);
      });
      if (a.hinted?.[q.id]) el.querySelector(".qnum").insertAdjacentHTML("afterend", ` <span class="qnum used">💡 đã xem gợi ý</span>`);
      card.appendChild(el);
    }
    review.appendChild(card);
  }
  const seg = [...root.querySelectorAll("[data-f]")];
  seg.forEach((btn) => btn.addEventListener("click", () => {
    seg.forEach((x) => x.classList.toggle("on", x === btn));
    const keep = { all: () => true, bad: (el) => el.dataset.ok === "0", hint: (el) => el.dataset.hint === "1" }[btn.dataset.f];
    review.querySelectorAll(".exq").forEach((el) => (el.hidden = !keep(el)));
    review.querySelectorAll("section").forEach((s) => (s.hidden = !s.querySelector(".exq:not([hidden])")));
  }));
}

function test(arg) {
  const k = arg === "rand" ? "rand" : Number(arg) - 1;
  if (k === "rand" ? ADV[term] : !(k >= 0 && k < testCount())) { location.replace(`#/exam/${ADV[term]?.base || term}`); return; }
  const a = store.attempt;
  const same = a && a.k === k && a.term === term;
  if (same && !a.done) return paper();
  // vừa nộp xong thì mở lại kết quả (kể cả khi quay lại từ bài giảng); muốn làm lại thì bấm nút
  if (same && a.done) {
    result();
    root.querySelector("#retry").addEventListener("click", (e) => { e.preventDefault(); intro(k); scrollTo(0, 0); });
    return;
  }
  intro(k);
}

// ---------- luyện theo dạng ----------
function practice(type) {
  const redo = type === "hinted";
  const t = redo ? { name: "Câu đã xem gợi ý", ico: "💡", lessons: [] } : TYPES[type];
  if (!t) return menu();
  const done = (b) => b.qs.filter((q) => store.seen[q.id]).length;
  // chưa làm đúng hết thì ra trước
  const queue = shuffle(redo ? hintedBlocks() : practiceBlocks(bank, type)).sort((x, y) => done(x) / x.qs.length - done(y) / y.qs.length);
  if (!queue.length) { root.innerHTML = `<div class="card center"><p>Chưa có câu nào cần ôn lại. 😺</p><a class="btn" href="${url()}">Về trang ôn thi</a></div>`; return; }
  let i = 0, right = 0, total = 0, helped = 0;
  const show = () => {
    const b = queue[i];
    root.innerHTML = `<p class="sub">${t.ico} ${t.name} · bài ${i + 1}/${queue.length} · đúng ${right}/${total}</p><div class="bar"><i style="width:${(100 * i) / queue.length}%"></i></div>` +
      `<p class="sub">${esc(SECTIONS[b.section])}</p>`;
    const card = document.createElement("section");
    card.className = "card";
    if (b.passage) card.innerHTML = passageHTML(b.passage);
    let answered = 0;
    b.qs.forEach((q, j) => {
      let locked = false;
      const used = { lv: 0, cut: 0 };
      const check = (value) => {
        if (locked) return;
        locked = true;
        const ok = isWritten(q) ? checkWritten(q, value) : value === q.a;
        store.seen[q.id] = ok;
        if (ok && !used.lv) delete store.hinted[q.id]; // tự làm đúng thì khỏi ôn lại
        save();
        total++; if (ok) right++; answered++;
        const self = isWritten(q) && !ok ? `<button class="btn ghost self">Câu của em cũng đúng, tính đúng</button>` : "";
        reveal(el, q, value, ok, self);
        el.querySelector(".self")?.addEventListener("click", (e) => { store.seen[q.id] = true; save(); right++; e.target.replaceWith("Đã tính là đúng ✅"); });
        el.querySelector(".check-btn")?.remove();
        if (answered === b.qs.length) {
          const next = document.createElement("button");
          next.className = "btn next";
          next.textContent = i + 1 < queue.length ? "Tiếp ➡️" : "Xong 🏁";
          next.addEventListener("click", () => { i++; i < queue.length ? show() : finish(); scrollTo(0, 0); });
          card.appendChild(next);
          if (b.passage) card.querySelector(".passage").outerHTML = passageHTML(b.passage, b.passage.kind === "cloze" ? b.qs.map((x) => x.a) : null);
        }
      };
      let typed = "";
      const el = questionEl(q, j + 1, "", (v) => (isWritten(q) ? (typed = v) : check(v)));
      if (isWritten(q)) {
        const btn = document.createElement("button");
        btn.className = "btn check-btn";
        btn.textContent = "Kiểm tra";
        btn.addEventListener("click", () => typed.trim() ? check(typed) : el.querySelector("input").focus());
        el.querySelector("input").addEventListener("keydown", (e) => { if (e.key === "Enter") btn.click(); });
        el.querySelector(".after").before(btn);
      }
      card.appendChild(el);
      hintUI(el, q, used, () => { if (!used.counted) { used.counted = true; helped++; countHint(q); } save(); });
    });
    root.appendChild(card);
    root.insertAdjacentHTML("beforeend", `<p>${lessonChips(t.lessons)}</p><a class="btn ghost" href="${url()}">Về trang ôn thi</a>`);
  };
  const finish = () => {
    root.innerHTML = `<div class="card center"><div class="score">🏁<br>${right}/${total}</div><p>Hết ${t.name.toLowerCase()} rồi. Giỏi lắm!</p>` + (helped ? `<p>💡 <b>${helped} câu cần gợi ý</b></p><a class="btn alt" href="${url("/practice/hinted")}" id="redo-hinted">🔁 Ôn lại các câu đó</a>` : "") +
      `<a class="btn" href="${url()}">Về trang ôn thi</a></div>`;
  };
  show();
  root.onclick = (e) => { if (redo && e.target.closest("#redo-hinted")) { e.preventDefault(); practice(type); scrollTo(0, 0); } };
}

// #/exam[/hk1|hk2], #/exam/<kỳ>/test/1..5|rand, #/exam/<kỳ>/practice/<dạng>
export async function exam(app, first, mode, arg) {
  root = app;
  const hash = location.hash;
  // không ghi kỳ thì về kỳ xem gần nhất
  let t = TERMS[first] || ADV[first] ? first : store.term || "hk1";
  // đề Nâng cao không có trang riêng: về trang của học kỳ gốc
  if (ADV[t] && mode !== "test" && mode !== "practice") t = ADV[t].base;
  await load("hk1");
  if (!ready.includes(ADV[t]?.base || t)) t = "hk1";
  await load(t);
  for (const [id, v] of Object.entries(ADV)) if (v.base === t) await load(id);
  if (location.hash !== hash) return; // đã chuyển sang trang khác trong lúc tải
  unmount();
  root.onclick = null;
  term = t; bank = banks[t]; TYPES = typesOf(t);
  store.term = ADV[t]?.base || t; save();
  if (mode === "test") return test(arg);
  if (mode === "practice") return practice(arg);
  menu();
}
