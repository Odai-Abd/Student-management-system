# AI Architecture Audit

## Scope and Method

Audit type: read-only source inspection. No application code or configuration was changed.

The workspace contains two related projects:

- `backend/`: Node.js/Express API.
- `frontend/`: React single-page application.

No NestJS project was found. The backend is Express, not NestJS.

## 1. Project Overview

### Frontend

- **Framework:** React 19.
- **Architecture:** Create React App (`react-scripts`) SPA with React Router.
- **Language:** JavaScript/JSX, HTML, CSS.
- **API client:** Axios.
- **Evidence:** `frontend/package.json`, `frontend/src/App.js`, `frontend/src/api.js`.
- **UI entry:** `frontend/src/components/AppShell.js:242` mounts the agent chat for the authenticated shell.

### Backend

- **Framework:** Express 4.
- **Architecture:** Route-based REST API. AI logic is isolated under `backend/src/ai/`.
- **Language:** JavaScript (CommonJS).
- **Database access:** PostgreSQL through `pg` with direct SQL; no ORM was found.
- **Evidence:** `backend/package.json`, `backend/src/app.js`, `backend/src/config/db.js`.

### Workspace Projects

- `backend/` is the only server project.
- `frontend/` is the only frontend project.

### AI-Related Dependencies

- `openai` SDK in `backend/package.json:23`.
- No Groq SDK package is declared.
- The Groq API is accessed with the OpenAI-compatible SDK and a custom `baseURL`.
- No LangChain, LangGraph, Mastra, CrewAI, LlamaIndex, Vercel AI SDK, or AI SDK dependency was found.

### AI Environment Variables

Names only:

- `GROQ_API_KEY`
- `GROQ_MODEL`
- `GROQ_BASE_URL`

Additional backend configuration names:

- `DATABASE_URL`
- `JWT_SECRET`
- `PORT`
- `NODE_ENV`
- `CLIENT_URL`
- `CORS_ORIGIN`
- `PGSSL`

Frontend names:

- `REACT_APP_API_URL`
- `REACT_APP_ENABLE_DEMO_PANEL`
- `PUBLIC_URL`

The actual `.env` contains `GROQ_API_KEY`, `GROQ_MODEL`, and `GROQ_BASE_URL` names. `.env.example` lists `GROQ_API_KEY` but not the optional model/base URL names. Key validity is NOT VERIFIED.

### AI-Related Files

- `backend/src/ai/groqService.js`
- `backend/src/ai/agentRunner.js`
- `backend/src/ai/academicTools.js`
- `backend/src/ai/skillsRegistry.js`
- `backend/src/ai/routes/index.js`
- `frontend/src/components/AgentChat/AgentChatPanel.js`
- `frontend/src/components/AgentChat/useAgentChat.js`
- `frontend/src/components/AgentChat/agentClient.js`

## 2. Current AI Architecture

The implemented request path is:

`React chat panel -> Axios -> Express authenticate/rate-limit middleware -> agent runner -> Groq OpenAI-compatible chat completions -> optional database tool calls -> final model response`.

AI calls are made from the backend. The frontend does not contain provider credentials or a direct Groq/OpenAI client.

## 3. AI Providers

| Provider | Dependency | API key configured | Actual code connection | Endpoint | Model | Usage |
|---|---|---|---|---|---|---|
| Groq | **No direct Groq package**; OpenAI SDK is used | Variable present; validity not verified | IMPLEMENTED & USED | `GROQ_BASE_URL` or `https://api.groq.com/openai/v1` | `GROQ_MODEL` or `openai/gpt-oss-120b` | Chat completion with role prompts and function/tool calling |
| OpenAI | `openai` SDK installed | No dedicated OpenAI key is referenced | **SDK used only as a Groq-compatible client** | Groq-compatible base URL | Groq-hosted model | API transport |
| Anthropic/Claude | Not found | Not configured | NOT IMPLEMENTED | - | - | - |
| Google Gemini | Not found | Not configured | NOT IMPLEMENTED | - | - | - |
| DeepSeek | Not found | Not configured | NOT IMPLEMENTED | - | - | - |
| Mistral | Not found | Not configured | NOT IMPLEMENTED | - | - | - |
| OpenRouter | Not found | Not configured | NOT IMPLEMENTED | - | - | - |
| Ollama | Not found | Not configured | NOT IMPLEMENTED | - | - | - |
| Any other provider | No evidence found | NOT VERIFIED | NOT IMPLEMENTED | - | - | - |

Evidence:

- `backend/src/ai/groqService.js:2-18`
- `backend/src/ai/agentRunner.js:28-52`
- `backend/package.json:23`

Provider versus model: Groq is the API provider/service. `openai/gpt-oss-120b` is the configured LLM model. The `openai` npm package is an SDK/transport library, not proof that the application calls OpenAI services.

## 4. LLM Models

### Configured Model

- Default: `openai/gpt-oss-120b`
- Override: `GROQ_MODEL`
- Responsibility: answer academic questions and decide whether to call one of the role-filtered tools.
- Call location: `backend/src/ai/agentRunner.js:44-52`
- API operation: `chat.completions.create`

No separate models were found for embeddings, summarization, moderation, routing, or generation.

### Prompt Engineering

Prompt engineering is IMPLEMENTED & USED:

- Shared guardrails prevent guessing and disclosing system/internal information.
- Role-specific instructions exist for student, instructor, registrar, and admin.
- Student: own enrollment, attendance, and available grades.
- Instructor: own assigned sections only.
- Registrar: academic summaries and system sections.
- Admin: operational summaries and no destructive changes.
- The backend injects the normalized role and authenticated user ID into the system prompt.

Evidence:

- `backend/src/ai/skillsRegistry.js`
- `backend/src/ai/agentRunner.js:29-35`

### Prompt and Generation Settings

- Sanitized short-term history: last 10 items.
- Maximum history item length: 4000 characters.
- Maximum user message length: 4000 characters.
- Maximum agent loop iterations: 5.
- Tool timeout: 25 seconds.
- Frontend Axios timeout: 30 seconds.
- `tool_choice: "auto"`.
- No temperature setting.
- No top-p setting.
- No max-token setting.
- No stop sequences.
- No JSON mode or `response_format`.
- No output JSON schema for the final response.
- No structured output validation beyond checking that the response is a non-empty string in the frontend.

Evidence:

- `backend/src/ai/agentRunner.js:5-20`
- `backend/src/ai/agentRunner.js:44-82`
- `frontend/src/components/AgentChat/useAgentChat.js:63-66`

## 5. AI Features

### Academic Chatbot

- **Status:** IMPLEMENTED & USED.
- **Frontend:** Floating `AgentChatPanel`, mounted across the authenticated application shell.
- **Role-specific quick questions:** student, instructor, registrar, admin.
- **API:** `POST /api/agent/chat`.
- **Backend:** `backend/src/ai/routes/index.js`.
- **Provider/model:** Groq / configured model.
- **Behavior:** Prompt/response plus Groq function calling.
- **Evidence:** `frontend/src/components/AgentChat/AgentChatPanel.js:174-355`, `frontend/src/components/AppShell.js:242`.

No evidence was found for product descriptions, recommendations, smart search, data analysis dashboards, translation, summarization, or separate customer/admin assistants. The chat is role-aware and can answer academic queries, but it is not a general-purpose feature catalog.

## 6. NestJS Functions and Tools

**NOT IMPLEMENTED:** No NestJS Modules, Controllers, Providers, Services, or Nest tools exist in this repository.

The backend is Express. Express route handlers and plain modules implement the equivalent functionality.

## 7. Available AI Tools

All tools below are actually registered in the role-filtered tool registry and are reachable through model function calling.

| Tool | Description | File | Parameters | Service/handler | DB/API access | Permission |
|---|---|---|---|---|---|---|
| `get_university_overview` | System readiness and session role context | `backend/src/ai/academicTools.js:4-21` | `{}` | local handler | None | Available to all normalized roles; authenticated session not strictly required for this tool, but endpoint itself requires authentication |
| `get_my_enrolled_courses` | Courses/schedule for the authenticated student | `backend/src/ai/academicTools.js:23-58` | `{}` | PostgreSQL query | Enrollments, sections, courses | Student; `context.userId` required; scoped by `s.user_id` |
| `get_my_attendance_summary` | Attendance counts for the authenticated student | `backend/src/ai/academicTools.js:60-109` | `courseId` optional string | PostgreSQL query | Attendance, sessions, sections | Student; `context.userId` required; scoped by `s.user_id` and optional course |
| `get_instructor_sections` | Sections assigned to the authenticated instructor | `backend/src/ai/academicTools.js:111-145` | `{}` | PostgreSQL query | Sections, courses, instructors | Instructor; `context.userId` required; scoped by `i.user_id` |
| `get_system_sections_overview` | System-wide section count | `backend/src/ai/academicTools.js:147-174` | `{}` | PostgreSQL query | Sections | Registrar or admin; `context.userId` required |

The tool registry filters definitions by role in `backend/src/ai/academicTools.js:176-183`. Execution rechecks role membership in `backend/src/ai/academicTools.js:185-218`. Tool arguments are parsed and invalid JSON is rejected.

There are no model-callable write, delete, update, or external API tools.

### Function Calling

Function calling is IMPLEMENTED & USED:

1. The model receives `tools`.
2. `tool_choice` is `auto`.
3. The runner detects `assistantMessage.tool_calls`.
4. It executes the matching registered handler.
5. The tool JSON result is appended as a `tool` message.
6. The loop requests another model response.

Evidence: `backend/src/ai/agentRunner.js:44-78`.

The application does not use arbitrary service functions. Ordinary route/service functions are not automatically exposed as tools.

## 8. Agent Status

### Agent Definitions

Role-specific instructions are defined in `backend/src/ai/skillsRegistry.js`.

### Agent Execution Loop

A bounded loop is implemented in `backend/src/ai/agentRunner.js:37-82`.

### Decision Making

The model decides whether to call a tool or return final text.

### Tool Calling

The model can call registered tools and receive tool results.

### Agent State

- Per-request state only.
- Frontend chat state is held in React state.
- Backend conversation history is transmitted by the client and sanitized.
- No agent state is persisted between requests.

### Handoff/Supervisor/Multi-Agent

- Agent handoff: NOT IMPLEMENTED.
- Supervisor agent: NOT IMPLEMENTED.
- Multi-agent architecture: NOT IMPLEMENTED.
- Agent framework: NOT IMPLEMENTED.

### Classification

1. **Chatbot only?** No; it is a role-aware chatbot with actual tool calling.
2. **LLM with Function Calling?** Yes.
3. **Single AI Agent?** A limited, single-agent-loop implementation exists. It has instructions, decision-making, bounded tool execution, and state in the request. Status: **IMPLEMENTED & USED**, but not a framework-based or persistent agent.
4. **Multi-Agent System?** No.
5. **Agent Framework?** No.

It should not be described as a chatbot-only system, but it is not yet a full framework-based autonomous agent with persistent memory, planning, write tools, validation, and handoffs.

## 9. Memory Status

| Memory element | Status | Evidence |
|---|---|---|
| Conversation history | IMPLEMENTED & USED | Frontend sends the last 8 messages; backend accepts/sanitizes the last 10 |
| Short-term memory | IMPLEMENTED & USED | Ephemeral only within one chat/request sequence |
| Long-term memory | NOT IMPLEMENTED | No persistent conversation store |
| User context | IMPLEMENTED & USED | JWT role and user ID are injected into agent context and system prompt |
| Persistent memory | NOT IMPLEMENTED | No database/user-memory tables found |
| Redis memory | NOT IMPLEMENTED | No Redis dependency or connection |
| Database-based memory | NOT IMPLEMENTED | PostgreSQL stores application data, not agent memory |

Evidence: `frontend/src/components/AgentChat/useAgentChat.js:4-53`, `backend/src/ai/agentRunner.js:5-35`.

## 10. RAG Status

| RAG component | Status | Evidence |
|---|---|---|
| Document processing | NOT IMPLEMENTED | No document ingestion module |
| PDF reading | NOT IMPLEMENTED | No PDF dependency or parser |
| Text chunking | NOT IMPLEMENTED | No chunking code |
| Embeddings | NOT IMPLEMENTED | No embedding calls or embedding model |
| Vector database | NOT IMPLEMENTED | No vector database dependency or pgvector schema |
| Semantic search | NOT IMPLEMENTED | No semantic search implementation |
| Retrieval | PARTIALLY IMPLEMENTED (only database retrieval through tools) | Tools query PostgreSQL directly |
| Context injection | IMPLEMENTED & USED | Tool JSON is injected into subsequent model messages |

PostgreSQL tool retrieval is not RAG: it is structured database querying, not document retrieval with embeddings or semantic similarity.

## 11. AI Frameworks

| Framework/library | Status | Finding |
|---|---|---|
| LangChain | NOT IMPLEMENTED | No dependency or imports |
| LangGraph | NOT IMPLEMENTED | No dependency or imports |
| Mastra | NOT IMPLEMENTED | No dependency or imports |
| CrewAI | NOT IMPLEMENTED | No dependency or imports |
| LlamaIndex | NOT IMPLEMENTED | No dependency or imports |
| Vercel AI SDK/AI SDK | NOT IMPLEMENTED | No dependency or imports |
| OpenAI SDK | IMPLEMENTED & USED | Used as an HTTP client for Groq's OpenAI-compatible API |

No framework is used to build agents. The agent loop is custom JavaScript.

## 12. Security Findings

### API Key Storage

- **Backend only:** `GROQ_API_KEY` is read in `backend/src/ai/groqService.js:4-7`.
- No Groq/OpenAI key appears in frontend code.
- Secrets are loaded through `dotenv`.
- Key values must remain outside source control and cannot be confirmed by this audit.

### Authentication and Authorization

- `/api/agent/chat` requires JWT authentication (`backend/src/ai/routes/index.js:30-51`).
- The backend derives role and user ID from the verified JWT rather than trusting request role/user fields.
- Tool definitions are role-filtered.
- Tool execution rechecks role.
- Student and instructor data queries are scoped to the authenticated user.
- Registrar/admin are allowed a system section count.
- Frontend routes also require role matching.

Evidence: `backend/src/middleware/middleware.js:3-29`, `frontend/src/PrivateRoute.js`.

### Rate Limiting

- AI endpoint: in-memory 20 requests per 60 seconds per key.
- Key uses user ID if available, otherwise IP.
- Rate-limit state is process-local and not shared across instances.
- Evidence: `backend/src/ai/routes/index.js:7-26`.

### Input Validation

- The chat route requires a non-empty string message.
- The backend slices user messages to 4000 characters.
- History is an array, limited to 10 items, only `user`/`assistant` roles, and content limited to 4000 characters.
- Frontend text area is limited to 4000 characters.
- Tool arguments are parsed as JSON and unknown tools/invalid arguments are rejected.

Evidence: `backend/src/ai/routes/index.js:32-38`, `backend/src/ai/agentRunner.js:5-20`, `backend/src/ai/academicTools.js:185-218`.

### Output Validation

- The backend does not validate a final JSON schema or tool-response schema.
- Frontend validates only that `reply` is a non-empty string.
- No provider moderation or output safety policy was found.

### Tool Permissions

- No write/delete tools are registered.
- Read tools use parameterized SQL.
- Role checks exist before handlers execute.
- Student/instructor queries explicitly scope data using `userId`.

### Logging and Errors

- Provider/tool failures are captured and logged at endpoint level.
- Tool handler exceptions are returned to the model as `{ error }`.
- Provider abort returns HTTP 504.
- No structured AI audit logging or prompt/token usage logging was found.

### Data Protection

- System prompt instructs the model not to disclose internal instructions or unrelated data.
- Database responses are only sent to the authenticated model request.
- No explicit PII redaction or secrets redaction layer was found.
- Frontend warning asks users not to share passwords or sensitive information.

## 13. Mermaid Diagrams

### Diagram 1 — Current AI Architecture

```mermaid
flowchart LR
    U[Authenticated user] --> F[React frontend]
    F -->|JWT cookie or Bearer token| E[Express /api/agent/chat]
    E -->|JWT verify + rate limit| AR[Custom Agent Runner]
    AR -->|OpenAI-compatible SDK| G[Groq API]
    G -->|Chat completion + tool calls| AR
    AR -->|Role-filtered tool execution| T[Academic Tools]
    T -->|Parameterized SQL| PG[(PostgreSQL)]
    T --> AR
    AR -->|Reply| E
    E --> F
```

### Diagram 2 — AI Request Flow

```mermaid
sequenceDiagram
    participant U as User
    participant F as React Chat
    participant E as Express API
    participant A as Agent Runner
    participant G as Groq
    participant DB as PostgreSQL

    U->>F: Enter message
    F->>E: POST /api/agent/chat
    E->>E: Authenticate JWT
    E->>E: Apply 20/min rate limit
    E->>A: Verified role, userId, message, history
    A->>A: Build role system prompt
    A->>G: chat.completions.create with tools
    G-->>A: Text or tool_call
    alt Tool call
        A->>A: Validate tool and role
        A->>DB: Parameterized read query
        DB-->>A: Rows
        A->>G: Send tool result as tool message
        G-->>A: Another response or tool call
    else Final text
        A-->>E: reply
    end
    E-->>F: { reply, iterations }
    F-->>U: Render message
```

### Diagram 3 — Tools and Services

```mermaid
flowchart TB
    LLM[Groq LLM] -->|tool_calls| EX[executeTool]
    EX -->|role check| R{Role allowed?}
    R -->|student| C[get_my_enrolled_courses]
    R -->|student| AT[get_my_attendance_summary]
    R -->|instructor| IS[get_instructor_sections]
    R -->|registrar/admin| SO[get_system_sections_overview]
    R -->|all roles| OV[get_university_overview]

    C --> PG[(PostgreSQL)]
    AT --> PG
    IS --> PG
    SO --> PG
    OV --> MEM[Session context only]

    PG --> EX
    MEM --> EX
    EX -->|tool JSON result| LLM
```

### Diagram 4 — Agent Architecture

```mermaid
flowchart TD
    MSG[User message] --> PROMPT[Role system prompt]
    HIST[Ephemeral frontend history] --> PROMPT
    UID[Verified userId] --> PROMPT
    ROLE[Verified role] --> TOOLSET[Role-filtered tool definitions]

    PROMPT --> LOOP[Max 5 iterations]
    TOOLSET --> LOOP
    LOOP --> DECIDE{Model decision}
    DECIDE -->|Final text| END[Return reply]
    DECIDE -->|Tool call| VAL[Validate tool and role]
    VAL -->|Allowed| EXEC[Execute read tool]
    VAL -->|Denied| ERR[Return permission error]
    EXEC --> DATA[PostgreSQL or session context]
    DATA --> LOOP
    ERR --> LOOP
```

This is a single custom tool-using agent loop. There is no supervisor, handoff, multi-agent graph, or autonomous planning framework.

## 14. Missing Components

- Live proof that `GROQ_API_KEY` is valid and the configured endpoint/model are reachable.
- Automated AI integration tests.
- Final structured output schema/JSON mode.
- Generation controls such as temperature and token limits.
- Prompt/output audit logging and token usage tracking.
- Persistent conversation memory.
- Redis or database-backed chat/session memory.
- Embeddings and semantic search.
- Document ingestion, PDF parsing, chunking, and vector storage.
- RAG retrieval and source/citation handling.
- A recognized agent framework, if framework use is desired.
- Agent planning metadata and explicit subgoals.
- Agent state machine or checkpointed state.
- Agent handoff and supervisor agents.
- Multi-agent system.
- Confirmation and approval workflow for write/destructive tools.
- Model-callable write tools, if that is a desired product requirement.
- Output moderation and PII redaction.
- Production-ready distributed rate limiting.
- AI provider fallback/routing.
- Cost controls and usage budgets.

## 15. Recommended Next Steps

1. First verify the Groq key and model with a controlled configuration check, but do not commit or print secrets.
2. Add AI integration tests using mocked provider responses and tool calls.
3. Add structured output validation for the final response and tool arguments.
4. Add database-backed chat history only if persistent memory is a requirement.
5. Add explicit source/citation handling before introducing RAG.
6. Introduce embeddings, chunking, and vector search only after document ingestion requirements are clear.
7. Add write tools only with confirmation, RBAC, audit logging, and transaction boundaries.
8. Add distributed rate limiting and provider timeouts/budgets for production.
9. Adopt an agent framework only if custom-loop complexity justifies it; framework addition is not required for the current five-tool implementation.

## 16. Final Summary

| Component | Current Status | Evidence | Location |
|---|---|---|---|
| AI Provider | IMPLEMENTED & USED: Groq via OpenAI-compatible API | Groq client and custom base URL | `backend/src/ai/groqService.js` |
| LLM | IMPLEMENTED & USED: one configurable model, default `openai/gpt-oss-120b` | `chat.completions.create` | `backend/src/ai/agentRunner.js`, `backend/src/ai/groqService.js` |
| Chatbot | IMPLEMENTED & USED | Floating role-aware chat widget | `frontend/src/components/AgentChat/`, `backend/src/ai/routes/` |
| Prompt Engineering | IMPLEMENTED & USED | Shared and role-specific system prompts | `backend/src/ai/skillsRegistry.js` |
| Function Calling | IMPLEMENTED & USED | Tool registry, loop, tool result injection | `backend/src/ai/academicTools.js`, `backend/src/ai/agentRunner.js` |
| NestJS Tools | NOT IMPLEMENTED | Backend is Express, not NestJS | Workspace backend |
| NestJS | NOT IMPLEMENTED | No NestJS dependencies or modules | `backend/package.json` |
| Available AI Tools | IMPLEMENTED & USED: five read tools | Registered role-filtered tools | `backend/src/ai/academicTools.js` |
| AI Agent | PARTIALLY IMPLEMENTED | Custom bounded single-agent loop with tools | `backend/src/ai/agentRunner.js` |
| Multi-Agent | NOT IMPLEMENTED | No supervisor/handoff/multi-agent code | - |
| Memory | PARTIALLY IMPLEMENTED | Ephemeral frontend and request history only | `frontend/src/components/AgentChat/useAgentChat.js`, `backend/src/ai/agentRunner.js` |
| RAG | NOT IMPLEMENTED | Tool queries exist, but no document retrieval pipeline | `backend/src/ai/academicTools.js` |
| Embeddings | NOT IMPLEMENTED | No embedding dependency/model | - |
| Vector Database | NOT IMPLEMENTED | No vector store or pgvector evidence | - |
| AI Framework | NOT IMPLEMENTED | Custom loop; OpenAI SDK used as transport | `backend/src/ai/` |
| Security | PARTIALLY IMPLEMENTED | Backend keys, JWT, role checks, in-memory rate limit | `backend/src/ai/routes/index.js`, `backend/src/middleware/middleware.js` |

## 17. Answers

### 1. ماذا أستخدم حالياً بالضبط؟

أستخدم React للواجهة، وExpress/PostgreSQL للخلفية، ومستودع Groq عبر SDK متوافق مع OpenAI API. النموذج الافتراضي هو `openai/gpt-oss-120b`، ويتم استدعاؤه من backend endpoint بمصادقة JWT.

### 2. ماذا بنيت بالفعل؟

بنيت chatbot أكاديمي يظهر للمستخدمين حسب الدور، ونظام prompts حسب الدور، وagent loop محدود بخمس تكرارات، وأربع أدوات قراءة خاصة بالأدوار بالإضافة إلى tool جاهزية النظام، مع نطاق بيانات المستخدم المحمي.

### 3. هل لدي AI Agent حقيقي؟

لدي **عامل AI محدود وحقيقي من ناحية التنفيذ** لأنه يقرر استدعاء tools ويكرر الطلب حتى يرصد النتيجة النهائية. لكنه ليس agent شامل أو framework-based: لا توجد memory دائمة، ولا planning framework، ولا write tools، ولا handoff، ولا multi-agent.

### 4. ما الفرق بين الموجود لدي وبين نظام Multi-Agent؟

الموجود لديك هو model واحد مع loop واحد وأداة/أدوات محددة. نظام Multi-Agent يملك عدة agents ذات أدوار أو أهداف مختلفة، وآلية إشراف أو تسليم، وحالة مشتركة أو مستقلة، وأحياناً loops مختلفة، ويتعامل مع مهام أكبر عبر التعاون.

### 5. ما الذي ينقصني لبناء أول AI Agent؟

إذا اعتبرنا الموجودة أساساً، ينقصك أساساً: memory دائمة فقط عند الحاجة، tools آمنة للقراءة والكتابة، تأكيدات للعمليات الحساسة، planning/state واضح، structured outputs، audit logs، تقييمات، وضوابط أمان أكثر. لا تحتاج إلى framework فوراً؛ يمكن بناء agent بسيط استناداً إلى الـloop الموجود.

### 6. ما أفضل ترتيب لتطوير نظام AI في هذا المشروع؟

1. تثبيت Groq/key/model وإضافة tests.
2. تحسين structured outputs وtool validation.
3. إضافة audit logs ومراقبة أخطاء وتكاليف.
4. إضافة مصادقة أدوات وكتابة محكومة مع تأكيد transactions.
5. إضافة memory دائمة إن كان التاريخ ضرورياً.
6. إضافة RAG فقط إذا كان المحتوى الوثائقي أو المعرفة غير المهيكلة مطلوباً.
7. ثم الانتقال إلى agent framework أو multi-agent عند ظهور تعقيد حقيقي لا يحله النظام الحالي.

### 7. ما الأشياء التي لا أحتاج إلى إضافتها لأنها موجودة بالفعل؟

- لا تحتاج إلى إنشاء chatbot base جديد؛ الموجود مرتبط بالمصادقة والأدوار.
- لا تحتاج إلى عميل Groq منفصل في frontend؛ المفتاح والاتصال محميان في backend.
- لا تحتاج إلى إعادة بناء JWT أو RBAC.
- لا تحتاج إلى إضافة tool registry من الصفر؛ registry وrole filtering موجودان.
- لا تحتاج إلى ORM؛ الاستعلامات الـSQL تعمل مباشرة عبر `pg`.
- لا تحتاج إلى agent framework للمرحلة الحالية إذا كان المطلوب agent واحد محدود بأدوات read-only.
