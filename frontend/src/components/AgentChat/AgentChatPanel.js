import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FaComments,
  FaGraduationCap,
  FaPaperPlane,
  FaRedoAlt,
  FaSignInAlt,
  FaStop,
  FaTimes,
} from "react-icons/fa";
import useAgentChat from "./useAgentChat";
import "./AgentChatPanel.css";

const ROLE_QUESTIONS = {
  student: [
    "ما المقررات المسجلة لي؟",
    "أعطني ملخصاً عن حضوري.",
  ],
  instructor: [
    "ما الشُعب المسندة إليّ؟",
    "كيف أتابع طلاب الشُعب؟",
  ],
  registrar: [
    "كم عدد الشُعب في النظام؟",
    "ما المهام الأكاديمية التي يمكنك مساعدتي فيها؟",
  ],
  admin: [
    "كم عدد الشُعب في النظام؟",
    "ما ملخص حالة النظام؟",
  ],
};

const ARABIC_TEXT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/;
const LIST_ITEM = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/;

function directionFor(text) {
  return ARABIC_TEXT.test(text) ? "rtl" : "ltr";
}

function splitTableRow(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function parseReply(content) {
  const lines = content.split(/\r?\n/);
  const blocks = [];
  let paragraph = [];
  let index = 0;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: "paragraph", lines: paragraph });
      paragraph = [];
    }
  };

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      flushParagraph();
      index += 1;
      continue;
    }

    if (line.includes("|") && TABLE_SEPARATOR.test(lines[index + 1] || "")) {
      flushParagraph();
      const headers = splitTableRow(line);
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].includes("|") && lines[index].trim()) {
        rows.push(splitTableRow(lines[index]));
        index += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    const listMatch = line.match(LIST_ITEM);
    if (listMatch) {
      flushParagraph();
      const items = [];
      while (index < lines.length) {
        const itemMatch = lines[index].match(LIST_ITEM);
        if (!itemMatch) break;
        items.push(itemMatch[1]);
        index += 1;
      }
      blocks.push({ type: "list", items });
      continue;
    }

    const headingMatch = line.match(/^\s{0,3}(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      blocks.push({
        type: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2],
      });
      index += 1;
      continue;
    }

    paragraph.push(line);
    index += 1;
  }

  flushParagraph();
  return blocks;
}

function ReplyContent({ content }) {
  return (
    <div className="agent-chat-reply">
      {parseReply(content).map((block, blockIndex) => {
        if (block.type === "table") {
          return (
            <div className="agent-chat-table-wrap" key={`table-${blockIndex}`}>
              <table className="agent-chat-table">
                <thead>
                  <tr>
                    {block.headers.map((cell, cellIndex) => (
                      <th key={`head-${cellIndex}`} dir={directionFor(cell)}>{cell}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={`row-${rowIndex}`}>
                      {block.headers.map((_, cellIndex) => {
                        const cell = row[cellIndex] || "";
                        return <td key={`cell-${cellIndex}`} dir={directionFor(cell)}>{cell}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === "list") {
          return (
            <ul className="agent-chat-list" key={`list-${blockIndex}`}>
              {block.items.map((item, itemIndex) => (
                <li dir={directionFor(item)} key={`item-${itemIndex}`}>{item}</li>
              ))}
            </ul>
          );
        }

        if (block.type === "heading") {
          const Heading = `h${block.level}`;
          return <Heading dir={directionFor(block.text)} key={`heading-${blockIndex}`}>{block.text}</Heading>;
        }

        return (
          <p dir={directionFor(block.lines.join(" "))} key={`paragraph-${blockIndex}`}>
            {block.lines.map((text, lineIndex) => (
              <React.Fragment key={`line-${lineIndex}`}>
                {lineIndex > 0 && <br />}
                {text}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function AgentChatPanel({ role }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const listRef = useRef(null);
  const navigate = useNavigate();
  const {
    messages,
    loading,
    error,
    waitRemaining,
    sendMessage,
    cancelRequest,
    clearConversation,
    clearError,
  } = useAgentChat();

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  if (!ROLE_QUESTIONS[role]) return null;

  const submit = async (event) => {
    event.preventDefault();
    const sent = await sendMessage(draft);
    if (sent) setDraft("");
  };

  const askQuickQuestion = (question) => {
    setDraft("");
    sendMessage(question);
  };

  return (
    <div className="agent-chat-widget" dir="rtl">
      {open && (
        <section className="agent-chat-panel" aria-label="المساعد الأكاديمي">
          <header className="agent-chat-header">
            <div className="agent-chat-brand">
              <span className="agent-chat-brand-icon"><FaGraduationCap /></span>
              <div>
                <strong>المساعد الأكاديمي</strong>
                <span>محادثة مرتبطة بحسابك</span>
              </div>
            </div>
            <div className="agent-chat-header-actions">
              <button
                type="button"
                className="agent-chat-icon-button"
                onClick={clearConversation}
                aria-label="بدء محادثة جديدة"
                title="محادثة جديدة"
              >
                <FaRedoAlt />
              </button>
              <button
                type="button"
                className="agent-chat-icon-button"
                onClick={() => setOpen(false)}
                aria-label="إغلاق المحادثة"
              >
                <FaTimes />
              </button>
            </div>
          </header>

          <div className="agent-chat-messages" ref={listRef} aria-live="polite">
            {messages.map((message, index) => (
              <article
                className={`agent-chat-message is-${message.role}`}
                key={`${index}-${message.role}`}
              >
                <span className="agent-chat-message-label">
                  {message.role === "user" ? "أنت" : "المساعد"}
                </span>
                <ReplyContent content={message.content} />
              </article>
            ))}
            {loading && (
              <div className="agent-chat-loading" role="status">
                <span className="agent-chat-loading-dots" aria-hidden="true"><i /><i /><i /></span>
                <span>جارٍ إعداد الرد...</span>
              </div>
            )}
          </div>

          {messages.length === 1 && (
            <div className="agent-chat-suggestions" aria-label="أسئلة مقترحة">
              {ROLE_QUESTIONS[role].map((question) => (
                <button
                  type="button"
                  key={question}
                  disabled={loading || waitRemaining > 0}
                  onClick={() => askQuickQuestion(question)}
                >
                  {question}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div className={`agent-chat-alert is-${error.kind}`} role="alert">
              <span>{error.text}{waitRemaining > 0 ? ` (${waitRemaining} ثانية)` : ""}</span>
              {error.kind === "auth" && (
                <button type="button" onClick={() => navigate("/login")}>
                  <FaSignInAlt /> تسجيل الدخول
                </button>
              )}
              {error.kind !== "auth" && (
                <button type="button" onClick={clearError} aria-label="إخفاء التنبيه">
                  <FaTimes />
                </button>
              )}
            </div>
          )}

          <form className="agent-chat-form" onSubmit={submit}>
            <label className="agent-chat-sr-only" htmlFor="agent-chat-input">اكتب سؤالك</label>
            <textarea
              id="agent-chat-input"
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                if (error?.kind === "validation") clearError();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submit(event);
                }
              }}
              placeholder="اكتب سؤالك هنا..."
              rows={2}
              maxLength={4000}
              disabled={loading}
              dir={directionFor(draft)}
            />
            {loading ? (
              <button
                type="button"
                className="agent-chat-send is-stop"
                onClick={cancelRequest}
                aria-label="إيقاف الرد"
                title="إيقاف الرد"
              >
                <FaStop />
              </button>
            ) : (
              <button
                type="submit"
                className="agent-chat-send"
                disabled={!draft.trim() || waitRemaining > 0}
                aria-label="إرسال السؤال"
              >
                <FaPaperPlane />
              </button>
            )}
          </form>
          <div className="agent-chat-footer">لا تشارك كلمات المرور أو المعلومات الحساسة.</div>
        </section>
      )}

      <button
        type="button"
        className={`agent-chat-launcher ${open ? "is-open" : ""}`}
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label={open ? "إغلاق المساعد الأكاديمي" : "فتح المساعد الأكاديمي"}
      >
        {open ? <FaTimes /> : <><FaComments /><span>اسأل المساعد</span></>}
      </button>
    </div>
  );
}

export default AgentChatPanel;
