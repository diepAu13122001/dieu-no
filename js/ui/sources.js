// Trang Sources: từng nguồn tiền, số cần đóng và lịch sử mượn, trả.
import { allBorrows, allStates, isInstallment, yearlyRate } from "../core/debt.js";
import { openSourceForm } from "../forms/source-form.js";
import { state, store } from "../state.js";
import { onAction } from "./actions.js";
import { dueBadge } from "./dashboard.js";
import { $, confirmDelete, emptyState, runSaving, toast } from "./feedback.js";
import { dateText, html, money } from "./format.js";
import { byNewest, editButtons } from "./history.js";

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
      ${tx.note && html`<small class="text-body-secondary d-block">${tx.note}</small>`}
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

const sourceCard = (item, openIds, today) => {
  const { source } = item;
  const history = historyOf(source);
  const collapseId = `history-${source.id}`;
  const isOpen = openIds.has(collapseId);
  return html`<div class="col">
    <div class="card" data-source="${source.id}">
      <div class="card-body">
        <div class="d-flex align-items-start gap-2 mb-2">
          <div class="flex-grow-1 text-break">
            <h2 class="h5 mb-1">${source.name}</h2>
            <span class="badge text-bg-secondary">${isInstallment(source) ? "Trả góp" : "Không kỳ hạn"}</span>
          </div>
          <div class="btn-group btn-group-sm">
            <button type="button" class="btn btn-outline-secondary" data-action="edit-source" data-id="${source.id}"
              aria-label="Sửa ${source.name}"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="btn btn-outline-danger" data-action="delete-source" data-id="${source.id}"
              aria-label="Xóa ${source.name}"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <small class="text-body-secondary">Còn nợ</small>
        <p class="h3">${money(item.owed)}</p>
        ${nextCharge(item.charges[0], today)}
        <div class="row g-2 mb-3">
          ${fact("Đã mượn", money(item.borrowed))} ${fact("Đã trả", money(item.paid))}
          ${fact("Gốc còn lại", money(item.principal))}
          ${fact(isInstallment(source) ? "Lãi còn lại" : "Lãi đến hôm nay", money(item.interest))}
          ${terms(item)}
        </div>
        ${source.note && html`<p class="small text-body-secondary text-break">${source.note}</p>`}
        <button type="button" class="btn btn-sm btn-outline-primary w-100 ${!isOpen && "collapsed"}"
          data-bs-toggle="collapse" data-bs-target="#${collapseId}" aria-expanded="${isOpen}"
          aria-controls="${collapseId}">Lịch sử mượn và trả (${history.length})</button>
        <div class="collapse ${isOpen && "show"}" id="${collapseId}">
          <ul class="list-group list-group-flush mt-2">${history.map((tx) => historyRow(tx, item.splits))}</ul>
        </div>
      </div>
    </div>
  </div>`;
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
      ? html`<div class="row row-cols-1 row-cols-xl-2 g-3">
          ${allStates(sources, transactions, today).map((item) => sourceCard(item, openIds, today))}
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
  if (await confirmDelete(`Xóa nguồn "${source.name}"? Không thể hoàn tác.`)) {
    runSaving(null, () => store.remove("sources", source.id), "Đã xóa nguồn.");
  }
});
