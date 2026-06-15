# 1. User Flow

Hành trình của một user từ lúc vào landing cho tới khi nhận feedback sau khi
kết thúc phiên luyện tập.

## Tổng quan

```mermaid
flowchart TD
    Start([User mở app]) --> Landing[Landing /]
    Landing -->|Bắt đầu luyện tập| AuthCheck{Đã đăng nhập?}

    AuthCheck -->|Chưa| Login[/login hoặc /signup/]
    Login -->|Supabase Auth| AuthCheck

    AuthCheck -->|Rồi| SituationList[/situation - danh sách kịch bản/]
    SituationList -->|Chọn có sẵn| SituationDetail[/situation/:id]
    SituationList -->|Tạo mới| CustomGen[AI sinh tình huống tùy chỉnh]
    CustomGen --> SituationDetail

    SituationDetail -->|Bắt đầu| Chat[/chat/:sessionId]
    Chat -->|Gửi tin nhắn| Turn{Lượt chat}
    Turn -->|AI persona trả lời + coach phân tích ngầm| Turn
    Turn -->|User kết thúc / đạt mục tiêu / quá số lượt| End[Session finalizer]

    End --> Judge[Coach chấm điểm + sinh feedback blocks]
    Judge --> Feedback[/feedback/:sessionId]
    Feedback -->|Xem block-by-block| Progress[/progress]
    Progress -->|Luyện tiếp| SituationList
```

## Mô tả các bước

| Bước | Route | Mô tả |
| --- | --- | --- |
| 1. Landing | `/` | Hero giới thiệu, CTA "Bắt đầu luyện tập" |
| 2. Auth | `/login`, `/signup` | Supabase Auth (email + password) |
| 3. Chọn tình huống | `/situation` | Liệt kê scenario từ DB, kèm độ khó |
| 4. Custom situation | `/situation` (modal) → `POST /api/situations/custom` | LLM sinh persona + opener mới |
| 5. Chi tiết tình huống | `/situation/[situationId]` | Brief về mục tiêu, persona, opener |
| 6. Chat | `/chat/[id]` | Hội thoại nhiều lượt với persona AI |
| 7. Kết phiên | `POST /api/sessions/[id]` (end) | Trigger judge + feedback + memory capture |
| 8. Feedback | `/feedback/[id]` | Hiển thị block-by-block analysis |
| 9. Progress | `/progress` | Tổng hợp kỹ năng đã luyện qua các phiên |

## Trạng thái phiên

```mermaid
stateDiagram-v2
    [*] --> Created: POST /api/sessions
    Created --> Active: Lượt chat đầu tiên
    Active --> Active: Lượt chat tiếp theo
    Active --> Ending: User chọn kết thúc / hit max turn / đạt mục tiêu
    Ending --> Finalized: Judge + Feedback + Memory capture xong
    Finalized --> [*]

    Active --> Purged: 24h không feedback (migration 0004)
    Purged --> [*]
```

Logic finalize ở [`src/lib/chat/session-finalizer.ts`](../src/lib/chat/session-finalizer.ts);
ràng buộc 1 phiên active / user tại [`migrations/0003_active_session_uniqueness.sql`](../migrations/0003_active_session_uniqueness.sql).
