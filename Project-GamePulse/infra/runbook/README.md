# Runbook hạ tầng (App phụ trách, bổ sung dần)

Ghi lại **từng bước** dựng hạ tầng để làm lại được và đưa vào báo cáo.

## Thứ tự dựng (mốc M1 – 23/11)

1. Tài khoản AWS chính (bật MFA cho root) → **bật AWS Budgets** (cảnh báo 50%, 80%) → tạo IAM user riêng cho từng thành viên (không dùng root hằng ngày). Region `us-east-1`.
2. S3 bucket (Block Public Access = ON, SSE-S3 mặc định) – thư mục `raw/`, `dumps/`; lifecycle chuyển lớp lưu trữ sau 30 ngày.
3. RDS PostgreSQL `db.t4g.micro`, Single-AZ, 20 GB, **PubliclyAccessible = No**; chạy `infra/db/01, 04, 05` (đổi mật khẩu prod trong `05_roles_grants.sql`, không dùng `*_local`).
4. EC2 2 GB RAM, Ubuntu, Docker; gắn IAM Instance Profile dùng policy tối thiểu `infra/aws/iam-ec2-s3-policy.json` (không lưu AWS access key trên máy); gắn Elastic IP.
5. Security Groups (VPC mặc định hoặc VPC riêng):
   - `sg-ec2`: Inbound `80/tcp` và `443/tcp` từ `0.0.0.0/0`; `22/tcp` **chỉ** từ IP admin (hoặc tắt hẳn và dùng AWS SSM). Outbound mặc định.
   - `sg-rds`: Inbound `5432/tcp` **chỉ** từ `sg-ec2` (Source = Security Group ID của EC2, không mở `0.0.0.0/0`).
6. HTTPS & Gateway: trỏ subdomain DuckDNS → Elastic IP; chạy `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d` (Caddy tự cấp & gia hạn TLS Let's Encrypt qua `{$DOMAIN}`).
7. CloudWatch (log, alarm EC2 + ổ đĩa) + SNS email.

## Secrets & Environment Variables

- **Local**: copy `.env.example` → `.env` (gitignored).
- **Production (EC2)**: copy `.env.prod.example` → `.env.prod`, điền mật khẩu RDS thật (`?sslmode=require`), đặt quyền `chmod 600 .env.prod`. Không commit `.env.prod`.
- **GitHub Actions Secrets** (cho `.github/workflows/deploy.yml`): `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`. GHCR dùng `GITHUB_TOKEN` mặc định.

## Truy cập RDS từ laptop (khi cần kiểm tra)

Không mở RDS ra internet. Dùng SSH tunnel hoặc SSM port forwarding qua EC2, đăng nhập bằng user chỉ đọc (`catalog_ro` / `analytics_ro`).
