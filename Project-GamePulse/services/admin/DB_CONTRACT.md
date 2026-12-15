# Database contract: Admin ↔ Pipeline

> **Chưa tích hợp:** phía pipeline (Python) chưa đọc/ghi các bảng này. Tài liệu để người phụ trách Pipeline làm sau.

Schema định nghĩa trong [`infra/db/06_admin.sql`](../../infra/db/06_admin.sql). Kết nối bằng user `pipeline`.
Đổi tên / xoá cột / đổi kiểu là thay đổi phá vỡ, phải báo trước.

## 1. Tracked Games – `admin.tracked_game`

Pipeline **chỉ đọc**. Admin Dashboard ghi.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `steam_appid` | integer, PK | |
| `name` | text | Tên nhập tay, chỉ để hiển thị |
| `tracking_group` | text | `top_reviews` \| `new_release` |
| `tracked_since` | date | Ngày thêm vào danh sách |
| `is_active` | boolean | `false` = ngừng thu thập, **không xoá** lịch sử |
| `updated_at`, `updated_by` | timestamptz, text | |

```sql
SELECT steam_appid, name, tracking_group, tracked_since
FROM admin.tracked_game
WHERE is_active;
```

Lưu ý khi tích hợp:

- Bảng ban đầu **rỗng**. Nạp một lần bằng `npm run admin -w services/admin -- import-tracked` (chép từ `core.dim_game`) sau khi pipeline đã nạp game.
- Cần thống nhất bảng này thay cho `dbt/seeds/tracked_games.csv`, tránh hai nguồn khác nhau.
- `is_active` ở đây không tự cập nhật `core.dim_game.is_active`; dbt cần lấy giá trị từ bảng này nếu muốn đồng bộ.

## 2. Pipeline Retry – `admin.retry_request`

Admin Dashboard tạo dòng `pending`. Pipeline đọc và **chỉ được cập nhật** `status`, `started_at`, `finished_at`, `new_run_id`, `message`.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `request_id` | bigint, PK | |
| `run_id` | uuid | Run lỗi trong `ops.pipeline_run` |
| `flow_name`, `source` | text | Chép từ run lỗi |
| `requested_by`, `requested_at` | text, timestamptz | |
| `status` | text | `pending` → `running` → `done` \| `failed` |
| `started_at`, `finished_at` | timestamptz | Worker ghi |
| `new_run_id` | uuid | `run_id` của lần chạy lại |
| `message` | text | Lý do lỗi, hiển thị trên dashboard. **Không ghi secret** |

Mỗi `run_id` có tối đa một yêu cầu `pending` / `running`.

### Nhận yêu cầu (an toàn khi có nhiều worker)

```sql
UPDATE admin.retry_request
SET status = 'running', started_at = now()
WHERE request_id = (
  SELECT request_id FROM admin.retry_request
  WHERE status = 'pending'
  ORDER BY request_id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING request_id, run_id, flow_name, source;
```

Không trả dòng nào = không có việc.

### Ghi kết quả

```sql
UPDATE admin.retry_request
SET status = %(status)s, finished_at = now(), new_run_id = %(new_run_id)s, message = %(message)s
WHERE request_id = %(request_id)s AND status = 'running';
```

### Yêu cầu với worker

- Chỉ chạy `flow_name` nằm trong danh sách cho phép của worker.
- Flow phải idempotent; lần chạy lại ghi một dòng mới trong `ops.pipeline_run`.
- Khi khởi động lại, đánh dấu `failed` các yêu cầu `running` bị bỏ dở, nếu không run đó không thể yêu cầu lại:

```sql
UPDATE admin.retry_request
SET status = 'failed', finished_at = now(), message = 'Worker restarted'
WHERE status = 'running';   -- chỉ đúng khi chạy 1 worker
```

Run cũ vẫn giữ `status = 'failed'` trong `ops.pipeline_run`, nên sau khi yêu cầu kết thúc vẫn có thể bấm Retry lần nữa.
