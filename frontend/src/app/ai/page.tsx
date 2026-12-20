"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  Menu,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { API_BASE, useApp } from "@/context/AppContext";
import {
  capturePointerOrigin,
  EASE_ORGANIC,
  setPointerOriginVars,
  SPRING_CRISP,
  SPRING_TACTILE,
  SQUASH_TAP,
} from "@/lib/motion";
import type {
  AiConversationDetail,
  AiConversationSummary,
  AiMessageItem,
  AiSendMessageResponse,
  AiUpgradeResponse,
} from "@/types/audit";

const STARTERS = [
  "Check my saved bills — where am I being overcharged?",
  "What papers do I need so my insurance claim isn't rejected?",
  "Which hospital items like gloves & masks should be free?",
  "Review my health profile and list questions to ask my doctor",
];

export default function KavachAiPage() {
  const {
    user,
    token,
    isBooting,
    lang,
    openAuthModal,
    handleProfileUpdated,
  } = useApp();

  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState("New Health Chat");
  const [messages, setMessages] = useState<AiMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeNote, setUpgradeNote] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/api/ai/conversations`, {
        headers: { "X-Session-Token": token },
      });
      if (res.ok) {
        const data = await res.json();
        setConversations(data.conversations || []);
      }
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      loadConversations();
    }
  }, [loadConversations, token]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const openConversation = async (convId: string) => {
    if (!token) return;
    setErrorMsg(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/ai/conversations/${encodeURIComponent(convId)}`,
        { headers: { "X-Session-Token": token } }
      );
      if (res.ok) {
        const data: AiConversationDetail = await res.json();
        setActiveConvId(data.conversation.id);
        setActiveTitle(data.conversation.title);
        setMessages(data.messages);
        setSidebarOpen(false);
      }
    } catch {
      // ignore
    }
  };

  const handleNewChat = () => {
    setActiveConvId(null);
    setActiveTitle("New Health Chat");
    setMessages([]);
    setErrorMsg(null);
    setSidebarOpen(false);
  };

  const handleDeleteConv = async (convId: string) => {
    if (!token) return;
    const res = await fetch(
      `${API_BASE}/api/ai/conversations/${encodeURIComponent(convId)}`,
      { method: "DELETE", headers: { "X-Session-Token": token } }
    );
    if (res.ok) {
      if (activeConvId === convId) {
        handleNewChat();
      }
      await loadConversations();
    }
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || !token || sending) return;
    if (user && user.ai_credits <= 0) {
      setUpgradeOpen(true);
      return;
    }

    setInput("");
    setErrorMsg(null);
    setSending(true);

    const optimisticUserMsg: AiMessageItem = {
      id: Date.now(),
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await fetch(`${API_BASE}/api/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Session-Token": token,
        },
        body: JSON.stringify({
          conversation_id: activeConvId,
          message: text,
          lang,
        }),
      });
      const data = await res.json();
      if (res.status === 402) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
        setUpgradeOpen(true);
        setErrorMsg(data.detail || "Out of AI credits.");
        return;
      }
      if (!res.ok) {
        throw new Error(data.detail || "Could not reach Kavach AI.");
      }
      const typed = data as AiSendMessageResponse;
      setActiveConvId(typed.conversation_id);
      setActiveTitle(typed.title);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: "assistant",
          content: typed.reply,
          powered_by: typed.powered_by,
          created_at: new Date().toISOString(),
        },
      ]);
      if (user) {
        handleProfileUpdated({
          ...user,
          ai_credits: typed.remaining_credits,
          plan_tier: typed.plan_tier,
        });
      }
      await loadConversations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Message failed.");
    } finally {
      setSending(false);
    }
  };

  const handleUpgrade = async (plan: "PLUS" | "PRO") => {
    if (!token || upgrading) return;
    setUpgrading(true);
    setUpgradeNote(null);
    try {
      const res = await fetch(`${API_BASE}/api/ai/upgrade`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Session-Token": token,
        },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upgrade failed.");
      const typed = data as AiUpgradeResponse;
      if (user) {
        handleProfileUpdated({
          ...user,
          plan_tier: typed.plan_tier,
          ai_credits: typed.ai_credits,
        });
      }
      setUpgradeNote(
        `Activated Kavach ${typed.plan_tier}! +${typed.added_credits} AI credits added.`
      );
      setTimeout(() => {
        setUpgradeOpen(false);
        setUpgradeNote(null);
      }, 1200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upgrade failed.");
    } finally {
      setUpgrading(false);
    }
  };

  if (isBooting) {
    return (
      <div className="mx-auto max-w-5xl pt-16 text-center text-xs text-zinc-400">
        Loading Kavach AI...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-3 pt-6 sm:px-0">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: EASE_ORGANIC }}
          className="comic-card p-6 text-center sm:p-10"
        >
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-zinc-900 bg-amber-200 text-zinc-900 shadow-[3px_3px_0px_#18181b]">
            <Sparkles className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-zinc-900">
            Meet Kavach AI — Your Personal Health &amp; Bill Assistant
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-zinc-600">
            Chat like ChatGPT with saved previous conversations, personalized with your Medical Profile, audited hospital bills, and Vault documents. Start free with 10 AI credits!
          </p>
          <motion.button
            type="button"
            whileTap={SQUASH_TAP}
            transition={SPRING_TACTILE}
            onPointerDown={setPointerOriginVars}
            onClick={(e) => openAuthModal(capturePointerOrigin(e))}
            className="comic-btn origin-surface mt-6 min-h-[44px] rounded-xl bg-amber-200 px-6 py-2.5 text-sm font-bold text-zinc-900"
          >
            Sign in to Start Chatting with Kavach AI
          </motion.button>
        </motion.div>
      </div>
    );
  }

  const maxBar = user.plan_tier === "PRO" ? 500 : user.plan_tier === "PLUS" ? 100 : 10;
  const creditPct = Math.min(100, Math.round((user.ai_credits / maxBar) * 100));

  const sidebarContent = (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-zinc-900 bg-amber-200">
            <Sparkles className="h-4 w-4 text-zinc-900" />
          </span>
          <div>
            <p className="text-sm font-extrabold text-zinc-900">Kavach AI</p>
            <p className="text-[10px] font-bold text-zinc-500">
              {lang === "hi" ? "कवच AI सहायक" : "Personal Care Assistant"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close chat history"
          className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={handleNewChat}
        className="comic-btn inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-zinc-900"
      >
        <MessageSquarePlus className="h-3.5 w-3.5" />
        New Chat
      </button>

      <div className="clean-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
        <p className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
          Previous Chats
        </p>
        {conversations.length === 0 ? (
          <p className="px-1 py-4 text-xs text-zinc-400">
            Your saved conversations will appear here.
          </p>
        ) : (
          conversations.map((c) => {
            const active = activeConvId === c.id;
            return (
              <div
                key={c.id}
                className={`group flex items-center justify-between gap-1 rounded-xl border-2 px-2.5 py-2 text-xs transition-colors ${
                  active
                    ? "border-zinc-900 bg-amber-100 font-bold text-zinc-900"
                    : "border-transparent bg-[#FAF9F7] text-zinc-700 hover:border-zinc-900/30"
                }`}
              >
                <button
                  type="button"
                  onClick={() => openConversation(c.id)}
                  className="min-w-0 flex-1 truncate text-left"
                >
                  {c.title}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteConv(c.id)}
                  aria-label="Delete conversation"
                  className="rounded p-1 text-zinc-400 hover:text-rose-700"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* AI Credits & Upgrade Box */}
      <div className="comic-card-sm bg-[#FAF9F7] p-3 text-xs">
        <div className="flex items-center justify-between font-bold text-zinc-900">
          <span className="inline-flex items-center gap-1">
            <Zap className="h-3.5 w-3.5 text-amber-600" />
            {user.ai_credits} credits left
          </span>
          <span className="rounded-md border border-zinc-900 bg-white px-1.5 py-0.5 text-[10px]">
            {user.plan_tier}
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full border border-zinc-900 bg-white">
          <div
            style={{ width: `${creditPct}%` }}
            className={`h-full transition-[width] duration-300 ${
              user.ai_credits <= 2 ? "bg-rose-400" : "bg-emerald-300"
            }`}
          />
        </div>
        <button
          type="button"
          onClick={() => setUpgradeOpen(true)}
          className="comic-btn mt-3 min-h-[34px] w-full rounded-xl bg-amber-200 px-3 text-xs font-bold text-zinc-900"
        >
          Upgrade AI Credits
        </button>
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1440px]">
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:gap-5">
        {/* Desktop Sidebar */}
        <aside className="comic-card hidden h-[calc(100dvh-118px)] min-h-[520px] p-4 lg:col-span-3 lg:block">
          {sidebarContent}
        </aside>

        {/* Mobile Slide-Over Sidebar */}
        <AnimatePresence>
          {sidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 z-50 bg-zinc-950/45 lg:hidden"
            >
              <motion.aside
                initial={{ x: -290 }}
                animate={{ x: 0 }}
                exit={{ x: -290 }}
                transition={SPRING_TACTILE}
                onClick={(e) => e.stopPropagation()}
                className="h-full w-72 max-w-[85vw] border-r-2 border-zinc-900 bg-white p-4"
              >
                {sidebarContent}
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Open Full-Bleed Chat on Mobile, Crisp Framed Card on Desktop */}
        <section className="flex h-[calc(100dvh-112px)] flex-col overflow-hidden bg-white md:h-[calc(100dvh-118px)] lg:col-span-9 lg:rounded-[1.25rem] lg:border-2 lg:border-zinc-900 lg:shadow-[4px_4px_0px_#18181b]">
          {/* Sleek Compact Header (no wasted rows!) */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-zinc-900 bg-[#FAF9F7] px-3 py-2.5 sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open chat history"
                className="comic-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <h1 className="truncate text-sm font-bold text-zinc-900">
                {activeTitle}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold">
              <span className="hidden rounded-full border border-zinc-900 bg-emerald-100 px-2.5 py-0.5 sm:inline-block">
                {user.saved_bills_count} Bills
              </span>
              <span className="hidden rounded-full border border-zinc-900 bg-sky-100 px-2.5 py-0.5 sm:inline-block">
                {user.documents_count} Docs
              </span>
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="New chat"
                className="comic-btn flex h-7 w-7 items-center justify-center rounded-lg bg-white lg:hidden"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setUpgradeOpen(true)}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-full border-2 border-zinc-900 bg-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-zinc-900"
              >
                <Zap className="h-3 w-3 shrink-0" strokeWidth={2.3} />
                {user.ai_credits}
              </button>
            </div>
          </div>

          {/* Open Sleek Scrollable Messages */}
          <div className="clean-scroll flex-1 space-y-3.5 overflow-y-auto px-3.5 py-4 sm:px-6 sm:py-5">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-2xl py-4 text-center sm:py-8">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-zinc-900 bg-amber-200 shadow-[3px_3px_0px_#18181b]">
                  <Sparkles className="h-6 w-6 text-zinc-900" />
                </span>
                <h2 className="mt-3.5 text-xl font-bold text-zinc-900 sm:text-2xl">
                  {lang === "hi"
                    ? "कवच AI · आपका स्वास्थ्य और बिल गाइड"
                    : "Kavach AI · Personal Health & Bill Guide"}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 sm:text-sm">
                  {lang === "hi"
                    ? "अपने बिल, दवाएं, बीमा कागज़ या डॉक्टर से पूछे जाने वाले सवाल सरल भाषा में पूछें।"
                    : "Ask simple questions about your bills, medicines, insurance papers, or doctor visits."}
                </p>

                <div className="mt-5 grid grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                  {STARTERS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => sendMessage(s)}
                      className="comic-card-sm bg-[#FAF9F7] p-3.5 text-xs font-semibold text-zinc-800 transition-colors hover:bg-amber-50 active:translate-y-0.5"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.role === "user";
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={SPRING_CRISP}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed sm:max-w-[80%] sm:px-4 sm:py-3 ${
                        isUser
                          ? "border-2 border-zinc-900 bg-amber-200 font-medium text-zinc-900 shadow-[2px_2px_0px_#18181b]"
                          : "border border-zinc-200 bg-[#FAF9F7] text-zinc-800"
                      }`}
                    >
                      <p className="whitespace-pre-line">{m.content}</p>
                      {!isUser && (
                        <div className="mt-2 flex items-center justify-between border-t border-zinc-200/80 pt-1.5 text-[10px] text-zinc-500">
                          <span>
                            Kavach AI · {m.powered_by === "gemini" ? "Gemini" : "Rules"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(m.content).catch(() => {});
                              setCopiedId(m.id);
                              setTimeout(() => setCopiedId(null), 1500);
                            }}
                            className="inline-flex items-center gap-1 hover:text-zinc-900"
                          >
                            {copiedId === m.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-700" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" /> Copy
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-zinc-200 bg-[#FAF9F7] px-4 py-2.5 text-xs font-bold text-zinc-500">
                  Kavach AI is thinking...
                </div>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {errorMsg && (
            <p className="mx-3 mb-2 rounded-xl border-2 border-zinc-900 bg-rose-100 px-3 py-2 text-xs font-bold text-rose-900">
              {errorMsg}
            </p>
          )}

          {/* Crisp Unclipped Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="shrink-0 border-t-2 border-zinc-900 bg-[#FAF9F7] px-3 py-2.5 sm:px-4 sm:py-3"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                disabled={sending}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Kavach AI anything..."
                className="comic-input min-h-[42px] flex-1 px-3.5 text-sm text-zinc-900"
              />
              <motion.button
                type="submit"
                disabled={sending || !input.trim()}
                whileTap={SQUASH_TAP}
                transition={SPRING_CRISP}
                className="comic-btn inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-200 px-4 text-xs font-bold text-zinc-900 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span className="hidden min-[380px]:inline">Send</span>
              </motion.button>
            </div>
            <p className="mt-1 truncate text-center text-[10px] font-medium text-zinc-500">
              1 credit / message · Call 108 or 112 in emergencies
            </p>
          </form>
        </section>
      </div>

      {/* Upgrade AI Credits Modal */}
      <AnimatePresence>
        {upgradeOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setUpgradeOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-3 sm:p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={SPRING_TACTILE}
              onClick={(e) => e.stopPropagation()}
              className="comic-card max-h-[90dvh] w-full max-w-2xl overflow-y-auto bg-white p-5 sm:p-6"
            >
              <div className="flex items-center justify-between border-b-2 border-zinc-900/10 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-zinc-900">
                    Upgrade Kavach AI Credits
                  </h2>
                  <p className="text-xs text-zinc-600">
                    Unlock more AI conversations across bills, records &amp; care.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setUpgradeOpen(false)}
                  className="comic-btn flex h-8 w-8 items-center justify-center rounded-lg bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div className="comic-card-sm bg-[#FAF9F7] p-4">
                  <p className="text-xs font-bold text-zinc-500">FREE</p>
                  <p className="mt-1 text-xl font-extrabold text-zinc-900">₹0</p>
                  <p className="mt-1 text-xs text-zinc-600">10 starter credits</p>
                  <p className="mt-3 text-[11px] font-bold text-zinc-500">
                    Starter tier
                  </p>
                </div>

                <div className="comic-card-sm bg-amber-100 p-4">
                  <p className="text-xs font-extrabold text-zinc-900">KAVACH PLUS</p>
                  <p className="mt-1 text-xl font-extrabold text-zinc-900">₹199</p>
                  <p className="mt-1 text-xs font-medium text-zinc-700">
                    +100 AI credits instantly
                  </p>
                  <button
                    type="button"
                    disabled={upgrading}
                    onClick={() => handleUpgrade("PLUS")}
                    className="comic-btn mt-3 min-h-[38px] w-full rounded-xl bg-white text-xs font-bold text-zinc-900"
                  >
                    Activate Plus
                  </button>
                </div>

                <div className="comic-card-sm bg-emerald-100 p-4">
                  <p className="text-xs font-extrabold text-zinc-900">KAVACH PRO</p>
                  <p className="mt-1 text-xl font-extrabold text-zinc-900">₹499</p>
                  <p className="mt-1 text-xs font-medium text-zinc-700">
                    +500 AI credits for families
                  </p>
                  <button
                    type="button"
                    disabled={upgrading}
                    onClick={() => handleUpgrade("PRO")}
                    className="comic-btn mt-3 min-h-[38px] w-full rounded-xl bg-white text-xs font-bold text-zinc-900"
                  >
                    Activate Pro
                  </button>
                </div>
              </div>

              {upgradeNote && (
                <p className="mt-4 rounded-xl border-2 border-zinc-900 bg-emerald-100 px-3 py-2 text-center text-xs font-bold text-zinc-900">
                  {upgradeNote}
                </p>
              )}
              <p className="mt-3 text-center text-[10px] text-zinc-500">
                Preview mode: activating adds credits immediately without charging a card.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
