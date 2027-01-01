// Thống kê theo tháng và dự kiến thời điểm hết nợ.
import { addMonthsToMonth, monthOf } from "./dates.js";
import { allBorrows, isInstallment, sum, yearlyRate } from "./debt.js";

const AVERAGE_MONTHS = 3;
const MAX_MONTHS = 600;

export const repaidIn = (transactions, month) =>
  sum(transactions.filter((tx) => tx.type === "repay" && monthOf(tx.date) === month), (tx) => tx.amount);

export const monthlyTotals = (sources, transactions, today, count = 12) => {
  const borrows = allBorrows(sources, transactions);
  return Array.from({ length: count }, (_, i) => addMonthsToMonth(monthOf(today), i - count + 1)).map(
    (month) => ({
      month,
      repaid: repaidIn(transactions, month),
      borrowed: sum(borrows.filter((tx) => monthOf(tx.date) === month), (tx) => tx.amount),
    }),
  );
};

// Trung bình 3 tháng trọn vẹn gần nhất; mới dùng thì lấy số tháng đã có, chưa trọn tháng nào thì lấy tháng này.
export const averageRepayment = (sources, transactions, today) => {
  const current = monthOf(today);
  const firstMonth = [...allBorrows(sources, transactions), ...transactions].map((tx) => monthOf(tx.date)).sort()[0];
  const months = Array.from({ length: AVERAGE_MONTHS }, (_, i) => addMonthsToMonth(current, -i - 1)).filter(
    (month) => firstMonth && month >= firstMonth,
  );
  const used = months.length ? months : [current];
  return { average: Math.round(sum(used, (m) => repaidIn(transactions, m)) / used.length), months: used.length };
};

// Mô phỏng từng tháng: trả góp trước, rồi lãi, rồi gốc của nguồn lãi cao nhất.
export const forecast = (states, sources, transactions, today) => {
  const { average, months: basis } = averageRepayment(sources, transactions, today);
  const result = { average, basis, months: null, endMonth: null, interest: 0, shrinking: false };
  const fixed = states
    .filter((s) => isInstallment(s.source))
    .map((s) => ({ left: s.owed, period: s.source.periodAmount }));
  const open = states
    .filter((s) => !isInstallment(s.source))
    .map((s) => ({ principal: s.principal, interest: s.interest, rate: yearlyRate(s.source) / 12 }))
    .sort((a, b) => b.rate - a.rate);
  const remaining = () => sum(fixed, (f) => f.left) + sum(open, (o) => o.principal + o.interest);

  if (remaining() < 1) return { ...result, months: 0, endMonth: monthOf(today) };
  if (average <= 0) return result;
  const initial = remaining();

  for (let month = 1; month <= MAX_MONTHS; month++) {
    let budget = average;
    const pay = (item, key, limit = Infinity) => {
      const used = Math.min(budget, item[key], limit);
      item[key] -= used;
      budget -= used;
    };
    open.forEach((o) => {
      const added = o.principal * o.rate;
      o.interest += added;
      result.interest += added;
    });
    fixed.forEach((f) => pay(f, "left", f.period));
    open.forEach((o) => pay(o, "interest"));
    open.forEach((o) => pay(o, "principal"));
    fixed.forEach((f) => pay(f, "left"));
    // Lãi không trả hết được nhập vào gốc của tháng sau.
    open.forEach((o) => {
      o.principal += o.interest;
      o.interest = 0;
    });
    if (remaining() < 1) {
      return { ...result, months: month, endMonth: addMonthsToMonth(monthOf(today), month) };
    }
  }
  return { ...result, shrinking: remaining() < initial };
};
