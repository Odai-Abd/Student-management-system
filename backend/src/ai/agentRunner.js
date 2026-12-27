const { getGroqClient, getGroqModel } = require("./groqService");
const { getSkillPrompt, normalizeRole } = require("./skillsRegistry");
const { getToolsForRole, executeTool } = require("./academicTools");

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

  for (let i = 0; i < maxIterations; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
      response = await client.chat.completions.create(
        {
          model,
          messages,
          tools,
          tool_choice: "auto",
        },
        { signal: controller.signal }
      );
    } finally {
      clearTimeout(timer);
    }

    const assistantMessage = response.choices?.[0]?.message;
    if (!assistantMessage) {
      throw new Error("Empty response from Groq model");
    }

    messages.push(assistantMessage);

    const toolCalls = assistantMessage.tool_calls || [];
    if (toolCalls.length === 0) {
      return {
        reply: assistantMessage.content || "",
        iterations: i + 1,
      };
    }

    for (const call of toolCalls) {
      const toolName = call.function?.name;
      const toolArgs = call.function?.arguments;
      let result;

      try {
        result = await executeTool(toolName, toolArgs, {
          role: normalizedRole,
          userId,
        });
      } catch (err) {
        result = { error: err.message || "Tool execution failed" };
      }

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }
  }

  return {
    reply: "تم الوصول للحد الأقصى من خطوات المعالجة قبل إكمال الرد.",
    iterations: maxIterations,
  };
}

module.exports = { runAgent };