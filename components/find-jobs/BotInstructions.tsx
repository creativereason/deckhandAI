"use client";
import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

/** What a bot reads each morning. It names the real MCP tools, so keep it in step with lib/mcp-tools.ts. */
export const BOT_INSTRUCTIONS =
  "Get my targets from Deckhand with get_targets. Search Indeed and the web for open roles that match. " +
  "Use check_duplicates to skip the ones I already track, check that the rest are still open, " +
  "and add them with add_pending_job, with a two-sentence summary and notes from the posting.";

type CopyState = "idle" | "copied" | "failed";

async function copyToClipboard(text: string): Promise<CopyState> {
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}

const MESSAGE: Record<Exclude<CopyState, "idle">, string> = {
  copied: "Copied. Paste it into each bot.",
  failed: "Couldn't copy. Select the text above and copy it by hand.",
};

export function BotInstructions() {
  const [state, setState] = React.useState<CopyState>("idle");
  const copy = async () => setState(await copyToClipboard(BOT_INSTRUCTIONS));
  return (
    <div className="flex flex-col gap-3 rounded-md bg-muted p-3">
      <p className="text-xs text-muted-foreground">Paste this into each bot and ask it to repeat every weekday morning</p>
      <p className="text-sm">{BOT_INSTRUCTIONS}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={copy}>
          {state === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
          Copy instructions
        </Button>
        {state !== "idle" && <p role="status" className="text-xs text-muted-foreground">{MESSAGE[state]}</p>}
      </div>
    </div>
  );
}
