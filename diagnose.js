// Đánh giá tham khảo từ loại phân (thang Bristol 1–7) và số lần đi. Không phải chẩn đoán y khoa.
// Ngưỡng dùng ở đây:
//   loại 1–2 cứng, 3–4 bình thường, 5 hơi mềm, 6–7 nhão hoặc lỏng
//   phân cứng trên 1/4 số lần, hoặc dưới 3 lần một tuần: dấu hiệu táo bón
//   từ 3 lần phân lỏng một ngày: tiêu chảy; kéo dài hơn 2 ngày thì nên đi khám

const startOfDay = (now, daysAgo) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime();
const between = (entries, from, to) => entries.filter(e => e.t >= from && e.t < to);
const countTypes = entries => [1, 2, 3, 4, 5, 6, 7].map(k => entries.filter(e => e.k === k).length);
const oneDecimal = n => String(Math.round(n * 10) / 10).replace(".", ",");

function judgeShape(byType) {
  const typed = byType.reduce((a, b) => a + b, 0);
  const hard = byType[0] + byType[1], normal = byType[2] + byType[3], soft = byType[4], loose = byType[5] + byType[6];
  if (typed < 3) return {
    code: "unknown", level: "unknown", title: "Chưa đủ để đánh giá",
    detail: "Mới có " + typed + " lần chọn loại trong 7 ngày. Cần ít nhất 3."
  };
  const detail = "Trong " + typed + " lần có chọn loại: " + normal + " bình thường, " + hard + " cứng, " + soft + " hơi mềm, " + loose + " nhão hoặc lỏng.";
  const make = (code, level, title) => ({ code, level, title, detail });
  if (hard / typed > 0.25 && loose / typed > 0.25) return make("mixed", "watch", "Lúc cứng lúc lỏng");
  if (hard / typed > 0.25) return make("hard", "watch", "Phân cứng");
  if (loose / typed >= 0.5) return make("loose", "watch", "Phân nhão hoặc lỏng");
  if (loose / typed > 0.25) return make("someLoose", "watch", "Thỉnh thoảng phân nhão");
  if (soft / typed >= 0.5) return make("soft", "watch", "Hơi mềm, có thể thiếu chất xơ");
  if (normal / typed >= 0.5) return make("ok", "ok", "Hình dạng bình thường");
  return make("mixed", "watch", "Chưa ổn định");
}

function judgeFrequency(entries, now) {
  const tomorrow = startOfDay(now, -1);
  const week = between(entries, startOfDay(now, 6), tomorrow);
  const first = entries.reduce((min, e) => Math.min(min, e.t), Infinity);
  const tracked = entries.length ? Math.round((startOfDay(now, 0) - startOfDay(new Date(first), 0)) / 864e5) + 1 : 0;
  const unknown = detail => ({ code: "unknown", level: "unknown", title: "Chưa đủ để đánh giá", detail });
  if (!week.length) return unknown("7 ngày qua chưa ghi lần nào.");
  if (tracked < 7) return unknown("Mới ghi được " + tracked + " ngày. Cần đủ 7 ngày.");

  const average = week.length / 7;
  const detail = week.length + " lần trong 7 ngày, trung bình " + oneDecimal(average) + " lần một ngày.";
  const make = (code, level, title, extra) => ({ code, level, title, detail: detail + (extra ? " " + extra : "") });
  if (week.length < 3) return make("low", "watch", "Đi ít", "Dưới 3 lần một tuần là dấu hiệu táo bón.");

  // So với thói quen của chính người này trong tối đa 4 tuần trước đó.
  const baselineDays = Math.min(28, tracked - 7);
  if (baselineDays >= 14) {
    const usual = between(entries, startOfDay(now, 6 + baselineDays), startOfDay(now, 6)).length / baselineDays;
    if (average >= 2 && average >= usual * 2) return make("up", "watch", "Nhiều hơn hẳn thường lệ", "Trước đó là " + oneDecimal(usual) + " lần một ngày.");
  }
  if (average > 3) return make("high", "watch", "Đi khá nhiều", "Phân vẫn thành khuôn và đó là thói quen thì thường không đáng lo.");
  return make("ok", "ok", "Số lần ổn");
}

export function diagnose(all, now = new Date()) {
  const entries = all.filter(e => e.t <= now.getTime() + 60000);
  const tomorrow = startOfDay(now, -1);
  const byType = countTypes(between(entries, startOfDay(now, 6), tomorrow));
  const shape = judgeShape(byType);
  const frequency = judgeFrequency(entries, now);
  const notes = [];
  let doctor = false;

  // Tiêu chảy theo ngày: từ 3 lần loại 6–7.
  const diarrheaOn = ago => between(entries, startOfDay(now, ago), startOfDay(now, ago - 1)).filter(e => e.k >= 6).length >= 3;
  let ago = diarrheaOn(0) ? 0 : 1, run = 0;
  while (diarrheaOn(ago + run)) run++;
  if (run > 2) { doctor = true; notes.push("Tiêu chảy đã " + run + " ngày liền. Với người lớn, hơn 2 ngày thì nên đi khám."); }
  else if (run) notes.push((ago === 0 ? "Hôm nay" : "Hôm qua") + " đi phân lỏng từ 3 lần trở lên, đó là tiêu chảy.");

  // Táo bón kéo dài: cả 3 tuần gần nhất đều ít lần hoặc phần lớn phân cứng.
  const constipatedWeek = w => {
    const list = between(entries, startOfDay(now, 7 * w + 6), startOfDay(now, 7 * w - 1));
    const typed = list.filter(e => e.k);
    return list.length > 0 && (list.length < 3 || typed.filter(e => e.k <= 2).length > typed.length / 2);
  };
  const longConstipation = [0, 1, 2].every(constipatedWeek);
  if (longConstipation) { doctor = true; notes.push("Theo những lần đã ghi, táo bón kéo dài 3 tuần liền. Nếu đúng vậy chứ không phải quên ghi thì nên hỏi bác sĩ."); }

  const last = entries.reduce((max, e) => Math.max(max, e.t), 0);
  const gap = last ? Math.floor((now.getTime() - last) / 864e5) : 0;
  if (gap >= 3) notes.push("Đã " + gap + " ngày chưa ghi lần nào. Nếu đúng là chưa đi chứ không phải quên ghi thì nên để ý.");

  const constipation = shape.code === "hard" || frequency.code === "low" || longConstipation;
  const diarrhea = shape.code === "loose" || run > 0;
  const mixed = shape.code === "mixed" || (constipation && diarrhea);
  const watch = constipation || diarrhea || shape.level === "watch" || frequency.level === "watch";

  const level = doctor ? "doctor" : watch ? "watch" : shape.level === "ok" && frequency.level === "ok" ? "ok" : "unknown";
  const title = level === "doctor" ? "Nên đi khám"
    : level === "ok" ? "Đang ổn"
    : level === "unknown" ? "Chưa đủ dữ liệu"
    : mixed ? "Tiêu hóa thất thường"
    : constipation ? "Có dấu hiệu táo bón"
    : diarrhea ? "Có dấu hiệu tiêu chảy"
    : "Cần để ý";

  const advice = [];
  if (constipation) advice.push("Uống đủ nước, ăn thêm rau, trái cây và ngũ cốc nguyên hạt.", "Vận động mỗi ngày và đừng nhịn khi buồn đi.");
  if (diarrhea) advice.push("Uống bù nước, tốt nhất là oresol pha đúng hướng dẫn trên gói.", "Đi khám nếu kéo dài hơn 2 ngày, sốt cao, hoặc khát nhiều, tiểu ít, choáng váng.");
  if (!constipation && !diarrhea) {
    if (shape.code === "soft" || shape.code === "someLoose") advice.push("Thêm chất xơ và để ý món ăn nào làm phân mềm đi.");
    else if (level === "ok") advice.push("Giữ nhịp ăn uống và vận động như hiện tại.");
  }
  return { level, title, shape, frequency, byType, notes, advice };
}
