# Architecture

Tập hợp sơ đồ kiến trúc của dự án **A20-App-127** (app luyện soft skills với AI
Coach). Mọi sơ đồ viết bằng [Mermaid](https://mermaid.js.org/) — GitHub, VS Code
và hầu hết IDE render trực tiếp.

| # | Sơ đồ | File | Trả lời câu hỏi |
| - | --- | --- | --- |
| 1 | User Flow | [user-flow.md](user-flow.md) | User đi qua những bước nào trong app? |
| 2 | Frontend | [frontend.md](frontend.md) | Next.js App Router + component layers tổ chức ra sao? |
| 3 | Backend / API | [backend-api.md](backend-api.md) | Có những route API nào, gọi service gì? |
| 4 | AI Agent / LLM | [ai-agent-llm.md](ai-agent-llm.md) | Coach LangGraph chạy thế nào, model nào ở đâu? |
| 5 | Data Flow | [dataflow.md](dataflow.md) | Một lượt chat từ user → DB diễn ra ra sao? |

## Ngữ cảnh chung

```
┌─────────┐    HTTPS    ┌─────────────────┐    SQL/Auth    ┌──────────┐
│ Browser │ ──────────► │ Next.js (Vercel)│ ─────────────► │ Supabase │
└─────────┘             │  - App Router   │                │ Postgres │
                        │  - API Routes   │                │ + Auth   │
                        │  - LangGraph    │                └──────────┘
                        └────────┬────────┘
                                 │ HTTPS
                                 ▼
                          ┌─────────────┐
                          │ OpenAI API  │
                          │ gpt-4o /    │
                          │ gpt-5.4 /   │
                          │ embeddings  │
                          └─────────────┘
```

Auth gate đặt ở [proxy.ts](../proxy.ts) (Next middleware). Mọi AI call đi qua
[`src/lib/ai/runtime.ts`](../src/lib/ai/runtime.ts) để log token usage và
tracing thống nhất. Observability ghi vào bảng `trace_logs`.
