import { useCallback, useEffect, useRef, useState } from "react";
import { sendAgentMessage } from "./agentClient";

const HISTORY_LIMIT = 8;
const INITIAL_MESSAGE = {
  role: "assistant",
  content: "مرحباً! أنا مساعدك الأكاديمي. كيف يمكنني مساعدتك؟",
};

function appendMessages(current, next) {
  return [...current, ...next].slice(-80);
}

export default function useAgentChat() {
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [waitRemaining, setWaitRemaining] = useState(0);
  const controllerRef = useRef(null);

  useEffect(() => {
    if (waitRemaining <= 0) return undefined;
    const timer = window.setTimeout(() => {
      setWaitRemaining((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [waitRemaining]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const sendMessage = useCallback(async (value) => {
    const message = typeof value === "string" ? value.trim() : "";
    if (!message) {
      setError({ kind: "validation", text: "اكتب سؤالك قبل الإرسال." });
      return false;
    }
    if (loading || waitRemaining > 0) return false;

    setError(null);
    const history = messages
      .slice(-HISTORY_LIMIT)
      .map(({ role, content }) => ({ role, content }));
    const userMessage = { role: "user", content: message };
    setMessages((current) => appendMessages(current, [userMessage]));

    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);

    try {
      const { data } = await sendAgentMessage({
        message,
        history,
        signal: controller.signal,
      });

      if (typeof data?.reply !== "string" || !data.reply.trim()) {
        throw new Error("Invalid assistant response");
      }

      setMessages((current) => appendMessages(current, [
        { role: "assistant", content: data.reply },
      ]));
      return true;
    } catch (requestError) {
      if (controller.signal.aborted || requestError.code === "ERR_CANCELED") {
        return false;
      }

      const status = requestError.response?.status;
      if (status === 401) {
        setError({
          kind: "auth",
          text: "انتهت صلاحية الجلسة. سجّل الدخول مجدداً للمتابعة.",
        });
      } else if (status === 400) {
        setError({
          kind: "validation",
          text: "تعذّر قبول الرسالة. راجع نص السؤال وحاول مجدداً.",
        });
      } else if (status === 429) {
        setWaitRemaining(60);
        setError({
          kind: "rate-limit",
          text: "تم تجاوز الحد المؤقت للطلبات. انتظر قليلاً قبل المحاولة مجدداً.",
        });
      } else if (status === 504) {
        setError({
          kind: "server",
          text: "استغرق الرد وقتاً أطول من المتوقع. حاول مجدداً بعد قليل.",
        });
      } else {
        setError({
          kind: "server",
          text: "تعذّر إكمال الطلب حالياً. حاول مجدداً بعد قليل.",
        });
      }
      return false;
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setLoading(false);
      }
    }
  }, [loading, messages, waitRemaining]);

  const cancelRequest = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  const clearConversation = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setLoading(false);
    setMessages([INITIAL_MESSAGE]);
    setError(null);
  }, []);

  return {
    messages,
    loading,
    error,
    waitRemaining,
    sendMessage,
    cancelRequest,
    clearConversation,
    clearError: () => setError(null),
  };
}
