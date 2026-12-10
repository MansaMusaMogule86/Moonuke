"use client";

import { useState, useTransition } from "react";
import { TextArea } from "@/components/forms";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { ReportButton } from "./SafetyButtons";
import { addCommentAction, commentsAction, likeAction, removeCommentAction } from "@/server/actions/club";
import { formatLocalizedDate, formatPlural, t, translateServerError, type Locale } from "@/lib/i18n";
import type { PostComment } from "@/server/services/engagement";

const pill = "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[12px] text-stone transition-colors hover:border-gold/50 hover:text-ivory disabled:opacity-60";

/** Like and comment on an unlocked post. The server re-checks access on every call. */
export function PostActions({ postId, teaser, liked: initial, likes, locale }: { postId: string; teaser: string; locale: Locale; liked?: boolean; likes?: number }) {
  const [liked, setLiked] = useState(initial);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<PostComment[] | null>(null);
  const [canComment, setCanComment] = useState(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggleLike = () =>
    start(async () => {
      setError(null);
      const r = await likeAction(postId, !liked);
      if (r.ok) setLiked(!liked);
      else setError(translateServerError(locale, r.message));
    });

  const openComments = () => {
    setOpen(true);
    start(async () => {
      setError(null);
      const r = await commentsAction(postId);
      if (!r.ok) return setError(translateServerError(locale, r.message));
      setComments(r.comments);
      setCanComment(r.canComment);
    });
  };

  const send = () =>
    start(async () => {
      setError(null);
      const r = await addCommentAction(postId, body);
      if (!r.ok) return setError(translateServerError(locale, r.message));
      setComments(r.comments);
      setBody("");
    });

  const remove = (id: string) =>
    start(async () => {
      setError(null);
      const r = await removeCommentAction(id);
      if (r.ok) setComments((c) => c?.filter((x) => x.id !== id) ?? null);
      else setError(translateServerError(locale, r.message));
    });

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {liked !== undefined && (
        <button type="button" aria-pressed={liked} disabled={pending} onClick={toggleLike} className={pill}>
          <span aria-hidden className={liked ? "text-pink" : ""}>{liked ? "♥" : "♡"}</span>
          {t(locale, "post.like")}<span className="sr-only">: {teaser}</span>
        </button>
      )}
      {likes !== undefined && <p className="text-[12px] text-stone">{formatPlural(locale, likes, "likes")}</p>}
      <button type="button" aria-haspopup="dialog" onClick={openComments} className={pill}>
        {t(locale, "comments.title")}<span className="sr-only">: {teaser}</span>
      </button>
      {error && !open && <p role="alert" className="w-full text-[13px] text-danger">{error}</p>}

      <Sheet open={open} onOpenChange={setOpen} title={t(locale, "comments.title")} description={t(locale, "comments.description")}>
        <div className="space-y-6 pb-4">
          {canComment && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
              className="space-y-3"
            >
              <TextArea label={t(locale, "comments.add")} rows={2} maxLength={1000} required value={body} onChange={(e) => setBody(e.target.value)} />
              <Button type="submit" size="sm" loading={pending}>{t(locale, "comments.post")}</Button>
            </form>
          )}
          {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
          {comments === null ? (
            !error && <p role="status" className="text-[14px] text-stone">{t(locale, "comments.loading")}</p>
          ) : comments.length === 0 ? (
            <p className="text-[14px] text-stone">{t(locale, "comments.empty")}</p>
          ) : (
            <ul aria-label={t(locale, "comments.title")} className="divide-y divide-line">
              {comments.map((c) => (
                <li key={c.id} className="py-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[12px] text-stone">
                      <span className={c.byCreator ? "text-gold-soft" : "text-ivory"}>{c.author === "Member" ? t(locale, "comments.member") : c.author}</span>
                      {c.mine && ` ${t(locale, "comments.you")}`} · {formatLocalizedDate(c.createdAt, locale)}
                    </p>
                    <div className="flex shrink-0 items-center gap-1">
                      {canComment && !c.mine && <ReportButton targetType="comment" targetId={c.id} label={c.body} locale={locale} compact />}
                      {c.canRemove && (
                        <button type="button" disabled={pending} onClick={() => remove(c.id)} className="rounded-full px-2 py-1 text-[12px] text-stone underline decoration-line-strong underline-offset-4 hover:text-ivory">
                          {t(locale, "comments.remove")}<span className="sr-only">: {c.body}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 break-words text-[14px] text-ivory">{c.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
    </div>
  );
}
