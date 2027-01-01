// Tính tình trạng từng nguồn nợ tại một ngày. Hàm thuần: không đụng tới giao diện hay Firebase.
import { addDays, addMonths, addMonthsToMonth, dayInMonth, daysBetween, monthOf } from "./dates.js";

export const sum = (list, pick = (x) => x) => list.reduce((total, item) => total + pick(item), 0);
export const yearlyRate = (source) =>
  ((source.rateUnit === "month" ? source.rate * 12 : source.rate) || 0) / 100;
export const isInstallment = (source) => source.type === "installment";

// Khoản trả góp chỉ lưu ở nguồn, nên dòng "mượn" của nó được dựng lại tại đây.
export const allBorrows = (sources, transactions) => [
  ...transactions.filter((tx) => tx.type === "borrow"),
  ...sources.filter(isInstallment).map((source) => ({
    id: `installment-${source.id}`,
    type: "borrow",
    sourceId: source.id,
    date: source.startDate,
    amount: source.principal,
    note: `Trả góp ${source.periods} kỳ`,
    fromSource: true,
  })),
];

// Mỗi lần trả là một giao dịch chia cho nhiều nguồn; lấy phần thuộc về một nguồn.
const repaymentsOf = (sourceId, transactions, until) =>
  transactions
    .filter((tx) => tx.type === "repay" && tx.date <= until)
    .map((tx) => ({
      id: tx.id,
      date: tx.date,
      amount: sum(tx.allocations.filter((a) => a.sourceId === sourceId), (a) => a.amount),
    }))
    .filter((tx) => tx.amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

const fillOldestFirst = (charges, amount) => {
  let left = amount;
  for (const charge of charges) {
    const used = Math.min(left, charge.remaining);
    charge.remaining -= used;
    left -= used;
  }
  return left;
};

const EMPTY = { owed: 0, principal: 0, interest: 0, paid: 0, overpaid: 0, splits: {}, charges: [] };

const installmentState = (source, transactions, asOf) => {
  const repayments = repaymentsOf(source.id, transactions, asOf);
  const paid = sum(repayments, (r) => r.amount);
  if (asOf < source.startDate) return { ...EMPTY, paid, overpaid: paid };
  const total = source.periodAmount * source.periods;
  const principalShare = Math.min(1, source.principal / total);
  const charges = Array.from({ length: source.periods }, (_, i) => ({
    sourceId: source.id,
    dueDate: addMonths(source.firstDueDate, i),
    label: `Kỳ ${i + 1}/${source.periods}`,
    amount: source.periodAmount,
    remaining: source.periodAmount,
    projected: false,
  }));
  fillOldestFirst(charges, paid);

  const owed = Math.max(0, total - paid);
  const principal = Math.round(owed * principalShare);
  const splits = Object.fromEntries(
    repayments.map((r) => {
      const principalPart = Math.round(r.amount * principalShare);
      return [r.id, { principal: principalPart, interest: r.amount - principalPart }];
    }),
  );
  const paidTooEarly = sum(repayments.filter((r) => r.date < source.startDate), (r) => r.amount);
  const overpaid = Math.max(0, paid - total, paidTooEarly);
  return { owed, principal, interest: owed - principal, paid, overpaid, splits, charges };
};

// Không kỳ hạn: lãi đơn theo ngày trên dư nợ gốc; tiền trả trừ lãi trước, gốc sau.
class RevolvingLedger {
  principal = 0;
  interest = 0;
  credit = 0; // trả dư, trừ vào lần mượn sau
  overpaid = 0; // tổng tiền trả vượt quá số nợ tại thời điểm trả
  prepaid = 0; // gốc trả trước trong kỳ, được tính vào gốc tối thiểu của kỳ đó
  billedInterest = 0;
  charges = [];
  splits = {};
  date = null;

  constructor(source) {
    this.source = source;
    this.rate = yearlyRate(source);
    this.minPrincipal = (source.minPrincipalPct || 0) / 100;
  }

  accrueTo(date) {
    if (this.date) this.interest += (this.principal * this.rate * daysBetween(this.date, date)) / 365;
    this.date = date;
  }

  borrow({ date, amount }) {
    this.accrueTo(date);
    const fromCredit = Math.min(this.credit, amount);
    this.credit -= fromCredit;
    this.principal += amount - fromCredit;
  }

  repay({ id, date, amount }) {
    this.accrueTo(date);
    this.interest = Math.round(this.interest);
    const toInterest = Math.min(amount, this.interest);
    const toPrincipal = Math.min(amount - toInterest, this.principal);
    this.interest -= toInterest;
    this.principal -= toPrincipal;
    this.credit += amount - toInterest - toPrincipal;
    this.overpaid += amount - toInterest - toPrincipal;
    this.billedInterest = Math.max(0, this.billedInterest - toInterest);
    this.prepaid += Math.min(fillOldestFirst(this.charges, amount), toPrincipal);
    if (id) this.splits[id] = { interest: toInterest, principal: toPrincipal };
  }

  closeStatement(date, projected = false) {
    this.accrueTo(date);
    const interest = Math.round(this.interest);
    const outstanding = sum(this.charges, (c) => c.remaining);
    const unpaidPrincipal = outstanding - Math.min(outstanding, this.billedInterest);
    const base = Math.max(0, this.principal + this.prepaid - unpaidPrincipal);
    const minPrincipal = Math.max(0, Math.round(base * this.minPrincipal) - this.prepaid);
    const bill = Math.min(interest + unpaidPrincipal + minPrincipal, interest + this.principal);
    const amount = Math.max(0, bill - outstanding);
    if (amount > 0) {
      this.charges.push({
        sourceId: this.source.id,
        statementDate: date,
        dueDate: addDays(date, this.source.dueDays || 0),
        label: minPrincipal > 0 ? "Lãi + gốc tối thiểu" : "Tiền lãi",
        amount,
        remaining: amount,
        projected,
      });
    }
    this.billedInterest = interest;
    this.prepaid = 0;
  }

  get owed() {
    return this.principal + Math.round(this.interest);
  }
}

const revolvingState = (source, transactions, asOf) => {
  const borrows = transactions
    .filter((tx) => tx.type === "borrow" && tx.sourceId === source.id && tx.date <= asOf)
    .map((tx) => ({ date: tx.date, order: 0, run: (l) => l.borrow(tx) }));
  const repayments = repaymentsOf(source.id, transactions, asOf);
  const ledger = new RevolvingLedger(source);
  const firstDate = [...borrows, ...repayments].map((e) => e.date).sort()[0];
  if (!firstDate) return EMPTY;

  const statements = [];
  let month = monthOf(firstDate);
  let nextStatement;
  for (;;) {
    nextStatement = dayInMonth(month, source.statementDay);
    if (nextStatement > asOf) break;
    const date = nextStatement;
    if (date >= firstDate) statements.push({ date, order: 1, run: (l) => l.closeStatement(date) });
    month = addMonthsToMonth(month, 1);
  }

  // Cùng một ngày: mượn -> chốt sao kê -> trả, để tiền trả hôm đó tính cho sao kê vừa chốt.
  [...borrows, ...statements, ...repayments.map((r) => ({ date: r.date, order: 2, run: (l) => l.repay(r) }))]
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    .forEach((event) => event.run(ledger));
  ledger.accrueTo(asOf);

  const state = {
    owed: ledger.owed,
    principal: ledger.principal,
    interest: Math.round(ledger.interest),
    paid: sum(repayments, (r) => r.amount),
    overpaid: ledger.overpaid,
    splits: ledger.splits,
    charges: ledger.charges.map((c) => ({ ...c })),
    nextStatement,
  };

  // Sao kê kế tiếp là số dự kiến, giả định các khoản đã chốt được trả hôm nay.
  const open = sum(ledger.charges, (c) => c.remaining);
  if (open > 0) ledger.repay({ date: asOf, amount: open });
  ledger.closeStatement(nextStatement, true);
  state.charges.push(...ledger.charges.filter((c) => c.projected));
  return state;
};

export const sourceState = (source, transactions, asOf) => {
  const state = (isInstallment(source) ? installmentState : revolvingState)(source, transactions, asOf);
  return {
    source,
    ...state,
    borrowed: sum(
      allBorrows([source], transactions).filter((tx) => tx.sourceId === source.id && tx.date <= asOf),
      (tx) => tx.amount,
    ),
    charges: state.charges.filter((c) => c.remaining > 0),
  };
};

export const allStates = (sources, transactions, asOf) =>
  sources.map((source) => sourceState(source, transactions, asOf));

// Thay đổi dữ liệu có làm một nguồn bị trả thừa nhiều hơn trước không? Dùng trước mọi lần lưu và xóa.
export const newOverpayment = (before, after, asOf) => {
  const old = new Map(allStates(before.sources, before.transactions, asOf).map((s) => [s.source.id, s.overpaid]));
  return allStates(after.sources, after.transactions, asOf)
    .map((s) => ({ source: s.source, amount: s.overpaid - (old.get(s.source.id) || 0) }))
    .find((s) => s.amount > 0);
};
