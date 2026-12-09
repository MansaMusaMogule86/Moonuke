"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

type Item = { key: string; id?: string; kind: "image" | "video"; name: string; preview?: string; progress: number; error?: string };

/** Sends one file to /api/uploads with progress (fetch can't report upload progress). */
function send(file: File, onProgress: (p: number) => void): Promise<{ id: string; kind: "image" | "video" }> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/uploads");
    x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      let body: { id?: string; kind?: "image" | "video"; error?: string } = {};
      try {
        body = JSON.parse(x.responseText);
      } catch {}
      if (x.status === 201 && body.id) resolve({ id: body.id, kind: body.kind ?? "image" });
      else reject(new Error(body.error ?? "Upload failed. Please try again."));
    };
    x.onerror = () => reject(new Error("The upload was interrupted. Please try again."));
    x.send(file);
  });
}

/**
 * Photos and videos for a post. Files upload straight away to private storage;
 * the form only carries their ids, and the server re-checks every one.
 */
export function UploadPicker({ initial, disabled, error, onBusy }: { initial: { id: string; kind: "image" | "video" }[]; disabled?: boolean; error?: string; onBusy?: (busy: boolean) => void }) {
  const [items, setItems] = useState<Item[]>(() => initial.map((u, i) => ({ key: u.id, id: u.id, kind: u.kind, name: `${u.kind === "video" ? "Video" : "Photo"} ${i + 1}`, progress: 1 })));
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const busy = items.some((i) => !i.id && !i.error);
  useEffect(() => onBusy?.(busy), [busy, onBusy]);

  useEffect(() => () => items.forEach((i) => i.preview && URL.revokeObjectURL(i.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  function add(files: FileList | null) {
    for (const file of Array.from(files ?? [])) {
      const key = `${file.name}-${file.size}-${Math.random()}`;
      const kind = file.type.startsWith("video/") ? "video" : "image";
      setItems((xs) => [...xs, { key, kind, name: file.name, preview: URL.createObjectURL(file), progress: 0 }]);
      const patch = (p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));
      send(file, (progress) => patch({ progress })).then(
        (r) => patch({ id: r.id, kind: r.kind, progress: 1 }),
        (e: Error) => patch({ error: e.message }),
      );
    }
    if (input.current) input.current.value = "";
  }
  const remove = (key: string) =>
    setItems((xs) => {
      xs.find((x) => x.key === key)?.preview && URL.revokeObjectURL(xs.find((x) => x.key === key)!.preview!);
      return xs.filter((x) => x.key !== key);
    });
  const move = (i: number, d: -1 | 1) =>
    setItems((xs) => {
      const j = i + d;
      if (j < 0 || j >= xs.length) return xs;
      const ys = [...xs];
      [ys[i], ys[j]] = [ys[j], ys[i]];
      return ys;
    });

  return (
    <fieldset aria-describedby={hintId} className="space-y-3">
      <legend className="eyebrow mb-1 text-stone">Photos and videos</legend>
      <p id={hintId} className="text-[12px] leading-relaxed text-ash">
        JPEG, PNG, WebP, GIF, MP4, WebM or MOV. Location and camera details are removed from photos. Posts with files are checked by the house before anyone else can see them.
      </p>
      <input type="hidden" name="uploads" value={items.filter((i) => i.id).map((i) => i.id).join(",")} />
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" className="sr-only" aria-label="Choose photos or videos" onChange={(e) => add(e.target.files)} disabled={disabled} tabIndex={-1} />
      {items.length > 0 && (
        <ul className="space-y-2" data-testid="upload-list">
          {items.map((it, i) => (
            <li key={it.key} className="flex items-center gap-3 rounded-[var(--radius-md)] border border-line bg-ink/40 p-2">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-ink-3">
                {it.preview && it.kind === "image" && (
                  // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
                  <img src={it.preview} alt="" className="h-full w-full object-cover" />
                )}
                {it.preview && it.kind === "video" && <video src={it.preview} muted playsInline className="h-full w-full object-cover" aria-hidden />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] text-ivory">{it.name}</p>
                {it.error ? (
                  <p role="alert" className="text-[12px] text-danger">{it.error}</p>
                ) : it.id ? (
                  <p className="text-[12px] text-stone">{it.kind === "video" ? "Video" : "Photo"} ready</p>
                ) : (
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-ink-3" role="progressbar" aria-label={`Uploading ${it.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(it.progress * 100)}>
                    <div className="h-full bg-gold transition-[width]" style={{ width: `${Math.round(it.progress * 100)}%` }} />
                  </div>
                )}
              </div>
              {!disabled && (
                <div className="flex shrink-0 items-center gap-1">
                  {items.length > 1 && (
                    <>
                      <Button type="button" size="sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${it.name} earlier`}>↑</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Move ${it.name} later`}>↓</Button>
                    </>
                  )}
                  <Button type="button" size="sm" variant="quiet" onClick={() => remove(it.key)} aria-label={`Remove ${it.name}`}>Remove</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <Button type="button" size="sm" variant="outline" onClick={() => input.current?.click()}>
          {items.length ? "Add more" : "Add photos or videos"}
        </Button>
      )}
      {busy && <p className="text-[12px] text-stone" aria-live="polite">Uploading… keep this page open.</p>}
      {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
    </fieldset>
  );
}
