// Chọn khoản cần trả và chia một số tiền vào các khoản đó theo độ cấp thiết.
import { addDays, endOfMonth } from "./dates.js";
import { allStates, isInstallment, sourceState, sum, yearlyRate } from "./debt.js";

const SOON_DAYS = 14;

// Khoản có kỳ hạn hoặc bắt buộc trả gốc đi trước, khoản chỉ cần đóng lãi đi sau.
const TIER = { required: 1, interestOnly: 2, extra: 3 };
const tierOf = (source) =>
  isInstallment(source) || source.minPrincipalPct > 0 ? TIER.required : TIER.interestOnly;

const isPressing = (charge, source, today) =>
  charge.dueDate <= endOfMonth(today) ||
  charge.dueDate <= addDays(today, SOON_DAYS) ||
  (!isInstallment(source) && !charge.projected);

const byUrgency = (a, b) => a.tier - b.tier || a.dueDate.localeCompare(b.dueDate);

const toItem = (charge, source) => ({ ...charge, id: `${source.id}|${charge.dueDate}`, source, tier: tierOf(source) });

export const pressingCharges = (states, today) =>
  states
    .flatMap(({ source, charges }) =>
      charges.filter((charge) => isPressing(charge, source, today)).map((charge) => toItem(charge, source)),
    )
    .sort(byUrgency);

// Kỳ kế tiếp chưa gấp của mỗi nguồn: nhận tiền còn dư trước khi trả thêm gốc.
const nextCharges = (states, today) =>
  states
    .flatMap(({ source, charges }) =>
      charges
        .filter((charge) => !isPressing(charge, source, today))
        .slice(0, 1)
        .map((charge) => ({ ...toItem(charge, source), upcoming: true })),
    )
    .sort(byUrgency);

export const dueThisMonth = (charges, today) =>
  sum(charges.filter((c) => c.dueDate <= endOfMonth(today)), (c) => c.remaining);

// Số tiền lớn nhất trả được vào ngày này mà không làm các lần trả sau đó bị thừa.
// Trả sớm còn làm giảm lãi về sau nên phải thử lại trên lịch sử thật thay vì chỉ so dư nợ.
const maxPayable = ({ source, owed }, transactions, date, today) => {
  const hasLater = transactions.some(
    (tx) => tx.type === "repay" && tx.date > date && tx.allocations.some((a) => a.sourceId === source.id),
  );
  if (!hasLater) return owed;
  const overpaidWith = (amount) => {
    const trial = { id: "trial", type: "repay", date, amount, allocations: [{ sourceId: source.id, amount }] };
    return sourceState(source, [...transactions, trial], today).overpaid;
  };
  const limit = sourceState(source, transactions, today).overpaid;
  if (overpaidWith(owed) <= limit) return owed;
  let low = 0;
  let high = owed;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (overpaidWith(middle) <= limit) low = middle;
    else high = middle;
  }
  return low;
};

// Danh sách cho form trả nợ: các khoản gấp, kỳ kế tiếp, rồi phần còn lại nếu muốn trả thêm.
export const repayItems = (sources, transactions, date, today) => {
  const states = allStates(sources, transactions, date);
  const room = new Map(states.map((s) => [s.source.id, maxPayable(s, transactions, date, today)]));

  const take = (sourceId, amount) => {
    const taken = Math.min(amount, room.get(sourceId));
    room.set(sourceId, room.get(sourceId) - taken);
    return taken;
  };
  const due = [...pressingCharges(states, date), ...nextCharges(states, date)].map((c) => ({ ...c, amount: take(c.source.id, c.remaining) }));
  const extra = states
    .map(({ source }) => ({
      id: `${source.id}|extra`,
      source,
      sourceId: source.id,
      tier: TIER.extra,
      dueDate: "",
      label: isInstallment(source) ? "Trả trước các kỳ sau" : "Trả thêm gốc",
      amount: take(source.id, Infinity),
    }))
    .sort((a, b) => yearlyRate(b.source) - yearlyRate(a.source));
  return [...due, ...extra].filter((item) => item.amount > 0);
};

export const isExtra = (item) => item.tier === TIER.extra;
export const defaultSelection = (items) => new Set(items.filter((i) => !isExtra(i) && !i.upcoming).map((i) => i.id));

// Trong cùng một nguồn phải trả khoản cũ trước: tích khoản sau kéo theo khoản trước, bỏ khoản trước thì bỏ khoản sau.
export const toggleItem = (items, selected, id, checked) => {
  const next = new Set(selected);
  const target = items.find((item) => item.id === id);
  const siblings = items.filter((item) => item.sourceId === target.sourceId);
  const index = siblings.indexOf(target);
  (checked ? siblings.slice(0, index + 1) : siblings.slice(index)).forEach((item) =>
    checked ? next.add(item.id) : next.delete(item.id),
  );
  return next;
};

// Tự tích thêm theo thứ tự cấp thiết cho đến khi đủ chỗ cho số tiền.
export const extendSelection = (items, selected, amount) => {
  const next = new Set(selected);
  let covered = sum(items.filter((i) => next.has(i.id)), (i) => i.amount);
  for (const item of items.filter((i) => !next.has(i.id))) {
    if (covered >= amount) break;
    next.add(item.id);
    covered += item.amount;
  }
  return next;
};
export const selectionFor = (items, amount) => extendSelection(items, defaultSelection(items), amount);

// original: cách chia cũ khi sửa một lần trả, được giữ lại trước khi chia phần còn lại.
export const allocate = (items, selected, amount, original = []) => {
  let left = amount;
  const byItem = new Map();
  const bySource = new Map();
  const spread = (limits) => {
    for (const item of items.filter((i) => selected.has(i.id))) {
      const limit = limits ? limits.get(item.sourceId) || 0 : Infinity;
      const used = Math.min(left, item.amount - (byItem.get(item.id) || 0), limit);
      if (used <= 0) continue;
      left -= used;
      limits?.set(item.sourceId, limit - used);
      byItem.set(item.id, (byItem.get(item.id) || 0) + used);
      bySource.set(item.sourceId, (bySource.get(item.sourceId) || 0) + used);
    }
  };
  if (original.length) spread(new Map(original.map((a) => [a.sourceId, a.amount])));
  spread();
  return {
    byItem,
    left,
    allocations: [...bySource].map(([sourceId, value]) => ({ sourceId, amount: value })),
  };
};

// Các khoản trả góp cùng đơn vị, cùng hạn được gom thành một dòng như hóa đơn thật.
// Nếu chỉ một phần được tích thì tách ra để thấy rõ khoản nào được chọn.
export const groupRows = (items, selected) => {
  const groups = new Map();
  for (const item of items) {
    const { source } = item;
    const shared = source.provider && isInstallment(source) && !isExtra(item);
    const key = shared ? `${source.provider}|${item.dueDate}` : item.id;
    groups.set(key, [...(groups.get(key) || []), item]);
  }
  return [...groups.values()].flatMap((group) => {
    const count = group.filter((item) => selected.has(item.id)).length;
    return count === 0 || count === group.length ? [group] : group.map((item) => [item]);
  });
};
export const toggleItems = (items, selected, ids, checked) =>
  ids.reduce((current, id) => toggleItem(items, current, id, checked), selected);
