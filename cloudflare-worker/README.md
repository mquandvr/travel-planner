# Cloudflare Worker Proxy cho Du Hí (Firebase + Google OAuth2 Service Account)

Lớp trung gian này dùng **Google OAuth2 Access Token** (ký RS256 từ Service Account bằng Web Crypto API chuẩn, tự gia hạn mỗi 1 giờ) để gọi Firebase Realtime Database REST API — **không dùng legacy Database Secret**, không lộ khóa ra frontend, và chỉ cho phép domain nằm trong `ALLOWED_ORIGINS` gọi tới.

## Triển khai trong 4 bước

### Bước 1: Tạo Service Account Key trên Firebase
1. Vào **Firebase Console → Project Settings (⚙️) → Service accounts**.
2. Bấm **Generate new private key** để tải file JSON về máy (ví dụ `service-account.json`). **Không commit file này lên Git.**
3. Vào **Realtime Database → Rules** và khóa quyền truy cập công khai:
   ```json
   {
     "rules": {
       ".read": false,
       ".write": false
     }
   }
   ```
   *(Service Account có quyền Admin nên Worker vẫn đọc/ghi bình thường, còn mọi truy cập trực tiếp từ bên ngoài đều bị chặn.)*

### Bước 2: Deploy Worker lên Cloudflare
```bash
cd cloudflare-worker
npx wrangler login
npx wrangler deploy
```

### Bước 3: Lưu 2 Secrets lên Cloudflare
Giữ nguyên đúng tên 2 biến sau:
1. Link Realtime Database:
   ```bash
   npx wrangler secret put FIREBASE_DB_URL
   ```
   *(Dán URL dạng `https://<ten-project>-default-rtdb.asia-southeast1.firebasedatabase.app`)*

2. Toàn bộ nội dung file JSON Service Account (khuyên dùng lệnh pipe từ file để không bị lỗi xuống dòng):
   - **PowerShell (Windows):**
     ```powershell
     Get-Content -Raw .\service-account.json | npx wrangler secret put FIREBASE_SERVICE_ACCOUNT
     ```
   - **macOS / Linux:**
     ```bash
     npx wrangler secret put FIREBASE_SERVICE_ACCOUNT < service-account.json
     ```
   - *(Hoặc vào **Cloudflare Dashboard → Workers & Pages → `du-hi-cloud-proxy` → Settings → Variables and Secrets → Add (Type: Secret)** rồi dán nguyên nội dung file JSON vào `FIREBASE_SERVICE_ACCOUNT`.)*

### Bước 4: Gắn URL Worker vào GitHub Actions Variables
- Vào **GitHub Repo → Settings → Secrets and variables → Actions → Variables → New repository variable**
- Name: `CLOUD_PROXY_URL`
- Value: `https://du-hi-cloud-proxy.<subdomain>.workers.dev`
- Chạy lại workflow `Deploy dist-web to GitHub Pages`.
