# 3. Backend / API

Backend chạy **bên trong Next.js** (Route Handlers + Server Actions). Không có
service riêng — Supabase đảm nhiệm DB + Auth, OpenAI cho LLM.

## API surface

```mermaid
flowchart LR
    subgraph Client
        ChatUI[Chat UI]
        SituUI[Situation UI]
        ProgUI[Progress UI]
    end

    subgraph API[Next.js Route Handlers]
        SessRoot["/api/sessions"]
        SessId["/api/sessions/:id"]
        SessRecent["/api/sessions/recent"]
        SituRoot["/api/situations"]
        SituCustom["/api/situations/custom"]
    end

    subgraph Lib[src/lib]
        AI[lib/ai/*<br/>agents, runtime]
        Coach[lib/coach/*<br/>LangGraph]
        ChatLib[lib/chat/*<br/>finalizer, health]
        Sup[lib/supabase/*<br/>server client]
        Obs[lib/observability/*]
    end

    subgraph External
        SupaDB[(Supabase Postgres)]
        SupaAuth[Supabase Auth]
        OAI[OpenAI API]
    end

    ChatUI --> SessRoot & SessId
    SituUI --> SituRoot & SituCustom
    ProgUI --> SessRecent

    SessRoot & SessId --> ChatLib
    SessId --> Coach
    SituCustom --> AI
    SessRoot & SessId & SessRecent & SituRoot & SituCustom --> Sup

    ChatLib --> Coach
    Coach --> AI
    AI --> OAI

    Sup --> SupaDB
    Sup --> SupaAuth

    SessRoot & SessId & SessRecent -.->|trace_logs| Obs
    Obs --> SupaDB
```

## Endpoints

| Method | Path | Trách nhiệm |
| --- | --- | --- |
| `POST` | `/api/sessions` | Tạo session mới từ `situation_id`. Áp uniqueness 1 active / user. |
| `GET` | `/api/sessions/:id` | Lấy phiên + lịch sử chat + persona. |
| `PATCH` | `/api/sessions/:id` | Append message, hoặc end session (trigger finalizer). |
| `DELETE` | `/api/sessions/:id` | Hủy phiên active. |
| `GET` | `/api/sessions/recent` | Danh sách phiên gần đây cho dashboard. |
| `GET` | `/api/situations` | List scenario (kèm filter độ khó). |
| `POST` | `/api/situations/custom` | LLM sinh persona + opener từ mô tả user. |

## Module boundary

```mermaid
graph TD
    Route[Route Handler] -->|gọi| Service[lib/* service]
    Service -->|đọc/ghi| Supa[Supabase service client]
    Service -->|LLM| AIRT[lib/ai/runtime.ts]
    AIRT -->|fetch| OAI[OpenAI]
    AIRT -->|usage log| TraceDB[(trace_logs)]
    Route -.->|span| OTel[Vercel OTel]
    OTel --> TraceDB
```

Quy ước:

- Route Handler **không** gọi thẳng OpenAI hay Supabase, mà uỷ thác cho service.
- Mọi LLM call đi qua [`runtime.ts`](../src/lib/ai/runtime.ts) → đảm bảo log
  `model`, `prompt_tokens`, `completion_tokens`, `total_tokens`.
- Observability route helper ở [`src/lib/observability/route.ts`](../src/lib/observability/route.ts)
  bọc handler để gắn `request_id` + span.

## Database layer

Supabase client tách thành ba flavor:

| Client | File | Dùng khi |
| --- | --- | --- |
| Browser | [`supabase/client.ts`](../src/lib/supabase/client.ts) | Component client side |
| Server (RLS) | [`supabase/server.ts`](../src/lib/supabase/server.ts) | RSC + Route Handler thay mặt user |
| Service role | [`supabase/service.ts`](../src/lib/supabase/service.ts) | Admin work (purge job, …) |
| Middleware | [`supabase/middleware.ts`](../src/lib/supabase/middleware.ts) | proxy.ts auth check |

Schema chính (migrations [0001-0015](../migrations/)):

- `situations` — kịch bản (persona, opener, difficulty enum)
- `sessions` — phiên chat, `judge_result`, `end_reason`
- `messages` (qua block-based migration 0002)
- `user_coach_memory`, `coach_semantic_memory` — long-term memory + embeddings
- `trace_logs` — observability persist (migration 0015)
