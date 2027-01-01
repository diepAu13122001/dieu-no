// Trang Dashboard: tiến trình trả nợ, số cần đóng tháng này và các khoản gấp.
import { daysBetween, endOfMonth, monthOf } from "../core/dates.js";
import { allStates, sum } from "../core/debt.js";
import { dueThisMonth, groupRows, pressingCharges, toggleItems } from "../core/repayment.js";
import { repaidIn } from "../core/statistics.js";
import { openRepayForm } from "../forms/repay-form.js";
import { state } from "../state.js";
import { onAction } from "./actions.js";
import { $, emptyState } from "./feedback.js";
import { dateText, html, money, monthText, sourceTitle } from "./format.js";

let charges = [];
let selected = new Set();

export const dueBadge = (charge, today) => {
  const days = daysBetween(today, charge.dueDate);
  if (days < 0) return html`<span class="badge text-bg-danger">Quá hạn ${-days} ngày</span>`;
  if (days === 0) return html`<span class="badge text-bg-danger">Hôm nay</span>`;
  const color = days <= 7 ? "text-bg-warning" : "text-bg-secondary";
  return html`<span class="badge ${color}">Còn ${days} ngày</span>`;
};

const progressCard = (owed, paid) => {
  const percent = owed + paid ? Math.floor((paid / (owed + paid)) * 100) : 0;
  return html`<div class="card h-100 bg-danger-subtle text-danger-emphasis border-danger-subtle">
    <div class="card-body">
      <h2 class="h6">Còn nợ</h2>
      <p class="display-6 fw-semibold mb-2" id="totalOwed">${money(owed)}</p>
      <div class="progress mb-2" role="progressbar" aria-label="Tiến trình trả nợ" aria-valuenow="${percent}"
        aria-valuemin="0" aria-valuemax="100">
        <div class="progress-bar bg-success" style="width: ${percent}%"></div>
      </div>
      <p class="mb-0">Đã trả <strong id="totalPaid">${money(paid)}</strong> (${percent}%)</p>
    </div>
  </div>`;
};

const monthCard = (due, paid, today) =>
  html`<div class="card h-100">
    <div class="card-body">
      <h2 class="h6">Tháng ${monthText(monthOf(today))} còn cần đóng</h2>
      <p class="display-6 fw-semibold mb-2" id="monthDue">${money(due)}</p>
      <p class="mb-0 text-body-secondary">Đã trả trong tháng: ${money(paid)}</p>
    </div>
  </div>`;

const chargeRow = (group, today) => {
  const [charge] = group;
  const bill = group.length > 1;
  return html`<label class="list-group-item list-group-item-action d-flex gap-3 align-items-center">
    <input class="form-check-input flex-shrink-0 m-0" type="checkbox" data-charge="${group.map((c) => c.id).join(" ")}"
      ${selected.has(charge.id) && "checked"}>
    <span class="flex-grow-1 text-break">
      <span class="fw-semibold d-block">${bill ? charge.source.provider : sourceTitle(charge.source)}</span>
      <small class="text-body-secondary d-block">${bill ? `${group.length} khoản trả góp` : charge.label}, hạn ${dateText(charge.dueDate)}</small>
      ${bill && html`<small class="text-body-secondary">${group.map((c) => c.source.name).join(", ")}</small>`}
    </span>
    <span class="text-end flex-shrink-0">
      <span class="fw-semibold d-block">${money(sum(group, (c) => c.remaining))}</span>
      ${charge.projected && html`<span class="badge text-bg-info">Dự kiến</span>`}
      ${dueBadge(charge, today)}
    </span>
  </label>`;
};

// Dashboard luôn gom theo hóa đơn nên một dòng được tích hoặc bỏ tích trọn vẹn.
const chargeRows = (today) => html`${groupRows(charges, selected).map((group) => chargeRow(group, today))}`;

const payButton = () => {
  const chosen = charges.filter((c) => selected.has(c.id));
  return html`<button type="button" class="btn btn-success w-100" data-action="pay-selected"
    ${!chosen.length && "disabled"}>
    ${chosen.length ? `Trả ${chosen.length} khoản: ${money(sum(chosen, (c) => c.remaining))}` : "Tích khoản muốn trả"}
  </button>`;
};

const todoCard = (today) =>
  html`<div class="card">
    <div class="card-body">
      <h2 class="h5">Cần trả gấp</h2>
      ${charges.length
        ? html`<div class="list-group list-group-flush mb-3" id="chargeList">${chargeRows(today)}</div>
            <div id="payButton">${payButton()}</div>`
        : emptyState("fa-circle-check", "Không có khoản nào sắp đến hạn.")}
    </div>
  </div>`;

export const renderDashboard = () => {
  const { sources, transactions, today } = state;
  const states = allStates(sources, transactions, today);
  charges = pressingCharges(states, today);
  selected = new Set(charges.map((c) => c.id).filter((id) => selected.has(id)));

  $("#dashboard").innerHTML = html`<h1 class="h3 mb-3">Dashboard</h1>
    ${sources.length
      ? html`<div class="row g-3 mb-3">
            <div class="col-md-6">${progressCard(sum(states, (s) => s.owed), sum(transactions.filter((tx) => tx.type === "repay"), (tx) => tx.amount))}</div>
            <div class="col-md-6">${monthCard(dueThisMonth(charges, today), repaidIn(transactions, monthOf(today)), today)}</div>
          </div>
          ${todoCard(today)}
          ${charges.some((c) => c.projected) &&
          html`<p class="small text-body-secondary mt-2">Khoản dự kiến tính lãi đến ngày chốt sao kê sắp tới, số cuối cùng có thể thay đổi nếu mượn hoặc trả thêm. Trả trước ngày sao kê thì vẫn còn phần lãi của những ngày sau đó. Tháng này tính đến ${dateText(endOfMonth(today))}.</p>`}`
      : emptyState(
          "fa-wallet",
          "Chưa có nguồn tiền nào. Thêm nguồn đầu tiên để bắt đầu.",
          html`<button type="button" class="btn btn-primary" data-action="new-source">Thêm nguồn</button>`,
        )}`;
};

$("#dashboard").addEventListener("change", (event) => {
  const { charge } = event.target.dataset;
  if (!charge) return;
  selected = toggleItems(charges, selected, charge.split(" "), event.target.checked);
  $("#chargeList").innerHTML = chargeRows(state.today);
  $(`[data-charge="${CSS.escape(charge)}"]`)?.focus();
  $("#payButton").innerHTML = payButton();
});

onAction("pay-selected", () => openRepayForm({ selectedIds: selected }));
