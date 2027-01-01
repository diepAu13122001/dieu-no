// Dùng chung cho các form: ô nhập tiền, kiểm tra dữ liệu và mở modal.
import { moneyInputText, parseMoney } from "../ui/format.js";

const MAX_MONEY = 1e12;

document.addEventListener("input", ({ target }) => {
  if (target.matches("[data-money]")) target.value = moneyInputText(Math.min(parseMoney(target.value), MAX_MONEY));
});

export const fill = (form, values) =>
  Object.entries(values).forEach(([name, value]) => {
    const field = form.elements[name];
    if (field) field.value = field.dataset?.money === undefined ? (value ?? "") : moneyInputText(value);
  });

export const resetForm = (form) => {
  form.reset();
  form.classList.remove("was-validated");
};

export const isValid = (form) => {
  form.classList.add("was-validated");
  if (form.checkValidity()) return true;
  form.querySelector("input:invalid, select:invalid, textarea:invalid")?.focus();
  return false;
};

export const showModal = (id) => bootstrap.Modal.getOrCreateInstance(id).show();
export const hideModal = (id) => bootstrap.Modal.getOrCreateInstance(id).hide();

// Bootstrap không hỗ trợ hai modal chồng nhau nên phải đóng modal này rồi mới mở modal kia.
export const switchModal = (from, openNext) => {
  document.querySelector(from).addEventListener("hidden.bs.modal", openNext, { once: true });
  hideModal(from);
};
