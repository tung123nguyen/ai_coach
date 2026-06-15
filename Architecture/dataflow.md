# 5. Data Flow

Sơ đồ chi tiết dòng dữ liệu của ba flow quan trọng nhất: **bắt đầu phiên**,
**một lượt chat**, **kết thúc phiên**.

## 5.1 Bắt đầu phiên

```mermaid
sequenceDiagram
    actor U as User (browser)
    participant FE as Next RSC /situation/:id
    participant MW as proxy.ts
    participant API as POST /api/sessions
    participant Sup as Supabase Postgres
    participant Mem as user_coach_memory

    U->>MW: Click "Bắt đầu"
    MW->>MW: Kiểm tra cookie auth
    MW->>FE: OK + x-request-id
    FE->>API: POST { situation_id }
    API->>Sup: INSERT sessions (status=active)
    Note over API,Sup: UNIQUE (user_id) WHERE active<br/>(migration 0003)
    API->>Mem: SELECT user profile (nếu có)
    API-->>FE: { session_id, opener }
    FE-->>U: Redirect /chat/:id (kèm opener)
```

## 5.2 Một lượt chat

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Chat UI (client)
    participant API as PATCH /api/sessions/:id
    participant Coach as LangGraph coach
    participant Embed as memoryEmbed (gpt-emb-3-small)
    participant Mem as coach_semantic_memory
    participant Chat as chat agent (gpt-4o)
    participant CA as coach agent (gpt-5.4)
    participant Sup as Supabase

    U->>FE: Nhập tin nhắn
    FE->>API: PATCH { message }
    API->>Sup: INSERT message (role=user)

    API->>Coach: invoke(session_state, user_msg)
    Coach->>Embed: embed(user_msg)
    Embed-->>Coach: vector
    Coach->>Mem: cosine search topK
    Mem-->>Coach: memory items

    par Persona reply + Phân tích
        Coach->>Chat: prompt(persona, history, user_msg)
        Chat-->>Coach: assistant text
    and
        Coach->>CA: analyzer(history, user_msg)
        CA-->>Coach: skill tags, ghi chú
    end

    Coach->>Sup: INSERT message (role=assistant) + analyzer result
    Coach-->>API: { assistant_text, state }
    API-->>FE: stream / JSON
    FE-->>U: Render lượt mới

    Note over API,Sup: Mọi LLM call → trace_logs<br/>(model, tokens, duration)
```

## 5.3 Kết thúc phiên

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Chat UI
    participant API as PATCH /api/sessions/:id (end)
    participant Fin as session-finalizer
    participant Judge as judge (gpt-4o-mini)
    participant FB as feedback blocks (gpt-4o)
    participant Cap as memory capture
    participant Embed as memoryEmbed
    participant Sup as Supabase

    U->>FE: Bấm "Kết thúc"
    FE->>API: PATCH { end_reason }
    API->>Fin: finalize(session_id)

    Fin->>Judge: judge(full transcript)
    Judge-->>Fin: judge_result (điểm + nhận xét chung)
    Fin->>Sup: UPDATE sessions SET judge_result, end_reason

    Fin->>FB: build blocks(transcript)
    FB-->>Fin: [block { range, comment, suggestion }, ...]
    Fin->>Sup: INSERT feedback blocks

    Fin->>Cap: extract memory items
    Cap->>Embed: embed(items)
    Embed-->>Cap: vectors
    Cap->>Sup: INSERT coach_semantic_memory
    Cap->>Sup: UPSERT user_coach_memory (profile)

    Fin-->>API: done
    API-->>FE: { feedback_url }
    FE-->>U: Redirect /feedback/:id
```

## 5.4 Bản đồ dữ liệu

```mermaid
erDiagram
    auth_users ||--o{ sessions : owns
    auth_users ||--|| user_coach_memory : "1 profile"
    auth_users ||--o{ coach_semantic_memory : "vector items"
    situations ||--o{ sessions : "kịch bản"
    sessions ||--o{ messages : "lịch sử chat"
    sessions ||--o{ feedback_blocks : "feedback theo block"
    sessions ||--|| judge_result : "embedded col"

    auth_users {
        uuid id PK
        text email
    }
    situations {
        uuid id PK
        text persona
        text opener
        difficulty_enum difficulty
    }
    sessions {
        uuid id PK
        uuid user_id FK
        uuid situation_id FK
        text status
        jsonb judge_result
        text end_reason
        timestamptz created_at
    }
    messages {
        uuid id PK
        uuid session_id FK
        text role
        text content
        jsonb analyzer
    }
    feedback_blocks {
        uuid id PK
        uuid session_id FK
        int range_start
        int range_end
        text comment
        text suggestion
    }
    user_coach_memory {
        uuid user_id PK
        text profile
    }
    coach_semantic_memory {
        uuid id PK
        uuid user_id FK
        text content
        vector embedding
    }
    trace_logs {
        uuid id PK
        uuid request_id
        text trace_id
        text agent
        text model
        int prompt_tokens
        int completion_tokens
    }
```

> Schema chi tiết xem trong [migrations/](../migrations/) (0001 → 0015). Tên cột
> trên đây gần đúng — luôn lấy nguồn sự thật từ migration mới nhất khi code.

## 5.5 Observability

```mermaid
flowchart LR
    Req[Request vào] --> Mw[proxy.ts gắn x-request-id]
    Mw --> Handler[Route handler bọc observability/route.ts]
    Handler --> Service[Service code]
    Service --> AICall[runtime.ts LLM call]
    Service --> SupaCall[Supabase query]

    AICall --> Span1[OTel span + usage]
    SupaCall --> Span2[OTel span]
    Handler --> Span3[OTel root span]

    Span1 & Span2 & Span3 --> Exporter[Vercel OTel]
    Exporter --> Persist[(trace_logs - Supabase)]
```

Mọi log đều mang theo `request_id` (do middleware sinh) và `trace_id` (do OTel
sinh), đảm bảo trace xuyên suốt từ click của user → LLM call → DB write.
