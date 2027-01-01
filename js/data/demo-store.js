// Kho dữ liệu thử chạy trong localStorage, chỉ bật trên localhost với ?demo. Cùng giao diện với firebase-store.js.
const KEY = "dieu-no-demo";
const listeners = {};
const read = () => JSON.parse(localStorage.getItem(KEY) || '{"sources":{},"transactions":{}}');
const listOf = (name) => Object.entries(read()[name]).map(([id, data]) => ({ ...data, id }));

const write = (name, change) => {
  const data = read();
  change(data[name]);
  localStorage.setItem(KEY, JSON.stringify(data));
  listeners[name]?.(listOf(name));
};

export const onUser = (callback) => callback({ email: "demo@example.com", displayName: "Demo" });
export const signIn = async () => {};
export const signOut = async () => location.reload();
export const loadAccess = async () => ({ owner: "demo@example.com", members: [] });
export const saveMembers = async () => {};

export const subscribe = (name, onData) => {
  listeners[name] = onData;
  setTimeout(() => onData(listOf(name)), 300);
  return () => delete listeners[name];
};

export const save = async (name, id, data) => {
  const key = id || crypto.randomUUID();
  write(name, (items) => (items[key] = data));
  return key;
};
export const remove = async (name, id) => write(name, (items) => delete items[id]);
