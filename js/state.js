// Trạng thái dùng chung của trang, được nạp lại mỗi khi dữ liệu thay đổi.
import { isIsoDate, localToday } from "./core/dates.js";

const params = new URLSearchParams(location.search);
const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
export const isDemo = isLocal && params.has("demo");
const fixedToday = isDemo && isIsoDate(params.get("today") || "") ? params.get("today") : null;

export const store = await import(isDemo ? "./data/demo-store.js" : "./data/firebase-store.js");

export const state = {
  sources: null,
  transactions: null,
  access: null,
  user: null,
  get today() {
    return fixedToday || localToday();
  },
  get ready() {
    return Boolean(this.sources && this.transactions);
  },
  source(id) {
    return this.sources.find((source) => source.id === id);
  },
};
