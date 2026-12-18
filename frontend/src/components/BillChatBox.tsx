"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Send } from "lucide-react";
import {
  ANTICIPATION_HOVER,
  EASE_ORGANIC,
  setPointerOriginVars,
  SPRING_CRISP,
  SPRING_TACTILE,
  SQUASH_TAP,
} from "@/lib/motion";
import type { AuditReport, ChatMsg } from "@/types/audit";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

interface BillChatBoxProps {
  report: AuditReport;
  lang: "en" | "hi";
  initialMessages?: ChatMsg[];
  sessionToken?: string | null;
}

const STARTERS_EN = [
  "Why were these items flagged?",
  "How do I talk to the billing desk?",
  "Which missing paper matters most?",
];

const STARTERS_HI = [
  "ये शुल्क क्यों हटाए जा सकते हैं?",
  "बिलिंग डेस्क से क्या बात करूं?",
  "कौन सा छूटा कागज़ सबसे ज़रूरी है?",
];

export function BillChatBox({
  report,
  lang,
  initialMessages,
  sessionToken,
}: BillChatBoxProps) {
  const [messages, setMessages] = useState<ChatMsg[]>(initialMessages || []);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [poweredBy, setPoweredBy] = useState<"gemini" | "local_fallback" | null>(
    null
  );
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages(initialMessages || []);
    setInput("");
    setPoweredBy(null);
  }, [report.audit_id, report.scheme, initialMessages]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMsg = { role: "user", content: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setIsSending(true);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (sessionToken) {
        headers["X-Session-Token"] = sessionToken;
      }

      const res = await fetch(`${API_BASE}/api/audit/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          report,
          question: trimmed,
          history: messages,
          lang,
        }),
      });
      if (!res.ok) {
        throw new Error("Could not reach the assistant.");
      }
      const data = await res.json();
      setPoweredBy(data.powered_by);
      setMessages([
        ...nextHistory,
        { role: "assistant", content: data.reply },
      ]);
    } catch {
      setMessages([
        ...nextHistory,
        {
          role: "assistant",
          content:
            lang === "hi"
              ? "क्षमा करें, अभी जवाब नहीं मिल सका। कृपया दोबारा प्रयास करें।"
              : "Could not reach the assistant right now. Please try again.",
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const starters = lang === "hi" ? STARTERS_HI : STARTERS_EN;

  return (
    <section className="no-print mt-6 border-t border-zinc-200 pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium text-zinc-900">
            {lang === "hi" ? "इस बिल के बारे में पूछें" : "Ask about this bill"}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            {lang === "hi"
              ? "इस बिल के आंकड़ों के आधार पर तुरंत जवाब पाएं"
              : "Get answers grounded in the line items and figures above"}
          </p>
        </div>
        {poweredBy === "gemini" && (
          <span className="text-[11px] text-zinc-400">Gemini</span>
        )}
      </div>

      {messages.length === 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {starters.map((q, idx) => (
            <motion.button
              key={q}
              type="button"
              disabled={isSending}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, delay: idx * 0.04, ease: EASE_ORGANIC }}
              whileHover={ANTICIPATION_HOVER}
              whileTap={SQUASH_TAP}
              onClick={() => sendQuestion(q)}
              className="min-h-[34px] rounded-full border-2 border-zinc-900 bg-[#FAF9F7] px-3.5 py-1.5 text-xs font-bold text-zinc-900 shadow-[2px_2px_0px_#18181b] transition-colors hover:bg-amber-100"
            >
              {q}
            </motion.button>
          ))}
        </div>
      )}

      {messages.length > 0 && (
        <div
          ref={scrollRef}
          className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1"
        >
          {messages.map((m, idx) => {
            const isUser = m.role === "user";
            return (
              <motion.div
                key={idx}
                initial={{
                  opacity: 0,
                  x: isUser ? 10 : -10,
                  y: 8,
                  scale: 0.97,
                }}
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                transition={{ duration: 0.22, ease: EASE_ORGANIC }}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-xl border-2 border-zinc-900 px-3.5 py-2.5 text-xs leading-relaxed shadow-[2px_2px_0px_#18181b] ${
                    isUser
                      ? "bg-amber-200 font-medium text-zinc-900"
                      : "bg-[#FAF9F7] text-zinc-800"
                  }`}
                >
                  {m.content}
                </div>
              </motion.div>
            );
          })}

          {isSending && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_CRISP}
              className="flex justify-start"
            >
              <div className="rounded-xl border border-zinc-200 bg-[#FAF9F7] px-3.5 py-2 text-xs text-zinc-400">
                {lang === "hi" ? "सोच रहा हूँ..." : "Thinking..."}
              </div>
            </motion.div>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="mt-4 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isSending}
          placeholder={
            lang === "hi"
              ? "कोई भी शुल्क या कागज़ के बारे में पूछें..."
              : "Ask about any charge, limit, or missing paper..."
          }
          className="comic-input min-h-[38px] flex-1 px-3.5 py-2 text-xs text-zinc-900 placeholder:text-zinc-400"
        />
        <motion.button
          type="submit"
          disabled={isSending || input.trim().length === 0}
          whileHover={ANTICIPATION_HOVER}
          whileTap={SQUASH_TAP}
          transition={SPRING_TACTILE}
          onPointerDown={setPointerOriginVars}
          className="comic-btn origin-surface inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-200 px-4 py-2 text-xs font-bold text-zinc-900 disabled:opacity-40"
        >
          <Send className="h-3 w-3" strokeWidth={1.5} />
          {lang === "hi" ? "पूछें" : "Ask"}
        </motion.button>
      </form>
    </section>
  );
}
