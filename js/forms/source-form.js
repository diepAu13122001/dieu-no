// Form thêm hoặc sửa nguồn tiền: thẻ/ví không kỳ hạn, hoặc khoản trả góp theo kỳ.
import { state, store } from "../state.js";
import { $, runSaving } from "../ui/feedback.js";
import { html, money, parseMoney } from "../ui/format.js";
import { fill, hideModal, isValid, resetForm, showModal } from "./form-tools.js";
import { causesOverpayment } from "./guard.js";

const form = $("#sourceForm");
const fields = form.elements;
let editing = null;
let afterSave = null;

const showTypeFields = () => {
  const installment = fields.type.value === "installment";
  [["#revolvingFields", !installment], ["#installmentFields", installment]].forEach(([id, active]) => {
    $(id).disabled = !active;
    $(id).classList.toggle("d-none", !active);
  });
};

const checkInstallment = () => {
  const principal = parseMoney(fields.principal.value);
  const total = parseMoney(fields.periodAmount.value) * Number(fields.periods.value);
  const complete = principal > 0 && total > 0;
  fields.periodAmount.setCustomValidity(complete && total < principal ? "too-small" : "");
  fields.firstDueDate.min = fields.startDate.value;
  $("#installmentHint").textContent =
    complete && total >= principal
      ? `Tổng phải trả ${money(total)}, trong đó lãi ${money(total - principal)}.`
      : "Gồm cả gốc và lãi.";
};

export const openSourceForm = ({ source = null, onSaved = null } = {}) => {
  editing = source;
  afterSave = onSaved;
  resetForm(form);
  $("#sourceTitle").textContent = source ? "Sửa nguồn tiền" : "Nguồn tiền mới";
  const used = source && state.transactions.some(
    (tx) => tx.sourceId === source.id || tx.allocations?.some((a) => a.sourceId === source.id),
  );
  fields.type.forEach((radio) => (radio.disabled = Boolean(used)));
  fields.startDate.max = state.today;
  const providers = [...new Set(state.sources.map((s) => s.provider).filter(Boolean))];
  $("#providerList").innerHTML = html`${providers.map((name) => html`<option value="${name}"></option>`)}`;
  fill(form, source || { startDate: state.today });
  if (source) fields.type.value = source.type;
  showTypeFields();
  checkInstallment();
  showModal("#sourceModal");
};

const readForm = () => {
  const common = {
    type: fields.type.value,
    name: fields.name.value.trim(),
    provider: fields.provider.value.trim(),
    note: fields.note.value.trim(),
    createdAt: editing?.createdAt || Date.now(),
  };
  if (common.type === "installment") {
    return {
      ...common,
      principal: parseMoney(fields.principal.value),
      periodAmount: parseMoney(fields.periodAmount.value),
      periods: Number(fields.periods.value),
      startDate: fields.startDate.value,
      firstDueDate: fields.firstDueDate.value,
    };
  }
  return {
    ...common,
    rate: Number(fields.rate.value),
    rateUnit: fields.rateUnit.value,
    statementDay: Number(fields.statementDay.value),
    dueDay: Number(fields.dueDay.value),
    endDate: fields.endDate.value,
    minPrincipalPct: Number(fields.minPrincipalPct.value),
  };
};

form.addEventListener("change", showTypeFields);
form.addEventListener("input", checkInstallment);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  fields.name.value = fields.name.value.trim();
  if (!isValid(form)) return;
  const data = readForm();
  if (editing && causesOverpayment("sources", editing.id, data)) return;
  let id;
  const saved = await runSaving(
    event.submitter,
    async () => (id = await store.save("sources", editing?.id, data)),
    "Đã lưu nguồn.",
  );
  if (!saved) return;
  const next = afterSave;
  if (next) {
    $("#sourceModal").addEventListener("hidden.bs.modal", () => next(id, data.type), { once: true });
  }
  hideModal("#sourceModal");
});
