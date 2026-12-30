// Khi link được bấm bên trong Zalo, Messenger, Facebook...: mở trang bằng trình duyệt ngoài.
// Android chuyển được tự động. iPhone chỉ thử được bằng một nút, không phải ứng dụng nào cũng cho.

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Zalo|\bLine\/|Messenger|musical_ly|BytedanceWebview|TikTok|MicroMessenger|; wv\)/i;

export function externalTarget(userAgent, href, standalone = false) {
  const ios = /iPhone|iPad|iPod/.test(userAgent);
  // Trình duyệt trong app trên iPhone thường không có chữ "Safari".
  // App đã thêm vào màn hình chính cũng vậy, nhưng nó không cần chuyển.
  const inApp = !standalone && (IN_APP.test(userAgent) || (ios && !/Safari\//.test(userAgent)));
  if (!inApp || !href.startsWith("https://")) return null;
  const rest = href.slice("https://".length);
  if (/Android/.test(userAgent)) return {
    os: "android",
    url: "intent://" + rest + "#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end"
  };
  if (ios) return { os: "ios", url: "x-safari-https://" + rest };
  return null;
}

if (typeof document !== "undefined") {
  const target = externalTarget(navigator.userAgent, location.href, navigator.standalone === true);
  if (target) {
    const $ = id => document.getElementById(id);
    const link = location.href;
    $("openOutside").href = target.url;
    $("external").hidden = false;
    $("copyLink").onclick = async () => {
      try { await navigator.clipboard.writeText(link); $("copyLink").textContent = "Đã chép link"; }
      catch { $("copyLink").textContent = link; }
    };
    // Chỉ tự chuyển một lần, để bấm quay lại không bị đẩy đi tiếp.
    let tried = false;
    try { tried = sessionStorage.getItem("outside") === "1"; sessionStorage.setItem("outside", "1"); } catch { /* bộ nhớ bị chặn */ }
    // Đợi trang tải xong rồi mới chuyển: chuyển sớm sẽ làm trang ngừng tải giữa chừng.
    if (target.os === "android" && !tried) {
      const go = () => setTimeout(() => { location.href = target.url; }, 300);
      if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
    }
  }
}
