// Form ghi khoản mượn mới hoặc sửa khoản mượn cũ.
import { isInstallment } from "../core/debt.js";
import { state, store } from "../state.js";
import { onAction } from "../ui/actions.js";
import { $, runSaving } from "../ui/feedback.js";
import { html, parseMoney, sourceTitle } from "../ui/format.js";
import { fill, hideModal, isValid, resetForm, showModal, switchModal } from "./form-tools.js";
import { causesOverpayment } from "./guard.js";
import { openSourceForm } from "./source-form.js";

const form = $("#borrowForm");
let editing = null;

const renderSourceOptions = (selectedId = "") => {
  const select = form.elements.sourceId;
  select.innerHTML = html`<option value="">Chọn nguồn</option>
    ${state.sources.filter((s) => !isInstallment(s)).map((s) => html`<option value="${s.id}">${sourceTitle(s)}</option>`)}`;
  select.value = selectedId;
};

const prepareBorrowForm = (tx = null) => {
  editing = tx;
  resetForm(form);
  form.elements.date.max = state.today;
  renderSourceOptions(tx?.sourceId);
  fill(form, { date: tx?.date || state.today, amount: tx && tx.amount - (tx.fee || 0), fee: tx?.fee, note: tx?.note });
};

export const openBorrowForm = ({ tx } = {}) => {
  prepareBorrowForm(tx);
  bootstrap.Tab.getOrCreateInstance("#borrowTab").show();
  showModal("#addForm");
};

onAction("new-source-from-borrow", () =>
  switchModal("#addForm", () =>
    openSourceForm({
      onSaved: (id, type) => {
        if (type !== "revolving") return;
        renderSourceOptions(id);
        showModal("#addForm");
      },
    }),
  ),
);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isValid(form)) return;
  const values = Object.fromEntries(new FormData(form));
  const fee = parseMoney(values.fee);
  const data = {
    type: "borrow",
    sourceId: values.sourceId,
    date: values.date,
    amount: parseMoney(values.amount) + fee,
    fee,
    note: values.note.trim(),
    createdAt: editing?.createdAt || Date.now(),
  };
  if (causesOverpayment("transactions", editing?.id, data)) return;
  if (await runSaving(event.submitter, () => store.save("transactions", editing?.id, data), "Đã lưu khoản mượn.")) {
    hideModal("#addForm");
  }
});
