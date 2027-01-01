// Điểm khởi động: đăng nhập, nạp dữ liệu và vẽ lại các trang khi dữ liệu thay đổi.
import { openBorrowForm } from "./forms/borrow-form.js";
import { prepareRepayForm } from "./forms/repay-form.js";
import { state, store } from "./state.js";
import { onAction } from "./ui/actions.js";
import { renderAnalytics } from "./ui/analytics.js";
import { renderDashboard } from "./ui/dashboard.js";
import "./ui/export.js";
import { $, placeholders, toast } from "./ui/feedback.js";
import { renderHistory } from "./ui/history.js";
import "./ui/share.js";
import { renderSources } from "./ui/sources.js";

const COLLECTIONS = ["sources", "transactions"];
let unsubscribe = [];

const showPlaceholders = () =>
  ["#dashboard", "#sources", "#analyticsStats", "#historyTable"].forEach(
    (id) => ($(id).innerHTML = placeholders()),
  );

const showLogin = (message) => {
  $("#loginView").classList.remove("d-none");
  $("#appView").classList.add("d-none");
  $("#loginMessage").textContent = message;
};

const render = () => {
  if (!state.ready) return;
  renderDashboard();
  renderSources();
  renderAnalytics();
  renderHistory();
  $("#addButton").classList.remove("d-none");
};

const loadData = () => {
  unsubscribe = COLLECTIONS.map((name) =>
    store.subscribe(
      name,
      (items) => {
        state[name] = items.sort((a, b) => a.createdAt - b.createdAt);
        render();
      },
      (error) => {
        console.error(error);
        toast("Mất kết nối dữ liệu, hãy tải lại trang.", "danger");
      },
    ),
  );
};

const clearData = () => {
  unsubscribe.forEach((stop) => stop());
  unsubscribe = [];
  COLLECTIONS.forEach((name) => (state[name] = null));
  state.access = null;
  $("#addButton").classList.add("d-none");
  showPlaceholders();
};

showPlaceholders();

store.onUser(async (user) => {
  clearData();
  state.user = user;
  $("#account").classList.toggle("d-none", !user);
  $("#shareButton").classList.add("d-none");
  if (!user) return showLogin("Đăng nhập Google để xem và cập nhật.");

  $("#accountEmail").textContent = user.email;
  $("#loginView").classList.add("d-none");
  $("#appView").classList.remove("d-none");
  try {
    const access = await store.loadAccess(user);
    if (state.user !== user) return;
    state.access = access;
    $("#shareButton").classList.toggle("d-none", access.owner !== user.email.toLowerCase());
    loadData();
  } catch (error) {
    console.error(error);
    showLogin(
      error.code === "permission-denied"
        ? `${user.email} chưa được cấp quyền. Hãy nhờ chủ trang thêm email này, hoặc đăng nhập tài khoản khác.`
        : "Không kết nối được dữ liệu. Hãy kiểm tra mạng rồi tải lại trang.",
    );
  }
});

onAction("sign-in", async (button) => {
  button.disabled = true;
  try {
    await store.signIn();
  } catch (error) {
    if (!["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(error.code)) {
      console.error(error);
      toast(error.code === "auth/popup-blocked" ? "Trình duyệt đã chặn cửa sổ đăng nhập." : "Không đăng nhập được.", "danger");
    }
  } finally {
    button.disabled = false;
  }
});
onAction("sign-out", () => store.signOut());
onAction("open-add", () => {
  prepareRepayForm();
  openBorrowForm();
});

// Giữ trang đang xem trên địa chỉ và đóng menu mobile sau khi chọn.
$("#mainNav").addEventListener("shown.bs.tab", ({ target }) => {
  history.replaceState(null, "", target.dataset.bsTarget);
  scrollTo(0, 0);
});
$("#mainNav").addEventListener("click", () => bootstrap.Offcanvas.getInstance("#sidebar")?.hide());
const startTab = [...document.querySelectorAll("#mainNav [data-bs-target]")].find(
  (button) => button.dataset.bsTarget === location.hash,
);
if (startTab) bootstrap.Tab.getOrCreateInstance(startTab).show();
