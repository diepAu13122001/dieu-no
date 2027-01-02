// Định dạng tiền, ngày và chuỗi HTML an toàn.
const moneyFormat = new Intl.NumberFormat("vi-VN");
const shortFormat = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });

export const money = (value) => `${moneyFormat.format(Math.round(value))} ₫`;
export const shortMoney = (value) => shortFormat.format(value);
export const dateText = (iso) => iso.split("-").reverse().join("/");
export const monthText = (month) => month.split("-").reverse().join("/");

export const SERIES = 8; // số màu --series-* trong style.css
export const sourceTitle = ({ provider, name }) => (provider ? `${provider} · ${name}` : name);

class SafeHtml extends String {}
const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const toHtml = (value) => {
  if (value instanceof SafeHtml) return value;
  if (Array.isArray(value)) return value.map(toHtml).join("");
  if (value === null || value === undefined || value === false) return "";
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
};

// Mọi giá trị chèn vào html`...` đều được escape, trừ kết quả của một html`...` khác.
export const html = (strings, ...values) =>
  new SafeHtml(strings.reduce((out, text, i) => out + toHtml(values[i - 1]) + text));

export const parseMoney = (text) => Number(String(text).replace(/\D/g, "")) || 0;
export const moneyInputText = (value) => (value ? moneyFormat.format(value) : "");
