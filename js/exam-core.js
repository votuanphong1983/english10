// Phần "logic thuần" của Ôn thi HK1 (không đụng DOM) - dùng chung cho web và tools/check.mjs, tools/dump-exam.mjs.
export const TYPES = {
  grammar: { name: "Ngữ pháp", ico: "🧩", color: "#2f8cff", lessons: ["verb-patterns", "causative", "present-perfect", "past-continuous"] },
  vocab: { name: "Từ vựng", ico: "📚", color: "#ff5d8f", lessons: ["collocations", "word-formation"], cards: true },
  error: { name: "Tìm lỗi sai", ico: "🔍", color: "#f0443c", lessons: ["skill-error"] },
  order: { name: "Sắp xếp câu", ico: "🔀", color: "#7b5cff", lessons: ["skill-ordering", "linking-words"] },
  cloze: { name: "Điền đoạn văn", ico: "✏️", color: "#0fa3b1", lessons: ["skill-cloze", "linking-words", "collocations"] },
  reading: { name: "Đọc hiểu", ico: "📖", color: "#17b26a", lessons: ["skill-reading"] },
  forms: { name: "Dạng đúng của từ", ico: "🧬", color: "#e8a200", lessons: ["word-formation"] },
  rewrite: { name: "Viết lại câu", ico: "✍️", color: "#ff8a3d", lessons: ["inversion", "should-have", "causative", "reduced-relative"] },
};
export const TERMS = {
  hk1: { name: "Học kỳ 1", short: "HK1", units: "Unit 1 đến 5" },
  hk2: { name: "Học kỳ 2", short: "HK2", units: "Unit 6 đến 10, có ôn lại vài điểm của học kỳ 1" },
};
// Bộ đề Nâng cao: cùng cấu trúc đề thường, dữ liệu riêng, chỉ có đề cố định; hiện thành mục riêng trong trang của học kỳ gốc.
export const ADV = { hk1nc: { base: "hk1", name: "Học kỳ 1 Nâng cao", short: "HK1 Nâng cao", count: 3 } };
// Bài giảng gợi ý khi yếu một dạng: học kỳ 2 có trọng tâm ngữ pháp riêng.
const HK2_LESSONS = {
  grammar: ["passive-modals", "relative-clauses", "reported-speech", "conditionals", "comparison"],
  rewrite: ["reported-speech", "conditionals", "comparison", "passive-modals", "relative-comma"],
};
export const typesOf = (term) => (term === "hk2" ? Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, HK2_LESSONS[k] ? { ...t, lessons: HK2_LESSONS[k] } : t])) : TYPES);
export const GROUP = (t) => (t === "forms" || t === "rewrite" ? "written" : t);
export const POINT = 0.2; // 40 trắc nghiệm + 10 tự luận, mỗi câu 0,2 điểm
export const MINUTES = 60;
export const FIXED = 5;
export const FILES = ["single", "errors", "order", "cloze", "reading", "written"];

export const shuffle = (a, rnd = Math.random) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

// Gán mã cho từng mục (mã theo nội dung, để tiến độ không lệch khi thêm câu).
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
export function prepare(raw) {
  const bank = {
    single: raw.single.map((q) => ({ ...q, id: "s" + hash(q.q + q.o[0]), type: q.t })),
    errors: raw.errors.map((q) => ({ ...q, id: "e" + hash(q.s), type: "error" })),
    order: raw.order.map((q) => ({ ...q, id: "o" + hash(q.s[0]), type: "order" })),
    cloze: raw.cloze.map((p) => ({ ...p, id: "c" + hash(p.text), type: "cloze" })),
    reading: raw.reading.map((p) => ({ ...p, id: "r" + hash(p.title), type: "reading" })),
    forms: raw.written.forms.map((q) => ({ ...q, id: "f" + hash(q.q), type: "forms" })),
    rewrite: raw.written.rewrites.map((q) => ({ ...q, id: "w" + hash(q.src), type: "rewrite" })),
  };
  return bank;
}

// ---------- dựng câu hỏi để hiển thị ----------
const LETTERS = "abcdef";
const mcq = (item, rnd) => ({ id: item.id, type: item.type, l: item.l, k: item.k, h: item.h, h2: item.h2, q: item.q, why: item.why, o: shuffle(item.o, rnd), a: item.o[0] });

function errorQ(item, rnd) {
  const parts = [...item.s.matchAll(/\[(.+?)\]/g)].map((m) => m[1]);
  return { id: item.id, type: "error", l: item.l, k: item.k, h: item.h, h2: item.h2, sentence: item.s, o: shuffle([...parts, "No error"], rnd),
    a: item.bad < 0 ? "No error" : parts[item.bad], why: (item.bad < 0 ? "" : `Sửa **${parts[item.bad]}** → **${item.fix}**. `) + item.why };
}

const HEAD = { para: "Sắp xếp các câu thành một đoạn văn hợp lý.", opinion: "Sắp xếp các câu thành một đoạn nêu ý kiến hợp lý.", chat: "Sắp xếp các lượt lời thành một đoạn hội thoại hợp lý.", letter: "Sắp xếp các câu thành một bức thư hợp lý." };
// Các câu trong dữ liệu đã đúng thứ tự; web xáo chữ cái rồi tạo 3 phương án nhiễu.
export function orderQ(item, rnd = Math.random) {
  const n = item.s.length, idx = item.s.map((_, i) => i);
  let shown;
  do shown = shuffle(idx, rnd); while (shown.every((v, i) => v === i)); // shown[k] = câu gốc đứng ở chữ cái thứ k
  const label = (seq) => seq.map((i) => LETTERS[shown.indexOf(i)]).join(" – ");
  const right = label(idx);
  const set = new Set([right]);
  // nhiễu "gần đúng": đổi chỗ hai câu; đoạn 3 câu thì lấy bất kỳ hoán vị nào
  for (let guard = 0; set.size < 4 && guard < 500; guard++) {
    let seq = idx.slice();
    if (n === 3) seq = shuffle(idx, rnd);
    else {
      const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n);
      if (i === j) continue;
      [seq[i], seq[j]] = [seq[j], seq[i]];
    }
    set.add(label(seq));
  }
  return { id: item.id, type: "order", l: "skill-ordering", k: item.k, h: item.h, h2: item.h2, q: HEAD[item.kind], kind: item.kind, head: item.head, foot: item.foot,
    lines: shown.map((i, k) => [LETTERS[k], item.s[i]]), o: shuffle([...set], rnd), a: right, why: `Thứ tự đúng: **${right}**. ${item.why}` };
}

const clozeGroup = (p, start, rnd) => ({ passage: { kind: "cloze", title: p.title, text: p.text, start },
  qs: p.gaps.map((g, i) => ({ id: `${p.id}:${i}`, pid: p.id, type: "cloze", gapType: g.t, l: "skill-cloze", k: g.k, h: g.h, h2: g.h2, q: `Chỗ trống (${start + i})`, o: shuffle(g.o, rnd), a: g.o[0], why: g.why })) });
const readingGroup = (p, rnd) => ({ passage: { kind: "reading", title: p.title, paras: p.paras },
  qs: p.qs.map((q, i) => ({ id: `${p.id}:${i}`, pid: p.id, type: "reading", l: "skill-reading", k: q.k, h: q.h, h2: q.h2, q: q.q, o: shuffle(q.o, rnd), a: q.o[0], why: q.why })) });
const written = (item) => ({ ...item });

export const SECTIONS = {
  choose: "Chọn đáp án đúng cho mỗi câu (A, B, C hoặc D).",
  error: "Chọn phần gạch chân cần sửa. Chọn \"No error\" nếu câu không sai.",
  order: "Chọn thứ tự đúng để được đoạn văn / thư / hội thoại có nghĩa.",
  cloze: "Đọc đoạn văn và chọn từ điền vào mỗi chỗ trống.",
  reading: "Đọc bài và trả lời câu hỏi.",
  forms: "TỰ LUẬN 1. Viết dạng đúng của từ trong ngoặc.",
  rewrite: "TỰ LUẬN 2. Viết tiếp câu thứ hai sao cho nghĩa không đổi, KHÔNG QUÁ 5 TỪ.",
};

// Đề số k (0..FIXED-1) là cố định; k = "rand" thì bốc ngẫu nhiên theo đúng cấu trúc.
// Trả về danh sách khối: {section, passage?, qs}
export function buildExam(bank, k, rnd = Math.random) {
  const rand = k === "rand";
  const take = (list, size) => (rand ? shuffle(list, rnd).slice(0, size) : list.slice(k * size, k * size + size));
  const slots = [...new Set(bank.single.map((q) => q.slot))].sort((a, b) => a - b);
  const singles = slots.map((s) => take(bank.single.filter((q) => q.slot === s), 1)[0]);
  const errors = take(bank.errors, 5);
  // 4 câu sắp xếp: đoạn văn, ý kiến, hội thoại, thư
  const order = ["para", "opinion", "chat", "letter"].map((kind) => take(bank.order.filter((o) => o.kind === kind), 1)[0]);
  const a = take(bank.cloze.filter((p) => p.group === "a"), 1)[0], b = take(bank.cloze.filter((p) => p.group === "b"), 1)[0];
  const reading = take(bank.reading, 1)[0];
  return [
    { section: "choose", qs: singles.map((q) => mcq(q, rnd)) },
    { section: "error", qs: errors.map((q) => errorQ(q, rnd)) },
    { section: "order", qs: order.map((q) => orderQ(q, rnd)) },
    { section: "cloze", ...clozeGroup(a, 24, rnd) },
    { section: "cloze", ...clozeGroup(b, 29, rnd) },
    { section: "reading", ...readingGroup(reading, rnd) },
    { section: "forms", qs: take(bank.forms, 5).map(written) },
    { section: "rewrite", qs: take(bank.rewrite, 5).map(written) },
  ];
}

// Các "bài tập" cho chế độ luyện theo dạng: mỗi phần tử là một khối.
export function practiceBlocks(bank, type, rnd = Math.random) {
  if (type === "grammar" || type === "vocab") return bank.single.filter((q) => q.type === type).map((q) => ({ section: "choose", qs: [mcq(q, rnd)] }));
  if (type === "error") return bank.errors.map((q) => ({ section: "error", qs: [errorQ(q, rnd)] }));
  if (type === "order") return bank.order.map((q) => ({ section: "order", qs: [orderQ(q, rnd)] }));
  if (type === "cloze") return bank.cloze.map((p) => ({ section: "cloze", ...clozeGroup(p, 1, rnd) }));
  if (type === "reading") return bank.reading.map((p) => ({ section: "reading", ...readingGroup(p, rnd) }));
  return bank[type].map((q) => ({ section: type, qs: [written(q)] }));
}

// ---------- chấm tự luận ----------
const CONTRACT = [[/\bcan't\b/g, "cannot"], [/\bwon't\b/g, "will not"], [/n't\b/g, " not"], [/\bhaven ?not\b/g, "have not"]];
export function norm(s) {
  let t = String(s || "").toLowerCase().replace(/[’‘]/g, "'");
  for (const [re, to] of CONTRACT) t = t.replace(re, to);
  return t.replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
}
export function checkWritten(q, value) {
  let v = norm(value);
  if (!v) return false;
  if (q.type === "rewrite") { // cho phép chép cả câu: bỏ phần đã in sẵn ở đầu và cuối
    const pre = norm(q.pre), post = norm(q.post);
    if (v.startsWith(pre + " ")) v = v.slice(pre.length + 1);
    if (post && v.endsWith(" " + post)) v = v.slice(0, -post.length - 1);
  }
  return q.a.some((a) => norm(a) === v);
}

// ---------- gợi ý ----------
// Bậc 1 viết riêng từng câu (h), bậc 2 theo thẻ kiến thức (data/exam/hints.json), câu nào cần thì ghi đè bằng h2.
export const hintTexts = (q, cards) => [q.h, q.h2 || cards[q.k]];
export const MAX_CUT = 2; // luôn còn ít nhất 2 phương án
// Phương án sai sẽ bị gạch mờ, theo thứ tự cố định cho từng câu (tải lại trang vẫn y nguyên).
export const cutOrder = (q) => (q.o || []).filter((o) => o !== q.a).sort((x, y) => hash(q.id + x).localeCompare(hash(q.id + y))).slice(0, MAX_CUT);

// attempt = {answers:{id:value}, self:{id:true}, hinted:{id:{lv,cut}}}
export const questionsOf = (blocks) => blocks.flatMap((b) => b.qs);
export const isWritten = (q) => q.type === "forms" || q.type === "rewrite";
export function isRight(q, attempt) {
  const v = attempt.answers[q.id];
  if (isWritten(q)) return checkWritten(q, v) || (!!attempt.self?.[q.id] && !!norm(v));
  return v === q.a;
}
export function grade(blocks, attempt) {
  const qs = questionsOf(blocks);
  const by = {}, hintBy = {};
  let right = 0, hinted = 0;
  for (const q of qs) {
    const t = GROUP(q.type), ok = isRight(q, attempt);
    by[t] ||= [0, 0];
    by[t][1]++;
    if (ok) { by[t][0]++; right++; }
    if (attempt.hinted?.[q.id]) { hintBy[t] = (hintBy[t] || 0) + 1; hinted++; } // không trừ điểm, chỉ để biết chỗ yếu
  }
  return { right, total: qs.length, score: Math.round(right * POINT * 10) / 10, by, hinted, hintBy };
}
