# Cost Per User Use

Mục tiêu của doc này là ước tính chi phí API cho **mỗi lần user dùng app** trong
flow luyện giao tiếp theo tình huống.

Áp dụng cho:
- 1 lượt chat trong session
- 1 lượt hỏi trong lesson
- 1 session kết thúc và sinh feedback / judge / semantic memory

## 1) Model map hiện tại

Các model đang được app dùng ở `src/lib/ai/openai.ts`:

- `chat` -> `gpt-4o`
- `coach` -> `gpt-5.4`
- `feedback` -> `gpt-4o`
- `judge` -> `gpt-4o-mini`
- `teacher` -> `gpt-4o`
- `ask` -> `gpt-4o-mini`
- `memoryEmbed` -> `text-embedding-3-small`

Source code:
- [`src/lib/ai/openai.ts`](../src/lib/ai/openai.ts)
- [`src/lib/ai/runtime.ts`](../src/lib/ai/runtime.ts)

## 2) Giá model hiện tại

Giá dưới đây là giá public trên OpenAI API, tính theo token. Nên cập nhật lại
doc này khi model pricing thay đổi.

### Text models

| Model | Input | Cached input | Output |
| --- | ---: | ---: | ---: |
| `gpt-5.4` | $2.50 / 1M tokens | $0.25 / 1M tokens | $15.00 / 1M tokens |
| `gpt-4o` | $2.50 / 1M tokens | $1.25 / 1M tokens | $10.00 / 1M tokens |
| `gpt-4o-mini` | $0.15 / 1M tokens | $0.075 / 1M tokens | $0.60 / 1M tokens |

### Embedding model

| Model | Price |
| --- | ---: |
| `text-embedding-3-small` | $0.02 / 1M tokens |

## 3) Công thức tính

### 3.1 Chi phí cho 1 LLM call

```text
cost = (input_tokens / 1_000_000) * input_price
     + (cached_input_tokens / 1_000_000) * cached_input_price
     + (output_tokens / 1_000_000) * output_price
```

Nếu có embedding:

```text
embedding_cost = (embedding_tokens / 1_000_000) * embedding_price
```

### 3.2 Chi phí cho 1 lượt user dùng app

Tùy flow, một lượt dùng có thể gồm nhiều call:

```text
total_cost_per_use = sum(all_llm_calls) + sum(all_embedding_calls) + tool_costs
```

## 4) Cost theo flow của app

### A. 1 lượt chat trong session

Thường gồm:
- 1 call `chat`
- 1 call `coach`
- 1 embedding query để retrieve semantic memory

`total_turn_cost = chat + coach + memory_retrieval`

### B. 1 lượt hỏi trong lesson

Thường gồm:
- 1 call `ask` hoặc `teacher`

`total_lesson_turn_cost = ask/teacher`

### C. Kết thúc 1 session chat

Thường gồm:
- 1 call `judge`
- 1 call `feedback`
- 1 call `memory capture`
- embeddings cho memory items mới

`total_session_close_cost = judge + feedback + memory_capture + embeddings`

## 5) Chỗ cost cao nhất trong app này

Theo code hiện tại, phần tốn nhất sẽ là:
- `coach` vì dùng `gpt-5.4`
- `feedback` nếu session end sinh nhiều block
- memory capture vì có thêm embedding cho memory items

Phần rẻ hơn:
- `judge`
- `ask`

## 6) Cách đo chi phí thực tế trong repo

App đã log `usage` cho từng AI call ở `src/lib/ai/runtime.ts`.

Mỗi log có:
- model
- duration
- prompt tokens
- completion tokens
- total tokens

Nên làm thêm 1 bảng metrics nếu muốn ra cost thật:

```text
ai_call_metrics
- id
- request_id
- trace_id
- agent
- model
- input_tokens
- output_tokens
- cached_input_tokens
- total_tokens
- estimated_cost_usd
- created_at
```

## 7) Công thức estimate nhanh

### GPT-5.4

```text
cost_usd =
  input_tokens / 1_000_000 * 2.50 +
  cached_input_tokens / 1_000_000 * 0.25 +
  output_tokens / 1_000_000 * 15.00
```

### GPT-4o

```text
cost_usd =
  input_tokens / 1_000_000 * 2.50 +
  cached_input_tokens / 1_000_000 * 1.25 +
  output_tokens / 1_000_000 * 10.00
```

### GPT-4o mini

```text
cost_usd =
  input_tokens / 1_000_000 * 0.15 +
  cached_input_tokens / 1_000_000 * 0.075 +
  output_tokens / 1_000_000 * 0.60
```

### text-embedding-3-small

```text
embedding_cost_usd = embedding_tokens / 1_000_000 * 0.02
```

## 8) Ghi chú thực dụng

- Nếu muốn giá thành ổn định, phải đo theo **session** chứ không chỉ theo **turn**.
- Với app luyện giao tiếp, memory retrieval nên giữ nhỏ, vì càng kéo nhiều memory thì input tokens càng tăng.
- Coach là phần nên tối ưu mạnh nhất.
- Nếu đổi model, doc này phải cập nhật cùng với `src/lib/ai/openai.ts`.

## 9) Nguồn tham khảo

- OpenAI API Pricing: https://openai.com/api/pricing/
- GPT-5.4 model docs: https://developers.openai.com/api/docs/models/gpt-5.4/
- GPT-4o model docs: https://developers.openai.com/api/docs/models/gpt-4o/
- GPT-4o mini model docs: https://developers.openai.com/api/docs/models/gpt-4o-mini/
- Embedding pricing: https://platform.openai.com/docs/pricing/

