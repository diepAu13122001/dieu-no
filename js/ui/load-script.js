// Nạp thư viện ngoài khi thật sự cần, mỗi thư viện một lần.
const loading = new Map();

export const loadScript = (src) => {
  if (!loading.has(src)) {
    loading.set(
      src,
      new Promise((resolve, reject) => {
        const script = Object.assign(document.createElement("script"), { src, onload: resolve });
        script.onerror = () => {
          loading.delete(src);
          reject(new Error(`Không tải được ${src}`));
        };
        document.head.append(script);
      }),
    );
  }
  return loading.get(src);
};
