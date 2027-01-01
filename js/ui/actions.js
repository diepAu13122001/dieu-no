// Nút có data-action="ten" sẽ gọi hàm đăng ký cùng tên, kể cả nút được vẽ lại sau này.
const handlers = {};
export const onAction = (name, handler) => (handlers[name] = handler);

document.addEventListener("click", (event) => {
  const element = event.target.closest("[data-action]");
  if (element) handlers[element.dataset.action]?.(element);
});
