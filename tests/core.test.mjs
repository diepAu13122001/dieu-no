// Chạy: node --test tests/core.test.mjs. Các số mong đợi được tính tay.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, dayInMonth } from "../js/core/dates.js";
import { allStates, newOverpayment, sourceState } from "../js/core/debt.js";
import { allocate, dueThisMonth, groupRows, pressingCharges, repayItems, selectionFor, toggleItem } from "../js/core/repayment.js";
import { averageRepayment, forecast } from "../js/core/statistics.js";

const card = (over = {}) => ({ id: "c", type: "revolving", name: "Thẻ", rate: 36.5, rateUnit: "year", statementDay: 20, dueDay: 4, minPrincipalPct: 0, ...over });
const loan = (over = {}) => ({ id: "l", type: "installment", name: "Góp", principal: 10000000, periodAmount: 1000000, periods: 12, startDate: "2026-10-01", firstDueDate: "2026-11-10", ...over });
const borrow = (date, amount, sourceId = "c") => ({ id: `b${date}`, type: "borrow", date, amount, sourceId });
const repay = (date, amount, sourceId = "c") => ({ id: `r${date}`, type: "repay", date, amount, allocations: [{ sourceId, amount }] });

test("ngày cuối tháng được lùi khi tháng ngắn", () => {
  assert.equal(dayInMonth("2027-02", 31), "2027-02-28");
  assert.equal(addMonths("2026-12-31", 2), "2027-02-28");
  assert.equal(addMonths("2026-12-31", 3), "2027-03-31");
});

test("lãi ngày tính từ ngày mượn đến sao kê", () => {
  // 10 triệu, 36,5%/năm = 10.000/ngày; 05/12 -> 20/12 là 15 ngày.
  const s = sourceState(card(), [borrow("2026-12-05", 10000000)], "2026-12-22");
  assert.equal(s.interest, 170000);
  assert.deepEqual([s.charges[0].amount, s.charges[0].dueDate, s.charges[0].projected], [150000, "2027-01-04", false]);
  // Kỳ dự kiến giả định 150.000 được trả hôm nay: 31 ngày = 310.000.
  assert.deepEqual([s.charges[1].amount, s.charges[1].projected], [310000, true]);
});

test("lãi tháng được đổi sang năm", () => {
  // 1%/tháng = 12%/năm: 36,5 triệu x 12% / 365 = 12.000/ngày.
  const s = sourceState(card({ rate: 1, rateUnit: "month" }), [borrow("2026-12-01", 36500000)], "2026-12-11");
  assert.equal(s.interest, 120000);
});

test("trả tiền trừ lãi trước, gốc sau, lãi sau đó giảm", () => {
  const txs = [borrow("2026-12-01", 10000000), repay("2026-12-11", 5100000)];
  const s = sourceState(card(), txs, "2026-12-21");
  assert.deepEqual(s.splits["r2026-12-11"], { interest: 100000, principal: 5000000 });
  assert.equal(s.interest, 50000);
  assert.equal(s.owed, 5050000);
});

test("gốc tối thiểu: trả đủ trong ngày sao kê thì hết khoản đến hạn", () => {
  const source = card({ minPrincipalPct: 5 });
  const before = sourceState(source, [borrow("2026-12-10", 10000000)], "2026-12-20");
  assert.equal(before.charges[0].amount, 600000); // 100.000 lãi + 500.000 gốc
  const after = sourceState(source, [borrow("2026-12-10", 10000000), repay("2026-12-20", 600000)], "2026-12-20");
  assert.ok(after.charges.every((c) => c.projected));
  assert.equal(after.principal, 9500000);
});

test("khoản quá hạn được giữ riêng với kỳ mới", () => {
  const s = sourceState(card(), [borrow("2026-11-10", 10000000)], "2026-12-25");
  assert.deepEqual(s.charges.filter((c) => !c.projected).map((c) => [c.dueDate, c.amount]), [["2026-12-04", 100000], ["2027-01-04", 301500]]);
});

test("trả góp: trừ kỳ cũ nhất trước", () => {
  const s = sourceState(loan(), [repay("2026-12-01", 1500000, "l")], "2027-01-01");
  assert.equal(s.owed, 10500000);
  assert.deepEqual([s.charges[0].dueDate, s.charges[0].remaining], ["2026-12-10", 500000]);
  assert.equal(dueThisMonth(pressingCharges([s], "2027-01-01"), "2027-01-01"), 1500000);
});

test("chia tiền: kỳ hạn trước, lãi sau, gốc cuối", () => {
  const sources = [card(), loan()];
  const txs = [borrow("2026-12-05", 10000000), repay("2026-12-01", 2000000, "l")];
  const items = repayItems(sources, txs, "2027-01-01", "2027-01-01");
  assert.deepEqual(items.map((i) => [i.sourceId, i.amount]).slice(0, 2), [["l", 1000000], ["c", 150000]]);
  const result = allocate(items, selectionFor(items, 1100000), 1100000);
  assert.deepEqual(result.allocations, [{ sourceId: "l", amount: 1000000 }, { sourceId: "c", amount: 100000 }]);
  const big = allocate(items, selectionFor(items, 5000000), 5000000);
  assert.equal(big.left, 0);
  const total = allStates(sources, txs, "2027-01-01").reduce((t, s) => t + s.owed, 0);
  assert.equal(items.reduce((t, i) => t + i.amount, 0), total);
  assert.ok(!toggleItem(items, selectionFor(items, 5e9), "c|2027-01-04", false).has("c|extra"));
});

test("dự kiến hết nợ theo trung bình 3 tháng", () => {
  const txs = [borrow("2026-09-01", 10000000), ...["2026-10-05", "2026-11-05", "2026-12-05"].map((d) => repay(d, 1000000))];
  const source = card({ rate: 0 });
  assert.deepEqual(averageRepayment([source], txs, "2027-01-15"), { average: 1000000, months: 3 });
  const result = forecast(allStates([source], txs, "2027-01-15"), [source], txs, "2027-01-15");
  assert.deepEqual([result.months, result.endMonth], [7, "2027-08"]);
});

test("trả góp chưa bắt đầu thì chưa có nợ", () => {
  const source = loan({ startDate: "2027-03-01", firstDueDate: "2027-04-01" });
  assert.deepEqual(repayItems([source], [], "2027-01-15", "2027-05-01"), []);
});

test("trả bù ngày cũ không lấn vào lần trả sau", () => {
  const txs = [borrow("2027-01-01", 10000000), repay("2027-01-20", 6000000), borrow("2027-02-01", 10000000)];
  const items = repayItems([card({ rate: 0 })], txs, "2027-01-05", "2027-03-01");
  assert.equal(items.reduce((t, i) => t + i.amount, 0), 4000000);
});

test("phát hiện trả thừa khi xóa khoản mượn hoặc hai người cùng trả", () => {
  const sources = [card({ rate: 0 })];
  const txs = [borrow("2027-01-01", 1000000), repay("2027-01-02", 1000000)];
  const check = (after) => newOverpayment({ sources, transactions: txs }, { sources, transactions: after }, "2027-03-01")?.amount;
  assert.equal(check([txs[1]]), 1000000);
  assert.equal(check([...txs, repay("2027-01-03", 400000)]), 400000);
  assert.equal(check([txs[0]]), undefined);
});

test("trả bù có lãi: số được đề xuất luôn lưu được", () => {
  const sources = [card()];
  const txs = [borrow("2027-01-01", 10000000), repay("2027-03-12", 10000000)];
  const offered = repayItems(sources, txs, "2027-01-11", "2027-04-11").reduce((t, i) => t + i.amount, 0);
  const excess = (amount) => newOverpayment({ sources, transactions: txs }, { sources, transactions: [...txs, repay("2027-01-11", amount)] }, "2027-04-11");
  assert.ok(offered > 600000 && offered < 700000);
  assert.equal(excess(offered), undefined);
  assert.ok(excess(offered + 2));
});

test("sửa khoản trả giữ cách chia cũ giữa các nguồn", () => {
  const item = (sourceId, amount) => ({ id: sourceId, sourceId, amount });
  const items = [item("y", 3000000), item("x", 3000000)];
  const original = [{ sourceId: "y", amount: 2000000 }, { sourceId: "x", amount: 3000000 }];
  const split = (amount) => Object.fromEntries(allocate(items, new Set(["x", "y"]), amount, original).allocations.map((a) => [a.sourceId, a.amount]));
  assert.deepEqual(split(5000000), { y: 2000000, x: 3000000 });
  assert.deepEqual(split(5500000), { y: 2500000, x: 3000000 });
});

test("hạn trả là ngày cố định, trước hoặc sau ngày sao kê", () => {
  const due = (statementDay, dueDay) =>
    sourceState(card({ statementDay, dueDay }), [borrow("2026-11-01", 1000000)], "2026-11-29").charges[0].dueDate;
  assert.equal(due(25, 19), "2026-12-19");
  assert.equal(due(4, 19), "2026-11-19");
  assert.equal(due(10, 10), "2026-11-10");
});

test("lãi quá hạn nhập vào gốc và sinh lãi tiếp", () => {
  // Mượn 10/11, sao kê 20/11: lãi 100.000, hạn 04/12. Từ 05/12 gốc là 10.100.000 (10.100 mỗi ngày).
  const txs = [borrow("2026-11-10", 10000000)];
  const before = sourceState(card(), txs, "2026-12-04");
  assert.deepEqual([before.principal, before.interest], [10000000, 240000]);
  const after = sourceState(card(), txs, "2026-12-15");
  assert.deepEqual([after.principal, after.capitalized, after.interest], [10100000, 100000, 251000]);
  const paid = sourceState(card(), [...txs, repay("2026-12-04", 100000)], "2026-12-15");
  assert.deepEqual([paid.principal, paid.capitalized], [10000000, 0]);
});

test("ngày tất toán: toàn bộ dư nợ đến hạn", () => {
  const source = card({ rate: 0, endDate: "2027-01-10" });
  const txs = [borrow("2026-12-25", 5000000)];
  const ahead = sourceState(source, txs, "2027-01-01").charges;
  assert.deepEqual(ahead.map((c) => [c.label, c.dueDate, c.remaining]), [["Tất toán", "2027-01-10", 5000000]]);
  const late = sourceState(source, txs, "2027-02-01");
  assert.deepEqual(late.charges.map((c) => [c.dueDate, c.remaining, c.projected]), [["2027-01-10", 5000000, false]]);
});

test("gom các khoản trả góp cùng đơn vị và cùng hạn", () => {
  const sources = [loan({ id: "a", provider: "S" }), loan({ id: "b", provider: "S" }), loan({ id: "c2", provider: "T" })];
  const items = repayItems(sources, [], "2026-11-01", "2026-11-01").filter((i) => !i.upcoming && !i.id.endsWith("extra"));
  assert.deepEqual(groupRows(items, new Set()).map((g) => g.length), [2, 1]);
  assert.deepEqual(groupRows(items, new Set([items[0].id])).map((g) => g.length), [1, 1, 1]);
});

test("tiền dư trả kỳ kế tiếp của các khoản khác trước khi trả thêm gốc", () => {
  const sources = [card({ rate: 0 }), loan({ id: "a", firstDueDate: "2027-01-07" }), loan({ id: "b", firstDueDate: "2027-01-15" })];
  const items = repayItems(sources, [borrow("2026-12-01", 9000000)], "2026-12-21", "2026-12-21");
  assert.equal(selectionFor(items, 0).size, 0);
  const { allocations } = allocate(items, selectionFor(items, 2500000), 2500000);
  assert.deepEqual(allocations, [
    { sourceId: "a", amount: 1000000 },
    { sourceId: "b", amount: 1000000 },
    { sourceId: "c", amount: 500000 },
  ]);
});
