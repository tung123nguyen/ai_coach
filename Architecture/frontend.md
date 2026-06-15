# 2. Frontend

Next.js 16 App Router + React 19. Server Components cho data fetching ban đầu,
Client Components cho phần realtime (chat, progress graph).

## Layer overview

```mermaid
flowchart LR
    subgraph Browser
        UI[shadcn/ui + Base UI + Tailwind]
        State[Zustand stores]
        Query[TanStack Query cache]
        Flow[React Flow - progress graph]
    end

    subgraph NextApp[Next.js 16 - App Router]
        Middleware[proxy.ts<br/>auth + request-id]
        RSC[Server Components<br/>data fetch ban đầu]
        Client[Client Components<br/>chat, situation modal]
        API[Route Handlers /api/*]
    end

    Browser -->|HTTPS| Middleware
    Middleware --> RSC
    Middleware --> Client
    Middleware --> API
    Client -->|fetch| API
    Query --> API
    RSC -.->|hydrate| Client
```

## Route map

```
src/app/
├── layout.tsx                    Root layout + providers
├── page.tsx                      Landing (/)
├── (auth)/                       Route group - không cần đăng nhập
│   ├── login/
│   └── signup/
├── (app)/                        Route group - yêu cầu đăng nhập (qua proxy.ts)
│   ├── situation/
│   │   ├── page.tsx              Danh sách scenario
│   │   └── [situationId]/        Brief + nút "Bắt đầu"
│   ├── chat/
│   │   ├── page.tsx              Redirect tới session active
│   │   └── [id]/                 Khung chat
│   ├── feedback/
│   │   └── [id]/                 Block-by-block feedback
│   └── progress/
│       └── page.tsx              Tổng hợp kỹ năng
├── auth/                         Callback Supabase
└── api/
    ├── sessions/
    │   ├── route.ts              POST tạo session
    │   ├── recent/route.ts       GET phiên gần đây
    │   └── [id]/                 GET/PATCH/DELETE 1 phiên
    └── situations/
        ├── route.ts              GET list, POST tạo từ template
        └── custom/route.ts       POST sinh bằng LLM
```

## Component tree

```mermaid
flowchart TD
    Root[app/layout.tsx<br/>Providers] --> Pages
    Root --> Nav[components/layout/nav.tsx]
    Root --> Footer[components/layout/footer.tsx]

    Pages --> Chat[components/chat/*]
    Pages --> Situation[components/situation/*]
    Pages --> Feedback[components/feedback/*]
    Pages --> Progress[components/progress/*]
    Pages --> Auth[components/auth/*]

    Chat --> UI[components/ui - shadcn]
    Situation --> UI
    Feedback --> UI
    Progress --> Flow[React Flow]
    Progress --> UI
```

## State management

| Loại state | Công cụ | Nơi dùng |
| --- | --- | --- |
| Server data (sessions, situations) | TanStack Query | mọi page có data động |
| Client UI state (modal, draft message) | Zustand | chat composer, situation modal |
| Form state | react hook form / local state | login, signup, custom situation |
| Auth session | `@supabase/ssr` cookie + middleware | toàn app |

## Providers

[`src/components/providers.tsx`](../src/components/providers.tsx) wrap:

- `QueryClientProvider` (TanStack)
- `ReactQueryDevtools` (dev only)
- Theme / Tailwind setup ở `globals.css`

## Auth gate

Mọi request đi qua [`proxy.ts`](../proxy.ts) (Next middleware):

```mermaid
flowchart LR
    Req[Request] --> M{Path?}
    M -->|/, /login, /signup, /auth/*| Pass[Cho qua]
    M -->|/practice, /chat, /feedback| Auth{Đã login?}
    Auth -->|Có| Pass
    Auth -->|Không + API| J401[401 JSON]
    Auth -->|Không + page| RLogin[Redirect /login?next=...]
    M -->|/login, /signup khi đã login| RHome[Redirect /practice]
```
