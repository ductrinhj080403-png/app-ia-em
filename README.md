# app-ia-em — Sổ đi ỉa

Web app đếm số lần đi ỉa: đăng nhập bằng Google hoặc email, ghi từng lần (kèm loại phân theo thang Bristol), xem thống kê, lịch tháng và phần chẩn đoán tham khảo theo hình dạng và số lần, gửi link mời để hai người chung sổ.

## Tình trạng

Web: https://ductrinhj080403-png.github.io/app-ia-em/

Trang đã nối với project Firebase `dem-di-e-60463` và đăng ký được.

Đã kiểm tra trên trình giả lập Firebase. Trên Firebase thật đã kiểm tra đăng nhập email và các quy tắc đọc ghi cơ bản. Chưa bấm thử nút Google và chưa thử trên điện thoại thật.

Giới hạn hiện tại:

- Link mời dùng được nhiều lần. Ai có link đều vào chung sổ và xem được toàn bộ nhật ký của bạn. Chung sổ xong, hoặc khi người kia tự ngừng chia sẻ, nên bấm **Đổi link mời**.
- Chưa có chức năng xóa tài khoản.
- Phần chẩn đoán coi như bạn đã ghi đủ mọi lần, và chỉ để tham khảo.

## Trong repo

| Đường dẫn | Nội dung |
| --- | --- |
| `public/` | Web app (HTML, CSS, JavaScript thuần), đây là phần đưa lên mạng |
| `public/diagnose.js` | Quy tắc đánh giá loại phân và số lần (tham khảo, không phải chẩn đoán y khoa) |
| `public/open-external.js` | Chuyển link bấm trong Zalo, Messenger... ra trình duyệt ngoài (Android tự động, iPhone bằng nút) |
| `firestore.rules` | Luật bảo mật: ai đọc và ghi được gì |
| `tests/` | Kiểm tra quy tắc đánh giá, luật bảo mật và luồng chung sổ trên trình giả lập |
| `claude-artifact/` | Bản đầu tiên chạy trên claude.ai, không có chung sổ |

## Cài đặt Firebase

1. Tạo project tại console.firebase.google.com.
2. Authentication → Sign-in method: bật **Google** và **Email/Password**.
3. Firestore Database → Create database (`asia-southeast1`, production mode) → tab Rules: dán nội dung `firestore.rules` → Publish.
4. Project settings → Your apps → `</>`: đăng ký web app, dán `firebaseConfig` vào `public/config.js` thay cho `null`.
5. Authentication → Settings → Authorized domains: thêm `ductrinhj080403-png.github.io`.

`firebaseConfig` của web được phép công khai. Đừng bao giờ commit file service account hay mật khẩu.

## Cập nhật trang web

GitHub Pages lấy trang từ nhánh `gh-pages`, là bản sao của thư mục `public/`. Sau khi sửa và commit trên `main`:

```
git fetch origin gh-pages
git push origin "$(git commit-tree HEAD:public -p FETCH_HEAD -m 'Publish'):refs/heads/gh-pages"
```

## Kiểm tra

Cần Node, Java 21 trở lên và Chromium cho Playwright (`npx playwright install chromium`).

```
npm install
npm test
```
