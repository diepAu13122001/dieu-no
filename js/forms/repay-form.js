// Form trả nợ: tự chia tiền vào các khoản cấp thiết nhất, người dùng có thể tích hoặc bỏ tích.
import { isIsoDate } from "../core/dates.js";
import { sum } from "../core/debt.js";
import { allocate, extendSelection, groupRows, isExtra, repayItems, selectionFor, toggleItems } from "../core/repayment.js";
import { state, store } from "../state.js";
import { onAction } from "../ui/actions.js";
import { $, runSaving } from "../ui/feedback.js";
import { dateText, html, money, moneyInputText, parseMoney, sourceTitle } from "../ui/format.js";
import { fill, hideModal, isValid, resetForm, showModal } from "./form-tools.js";
import { causesOverpayment } from "./guard.js";

const form = $("#repayForm");
const totalButton = $('[data-action="use-selected-total"]');
let editing = null;
let items = [];
let selected = new Set();
let manual = false; // người dùng đã tự tích, không tự chọn lại nữa
let ticked = false; // khi sửa: người dùng đã đổi dấu tích

const amount = () => parseMoney(form.elements.amount.value);
// Ngày, số tiền và dấu tích vẫn như cũ thì giữ nguyên cách chia đã lưu.
const isUnchanged = () =>
  Boolean(editing) && !ticked && editing.amount === amount() && editing.date === form.elements.date.value;
const plan = () => {
  // Đã tích lại thì chia mới hoàn toàn theo các khoản đang tích.
  const result = allocate(items, selected, amount(), ticked ? [] : editing?.allocations);
  return isUnchanged() ? { ...result, left: 0, allocations: editing.allocations } : result;
};
const selectedTotal = () => sum(items.filter((i) => selected.has(i.id)), (i) => i.amount);

const itemRow = (group, byItem) => {
  const [item] = group;
  const used = sum(group, (i) => byItem.get(i.id) || 0);
  const bill = group.length > 1;
  return html`<label class="list-group-item list-group-item-action d-flex gap-3 align-items-center">
    <input class="form-check-input flex-shrink-0 m-0" type="checkbox" data-item="${group.map((i) => i.id).join(" ")}"
      ${selected.has(item.id) && "checked"}>
    <span class="flex-grow-1 text-break">
      <span class="fw-semibold d-block">${bill ? item.source.provider : sourceTitle(item.source)}</span>
      <small class="text-body-secondary">${bill ? `${group.length} khoản trả góp` : item.label}${!isExtra(item) && `, hạn ${dateText(item.dueDate)}`}</small>
    </span>
    <span class="text-end flex-shrink-0">
      <span class="d-block">${money(sum(group, (i) => i.amount))}</span>
      ${used > 0 && html`<small class="text-success">Trả ${money(used)}</small>`}
    </span>
  </label>`;
};

const summary = (left) => {
  if (!items.length && !isUnchanged()) return html`<div class="alert alert-success mb-0">Không còn khoản nợ nào tại ngày này.</div>`;
  if (!amount()) return "";
  if (left > 0) {
    return html`<div class="alert alert-warning mb-0">Còn dư ${money(left)} chưa trừ vào đâu. Hãy tích thêm khoản hoặc giảm số tiền.</div>`;
  }
  return html`<div class="alert alert-success mb-0">Đã chia hết ${money(amount())}.</div>`;
};

const render = () => {
  const result = plan();
  $("#repayItems").innerHTML = html`${groupRows(items, selected).map((group) => itemRow(group, result.byItem))}`;
  $("#repaySummary").innerHTML = summary(result.left);
  const total = selectedTotal();
  totalButton.textContent = `Điền tổng đã tích: ${money(total)}`;
  totalButton.disabled = !total;
};

const loadItems = () => {
  const date = form.elements.date.value;
  const others = state.transactions.filter((tx) => tx.id !== editing?.id);
  items = isIsoDate(date) && date <= state.today ? repayItems(state.sources, others, date, state.today) : [];
  selected = new Set(items.map((i) => i.id).filter((id) => selected.has(id)));
  if (!manual) selected = selectionFor(items, amount());
  render();
};

// Khi sửa, tích lại đúng các khoản mà lần trả đó đã trừ vào.
const selectionOf = (allocations) => {
  const left = new Map(allocations.map((a) => [a.sourceId, a.amount]));
  return new Set(
    items
      .filter((item) => {
        const rest = left.get(item.sourceId) || 0;
        left.set(item.sourceId, rest - item.amount);
        return rest > 0;
      })
      .map((item) => item.id),
  );
};

export const prepareRepayForm = ({ tx = null, selectedIds = null } = {}) => {
  editing = tx;
  manual = Boolean(tx || selectedIds);
  ticked = false;
  selected = new Set(selectedIds || []);
  resetForm(form);
  form.elements.date.max = state.today;
  fill(form, { date: tx?.date || state.today, amount: tx?.amount, note: tx?.note });
  loadItems();
  if (tx) selected = selectionOf(tx.allocations);
  if (selectedIds) form.elements.amount.value = moneyInputText(selectedTotal());
  render();
};

export const openRepayForm = (options) => {
  prepareRepayForm(options);
  bootstrap.Tab.getOrCreateInstance("#repayTab").show();
  showModal("#addForm");
};

form.elements.amount.addEventListener("input", () => {
  if (!manual) selected = selectionFor(items, amount());
  else if (editing && !ticked) selected = extendSelection(items, selectionOf(editing.allocations), amount());
  render();
});
form.elements.date.addEventListener("change", () => {
  loadItems();
});
$("#repayItems").addEventListener("change", ({ target }) => {
  manual = true;
  ticked = true;
  selected = toggleItems(items, selected, target.dataset.item.split(" "), target.checked);
  render();
  $(`[data-item="${CSS.escape(target.dataset.item)}"]`)?.focus();
});
onAction("use-selected-total", () => {
  manual = true;
  ticked = true;
  form.elements.amount.value = moneyInputText(selectedTotal());
  render();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isValid(form)) return;
  const { left, allocations } = plan();
  if (left > 0 || !allocations.length) {
    $("#repaySummary").scrollIntoView({ block: "center" });
    return;
  }
  const data = {
    type: "repay",
    date: form.elements.date.value,
    amount: amount(),
    note: form.elements.note.value.trim(),
    allocations,
    createdAt: editing?.createdAt || Date.now(),
  };
  // Người kia có thể vừa lưu trong lúc form này đang mở.
  if (causesOverpayment("transactions", editing?.id, data)) return loadItems();
  if (await runSaving(event.submitter, () => store.save("transactions", editing?.id, data), "Đã lưu khoản trả.")) {
    hideModal("#addForm");
  }
});
