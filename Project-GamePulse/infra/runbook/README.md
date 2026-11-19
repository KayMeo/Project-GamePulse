# Runbook hạ tầng (App phụ trách, bổ sung dần)

Ghi lại **từng bước** dựng hạ tầng để làm lại được và đưa vào báo cáo.

## Thứ tự dựng (mốc M1 – 23/11)

1. Tài khoản AWS chính → **bật AWS Budgets** (cảnh báo 50%, 80%) → IAM user cho thành viên còn lại. Region `us-east-1`.
2. S3 bucket (private) – thư mục `raw/`, `dumps/`; lifecycle chuyển lớp lưu trữ sau 30 ngày.
3. RDS PostgreSQL `db.t4g.micro`, Single-AZ, 20 GB, **không public**; chạy `infra/db/01, 04, 05` (bảng core/marts do dbt tạo trên prod).
4. EC2 2 GB RAM (kiểm tra loại máy được phép trên Free plan), Ubuntu, Docker; IAM role truy cập S3; Elastic IP; security group chỉ mở 80/443 (+ SSH giới hạn IP hoặc SSM).
5. Security group RDS: chỉ cho phép từ security group của EC2.
6. Subdomain miễn phí (DuckDNS) → Elastic IP; Caddy với `gateway/Caddyfile`, biến `DOMAIN`.
7. CloudWatch (log, alarm EC2 + ổ đĩa) + SNS email.

## Truy cập RDS từ laptop (khi cần kiểm tra)

Không mở RDS ra internet. Dùng SSH tunnel hoặc SSM port forwarding qua EC2, đăng nhập bằng user chỉ đọc.
