# A20-App-127

## Mô tả ngắn gọn

Ứng dụng web luyện **kỹ năng giao tiếp (soft skills)** với AI Coach. Người dùng
chọn một tình huống đời thực (đòi nợ, từ chối khéo, đặt ranh giới với gia đình,
…), trò chuyện với nhân vật do AI đóng vai, rồi nhận feedback chi tiết theo
từng block hội thoại khi kết phiên.

Stack chính: **Next.js 16 + React 19 + TypeScript + Supabase + OpenAI +
LangGraph**.

Các link quan trọng:
- [Website chính thức của dự án](https://a20-app-127.netlify.app/) 
- [Architecture/README.md](Architecture/README.md) — Index 5 sơ đồ kiến trúc
- [Architecture/user-flow.md](Architecture/user-flow.md) — Hành trình user
- [Architecture/frontend.md](Architecture/frontend.md) — Next App Router + components
- [Architecture/backend-api.md](Architecture/backend-api.md) — API surface + module boundary
- [Architecture/ai-agent-llm.md](Architecture/ai-agent-llm.md) — Coach LangGraph chi tiết
- [Architecture/dataflow.md](Architecture/dataflow.md) — 3 sequence diagram + ER
- [docs/cost-per-user-use.md](docs/cost-per-user-use.md) — Công thức estimate chi phí LLM
- [Logic sinh tình huống tuỳ chỉnh](src/lib/ai/situation-generator.ts) — Code xử lý tạo kịch bản tự động bằng LLM.

  
## Mục tiêu / Vấn đề giải quyết

- **Vấn đề**: Kỹ năng giao tiếp khó cải thiện nếu chỉ đọc lý thuyết. Học viên
  cần luyện trong tình huống thực tế và có người chỉ ra cụ thể "câu này nên
  nói thế nào". Tìm partner để luyện thì tốn thời gian và khó nhận feedback
  trung thực.
- **Mục tiêu**: Tạo "phòng tập" 24/7 cho soft skills, nơi:
  - AI đóng vai nhân vật trong tình huống (đối tác đòi nợ, người thân khó tính, …).
  - Người dùng thử ứng xử, được Coach AI quan sát toàn bộ phiên.
  - Sau khi kết thúc, Coach trả về feedback theo block: highlight, rewrite,
    tip, exercise, pattern callout — đủ cụ thể để áp dụng ngay.
  - Hệ thống nhớ profile dài hạn của người dùng (điểm yếu, pattern lặp lại) để
    feedback ngày càng cá nhân hoá.

## Tính năng chính

- **Luyện theo tình huống có sẵn** — bộ kịch bản trong [seeds/](seeds/) (đòi
  nợ, từ chối khéo, ranh giới gia đình, đặt câu hỏi private, …).
- **Tạo tình huống tuỳ chỉnh** — mô tả ngắn → LLM sinh persona + opener phù
  hợp ([src/lib/ai/situation-generator.ts](src/lib/ai/situation-generator.ts)).
- **Chat đa lượt với persona AI** — persona giữ tính cách, mục tiêu, ngữ điệu
  qua toàn phiên.
- **Coach pipeline đa node (LangGraph)** — kết phiên chạy 8 node: load context,
  judge, analyze, load coach context, update skills, reason, generate,
  update profile. Chi tiết: [Architecture/ai-agent-llm.md](Architecture/ai-agent-llm.md).
- **Feedback theo block** — 2-5 block mỗi phiên: highlight, rewrite, tip,
  exercise, pattern callout, mental model.
- **Bộ nhớ ngữ nghĩa** — embedding lưu trong Supabase pgvector để Coach nhớ
  phong cách người dùng qua nhiều phiên.
- **Progress dashboard** — theo dõi 5 skill (clarity, empathy, engagement,
  composure, goal_pursuit) qua thời gian.
- **Observability** — mọi LLM call log token usage + duration vào bảng
  `trace_logs` để tính chi phí thực tế.

## Công nghệ sử dụng

### Frontend
- **Framework**: Next.js 16.2 (App Router, Server Components), React 19.2
- **Ngôn ngữ**: TypeScript 5
- **Styling**: Tailwind CSS v4, shadcn/ui, Base UI, lucide-react
- **State**: Zustand, TanStack Query v5
- **Visualization**: React Flow (progress graph)

### Backend / API
- Next.js Route Handlers (chạy chung trong project Next, không tách service)
- Middleware auth gate ở [proxy.ts](proxy.ts)

### AI / LLM
- `openai` SDK
- `@langchain/core` + `@langchain/langgraph` cho coach pipeline
- Model map ([src/lib/ai/openai.ts](src/lib/ai/openai.ts)):

  | Agent | Model |
  | --- | --- |
  | `chat`, `feedback`, `teacher` | `gpt-4o` |
  | `coach` | `gpt-5.4` |
  | `judge`, `ask` | `gpt-4o-mini` |
  | `memoryEmbed` | `text-embedding-3-small` |

### Database / Auth
- **Supabase** (Postgres + Auth), `@supabase/ssr`
- pgvector cho semantic memory

### Observability
- `@vercel/otel`, `@opentelemetry/api`
- Trace logs persist xuống Supabase

## Hướng dẫn cài đặt

### Yêu cầu môi trường

- Node.js **20+**
- npm (đi kèm Node) — hoặc pnpm/yarn nếu bạn quen
- Supabase project (URL + anon key + service role key)
- OpenAI API key

### Bước 1 — Clone & cài dependencies

```bash
git clone <repo-url>
cd A20-App-127
npm install
```

### Bước 2 — Cấu hình biến môi trường

Tạo file `.env.local` ở thư mục gốc:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
OPENAI_API_KEY=sk-...
```

> Service role key chỉ dùng phía server, **không** prefix `NEXT_PUBLIC_`.

### Bước 3 — Khởi tạo database

Bật extension `pgvector` trong Supabase (Database → Extensions).

Chạy lần lượt các file trong [migrations/](migrations/) (0001 → 0015) lên
Supabase SQL editor (hoặc qua Supabase CLI):

```bash
# Ví dụ với psql + Supabase CLI
supabase db push
```

### Bước 4 — Nạp dữ liệu mẫu (tuỳ chọn)

Nạp scenario mẫu từ [seeds/](seeds/) để có ngay 8 tình huống luyện tập:

```sql
-- Trong Supabase SQL editor, chạy từng file:
-- seeds/scenario_01_debt.sql
-- seeds/scenario_02_kind_rejection.sql
-- ... đến scenario_08_friend_venting_loop.sql
-- seeds/situations_extra.sql
```

## Hướng dẫn chạy dự án

### Dev mode

```bash
npm run dev
```

Mở http://localhost:3000.

### Build & production

```bash
npm run build
npm run start
```

### Lint

```bash
npm run lint
```

### Bảng scripts

| Lệnh | Mô tả |
| --- | --- |
| `npm run dev` | Chạy dev server (Next.js, hot reload) |
| `npm run build` | Build production (`.next/`) |
| `npm run start` | Chạy bản đã build |
| `npm run lint` | ESLint toàn repo |

## Hướng dẫn sử dụng

### 1. Đăng ký / đăng nhập

- Truy cập http://localhost:3000.
- Bấm "Bắt đầu luyện tập" trên landing.
- Nếu chưa có tài khoản: vào `/signup`, đăng ký bằng email + password
  (Supabase Auth).
- Đã có tài khoản: vào `/login`.

### 2. Chọn tình huống

- Sau khi đăng nhập, app dẫn về `/situation`.
- Danh sách scenario hiển thị kèm độ khó (easy / medium / hard).
- Cách 1: chọn một scenario có sẵn.
- Cách 2: bấm "Tạo tình huống mới" → mô tả ngắn (ví dụ "Đồng nghiệp mượn tiền
  đến hạn không trả") → AI sinh persona + opener.

### 3. Vào phiên chat

- Bấm "Bắt đầu" ở trang chi tiết tình huống → tạo session, redirect tới
  `/chat/[sessionId]`.
- Nhập tin nhắn → persona AI phản hồi theo tính cách + tình huống.
- Lưu ý: mỗi user chỉ có **1 phiên active** tại một thời điểm
  ([migration 0003](migrations/0003_active_session_uniqueness.sql)).

### 4. Kết thúc phiên

- Bấm "Kết thúc" khi đã đạt mục tiêu (hoặc muốn dừng).
- App trigger Coach LangGraph: judge → analyze → reason → generate →
  update_profile (chi tiết: [Architecture/dataflow.md](Architecture/dataflow.md#53-kết-thúc-phiên)).
- Sau ~5-10 giây, redirect sang `/feedback/[sessionId]`.

### 5. Đọc feedback

Mỗi feedback gồm 2-5 block, mỗi block có type khác nhau:

| Type | Ý nghĩa |
| --- | --- |
| `highlight` | Câu bạn nói tốt, kèm lý do tốt ở đâu |
| `rewrite` | Câu cụ thể nên viết lại thế nào, kèm phiên bản tốt hơn |
| `tip` | Mẹo ngắn áp dụng được ngay |
| `exercise` | Bài tập 1-2 câu để luyện thêm |
| `pattern_callout` | Pattern bạn đã lặp lại ≥ 3 phiên |
| `mental_model` | Khung tư duy để dùng cho lần sau |

### 6. Xem tiến độ

- Vào `/progress` để xem điểm 5 skill (clarity, empathy, engagement,
  composure, goal_pursuit) qua các phiên.
- Coach nhớ pattern dài hạn → feedback sẽ cá nhân hoá dần.

### Mẹo dùng hiệu quả

- Luyện cùng một tình huống vài lần để Coach phát hiện pattern.
- Đọc kỹ phần `rewrite` — đây là chỗ học nhanh nhất.
- Nếu Coach hiểu sai ngữ cảnh: tạo tình huống tuỳ chỉnh với mô tả rõ hơn.

## Cấu trúc thư mục

```
A20-App-127/
├── Architecture/         Sơ đồ kiến trúc (User flow, Frontend, Backend, AI, Data flow)
├── docs/                 Tài liệu nội bộ (cost per user use, ...)
├── migrations/           15 SQL migrations cho Supabase
├── seeds/                Kịch bản mẫu (8 scenario)
├── public/               Static assets (scenario images)
├── scripts/              Hook scripts
├── src/
│   ├── app/              Next.js App Router
│   │   ├── (auth)/       /login, /signup
│   │   ├── (app)/        /situation, /chat, /feedback, /progress (cần đăng nhập)
│   │   ├── api/          /api/sessions, /api/situations
│   │   └── layout.tsx
│   ├── components/       auth, chat, feedback, situation, progress, ui (shadcn)
│   ├── hooks/
│   ├── lib/
│   │   ├── ai/           OpenAI runtime, agents, situation generator
│   │   ├── coach/        LangGraph coach: agent.ts, nodes/, analyzer, judge, memory
│   │   ├── chat/         session finalizer, health, metadata
│   │   ├── supabase/     client / server / middleware / service
│   │   └── observability/ OTel tracing, logger, DB persist
│   └── instrumentation.ts
├── proxy.ts              Next middleware: auth gate + request_id
├── next.config.ts
└── package.json
```

