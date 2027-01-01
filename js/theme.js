// Chế độ sáng/tối. Tải ngay trong <head> để trang không nháy màu khi mở.
(() => {
  const root = document.documentElement;
  const saved = localStorage.getItem("theme");
  if (saved) root.dataset.bsTheme = saved;

  document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.getElementById("themeSwitch");
    toggle.checked = root.dataset.bsTheme === "dark";
    toggle.addEventListener("change", () => {
      root.dataset.bsTheme = toggle.checked ? "dark" : "light";
      localStorage.setItem("theme", root.dataset.bsTheme);
      document.dispatchEvent(new Event("themechange"));
    });
  });
})();
