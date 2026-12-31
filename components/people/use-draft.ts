"use client";
import { useEffect, useRef, useState } from "react";
import { draftStatus, requestDraft, type DraftRequest, type DraftStatus } from "@/components/people/contacts-client";

export interface DraftTarget {
  name: string;
  request: DraftRequest;
  /** Set for a saved contact, which can be marked as messaged. */
  contactId?: string;
}

export interface DraftState {
  target: DraftTarget | null;
  text: string;
  error: string;
  loading: boolean;
  setText(text: string): void;
  open(target: DraftTarget): void;
  retry(): void;
  close(): void;
}

/** Null until it answers, and if it can't: then there is no button and no claim about why. */
export function useDraftStatus(): DraftStatus | null {
  const [status, setStatus] = useState<DraftStatus | null>(null);
  useEffect(() => {
    let active = true;
    draftStatus().then((next) => { if (active) setStatus(next); });
    return () => { active = false; };
  }, []);
  return status;
}

const IDLE = { text: "", error: "", loading: false };

export function useDraft(): DraftState {
  const [target, setTarget] = useState<DraftTarget | null>(null);
  const [answer, setAnswer] = useState(IDLE);
  const latest = useRef(0);

  // Asked from a click, never an effect, so a draft is only paid for once.
  async function write(next: DraftTarget) {
    const turn = ++latest.current;
    setTarget(next);
    setAnswer({ ...IDLE, loading: true });
    const result = await requestDraft(next.request);
    if (turn !== latest.current) return;
    setAnswer("error" in result ? { ...IDLE, error: result.error } : { ...IDLE, text: result.message });
  }
  const setText = (text: string) => setAnswer((held) => ({ ...held, text }));
  const close = () => { latest.current++; setTarget(null); };
  return { ...answer, target, setText, open: write, retry: () => { if (target) write(target); }, close };
}
