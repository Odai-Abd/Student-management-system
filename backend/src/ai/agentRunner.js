const { getGroqClient, getGroqModel } = require("./groqService");
const { getSkillPrompt, normalizeRole } = require("./skillsRegistry");
const { getToolsForRole, executeTool } = require("./academicTools");

const AI_TEMPERATURE = Number.isFinite(Number(process.env.AI_TEMPERATURE))
  ? Number(process.env.AI_TEMPERATURE)
  : 0.2;

const AI_MAX_TOKENS = Number.isFinite(Number(process.env.AI_MAX_TOKENS))
  ? Number(process.env.AI_MAX_TOKENS)
  : 1000;

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter(
      (item) =>
        item &&
        typeof item === "object" &&
        ["user", "assistant"].includes(item.role) &&
        typeof item.content === "string"
    )
    .slice(-10)
    .map((item) => ({ role: item.role, content: item.content.slice(0, 4000) }));
}

function safeSerializeToolOutput(output, maxChars = 8000) {
  try {
    const raw = typeof output === "string" ? output : JSON.stringify(output ?? {});
    if (typeof raw !== "string") return '{"ok":true}';
    return raw.length > maxChars ? `${raw.slice(0, maxChars)}... [truncated]` : raw;
  } catch {
    return JSON.stringify({ error: "tool_output_not_serializable" });
  }
}

function guardFinalReply(rawContent, { hitMaxIterations = false } = {}) {
  const text = typeof rawContent === "string" ? rawContent.trim() : "";
  if (text.length > 0) return text;

  if (hitMaxIterations) {
    return "تعذر إكمال الإجابة ضمن الحد المسموح من خطوات البحث. جرّب تضييق سؤالك.";
  }
  return "لم يولّد النموذج نصاً ظاهراً في هذه المحاولة. أعد إرسال السؤال أو بصيغة أوضح.";
}

function logAudit(entry) {
  console.info(
    JSON.stringify({
      scope: "ai_audit",
      ts: new Date().toISOString(),
      ...entry,
    })
  );
}

async function runAgent({
  message,
  role = "student",
  userId = null,
  history = [],
  maxIterations = 5,
  timeoutMs = 25000,
}) {
  const normalizedRole = normalizeRole(role);
  const client = getGroqClient();
  const model = getGroqModel();
  const tools = getToolsForRole(normalizedRole);

  const messages = [
    { role: "system", content: getSkillPrompt(normalizedRole, { userId }) },
    ...sanitizeHistory(history),
    { role: "user", content: String(message).slice(0, 4000) },
  ];

  let lastContent = "";
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;

  for (let i = 0; i < maxIterations; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = Date.now();

    let response;
    try {
      const payload = {
        model,
        messages,
        tool_choice: "auto",
        temperature: AI_TEMPERATURE,
        max_tokens: AI_MAX_TOKENS,
      };
      if (Array.isArray(tools) && tools.length > 0) {
        payload.tools = tools;
      }

      response = await client.chat.completions.create(payload, {
        signal: controller.signal,
      });

      const latencyMs = Date.now() - startedAt;
      const usage = response?.usage || {};
      totalPromptTokens += Number(usage.prompt_tokens || 0);
      totalCompletionTokens += Number(usage.completion_tokens || 0);

      logAudit({
        userId,
        role: normalizedRole,
        iteration: i + 1,
        toolName: null,
        status: "llm_ok",
        latencyMs,
        promptTokens: usage.prompt_tokens ?? null,
        completionTokens: usage.completion_tokens ?? null,
        reasoningTokens: usage.completion_tokens_details?.reasoning_tokens ?? null,
      });
    } catch (err) {
      logAudit({
        userId,
        role: normalizedRole,
        iteration: i + 1,
        toolName: null,
        status: err?.name === "AbortError" ? "timeout" : "llm_error",
        latencyMs: Date.now() - startedAt,
      });
      throw err;
    } finally {
      clearTimeout(timer);
    }

    const assistantMessage = response?.choices?.[0]?.message;
    if (!assistantMessage || typeof assistantMessage !== "object") {
      throw new Error("Empty response from Groq model");
    }

    lastContent = assistantMessage.content || "";
    messages.push(assistantMessage);

    const toolCalls = Array.isArray(assistantMessage.tool_calls)
      ? assistantMessage.tool_calls
      : [];

    if (toolCalls.length === 0) {
      return {
        reply: guardFinalReply(assistantMessage.content, { hitMaxIterations: false }),
        iterations: i + 1,
        usage: {
          prompt_tokens: totalPromptTokens,
          completion_tokens: totalCompletionTokens,
        },
      };
    }

    for (const call of toolCalls) {
      const toolName = call.function?.name;
      const toolArgs = call.function?.arguments;
      const toolStart = Date.now();
      let result;
      let status = "tool_ok";

      try {
        result = await executeTool(toolName, toolArgs, {
          role: normalizedRole,
          userId,
        });
      } catch (err) {
        status = "tool_error";
        result = { error: err.message || "Tool execution failed" };
      }

      logAudit({
        userId,
        role: normalizedRole,
        iteration: i + 1,
        toolName,
        status,
        latencyMs: Date.now() - toolStart,
      });

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: safeSerializeToolOutput(result),
      });
    }
  }

  return {
    reply: guardFinalReply(lastContent, { hitMaxIterations: true }),
    iterations: maxIterations,
    usage: {
      prompt_tokens: totalPromptTokens,
      completion_tokens: totalCompletionTokens,
    },
  };
}

module.exports = { runAgent };