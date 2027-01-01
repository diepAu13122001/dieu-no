// Trang Analytics: thống kê, dự kiến hết nợ và hai biểu đồ (Bootstrap không có biểu đồ nên dùng Chart.js).
import { allStates, sum } from "../core/debt.js";
import { forecast, monthlyTotals } from "../core/statistics.js";
import { state } from "../state.js";
import { $, toast } from "./feedback.js";
import { html, money, monthText, shortMoney } from "./format.js";
import { loadScript } from "./load-script.js";

const CHART_JS = "https://cdn.jsdelivr.net/npm/chart.js@4.6.4/dist/chart.umd.min.js";
const MAX_SLICES = 7;
const PALETTE = {
  light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
  dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
};
const charts = {};

const stat = (label, value, detail) =>
  html`<div class="col-md-4">
    <div class="card h-100">
      <div class="card-body">
        <h2 class="h6 text-body-secondary">${label}</h2>
        <p class="h4 mb-1">${value}</p>
        <small class="text-body-secondary">${detail}</small>
      </div>
    </div>
  </div>`;

const forecastStat = (result) => {
  if (result.months === 0) return stat("Dự kiến hết nợ", "Đã hết nợ", "Không còn khoản nào.");
  if (!result.average) return stat("Dự kiến hết nợ", "Chưa tính được", "Chưa có khoản trả nào trong các tháng trước. Tháng này được tính khi kết thúc tháng.");
  if (result.shrinking) return stat("Dự kiến hết nợ", "Hơn 50 năm", "Mức trả trung bình quá thấp so với số nợ.");
  if (!result.months) return stat("Dự kiến hết nợ", "Chưa thể hết nợ", "Mức trả trung bình chưa đủ bù tiền lãi.");
  return stat("Dự kiến hết nợ", `Tháng ${monthText(result.endMonth)}`, `Còn khoảng ${result.months} tháng nếu giữ mức trả này.`);
};

const renderStats = (states) => {
  const { sources, transactions, today } = state;
  const result = forecast(states, sources, transactions, today);
  const interestPaid = sum(states, (s) => sum(Object.values(s.splits), (split) => split.interest));
  $("#analyticsStats").innerHTML = html`<div class="row g-3 mb-3">
    ${stat("Trả trung bình mỗi tháng", money(result.average), `Dựa trên ${result.basis} tháng gần nhất.`)}
    ${forecastStat(result)}
    ${stat("Tiền lãi đã trả", money(interestPaid), result.months ? `Dự kiến phát sinh thêm ${money(result.interest)}.` : "Tính trên mọi nguồn.")}
  </div>`;
};

const pieData = (states) => {
  const ranked = states
    .reduce((groups, { source, borrowed }) => {
      const name = source.provider || source.name;
      const group = groups.find((g) => g.name === name);
      if (group) group.value += borrowed;
      else groups.push({ name, value: borrowed, index: groups.length });
      return groups;
    }, [])
    .filter((s) => s.value > 0);
  if (ranked.length <= MAX_SLICES + 1) return ranked;
  const top = [...ranked].sort((a, b) => b.value - a.value).slice(0, MAX_SLICES);
  return [...top, { name: "Khác", value: sum(ranked, (s) => s.value) - sum(top, (s) => s.value), index: MAX_SLICES }];
};

const draw = (id, config) => {
  charts[id]?.destroy();
  charts[id] = new Chart($(`#${id}`), config);
};

const renderCharts = async (states) => {
  await loadScript(CHART_JS);
  const styles = getComputedStyle(document.documentElement);
  const color = (name) => styles.getPropertyValue(name).trim();
  const palette = PALETTE[document.documentElement.dataset.bsTheme] || PALETTE.light;
  const surface = color("--bs-body-bg");
  Chart.defaults.color = color("--bs-body-color");
  Chart.defaults.borderColor = color("--bs-border-color-translucent");
  Chart.defaults.font.family = "Roboto, sans-serif";

  const months = monthlyTotals(state.sources, state.transactions, state.today);
  const bars = (label, key, index) => ({
    label,
    data: months.map((m) => m[key]),
    backgroundColor: palette[index],
    borderRadius: 4,
    maxBarThickness: 24,
  });
  draw("monthlyChart", {
    type: "bar",
    data: { labels: months.map((m) => monthText(m.month)), datasets: [bars("Đã trả", "repaid", 0), bars("Mượn thêm", "borrowed", 1)] },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: shortMoney } } },
      plugins: { tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${money(c.raw)}` } } },
    },
  });

  const slices = pieData(states);
  const total = sum(slices, (s) => s.value);
  const share = (value) => `${Math.round((value / total) * 100)}%`;
  draw("sourceChart", {
    type: "doughnut",
    data: {
      labels: slices.map((s) => `${s.name} (${share(s.value)})`),
      datasets: [{ data: slices.map((s) => s.value), backgroundColor: slices.map((s) => palette[s.index % palette.length]), borderColor: surface, borderWidth: 2 }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { label: (c) => money(c.raw) } } },
    },
  });
};

// Biểu đồ cần khung đang hiện để đo kích thước, nên chỉ vẽ khi trang Analytics mở.
export const renderAnalytics = () => {
  if (!state.ready) return;
  const states = allStates(state.sources, state.transactions, state.today);
  renderStats(states);
  if ($("#analytics").classList.contains("active")) {
    renderCharts(states).catch(() => toast("Không tải được biểu đồ.", "danger"));
  }
};

document.addEventListener("themechange", renderAnalytics);
$('[data-bs-target="#analytics"]').addEventListener("shown.bs.tab", renderAnalytics);
