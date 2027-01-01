// Chủ tài khoản quản lý danh sách email được xem và sửa.
import { state, store } from "../state.js";
import { onAction } from "./actions.js";
import { $, runSaving } from "./feedback.js";
import { html } from "./format.js";

const renderMembers = () => {
  const { owner, members } = state.access;
  $("#memberList").innerHTML = html`<li class="list-group-item text-break">${owner} (chủ)</li>
    ${members.map(
      (email) => html`<li class="list-group-item d-flex align-items-center gap-2">
        <span class="me-auto text-break">${email}</span>
        <button type="button" class="btn btn-sm btn-outline-danger" data-action="remove-member" data-email="${email}"
          aria-label="Gỡ ${email}"><i class="fa-solid fa-trash"></i></button>
      </li>`,
    )}`;
};

const saveMembers = async (button, members, message) => {
  const saved = await runSaving(button, () => store.saveMembers(members), message);
  if (saved) {
    state.access = { ...state.access, members };
    renderMembers();
  }
  return saved;
};

onAction("open-share", () => {
  renderMembers();
  bootstrap.Modal.getOrCreateInstance("#shareModal").show();
});
onAction("remove-member", (button) =>
  saveMembers(button, state.access.members.filter((m) => m !== button.dataset.email), "Đã gỡ quyền."),
);
$("#shareForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("#memberEmail").value.trim().toLowerCase();
  const members = [...new Set([...state.access.members, email])].filter((m) => m !== state.access.owner);
  if (await saveMembers(event.submitter, members, "Đã thêm quyền.")) event.target.reset();
});
