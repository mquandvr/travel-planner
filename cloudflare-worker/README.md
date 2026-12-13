# Cloudflare Worker Proxy cho Du Hí (Firebase Realtime Database)

Lớp trung gian này giữ toàn bộ thông tin nhạy cảm của Firebase (`FIREBASE_DB_URL`, `FIREBASE_AUTH_SECRET`) ở phía **Cloudflare Secrets** (không bao giờ lộ ra frontend hay GitHub Pages) và chỉ cho phép các domain nằm trong `ALLOWED_ORIGINS` gọi tới.

## Triển khai trong 4 bước

1. Đăng nhập Cloudflare Wrangler:
   ```bash
   cd cloudflare-worker
   npx wrangler login
   ```
2. Lưu bí mật Firebase trên Cloudflare (không lưu trong git):
   ```bash
   npx wrangler secret put FIREBASE_DB_URL
   # Nhập ví dụ: https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app

   npx wrangler secret put FIREBASE_AUTH_SECRET
   # Nhập Database Secret hoặc Auth Token của Firebase (có thể để trống nếu rules đã cấu hình riêng)
   ```
   *(Tùy chọn tăng cường chống giả mạo Origin qua curl)*:
   ```bash
   npx wrangler secret put SYNC_API_KEY
   ```
3. Deploy Worker:
   ```bash
   npx wrangler deploy
   ```
   Cloudflare sẽ trả về URL dạng `https://du-hi-cloud-proxy.<subdomain>.workers.dev`.
4. Gắn URL công khai này vào GitHub Repository Variables (không phải Secret vì URL proxy là endpoint công khai đã có whitelist):
   - Vào **GitHub Repo → Settings → Secrets and variables → Actions → Variables → New repository variable**
   - Name: `CLOUD_PROXY_URL`
   - Value: `https://du-hi-cloud-proxy.<subdomain>.workers.dev`
   - Chạy lại GitHub Actions `Deploy dist-web to GitHub Pages`: ứng dụng sẽ tự kết nối mà người dùng không cần nhập tay Firebase URL.
