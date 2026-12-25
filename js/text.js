// Ghép đáp án đúng vào chỗ trống để có câu hoàn chỉnh (dùng để đọc to). Dùng chung cho web và tools/.
// Quy ước: câu có "___"; nhiều chỗ trống thì đáp án ngăn bằng " / "; gợi ý để trong (...) sẽ bị bỏ.
export function fullSentence(q) {
  if (!q.q.includes("___")) return q.say || "";
  const parts = q.o[0].split(" / ");
  let i = 0;
  const s = q.q
    .replace(/^Choose[^:]*:\s*/, "")
    .replace(/^.*→\s*/, "")
    .replace(/\b[AB]: /g, "")
    .replace(/[{}]/g, "")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/___/g, () => { const p = parts[Math.min(i++, parts.length - 1)]; return p === "—" ? "" : p; })
    .replace(/^"(.*)"$/, "$1")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,?!])/g, "$1")
    .trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
