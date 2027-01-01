// Chọn khoản cần trả và chia một số tiền vào các khoản đó theo độ cấp thiết.
import { addDays, endOfMonth } from "./dates.js";
import { allStates, isInstallment, sum, yearlyRate } from "./debt.js";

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

export const pressingCharges = (states, today) =>
  states
    .flatMap(({ source, charges }) =>
      charges
        .filter((charge) => isPressing(charge, source, today))
        .map((charge) => ({ ...charge, id: `${source.id}|${charge.dueDate}`, source, tier: tierOf(source) })),
    )
    .sort(byUrgency);

export const dueThisMonth = (charges, today) =>
  sum(charges.filter((c) => c.dueDate <= endOfMonth(today)), (c) => c.remaining);

// Danh sách cho form trả nợ: các khoản đến hạn, rồi phần còn lại nếu muốn trả thêm.
export const repayItems = (sources, transactions, date, today) => {
  const states = allStates(sources, transactions, date);
  // Trả bù cho ngày cũ không được lấn vào phần mà các lần trả sau đó đã trả.
  const laterDates = transactions.filter((tx) => tx.type === "repay" && tx.date > date).map((tx) => tx.date);
  const snapshots = [states, ...[...new Set([...laterDates, today])].map((d) => allStates(sources, transactions, d))];
  const room = new Map(states.map((s, i) => [s.source.id, Math.min(...snapshots.map((list) => list[i].owed))]));

  const take = (sourceId, amount) => {
    const taken = Math.min(amount, room.get(sourceId));
    room.set(sourceId, room.get(sourceId) - taken);
    return taken;
  };
  const due = pressingCharges(states, date).map((c) => ({ ...c, amount: take(c.source.id, c.remaining) }));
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
export const defaultSelection = (items) => new Set(items.filter((i) => !isExtra(i)).map((i) => i.id));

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

// Tự tích thêm khoản trả trước khi số tiền lớn hơn các khoản đến hạn.
export const selectionFor = (items, amount) => {
  const selected = defaultSelection(items);
  let covered = sum(items.filter((i) => selected.has(i.id)), (i) => i.amount);
  for (const item of items.filter(isExtra)) {
    if (covered >= amount) break;
    selected.add(item.id);
    covered += item.amount;
  }
  return selected;
};

export const allocate = (items, selected, amount) => {
  let left = amount;
  const byItem = new Map();
  const bySource = new Map();
  for (const item of items.filter((i) => selected.has(i.id))) {
    const used = Math.min(left, item.amount);
    left -= used;
    byItem.set(item.id, used);
    if (used > 0) bySource.set(item.sourceId, (bySource.get(item.sourceId) || 0) + used);
  }
  return {
    byItem,
    left,
    allocations: [...bySource].map(([sourceId, value]) => ({ sourceId, amount: value })),
  };
};
