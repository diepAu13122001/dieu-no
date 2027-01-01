// Ngày luôn ở dạng chuỗi "YYYY-MM-DD" (so sánh được bằng < >), tính toán bằng UTC để không lệch múi giờ.
const DAY_MS = 86400000;
const pad = (n) => String(n).padStart(2, "0");
const toDate = (iso) => new Date(`${iso}T00:00:00Z`);
const toIso = (date) => date.toISOString().slice(0, 10);

export const isIsoDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(toDate(value)) && toIso(toDate(value)) === value;

export const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const daysBetween = (from, to) => Math.round((toDate(to) - toDate(from)) / DAY_MS);
export const addDays = (iso, days) => toIso(new Date(toDate(iso).getTime() + days * DAY_MS));
export const monthOf = (iso) => iso.slice(0, 7);

export const addMonthsToMonth = (month, count) => {
  const [y, m] = month.split("-").map(Number);
  return toIso(new Date(Date.UTC(y, m - 1 + count, 1))).slice(0, 7);
};

// Ngày 29-31 được lùi về ngày cuối tháng nếu tháng đó ngắn hơn.
export const dayInMonth = (month, day) => {
  const [y, m] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${pad(Math.min(day, lastDay))}`;
};

export const endOfMonth = (iso) => dayInMonth(monthOf(iso), 31);

// Cộng tháng nhưng giữ ngày gốc: 31/01 -> 28/02 -> 31/03.
export const addMonths = (iso, count) =>
  dayInMonth(addMonthsToMonth(monthOf(iso), count), Number(iso.slice(8)));
