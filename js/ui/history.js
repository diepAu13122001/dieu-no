// Bảng lịch sử dòng tiền, bộ lọc và các nút sửa, xóa giao dịch.
import { allBorrows } from "../core/debt.js";
import { openBorrowForm } from "../forms/borrow-form.js";
import { causesOverpayment } from "../forms/guard.js";
import { openRepayForm } from "../forms/repay-form.js";
import { openSourceForm } from "../forms/source-form.js";
import { state, store } from "../state.js";
import { onAction } from "./actions.js";
import { $, confirmDelete, emptyState, runSaving } from "./feedback.js";
import { dateText, html, money, sourceTitle } from "./format.js";

export const byNewest = (a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0);

export const editButtons = (tx) =>
  html`<div class="btn-group btn-group-sm">
    <button type="button" class="btn btn-outline-secondary" data-action="edit-transaction" data-id="${tx.id}"
      data-source="${tx.fromSource && tx.sourceId}" aria-label="Sửa"><i class="fa-solid fa-pen"></i></button>
    ${!tx.fromSource &&
    html`<button type="button" class="btn btn-outline-danger" data-action="delete-transaction" data-id="${tx.id}"
      aria-label="Xóa"><i class="fa-solid fa-trash"></i></button>`}
  </div>`;

const nameOf = (id) => (state.source(id) ? sourceTitle(state.source(id)) : "(nguồn đã xóa)");
export const noteOf = (tx) => [tx.fee > 0 && `Gồm phí ${money(tx.fee)}`, tx.note].filter(Boolean).join(". ");
const sourceIdsOf = (tx) => (tx.type === "borrow" ? [tx.sourceId] : tx.allocations.map((a) => a.sourceId));

// Dùng chung cho bảng trên trang và file xuất, nên file luôn khớp với bộ lọc đang chọn.
export const historyRows = () => {
  const type = $("#filterType").value;
  const sourceId = $("#filterSource").value;
  return [...allBorrows(state.sources, state.transactions), ...state.transactions.filter((tx) => tx.type === "repay")]
    .filter((tx) => (!type || tx.type === type) && (!sourceId || sourceIdsOf(tx).includes(sourceId)))
    .sort(byNewest)
    .map((tx) => {
      const part = sourceId && tx.type === "repay" && tx.allocations.find((a) => a.sourceId === sourceId);
      return {
        tx,
        date: tx.date,
        type: tx.type === "borrow" ? "Mượn" : "Trả",
        source: sourceId ? nameOf(sourceId) : sourceIdsOf(tx).map(nameOf).join(", "),
        amount: part ? part.amount : tx.amount,
        note: noteOf(tx),
      };
    });
};

const renderFilter = () => {
  const select = $("#filterSource");
  const current = select.value;
  select.innerHTML = html`<option value="">Mọi nguồn</option>
    ${state.sources.map((s) => html`<option value="${s.id}">${sourceTitle(s)}</option>`)}`;
  select.value = state.source(current) ? current : "";
};

const renderTable = () => {
  const rows = historyRows();
  $("#historyTable").innerHTML = rows.length
    ? html`<table class="table table-hover align-middle mb-0">
        <thead><tr><th>Ngày</th><th>Loại</th><th>Nguồn</th><th class="text-end">Số tiền</th><th>Ghi chú</th>
          <th><span class="visually-hidden">Thao tác</span></th></tr></thead>
        <tbody>${rows.map(
          (row) => html`<tr>
            <td class="text-nowrap">${dateText(row.date)}</td>
            <td><span class="badge ${row.tx.type === "borrow" ? "text-bg-danger" : "text-bg-success"}">${row.type}</span></td>
            <td>${row.source}</td>
            <td class="text-end text-nowrap">${money(row.amount)}</td>
            <td class="text-break">${row.note}</td>
            <td class="text-end">${editButtons(row.tx)}</td>
          </tr>`,
        )}</tbody>
      </table>`
    : emptyState("fa-receipt", "Chưa có giao dịch nào.");
};

export const renderHistory = () => {
  renderFilter();
  renderTable();
};

["#filterType", "#filterSource"].forEach((id) => $(id).addEventListener("change", renderTable));

onAction("edit-transaction", ({ dataset }) => {
  if (dataset.source) return openSourceForm({ source: state.source(dataset.source) });
  const tx = state.transactions.find((item) => item.id === dataset.id);
  (tx.type === "borrow" ? openBorrowForm : openRepayForm)({ tx });
});

onAction("delete-transaction", async ({ dataset }) => {
  const tx = state.transactions.find((item) => item.id === dataset.id);
  if (causesOverpayment("transactions", tx.id, null)) return;
  const kind = tx.type === "borrow" ? "khoản mượn" : "khoản trả";
  const spread = tx.allocations?.length > 1 ? ` Khoản này chia cho ${tx.allocations.length} nguồn.` : "";
  if (await confirmDelete(`Xóa ${kind} ${money(tx.amount)} ngày ${dateText(tx.date)}?${spread} Không thể hoàn tác.`)) {
    runSaving(null, () => store.remove("transactions", tx.id), "Đã xóa giao dịch.");
  }
});
