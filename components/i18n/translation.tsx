"use client";

import { Languages } from "lucide-react";
import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/api/client";

type Ctx = { language: string | null; register: (text: string) => void; get: (text: string) => string | null | undefined };
const TranslationContext = createContext<Ctx>({ language: null, register: () => {}, get: () => undefined });

/**
 * Collects the texts on a page that should appear in the person's language and fetches them in one
 * batch. Without a language other than German it does nothing. The original always stays visible.
 */
export function TranslationProvider({ language, label, children }: { language: string | null; label: string; children: ReactNode }) {
  const texts = useRef(new Set<string>());
  const [done, setDone] = useState<Map<string, string | null>>(new Map());
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = async () => {
    const pending = [...texts.current].filter((t) => !done.has(t)).slice(0, 40);
    if (pending.length === 0) return;
    const result = await apiFetch<{ translations: (string | null)[] }>("/api/translate", { method: "POST", body: { texts: pending } });
    if (!result.ok) return setFailed(true);
    setDone((prev) => {
      const next = new Map(prev);
      pending.forEach((t, i) => next.set(t, result.data.translations[i] ?? null));
      return next;
    });
  };

  const register = (text: string) => {
    if (!language || !text.trim() || texts.current.has(text)) return;
    texts.current.add(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 50);
  };

  return (
    <TranslationContext value={{ language, register, get: (t) => (failed ? null : done.get(t)) }}>
      {language ? (
        <p className="mb-4 flex max-w-[680px] items-center gap-2 text-body-sm text-ink-muted">
          <Languages size={16} strokeWidth={1.75} aria-hidden />
          Übersetzungen in {label} stehen unter dem Original. AsyncMeet übersetzt, das Original gilt.
          {failed ? " Gerade nicht möglich." : ""}
        </p>
      ) : null}
      {children}
    </TranslationContext>
  );
}

/** Original text plus, if the page has a language, its translation marked as such. */
export function T({ text, className }: { text: string; className?: string }) {
  const { language, register, get } = use(TranslationContext);
  useEffect(() => register(text), [text, register]);
  const translated = get(text);
  return (
    <>
      {text}
      {language && translated && translated !== text ? (
        <span lang={language} dir={language === "ar" ? "rtl" : undefined} className={`mt-1 block text-body text-ink-muted ${className ?? ""}`}>
          <span className="sr-only">Übersetzung: </span>
          {translated}
        </span>
      ) : null}
    </>
  );
}
