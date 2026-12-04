# 02 — System Architecture: ClientHub

## 1. Kiến trúc Tổng thể (High-Level Architecture)

ClientHub được thiết kế theo mô hình **Decoupled Monorepo** gồm 2 ứng dụng độc lập (`backend/` và `frontend/`), giao tiếp thông qua **Next.js Reverse Proxy (Rewrites)** ở tầng trình duyệt để dùng chung origin (`http://localhost:3000` ở dev, hoặc cùng domain ở prod).

```mermaid
flowchart LR
    Browser["Browser (Next.js Client + SSE)"]
    NextJS["Next.js 15/16 App Router (:3000)\nSSR + Rewrites (/api/v1/*)"]
    NestJS["NestJS 11 + Fastify (:4000)\nREST API + @Sse + Guards"]
    PG[("PostgreSQL 16+ (:5433)\nclienthub DB")]
    Storage[("StorageProvider\nLocal Disk / S3-R2")]

    Browser -->|"HTTP / SSE (Same-Origin Cookies)"| NextJS
    NextJS -->|"Proxy /api/v1/* + Forward Cookies"| NestJS
    NextJS -.->|"SSR Server Components fetch (Cookie header)"| NestJS
    NestJS -->|"Drizzle ORM (Pool)"| PG
    NestJS -->|"Stream Upload / Download"| Storage
```

### Lý do chọn Next.js Rewrites làm Reverse Proxy
1. **Same-Origin Cookie (`HttpOnly` + `SameSite=Lax`):** Trình duyệt gửi cookie `access_token` và `refresh_token` tự động cho mọi request `/api/v1/*` và kết nối `EventSource` (`/api/v1/notifications/stream`) mà không gặp rào cản third-party cookie của trình duyệt hiện đại.
2. **Đơn giản hóa SSR:** Server Components của Next.js đọc `cookies()` từ incoming request và chuyển tiếp header `Cookie` sang NestJS nội bộ (`http://127.0.0.1:4000/api/v1/...`).
3. **CORS dự phòng:** NestJS vẫn bật CORS với `origin: process.env.FRONTEND_URL`, `credentials: true` để hỗ trợ các trường hợp gọi trực tiếp (như Postman/Swagger hoặc health check).

---

## 2. Cơ chế Auth, Cookie & Refresh Token Queue

### 2.1. Vòng đời Token & Cookie
- **Access Token:** JWT ký bằng HS256 (hoặc RS256), TTL **15 phút**. Lưu trong cookie `ch_access_token` (`HttpOnly`, `SameSite=Lax`, `Secure` khi `NODE_ENV=production`, `Path=/`).
- **Refresh Token:** Chuỗi ngẫu nhiên 64 bytes (CSPRNG), TTL **7 ngày**. Lưu bản gốc trong cookie `ch_refresh_token` (`HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth`) và lưu **SHA-256 hash** trong bảng `refresh_tokens` kèm `family_id`, `expires_at`, `revoked_at`.
- **Refresh Token Rotation & Reuse Detection:**
  - Mỗi lần gọi `POST /api/v1/auth/refresh`, Backend kiểm tra hash trong DB.
  - Nếu token hợp lệ và chưa bị thu hồi: đánh dấu token cũ `revoked_at = now()`, tạo token mới cùng `family_id`, set bộ cookie mới.
  - Nếu token đã bị thu hồi (`revoked_at IS NOT NULL`) mà vẫn được gửi lên (dấu hiệu bị đánh cắp): **thu hồi toàn bộ token trong cùng `family_id`** ngay lập tức và trả về `401 AUTH_TOKEN_REUSED`.

### 2.2. Refresh Token Queue (Chống Race Condition ở Frontend)
Khi người dùng mở Dashboard và có 4 API gọi song song lúc `ch_access_token` vừa hết hạn, cả 4 request đều có thể nhận `401 AUTH_TOKEN_EXPIRED`. Nếu cả 4 đều gọi `/auth/refresh` cùng lúc, token rotation sẽ làm 3 request sau bị lỗi `401 AUTH_TOKEN_REUSED` và đá người dùng ra ngoài.

**Giải pháp bắt buộc trong `frontend/src/lib/api/client.ts`:**
- Duy trì một biến singleton `refreshPromise: Promise<boolean> | null = null`.
- Khi một request nhận `401` (và URL không phải `/auth/login` hay `/auth/refresh`):
  1. Nếu `refreshPromise === null`, khởi tạo `refreshPromise = fetch('/api/v1/auth/refresh', { method: 'POST' })...` và dọn về `null` trong `finally`.
  2. Các request `401` đến đồng thời sẽ `await refreshPromise` thay vì gọi `/auth/refresh` mới.
  3. Nếu refresh thành công (`true`), tự động **retry** lại request gốc đúng 1 lần.
  4. Nếu refresh thất bại (`false`), clear Zustand auth store, đóng kết nối SSE và redirect về `/login`.

### 2.3. Server Components vs Client Components
- **Server Components (SSR):** Đọc cookie bằng `await cookies()` từ `next/headers`, gọi `serverFetch()` sang `BACKEND_INTERNAL_URL` (`http://127.0.0.1:4000/api/v1`). Nếu SSR nhận `401`, redirect sang `/login` (hoặc route handler refresh nhẹ nếu cần).
- **Client Components:** Dùng TanStack Query v5 gọi qua `/api/v1/...` (Relative URL đi qua Next.js Rewrites) với `credentials: 'include'`.

---

## 3. Cơ chế File Upload & Storage Abstraction

### 3.1. Interface `StorageProvider`
Tất cả thao tác lưu trữ file phải đi qua interface `StorageProvider` (`backend/src/modules/storage/storage.interface.ts`) để chuyển đổi giữa Dev (Local Disk) và Prod (S3 / Cloudflare R2) qua biến môi trường `STORAGE_DRIVER=local|s3`:

```typescript
export interface StoredFileMeta {
  storageKey: string;
  sizeBytes: number;
  mimeType: string;
}

export interface StorageProvider {
  putObject(params: { key: string; buffer: Buffer; mimeType: string }): Promise<StoredFileMeta>;
  getObjectStream(key: string): Promise<NodeJS.ReadableStream>;
  deleteObject(key: string): Promise<void>;
}
```

### 3.2. Quy trình Bảo mật Upload
1. **Multipart streaming (Fastify):** Giới hạn `fileSize: 25 * 1024 * 1024` (25MB), tối đa 5 files/request.
2. **Kiểm tra Magic Bytes thực tế:** Dùng thư viện `file-type` đọc header bytes của buffer để xác định MIME thật. Đối chiếu với **Allowlist**:
   - Ảnh: `image/png`, `image/jpeg`, `image/webp`
   - Tài liệu: `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
   - Nén/Design: `application/zip` (chỉ khi extension `.zip` hoặc `.fig` hợp lệ)
   - Text/Code: `text/plain`, `text/markdown`, `application/json` (kiểm tra không chứa null bytes nhị phân).
   - **CẤM tuyệt đối:** `.exe`, `.sh`, `.bat`, `.js`, `.html`, `.svg` (tránh Stored XSS khi preview SVG).
3. **Chống Path Traversal:** Không bao giờ dùng tên file gốc (`originalname`) làm đường dẫn lưu trữ. Sinh `storageKey` theo format: `projects/{projectId}/deliverables/{deliverableId}/{uuid}.{safeExt}`. Khi download, trả về header `Content-Disposition: attachment; filename="..."` (hoặc `inline` chỉ cho `image/png|jpeg|webp` và `application/pdf`) kèm `X-Content-Type-Options: nosniff`.

---

## 4. Cơ chế Real-time Notifications (SSE)

### 4.1. Luồng Kết nối & Xác thực
- Endpoint: `GET /api/v1/notifications/stream` sử dụng decorator `@Sse()` của NestJS.
- Vì `EventSource` mặc định trên browser gửi cookie cùng origin, `JwtAuthGuard` đọc `ch_access_token` từ cookie để xác thực và gắn sự kiện theo `userId`.
- Backend quản lý `Map<string, Subject<MessageEvent>>` (hoặc `EventEmitter2` lọc theo `userId`).

### 4.2. Heartbeat, Reconnect & Cleanup (Chống Memory Leak)
- **Heartbeat:** Backend gửi comment/event `ping` mỗi **25 giây** để giữ kết nối không bị Nginx/Proxy/Next.js timeout.
- **Cleanup:** Khi client ngắt kết nối (`req.raw.on('close', ...)`), Observable **PHẢI** unsubscribe và xóa subscription khỏi registry nếu user không còn tab nào mở. Implement `OnModuleDestroy` để đóng toàn bộ stream khi server shutdown.
- **Auto-Reconnect ở Frontend:** Hook `useNotificationStream()` khởi tạo `EventSource('/api/v1/notifications/stream', { withCredentials: true })`. Khi nhận event mới -> invalidate/update cache TanStack Query `['notifications']` + hiển thị Sonner toast nếu cần. Nếu `onerror` xảy ra, `EventSource` tự reconnect; nếu quá 5 lần lỗi liên tiếp (ví dụ hết phiên), gọi `/api/v1/auth/refresh` trước khi mở lại.

---

## 5. Cấu trúc Cây Thư mục Đầy đủ

### 5.1. `backend/` (NestJS 11 + Fastify + Drizzle)
```text
backend/
├── package.json
├── tsconfig.json
├── drizzle.config.ts
├── .env.example
└── src/
    ├── main.ts                         # Bootstrap Fastify, Helmet, Cookie, Validation
    ├── app.module.ts
    ├── config/                         # Env validation (Zod)
    ├── common/
    │   ├── decorators/                 # @Roles, @CurrentUser, @Public
    │   ├── exceptions/                 # AppException(errorCode, statusCode, details)
    │   ├── filters/                    # AllExceptionsFilter (chuẩn Error Envelope)
    │   ├── guards/                     # JwtAuthGuard, RolesGuard, ProjectAccessGuard
    │   ├── interceptors/               # ResponseTransformInterceptor
    │   └── utils/                      # cursor-pagination.util.ts, crypto.util.ts
    ├── database/
    │   ├── database.module.ts          # pg Pool + Drizzle instance
    │   ├── schema/                     # users.ts, projects.ts, deliverables.ts, ...
    │   ├── migrations/                 # drizzle-kit generated SQL
    │   └── seed.ts                     # Seed 4 roles + 2 sample projects
    └── modules/
        ├── auth/                       # Login, Refresh Rotation, Logout, Accept Invite
        ├── users/                      # User management & Invitations
        ├── projects/                   # Projects & ProjectMembers
        ├── milestones/                 # Milestones CRUD
        ├── deliverables/               # Deliverables, Versions & State Machine
        ├── attachments/                # Upload/Download/Preview + Magic bytes check
        ├── comments/                   # Threaded & version-scoped comments
        ├── notifications/              # REST list/read + @Sse stream
        ├── audit-logs/                 # Immutable audit query
        ├── dashboard/                  # Aggregated stats per role
        └── storage/                    # StorageProvider (Local & S3/R2)
```

### 5.2. `frontend/` (Next.js 15/16 App Router + React 19 + Tailwind v4)
```text
frontend/
├── package.json
├── tsconfig.json
├── next.config.ts                      # Rewrites /api/v1/* -> NestJS + next-intl plugin
├── messages/
│   ├── vi.json                         # Tiếng Việt (Source of Truth song song)
│   └── en.json                         # English
└── src/
    ├── app/
    │   ├── [locale]/
    │   │   ├── layout.tsx              # ThemeProvider, QueryProvider, NextIntlClientProvider, MotionConfig
    │   │   ├── (auth)/
    │   │   │   ├── login/page.tsx
    │   │   │   └── accept-invite/page.tsx
    │   │   └── (portal)/
    │   │       ├── layout.tsx          # App Shell (Sidebar + Header + <main> scroll)
    │   │       ├── page.tsx            # Role-aware Bento Dashboard
    │   │       ├── projects/
    │   │       │   ├── page.tsx        # Projects List
    │   │       │   └── [projectId]/
    │   │       │       ├── page.tsx    # Project Overview + Milestones + Deliverables
    │   │       │       └── deliverables/[deliverableId]/page.tsx
    │   │       ├── audit-logs/page.tsx
    │   │       ├── users/page.tsx      # SuperAdmin user & invite management
    │   │       └── settings/page.tsx   # Profile, Password, Theme, Language
    ├── components/
    │   ├── ui/                         # shadcn/ui primitives (Button, Card, Dialog, Drawer, ...)
    │   ├── shared/                     # DataTable, StatusBadge, EmptyState, ConfirmDialog, CommandPalette, NotificationCenter
    │   └── features/                   # Feature-specific components (DeliverableTimeline, CommentThread, ...)
    ├── hooks/                          # use-deliverable-actions.ts, use-notification-stream.ts, ...
    ├── lib/
    │   ├── api/                        # client.ts (Refresh Queue), endpoints/*.ts
    │   ├── validators/                 # Zod schemas khớp Backend DTO
    │   └── utils/                      # cn.ts, error-mapper.ts, formatters.ts
    └── stores/                         # auth-store.ts, ui-store.ts (Zustand)
```
