"use client";

import { Check, MessageCircle, X } from "lucide-react";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import type { RouteLocale } from "@/i18n/routing";
import { useFocusTrap } from "@/shared/hooks/useFocusTrap";
import { captureFeedbackContext, startFeedbackContextCapture } from "@/shared/lib/feedbackContext";

type Category = "버그 신고" | "기능 제안" | "일반 문의";
type FormState = "idle" | "submitting" | "success" | "error";

const CATEGORIES: Category[] = ["버그 신고", "기능 제안", "일반 문의"];

const COPY: Record<
  RouteLocale,
  {
    title: string;
    close: string;
    success: string;
    categories: Record<Category, string>;
    messagePlaceholder: string;
    contactPlaceholder: string;
    error: string;
    submitting: string;
    submit: string;
    collapse: string;
  }
> = {
  ko: {
    title: "피드백 보내기",
    close: "피드백 닫기",
    success: "소중한 의견 감사합니다!",
    categories: {
      "버그 신고": "버그 신고",
      "기능 제안": "기능 제안",
      "일반 문의": "일반 문의",
    },
    messagePlaceholder: "의견을 자유롭게 남겨주세요",
    contactPlaceholder: "답변받을 이메일 (선택)",
    error: "전송에 실패했습니다. 다시 시도해주세요.",
    submitting: "보내는 중...",
    submit: "보내기",
    collapse: "피드백 패널 접기",
  },
  en: {
    title: "Send Feedback",
    close: "Close feedback",
    success: "Thanks for the feedback.",
    categories: {
      "버그 신고": "Bug report",
      "기능 제안": "Feature request",
      "일반 문의": "General",
    },
    messagePlaceholder: "Share your feedback",
    contactPlaceholder: "Contact for reply (optional)",
    error: "Could not send feedback. Try again.",
    submitting: "Sending...",
    submit: "Send",
    collapse: "Collapse feedback panel",
  },
  ja: {
    title: "フィードバック",
    close: "フィードバックを閉じる",
    success: "フィードバックありがとうございます。",
    categories: {
      "버그 신고": "不具合報告",
      "기능 제안": "機能提案",
      "일반 문의": "一般問い合わせ",
    },
    messagePlaceholder: "内容を入力してください",
    contactPlaceholder: "返信先（任意）",
    error: "送信できませんでした。もう一度お試しください。",
    submitting: "送信中...",
    submit: "送信",
    collapse: "フィードバックパネルを閉じる",
  },
  "zh-Hans": {
    title: "发送反馈",
    close: "关闭反馈",
    success: "感谢你的反馈。",
    categories: {
      "버그 신고": "错误报告",
      "기능 제안": "功能建议",
      "일반 문의": "一般咨询",
    },
    messagePlaceholder: "填写你的反馈",
    contactPlaceholder: "回复联系方式（可选）",
    error: "发送失败，请重试。",
    submitting: "发送中...",
    submit: "发送",
    collapse: "收起反馈面板",
  },
  "zh-Hant": {
    title: "傳送回饋",
    close: "關閉回饋",
    success: "感謝你的回饋。",
    categories: {
      "버그 신고": "錯誤回報",
      "기능 제안": "功能建議",
      "일반 문의": "一般諮詢",
    },
    messagePlaceholder: "填寫你的回饋",
    contactPlaceholder: "回覆聯絡方式（可選）",
    error: "傳送失敗，請重試。",
    submitting: "傳送中...",
    submit: "傳送",
    collapse: "收合回饋面板",
  },
};

export default function FeedbackWidget() {
  const locale = useLocale() as RouteLocale;
  const copy = COPY[locale] ?? COPY.ko;
  const [isOpen, setIsOpen] = useState(false);
  const [category, setCategory] = useState<Category>("일반 문의");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [formState, setFormState] = useState<FormState>("idle");
  const [desktopPanelTop, setDesktopPanelTop] = useState(80);

  const openPanel = useCallback(() => {
    setFormState("idle");
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    if (formState === "submitting") return;
    setIsOpen(false);
    setFormState("idle");
  }, [formState]);

  const panelRef = useFocusTrap<HTMLDivElement>({ active: isOpen, onClose: handleClose });

  const handleToggle = useCallback(() => {
    if (formState === "submitting") return;
    setIsOpen((prev) => !prev);
    if (isOpen) {
      setFormState("idle");
    }
  }, [formState, isOpen]);

  useEffect(() => {
    const handleExternalOpen = () => openPanel();
    const handleExternalToggle = () => handleToggle();

    window.addEventListener("ergg:feedback-open", handleExternalOpen);
    window.addEventListener("ergg:feedback-toggle", handleExternalToggle);
    return () => {
      window.removeEventListener("ergg:feedback-open", handleExternalOpen);
      window.removeEventListener("ergg:feedback-toggle", handleExternalToggle);
    };
  }, [openPanel, handleToggle]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("ergg:feedback-state", { detail: { open: isOpen } }));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const updatePanelTop = () => {
      const headerBottom = document.querySelector(".site-header")?.getBoundingClientRect().bottom;
      setDesktopPanelTop(Math.max(16, (headerBottom ?? 64) + 12));
    };

    updatePanelTop();
    window.addEventListener("resize", updatePanelTop);
    return () => window.removeEventListener("resize", updatePanelTop);
  }, [isOpen]);

  useEffect(() => startFeedbackContextCapture(), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 5) return;
    setFormState("submitting");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          message: message.trim(),
          contact: contact.trim(),
          context: captureFeedbackContext(),
        }),
      });
      if (!res.ok) throw new Error("request failed");
      setFormState("success");
      setTimeout(() => {
        setIsOpen(false);
        setFormState("idle");
        setMessage("");
        setContact("");
        setCategory("일반 문의");
      }, 2000);
    } catch {
      setFormState("error");
    }
  };

  return (
    // pointer-events-none 핵심: 닫힌 panel 도 layout 박스(약 358×410px)를 그대로 차지해
    // 모바일 화면 하단 ~50% 의 hit-test 를 wrapper 가 흡수하던 버그.
    // FAB / 열린 panel 에서만 pointer-events:auto 로 다시 켜고 그 외 빈 영역은 통과시킴.
    <div
      className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-[60] flex flex-col items-end gap-3 lg:bottom-auto lg:right-6 lg:top-[var(--feedback-panel-top)] xl:right-8"
      style={{ "--feedback-panel-top": `${desktopPanelTop}px` } as React.CSSProperties}
    >
      {/* Form Panel */}
      <div
        id="feedback-panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
        inert={!isOpen}
        tabIndex={-1}
        className={[
          "w-[calc(100vw-2rem)] max-w-sm sm:w-80 lg:w-[17.5rem] xl:w-[18rem]",
          "rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]",
          "origin-bottom-right transition-colors focus:outline-none lg:origin-top-right",
          isOpen
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "pointer-events-none translate-y-4 opacity-0 lg:-translate-y-4",
        ].join(" ")}
        style={{ position: "relative" }}
      >
        {formState === "success" ? (
          <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded border border-[var(--color-border)] bg-[var(--color-surface)]">
              <Check className="h-6 w-6 text-[var(--color-foreground)]" />
            </div>
            <p className="text-[var(--color-foreground)] font-medium">{copy.success}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-4">
            {/* Header */}
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[var(--color-foreground)]">{copy.title}</p>
              <button
                type="button"
                onClick={handleClose}
                aria-label={copy.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-surface-2)] hover:text-[var(--color-foreground)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Category */}
            <div className="flex gap-2 flex-wrap">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={[
                    "rounded px-3 py-1 text-xs font-medium border transition-colors",
                    category === cat
                      ? "bg-[var(--color-surface)] border-[var(--color-border-light)] text-[var(--color-foreground)]"
                      : "bg-transparent border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:border-[var(--color-border-light)] hover:text-[var(--color-foreground)]",
                  ].join(" ")}
                >
                  {copy.categories[cat]}
                </button>
              ))}
            </div>

            {/* Message */}
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={copy.messagePlaceholder}
              required
              minLength={5}
              rows={4}
              className={[
                "w-full resize-none rounded-md border border-[var(--color-border)]",
                "bg-[var(--color-surface-2)] text-[var(--color-foreground)] text-sm",
                "placeholder:text-[var(--color-muted-foreground)]",
                "px-3 py-2 outline-none focus:border-[var(--color-border-light)] transition-colors",
              ].join(" ")}
            />

            {/* Contact */}
            <input
              type="email"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={copy.contactPlaceholder}
              className={[
                "w-full rounded-md border border-[var(--color-border)]",
                "bg-[var(--color-surface-2)] text-[var(--color-foreground)] text-sm",
                "placeholder:text-[var(--color-muted-foreground)]",
                "px-3 py-2 outline-none focus:border-[var(--color-border-light)] transition-colors",
              ].join(" ")}
            />

            {/* Error */}
            {formState === "error" && <p className="text-xs text-red-400">{copy.error}</p>}

            {/* Submit */}
            <button
              type="submit"
              disabled={formState === "submitting" || message.trim().length < 5}
              className={[
                "w-full rounded-md border py-2 text-sm font-medium transition-colors",
                formState === "submitting" || message.trim().length < 5
                  ? "border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-muted-foreground)] opacity-55 cursor-not-allowed"
                  : "border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)] hover:border-[var(--color-accent-hover)] hover:bg-[var(--color-accent-hover)]",
              ].join(" ")}
            >
              {formState === "submitting" ? copy.submitting : copy.submit}
            </button>
          </form>
        )}
      </div>

      {/* FAB */}
      {/* pointer-events-auto 필수: wrapper 가 pointer-events-none 이므로 FAB 도 상속받아 hit-test 안 됨.
          누락 시 "의견 보내기 버튼 안 눌림" 회귀. 원칙은 feedback_fixed_wrapper_pointer_events.md. */}
      <button
        onClick={handleToggle}
        aria-label={isOpen ? copy.collapse : copy.title}
        className={[
          "pointer-events-auto",
          "lg:hidden",
          "flex h-12 w-12 items-center justify-center rounded-md border transition-colors",
          "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-2)]",
        ].join(" ")}
      >
        {isOpen ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
      </button>
    </div>
  );
}
