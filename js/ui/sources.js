// Trang Sources: từng nguồn tiền, số cần đóng và lịch sử mượn, trả.
import { allBorrows, allStates, isInstallment, sum, yearlyRate } from "../core/debt.js";
import { dueThisMonth, pressingCharges } from "../core/repayment.js";
import { openSourceForm } from "../forms/source-form.js";
import { state, store } from "../state.js";
import { onAction } from "./actions.js";
import { dueBadge } from "./dashboard.js";
import { $, confirmDelete, emptyState, runSaving, toast } from "./feedback.js";
import { dateText, html, money, sourceTitle } from "./format.js";
import { byNewest, editButtons, noteOf } from "./history.js";

const fact = (label, value) =>
  html`<div class="col-6">
    <small class="text-body-secondary d-block">${label}</small>${value}
  </div>`;

const terms = ({ source, principal, nextStatement }) =>
  isInstallment(source)
    ? [
        fact("Mỗi kỳ", money(source.periodAmount)),
        fact("Tiền lãi cả khoản", money(source.periodAmount * source.periods - source.principal)),
      ]
    : [
        fact("Lãi suất", `${source.rate.toLocaleString("vi-VN")}% / ${source.rateUnit === "month" ? "tháng" : "năm"}`),
        fact("Lãi mỗi ngày", money((principal * yearlyRate(source)) / 365)),
        nextStatement && fact("Chốt sao kê tới", dateText(nextStatement)),
        source.endDate && fact("Hạn tất toán", dateText(source.endDate)),
      ];

const nextCharge = (charge, today) =>
  charge
    ? html`<div class="alert alert-warning d-flex justify-content-between align-items-center gap-2 py-2">
        <span>${charge.label}${charge.projected && " (dự kiến)"}<br>
          <strong>${money(charge.remaining)}</strong>, hạn ${dateText(charge.dueDate)}</span>
        ${dueBadge(charge, today)}
      </div>`
    : html`<div class="alert alert-success py-2">Không có khoản nào cần đóng.</div>`;

const historyRow = (tx, splits) => {
  const split = splits[tx.id];
  return html`<li class="list-group-item d-flex gap-2 align-items-center px-0">
    <span class="flex-grow-1 text-break">
      ${dateText(tx.date)}
      ${split && html`<small class="text-body-secondary d-block">Lãi ${money(split.interest)}, gốc ${money(split.principal)}</small>`}
      ${noteOf(tx) && html`<small class="text-body-secondary d-block">${noteOf(tx)}</small>`}
    </span>
    <span class="text-nowrap ${tx.type === "borrow" ? "text-danger" : "text-success"}">
      ${tx.type === "borrow" ? "Mượn" : "Trả"} ${money(tx.amount)}
    </span>
    ${editButtons(tx)}
  </li>`;
};

const historyOf = (source) =>
  [
    ...allBorrows(state.sources, state.transactions).filter((tx) => tx.sourceId === source.id),
    ...state.transactions
      .filter((tx) => tx.type === "repay")
      .flatMap((tx) => tx.allocations.filter((a) => a.sourceId === source.id).map((a) => ({ ...tx, amount: a.amount }))),
  ].sort(byNewest);

const sourceItem = (item, openIds, today) => {
  const { source } = item;
  const history = historyOf(source);
  const collapseId = `source-${source.id}`;
  const isOpen = openIds.has(collapseId);
  const [next] = item.charges;
  return html`<div class="accordion-item" data-source="${source.id}">
    <h3 class="accordion-header">
      <button type="button" class="accordion-button ${!isOpen && "collapsed"}" data-bs-toggle="collapse"
        data-bs-target="#${collapseId}" aria-expanded="${isOpen}" aria-controls="${collapseId}">
        <span class="flex-grow-1 text-break me-2">
          <span class="fw-semibold d-block">${source.name}</span>
          <small class="text-body-secondary">${next ? `${next.label}, hạn ${dateText(next.dueDate)}` : "Không có khoản cần đóng"}</small>
        </span>
        <span class="text-end text-nowrap me-2">
          <span class="fw-semibold d-block">${money(item.owed)}</span>
          <small class="text-body-secondary">${next && `Đóng ${money(next.remaining)}`}</small>
        </span>
      </button>
    </h3>
    <div class="accordion-collapse collapse ${isOpen && "show"}" id="${collapseId}">
      <div class="accordion-body">
        ${nextCharge(next, today)}
        <div class="row g-2 mb-3">
          ${fact("Đã mượn", money(item.borrowed))} ${fact("Đã trả", money(item.paid))}
          ${fact("Gốc còn lại", money(item.principal))}
          ${fact(isInstallment(source) ? "Lãi còn lại" : "Lãi đến hôm nay", money(item.interest))}
          ${item.capitalized > 0 && fact("Lãi đã nhập gốc", money(item.capitalized))}
          ${terms(item)}
        </div>
        ${source.note && html`<p class="small text-body-secondary text-break">${source.note}</p>`}
        <h4 class="h6">Lịch sử mượn và trả</h4>
        <ul class="list-group list-group-flush mb-3">${history.map((tx) => historyRow(tx, item.splits))}</ul>
        <div class="d-flex gap-2">
          <button type="button" class="btn btn-sm btn-outline-secondary" data-action="edit-source" data-id="${source.id}">
            <i class="fa-solid fa-pen"></i> Sửa nguồn</button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-action="delete-source" data-id="${source.id}">
            <i class="fa-solid fa-trash"></i> Xóa nguồn</button>
        </div>
      </div>
    </div>
  </div>`;
};

const providerCard = (items, openIds, today) => {
  const { provider } = items[0].source;
  const due = dueThisMonth(pressingCharges(items, today), today);
  return html`<div class="card">
    <div class="card-body">
      <div class="d-flex justify-content-between gap-2 mb-3">
        <h2 class="h5 mb-0 text-break">${provider || items[0].source.name}</h2>
        <div class="text-end text-nowrap">
          <span class="h5">${money(sum(items, (i) => i.owed))}</span>
          <small class="d-block text-body-secondary">Tháng này: ${money(due)}</small>
        </div>
      </div>
      <div class="accordion">${items.map((item) => sourceItem(item, openIds, today))}</div>
    </div>
  </div>`;
};

const byProvider = (items) => {
  const groups = new Map();
  for (const item of items) {
    const key = item.source.provider || item.source.id;
    groups.set(key, [...(groups.get(key) || []), item]);
  }
  return [...groups.values()];
};

// Xếp từng thẻ vào cột đang ngắn hơn để hai cột gần bằng nhau, không hở giữa các thẻ.
const HEADER_ROWS = 1.5; // phần đầu thẻ cao khoảng 1,5 dòng nguồn
const toColumns = (groups) => {
  const columns = [{ rows: 0, groups: [] }, { rows: 0, groups: [] }];
  for (const group of groups) {
    const shorter = columns[0].rows <= columns[1].rows ? columns[0] : columns[1];
    shorter.groups.push(group);
    shorter.rows += group.length + HEADER_ROWS;
  }
  return columns.map((column) => column.groups).filter((column) => column.length);
};

export const renderSources = () => {
  const { sources, transactions, today } = state;
  const openIds = new Set([...document.querySelectorAll("#sources .collapse.show")].map((e) => e.id));
  const addButton = html`<button type="button" class="btn btn-outline-primary" data-action="new-source">
    <i class="fa-solid fa-plus"></i> Thêm nguồn
  </button>`;
  $("#sources").innerHTML = html`<div class="d-flex align-items-center mb-3">
      <h1 class="h3 mb-0 me-auto">Sources</h1>
      ${sources.length > 0 && addButton}
    </div>
    ${sources.length
      ? html`<div class="row g-3">
          ${toColumns(byProvider(allStates(sources, transactions, today))).map(
            (column) => html`<div class="col-xl-6 vstack gap-3">
              ${column.map((items) => providerCard(items, openIds, today))}
            </div>`,
          )}
        </div>`
      : emptyState("fa-wallet", "Chưa có nguồn tiền nào.", addButton)}`;
};

onAction("new-source", () => openSourceForm());
onAction("edit-source", ({ dataset }) => openSourceForm({ source: state.source(dataset.id) }));
onAction("delete-source", async ({ dataset }) => {
  const source = state.source(dataset.id);
  const used = state.transactions.some(
    (tx) => tx.sourceId === source.id || tx.allocations?.some((a) => a.sourceId === source.id),
  );
  if (used) return toast("Nguồn này đã có giao dịch. Hãy xóa các giao dịch đó trước.", "warning");
  if (await confirmDelete(`Xóa nguồn "${sourceTitle(source)}"? Không thể hoàn tác.`)) {
    runSaving(null, () => store.remove("sources", source.id), "Đã xóa nguồn.");
  }
});
