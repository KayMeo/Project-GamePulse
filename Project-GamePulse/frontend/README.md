# frontend (App)

Vue 3 + Vite + TypeScript + Vue Router + Pinia + ECharts (`vue-echarts`). Giao diện **tiếng Anh**.

## Khởi tạo (lần đầu)

1. Chạy trong `frontend/`:

   ```bash
   npm create vue@latest .
   ```

   Chọn: TypeScript, Vue Router, Pinia, Vitest, ESLint, Prettier. Nếu công cụ hỏi ghi đè thư mục không rỗng, sao lưu file README này trước (nội dung cấu trúc bên dưới cũng có trong `docs/kien-truc-he-thong.md`, mục 13.3).

2. Thêm `"frontend"` vào `workspaces` trong `package.json` ở thư mục gốc.
3. Cài thêm: `npm i -w frontend echarts vue-echarts` và thư viện UI đã chọn (miễn phí).
4. Trong `vite.config.ts`, proxy `/api/catalog` → `http://localhost:3001` (gỡ prefix) và `/api/analytics` → `http://localhost:3002` (gỡ prefix).

## Cấu trúc `src/` cần tạo

```
src/
├── router/index.ts            # 6 route: /, /games, /games/:id, /compare, /analytics, /data-sources
├── api/                       # http.ts, catalog.api.ts, analytics.api.ts, generated/ (kiểu từ openapi.json)
├── stores/                    # Pinia: filters, compare
├── pages/                     # HomePage, DiscoveryPage, GameDetailPage, ComparePage, AnalyticsPage, DataSourcesPage
├── components/
│   ├── layout/                # Header, Sidebar, Footer (ghi công nguồn dữ liệu)
│   ├── charts/                # BaseChart + các biểu đồ cụ thể
│   ├── game/                  # GameCard, GameTable, FilterPanel, ReviewSummary
│   └── common/                # MetricSourceBadge, LoadingState, EmptyState, ErrorState
├── composables/
├── utils/                     # định dạng tiền, số, ngày
└── assets/styles/
```

Quy tắc: bộ lọc nằm trên URL; mỗi trang đủ 4 trạng thái; biểu đồ giá dạng step line; biểu đồ người chơi đứt đoạn khi thiếu dữ liệu; mỗi chỉ số có badge Provided/Derived/Estimated.
