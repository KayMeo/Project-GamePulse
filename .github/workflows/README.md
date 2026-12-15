# CI/CD (App phụ trách)

Workflow dự kiến – mỗi workflow chỉ chạy khi thư mục tương ứng thay đổi (`paths:`):

| File | Kích hoạt khi đổi | Việc |
|---|---|---|
| `ci-pipeline.yml` | `pipeline/**`, `dbt/**` | ruff + pytest; `dbt build` trên Postgres service container |
| `ci-services.yml` | `services/**` | typecheck + test từng service |
| `ci-frontend.yml` | `frontend/**` | lint + build |
| `deploy.yml` | push lên `main` | build image → GHCR → SSH/SSM vào EC2 `docker compose pull && up -d` |

Secret lưu trong GitHub Actions secrets, không ghi vào file.
