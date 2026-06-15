# 4. AI Agent / LLM

Coach được mô hình hoá bằng **LangGraph**, mỗi node là một bước reasoning. Mỗi
node có thể dùng một model OpenAI khác nhau để tối ưu chi phí.

## Bản đồ agent

```mermaid
graph LR
    subgraph Agents[src/lib/ai/agents.ts]
        ChatAgent["chat<br/>gpt-4o<br/>(persona reply)"]
        CoachAgent["coach<br/>gpt-5.4<br/>(phân tích lượt)"]
        FeedbackAgent["feedback<br/>gpt-4o<br/>(block summary)"]
        JudgeAgent["judge<br/>gpt-4o-mini<br/>(chấm điểm)"]
        TeacherAgent["teacher<br/>gpt-4o<br/>(giải thích)"]
        AskAgent["ask<br/>gpt-4o-mini<br/>(Q&A nhanh)"]
        EmbedAgent["memoryEmbed<br/>text-embedding-3-small"]
    end

    Runtime[runtime.ts<br/>wrap call + usage log] --> OAI[OpenAI API]
    ChatAgent & CoachAgent & FeedbackAgent & JudgeAgent & TeacherAgent & AskAgent & EmbedAgent --> Runtime
```

Định nghĩa model map ở [`src/lib/ai/openai.ts`](../src/lib/ai/openai.ts); chi
tiết chi phí ở [docs/cost-per-user-use.md](../docs/cost-per-user-use.md).

## LangGraph coach — Session-end pipeline

Coach **không** chạy mỗi lượt chat (chat reply do `chat` agent xử lý riêng).
Toàn bộ LangGraph chỉ kick-off **khi session kết thúc** để sinh feedback.

Định nghĩa graph ở [`src/lib/coach/agent.ts`](../src/lib/coach/agent.ts):

```ts
START → load_context
load_context → judge
load_context → load_coach_context
load_context → analyze
judge → update_skills
[load_coach_context + analyze + update_skills] → reason → generate → update_profile → END
```

### Graph thực tế (node + edge)

```mermaid
flowchart TD
    START([START]):::startEnd --> LC[load_context<br/><i>load_context.ts</i><br/>───<br/>Đọc messages, coach_logs,<br/>sessions, situations từ DB<br/>→ transcript, persona, user_goal]:::io

    LC --> J[judge<br/><i>judge.ts → judge.ts core</i><br/>───<br/>LLM gpt-4o-mini<br/>verdict + score + 5 skill scores<br/>skip nếu preloadedJudge]:::llm
    LC --> LCC[load_coach_context<br/><i>load-context.ts</i><br/>───<br/>getProfile + embed query<br/>+ semantic memory search]:::io
    LC --> AN[analyze<br/><i>analyze.ts</i><br/>───<br/>Pure JS<br/>conversation metrics]:::pure

    J --> US[update_skills<br/><i>update-skills.ts</i><br/>───<br/>EMA cập nhật profile skills<br/>non-fatal nếu fail]:::db

    LCC --> R
    AN --> R
    US --> R

    R[reason<br/><i>reason.ts</i><br/>───<br/>LLM gpt-4o coach.reason<br/>chọn primary + secondary focus<br/>+ rationale]:::llm

    R --> G[generate<br/><i>generate.ts</i><br/>───<br/>LLM gpt-4o coach.generate<br/>2-5 feedback blocks<br/>+ fallback nếu rỗng]:::llm

    G --> UP[update_profile<br/><i>update-profile.ts</i><br/>───<br/>LLM gpt-4o coach.memory<br/>tendencies + recurring_issues<br/>+ last_session_focus]:::llm

    UP --> END([END]):::startEnd

    classDef startEnd fill:#222,color:#fff,stroke:#000
    classDef llm fill:#e3f2fd,stroke:#1976d2,stroke-width:2px,color:#000
    classDef io fill:#fff3e0,stroke:#ef6c00,color:#000
    classDef pure fill:#e8f5e9,stroke:#2e7d32,color:#000
    classDef db fill:#f3e5f5,stroke:#7b1fa2,color:#000
```

Chú thích màu: <span style="color:#1976d2">**xanh = LLM call**</span>,
<span style="color:#ef6c00">**cam = I/O DB + memory**</span>,
<span style="color:#2e7d32">**xanh lá = pure (no LLM)**</span>,
<span style="color:#7b1fa2">**tím = DB write phụ**</span>.

### State flow giữa các node

`CoachAnnotation` (xem [`agent-state.ts`](../src/lib/coach/agent-state.ts)) là
shared state. Mỗi node đọc một phần và ghi một phần:

```mermaid
flowchart LR
    subgraph Inputs[Input từ caller]
        I1[sessionId]
        I2[userId]
        I3[sharedContext?<br/>preloadedJudge?]
    end

    subgraph State[CoachState fields]
        S1[transcript / coachLogs<br/>persona / situation / user_goal]
        S2[profile / memoryContext]
        S3[metrics]
        S4[judgeResult]
        S5[focus]
        S6[feedback.blocks]
    end

    Inputs --> LC[load_context]
    LC -->|write| S1

    S1 --> LCC[load_coach_context]
    LCC -->|write| S2

    S1 --> AN[analyze]
    AN -->|write| S3

    S1 --> J[judge]
    J -->|write| S4

    S4 --> US[update_skills]
    US -->|side effect:<br/>UPDATE user_coach_memory| DB1[(Supabase)]

    S1 & S2 & S3 & S4 --> R[reason]
    R -->|write| S5

    S5 --> G[generate]
    S1 & S2 & S3 & S4 --> G
    G -->|write| S6

    S5 & S6 --> UP[update_profile]
    UP -->|side effect:<br/>UPSERT user_coach_memory| DB2[(Supabase)]

    S6 --> Output([Return feedback<br/>+ judgeResult])
```

### Timeline song song

Sau `load_context`, ba nhánh chạy **song song** (LangGraph fan-out). `reason`
là điểm fan-in, đợi cả 3 hoàn tất:

```mermaid
gantt
    title Coach pipeline timeline (1 session-end run)
    dateFormat X
    axisFormat %s
    section Sequential
    load_context (DB reads)     :a1, 0, 1
    section Parallel branches
    judge LLM (gpt-4o-mini)     :b1, after a1, 4
    load_coach_context (embed)  :b2, after a1, 2
    analyze (pure JS)           :b3, after a1, 1
    update_skills (DB write)    :b4, after b1, 1
    section Sequential tail
    reason LLM (gpt-4o)         :c1, after b2 b3 b4, 2
    generate LLM (gpt-4o)       :c2, after c1, 3
    update_profile LLM (gpt-4o) :c3, after c2, 2
```

### Source map

| Node | LLM | Model | File |
| --- | --- | --- | --- |
| `load_context` | — | — | [`nodes/load-context.ts`](../src/lib/coach/nodes/load-context.ts) |
| `judge` | yes | `gpt-4o-mini` | [`nodes/judge.ts`](../src/lib/coach/nodes/judge.ts) + [`judge.ts`](../src/lib/coach/judge.ts) |
| `load_coach_context` | embed only | `text-embedding-3-small` | [`nodes/load-context.ts`](../src/lib/coach/nodes/load-context.ts) + [`semantic-memory.ts`](../src/lib/coach/semantic-memory.ts) |
| `analyze` | — | — | [`nodes/analyze.ts`](../src/lib/coach/nodes/analyze.ts) + [`analyzer.ts`](../src/lib/coach/analyzer.ts) |
| `update_skills` | — | — | [`nodes/update-skills.ts`](../src/lib/coach/nodes/update-skills.ts) + [`profile.ts`](../src/lib/coach/profile.ts) |
| `reason` | yes | `gpt-4o` (`MODELS.feedback`) | [`nodes/reason.ts`](../src/lib/coach/nodes/reason.ts) |
| `generate` | yes | `gpt-4o` (`MODELS.feedback`) | [`nodes/generate.ts`](../src/lib/coach/nodes/generate.ts) + [`blocks.ts`](../src/lib/coach/blocks.ts) + [`feedback-quality.ts`](../src/lib/coach/feedback-quality.ts) |
| `update_profile` | yes | `gpt-4o` (`MODELS.feedback`) | [`nodes/update-profile.ts`](../src/lib/coach/nodes/update-profile.ts) |

## Memory layer

Memory **không** retrieve mỗi lượt chat — retrieval xảy ra **một lần** trong
`load_coach_context` ở đầu pipeline session-end:

```mermaid
flowchart LR
    subgraph Retrieve[Trong load_coach_context]
        Profile[(user_coach_memory<br/>profile dài hạn)] --> Sum[summarizeProfile]
        Trans[transcript + situation<br/>+ persona + user_goal] --> Q[buildSemanticMemoryQuery]
        Sum --> Q
        Q --> Embed[memoryEmbed<br/>text-embedding-3-small]
        Embed --> Search[(coach_semantic_memory<br/>cosine search)]
        Search --> Ctx[memoryContext text<br/>inject vào reason/generate prompt]
    end

    subgraph Write[Trong update_profile]
        Focus[focus + judge + metrics] --> Patch[LLM sinh ProfilePatch]
        Patch --> Apply[applyPatch:<br/>tendencies, recurring_issues,<br/>last_session_focus]
        Apply --> ProfileW[(UPSERT user_coach_memory)]
    end
```

Hai bảng memory:

- `user_coach_memory` — profile text + tendencies + recurring_issues (key-value
  tiếng Việt, không phải code). Update bởi `update_profile` (LLM) và
  `update_skills` (EMA deterministic).
- `coach_semantic_memory` — đoạn ngắn + embedding vector cho retrieval qua các
  phiên. Insert ở nơi khác (không thuộc graph này).

## Model selection rationale

| Agent | Model | Vì sao |
| --- | --- | --- |
| `chat` | gpt-4o | Cần diễn xuất persona tự nhiên, đa giọng điệu |
| `coach` | gpt-5.4 | Reasoning phức tạp, phải đánh giá nhiều khía cạnh |
| `judge` | gpt-4o-mini | Output ngắn, cấu trúc rõ → model rẻ là đủ |
| `feedback` | gpt-4o | Văn phong dài, có lý lẽ |
| `ask` / `teacher` | gpt-4o-mini / gpt-4o | Tách theo độ phức tạp câu hỏi |
| `memoryEmbed` | text-embedding-3-small | Rẻ + đủ tốt cho retrieval ngắn |

Đổi model ở **một chỗ**: [`src/lib/ai/openai.ts`](../src/lib/ai/openai.ts).
Update giá ở [`docs/cost-per-user-use.md`](../docs/cost-per-user-use.md).
