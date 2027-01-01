// Thông báo, hộp xác nhận, trạng thái nút và khung chờ, đều dùng component của Bootstrap.
import { html } from "./format.js";

export const $ = (selector, root = document) => root.querySelector(selector);

export const toast = (message, color = "success") => {
  const element = $("#toast");
  element.className = `toast align-items-center border-0 text-bg-${color}`;
  $(".toast-body", element).textContent = message;
  bootstrap.Toast.getOrCreateInstance(element).show();
};

const errorText = (error) => {
  console.error(error);
  if (error.code === "permission-denied") return "Tài khoản này không có quyền thực hiện.";
  return "Có lỗi khi kết nối dữ liệu, hãy thử lại.";
};

export const confirmDelete = (message) =>
  new Promise((resolve) => {
    const element = $("#confirmModal");
    const button = $("#confirmButton");
    let accepted = false;
    $("#confirmText").textContent = message;
    button.onclick = () => {
      accepted = true;
      bootstrap.Modal.getInstance(element).hide();
    };
    element.addEventListener("hidden.bs.modal", () => resolve(accepted), { once: true });
    bootstrap.Modal.getOrCreateInstance(element).show();
  });

// Khóa nút trong lúc lưu để không gửi hai lần. Trả về true nếu thành công.
export const runSaving = async (button, task, success) => {
  if (!navigator.onLine) {
    toast("Bạn đang mất mạng, chưa lưu được.", "danger");
    return false;
  }
  const label = button?.innerHTML;
  if (button) {
    button.disabled = true;
    button.innerHTML = '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Đang lưu';
  }
  try {
    await task();
    toast(success);
    return true;
  } catch (error) {
    toast(errorText(error), "danger");
    return false;
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = label;
    }
  }
};

export const placeholders = (count = 3) =>
  html`${Array.from(
    { length: count },
    () => html`<div class="card mb-3" aria-hidden="true">
      <div class="card-body placeholder-glow">
        <span class="placeholder col-5 mb-2"></span>
        <span class="placeholder placeholder-lg col-8 mb-2"></span>
        <span class="placeholder col-12"></span>
      </div>
    </div>`,
  )}`;

export const emptyState = (icon, text, action) =>
  html`<div class="text-center text-body-secondary py-5">
    <i class="fa-solid ${icon} fs-1 mb-3"></i>
    <p class="mb-3">${text}</p>
    ${action}
  </div>`;
