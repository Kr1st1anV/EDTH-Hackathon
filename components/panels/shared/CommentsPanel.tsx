"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { Card, Btn, SectionTitle } from "@/components/ui/primitives";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils";
import { addComment, getComments, getCommentsForCitizen } from "@/lib/comment-store";
import type { Role } from "@/lib/types";
import { MessageSquare, Send, Check, Lock, Sparkles } from "lucide-react";

export default function CommentsPanel({ role }: { role: Role }) {
  const t = useT();
  const citizens = useAppStore((s) => s.citizens);
  const currentCitizenId = useAppStore((s) => s.currentCitizenId);
  const demand = useAppStore((s) => s.demand);

  const me = citizens.find((c) => c.id === currentCitizenId) ?? citizens[0];
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const [tick, setTick] = useState(0);
  void tick;

  if (role === "government") {
    const comments = getComments();
    const openRequests = demand.filter((d) => !d.resolved);

    return (
      <div className="space-y-3">
        <SectionTitle
          right={
            <span className="inline-flex items-center gap-1 text-[11px] text-dim">
              <Lock className="h-3 w-3" /> {t("cmt.govOnly")}
            </span>
          }
        >
          {t("cmt.inbox")}
        </SectionTitle>

        <Card className="border-fg/10 bg-bg2">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Sparkles className="h-3.5 w-3.5 text-ok" />
            {t("cmt.aiHint")}
          </div>
        </Card>

        {openRequests.length > 0 && (
          <div className="space-y-2">
            <div className="px-1 text-[11px] font-semibold uppercase tracking-widest text-dim">
              {t("cmt.requests")} ({openRequests.length})
            </div>
            {openRequests.slice(0, 8).map((d) => {
              const who = citizens.find((c) => c.id === d.citizenId);
              return (
                <div key={d.id} className="rounded-lg border border-line border-l-4 border-l-warn bg-panel p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-fg">{d.label}</span>
                    <span className="text-[10px] uppercase text-warn">{d.urgency}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    {who?.name ?? d.citizenId} · {timeAgo(d.createdAt)}
                    {d.count && d.count > 1 ? ` · ×${d.count}` : ""}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-2">
          <div className="px-1 text-[11px] font-semibold uppercase tracking-widest text-dim">
            {t("cmt.messages")} ({comments.length})
          </div>
          {comments.length === 0 && (
            <div className="rounded-lg border border-dashed border-line py-6 text-center text-xs text-dim">
              {t("cmt.empty")}
            </div>
          )}
          {comments.map((c) => (
            <div key={c.id} className="rounded-lg border border-line bg-panel p-2.5">
              <div className="text-xs font-medium text-fg">{c.citizenName}</div>
              <div className="mt-1 text-sm leading-relaxed text-fg">{c.text}</div>
              <div className="mt-1 text-[10px] text-dim">{timeAgo(c.createdAt)}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (role === "citizen") {
    const mine = getCommentsForCitizen(me.id);

    function submit() {
      if (!text.trim()) return;
      addComment(me.id, me.name, text);
      setText("");
      setTick((n) => n + 1);
      setSent(true);
      setTimeout(() => setSent(false), 2500);
    }

    return (
      <Card className="citizen-comment-card">
        <div className="flex items-start gap-2.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-bg2">
            <MessageSquare className="h-5 w-5 text-muted" />
          </span>
          <div>
            <div className="text-sm font-semibold text-fg">{t("cmt.title")}</div>
          </div>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("cmt.placeholder")}
          rows={3}
          className="citizen-input mt-3 w-full resize-none rounded-xl border border-line bg-bg px-4 py-3 text-base text-fg outline-none placeholder:text-dim focus:border-ok/50 focus:ring-2 focus:ring-ok/20"
        />
        <Btn variant="primary" className="citizen-cta mt-3 w-full" onClick={submit} disabled={!text.trim()}>
          {sent ? <Check className="h-5 w-5" /> : <Send className="h-5 w-5" />}
          {sent ? t("cmt.sent") : t("cmt.send")}
        </Btn>
        {mine.length > 0 && (
          <div className="mt-3 rounded-xl border border-line bg-bg2 p-3">
            <div className="text-[11px] font-medium text-dim">{t("cmt.yours")}</div>
            <div className="mt-1 text-sm text-fg">{mine[0].text}</div>
            <div className="mt-1 text-[10px] text-dim">{timeAgo(mine[0].createdAt)}</div>
          </div>
        )}
      </Card>
    );
  }

  return null;
}
