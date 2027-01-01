// Chặn các thay đổi khiến những lần trả đã ghi vượt quá số nợ.
import { newOverpayment } from "../core/debt.js";
import { state } from "../state.js";
import { toast } from "../ui/feedback.js";
import { money, sourceTitle } from "../ui/format.js";

const replaceItem = (list, id, item) => [...list.filter((old) => old.id !== id), ...(item ? [{ ...item, id: id || "new" }] : [])];

// name: "sources" hoặc "transactions"; item = null nghĩa là xóa.
export const causesOverpayment = (name, id, item) => {
  const before = { sources: state.sources, transactions: state.transactions };
  const excess = newOverpayment(before, { ...before, [name]: replaceItem(before[name], id, item) }, state.today);
  if (!excess) return false;
  toast(
    `Chưa lưu: nguồn "${sourceTitle(excess.source)}" sẽ bị trả thừa ${money(excess.amount)}. Hãy kiểm tra các khoản trả của nguồn này trước.`,
    "danger",
  );
  return true;
};
