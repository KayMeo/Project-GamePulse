# Tổng quan thay đổi Security & DevOps – Project-GamePulse

## 1. Các thay đổi trong repository

### AWS IAM, VPC, Security Groups, Secrets
- `infra/aws/iam-ec2-s3-policy.json`: Policy IAM tối thiểu (least privilege) cho EC2 Instance Profile, chỉ cấp `s3:ListBucket` và `s3:GetObject`/`s3:PutObject` trong `raw/*` và `dumps/*`.
- `infra/runbook/README.md`: Bổ sung hướng dẫn cụ thể cho IAM, `sg-ec2` (80/443 public, SSH 22 giới hạn IP hoặc dùng SSM), `sg-rds` (5432 chỉ mở cho `sg-ec2`, không public), HTTPS tự động qua Caddy, và quy trình quản lý secrets.
- `.env.prod.example`: File mẫu biến môi trường cho production (bắt buộc `sslmode=require` khi kết nối RDS).
- `.gitignore`: Thêm `!.env.prod.example` để track file mẫu nhưng vẫn chặn `.env` và `.env.*`.

### API Rate Limiting, CORS, Security Headers
- `gateway/Caddyfile`: Bổ sung `Strict-Transport-Security`, `Permissions-Policy`, và `-Server` (bên cạnh `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` đã có).
- `services/catalog/src/middleware/security.ts`: Middleware không thêm dependency ngoài gồm security headers, CORS theo allow-list `CORS_ORIGIN`, và rate limiter theo IP (mặc định 120 req/phút, bỏ qua `/health`, trả `429` theo chuẩn `{ error: { code, message, requestId } }`).
- `services/catalog/src/config/env.ts`: Thêm biến tùy chọn `CORS_ORIGIN` và `RATE_LIMIT_MAX` (mặc định `120`).
- `services/catalog/src/app.ts`: Tắt `x-powered-by`, bật `trust proxy`, giới hạn body `64kb`, gắn middleware security/CORS/rate limit.
- `services/catalog/tests/unit/security.test.ts`: Unit test kiểm tra security headers, CORS allow-list, và rate limit `429` + bỏ qua `/health`.

### Docker Deployment & GitHub Actions CI/CD
- `.dockerignore`: Loại trừ `.git`, `.env*`, `node_modules`, `dist`, `.venv`, `__pycache__` khỏi build context.
- `services/catalog/Dockerfile`: Multi-stage build Node 22-alpine, prune devDependencies, chạy dưới `USER node`.
- `gateway/Dockerfile`: Multi-stage build frontend (`vite build`) và đóng gói vào `caddy:2-alpine` cùng `gateway/Caddyfile`.
- `docker-compose.prod.yml`: Chạy `gateway` (80/443) và `catalog` (internal network, `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges`, `healthcheck`).
- `.github/workflows/ci-pipeline.yml`: Lint (`ruff`), test (`pytest`), quét lỗ hổng Python (`pip-audit`) khi `pipeline/**` hoặc `dbt/**` thay đổi.
- `.github/workflows/ci-services.yml`: Quét `npm audit --omit=dev --audit-level=high`, build, và chạy unit test cho `services/catalog` khi `services/**` thay đổi.
- `.github/workflows/ci-frontend.yml`: Quét `npm audit --omit=dev --audit-level=high` và build `frontend` khi `frontend/**` thay đổi.
- `.github/workflows/deploy.yml`: Build & push image lên GHCR (`ghcr.io`) và SSH vào EC2 để `pull` + `up -d` khi push lên `main`.
- `.github/dependabot.yml`: Tự động kiểm tra cập nhật/lỗ hổng hàng tuần cho `npm`, `pip`, `github-actions`, và `docker`.

---

## 2. Các yếu tố ngoài repository cần chuẩn bị để chạy thật

1. **AWS Console**:
   - Bật MFA cho tài khoản root, thiết lập AWS Budgets (cảnh báo 50%, 80%).
   - Tạo S3 bucket private (Block Public Access = ON, lifecycle 30 ngày), thay `YOUR_GAMEPULSE_BUCKET` trong `infra/aws/iam-ec2-s3-policy.json` thành tên bucket thật và gắn vào EC2 Instance Profile.
   - Tạo RDS PostgreSQL (`PubliclyAccessible = No`), đổi mật khẩu thật thay cho mật khẩu `*_local` trong `infra/db/05_roles_grants.sql`.
   - Cấu hình `sg-ec2` và `sg-rds` đúng theo `infra/runbook/README.md`.
2. **Domain & DNS**:
   - Trỏ subdomain (ví dụ DuckDNS) về Elastic IP của EC2 để Caddy cấp chứng chỉ HTTPS Let's Encrypt.
3. **Trên máy EC2**:
   - Cài Docker + Docker Compose, clone repo về `~/Project-GamePulse`.
   - Tạo file `.env.prod` từ `.env.prod.example`, điền `GHCR_OWNER`, `DOMAIN`, `DATABASE_URL_CATALOG`, và chạy `chmod 600 .env.prod`.
4. **Trên GitHub Repository (Settings → Secrets and variables → Actions)**:
   - Thêm 3 secrets cho `deploy.yml`: `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`.
   - Đảm bảo GitHub Actions có quyền ghi Packages (GHCR) nếu repo dùng org/settings hạn chế.
5. **Kiểm tra chưa thực hiện ở máy local**:
   - `tsc`, `vitest`, `docker build`, và `pip-audit` chưa được chạy tại local do chưa cài `node_modules`/Python env; cần kiểm tra qua GitHub Actions khi push/PR.
   - `services/analytics` hiện chưa có `server.ts` và `Dockerfile`, nên chưa đưa vào `docker-compose.prod.yml` và `deploy.yml`.
