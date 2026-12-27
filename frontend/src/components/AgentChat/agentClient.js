import api from "../../api";

/**
 * @typedef {{ role: "user" | "assistant", content: string }} ChatMessage
 * @typedef {{ reply: string, iterations?: number }} AgentChatResponse
 */

export async function sendAgentMessage({ message, history, signal }) {
  return api.post(
    "/api/agent/chat",
    { message, history },
    { signal, timeout: 30000 }
  );
}
