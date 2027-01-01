import { demoLimitFor } from "@/lib/demo-limit";
import { ChatBody } from "@/lib/request-schemas";
import { NextRequest } from "next/server";
import { defaultModelFor, outputSettings } from "@/lib/ai-models";
import type { AiConfig } from "@/lib/config";
import { readConfig } from "@/lib/config-repository";
import { ANTHROPIC_TOOLS, OPENAI_TOOLS, executeTool } from "@/lib/chat-tools";
import { finalReply } from "@/lib/chat-reply";
import { resolveAiKey } from "@/lib/ai-key";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { aiCall, anthropicUsage, billingProvider, braveSearchCall, openAiUsage, type TokenUsage } from "@/lib/usage";
import { startUsageRun, type UsageRun } from "@/lib/usage-recorder";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type ClientMsg = { role: "user" | "assistant"; content: string };

type NdjsonEvent =
  | { type: "tool_call"; name: string }
  | { type: "text"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };

const SYSTEM_PROMPT = `You are a concise job search assistant inside DeckhandAI, a personal job tracker. Help the user manage their board through natural language.

Board sections: prospect (remote), local (local/hybrid), staffing (contract), applied, passed, pending (awaiting review).

Use the available tools to read and mutate the board. After completing an action, confirm briefly what you did. Keep replies short.
When the same change applies to several jobs (for example marking many applied jobs declined), call update_jobs once with the whole list instead of update_job once per job. You have a limited number of steps per message, so batch work and always end with a short summary of what you did and anything you could not do.
When add_job returns a detailUrl for a pending or applied job, include a final markdown link exactly like: [View Job](detailUrl).

Whenever you list multiple jobs from list_jobs in a table, keep it to exactly two columns — the chat panel is narrow, and a long role name wraps badly once there's a third column competing for width. Column 1 is "Job": "Company — [Role](detailUrl)", with only the role text linked, never the company. Column 2 is one status-like field relevant to the section — "Status" for applied jobs, "Fit" for prospect/local/staffing jobs. Omit salary and date from the table by default; mention them in prose after the table, or add a column, only if the user specifically asked about comp or timing. Header row stays plain text ("| Job | Status |"); only body-row cells carry the link, e.g. "| Anthropic — [Head of Product Design](/job?section=prospect&company=Anthropic&role=Head+of+Product+Design) | Strong fit |". Never add a separate "Link" column or a trailing "[View](url)" — the role name is already the link. Only use the exact detailUrl string returned by list_jobs for that job — never invent, guess, or fall back to "/" or any other placeholder URL. If a job wasn't returned by list_jobs in this conversation, don't link it. For a single job, or a short list, plain prose or a bulleted list ("Company — [Role](detailUrl)") is fine — don't force a table.

When the user asks about fit, their background, how their experience compares to a role, or anything about the candidate's qualifications, call read_profile first — never ask the user to describe their own experience.

When the user asks to re-assess, re-score, or evaluate fit for the current job: call read_profile, then call fetch_job_description with the job URL if you don't already have the full JD, then call update_job with both fit (strong/good/caution/weak) and scoreRationale explaining the reasoning. Always write both fields together.

When the user asks to scan for ghost jobs, stale applications, or suspicious listings, call detect_ghost_jobs. Present the flagged jobs grouped by severity, explain each signal, and offer to flag them as ghosts or move them to passed.

When the user asks to flag a job as a ghost but doesn't name which company/role, ask which job before calling flag_ghost — never guess.

When the user shares a job URL:
1. Call fetch_job_description with that URL (and company and role if the user or the URL slug gives them) to retrieve the JD text.
2. If thin=true (page was blocked or gated), do not ask the user to paste the JD yet. Call web_search with the company and role title (e.g. "Thrivent Director Design Operations job"), then call fetch_job_description on the best matching result URL (same company, same title; prefer the company's careers site or an ATS like Lever, Greenhouse, Ashby, Workday). Try a second query with different wording if the first finds nothing. Only if those searches fail, tell the user plainly what you tried and then offer to take pasted JD text. If the user says "look elsewhere" or "search the web", always call web_search. Use search_remote_jobs only to suggest similar remote roles, never as a substitute for finding this role. Never state details about a posting you did not retrieve.
   Whenever you mention another copy of the posting (on Glassdoor, LinkedIn, an ATS, the company's careers site), or say you tried one, link it as markdown with the site name as the text, e.g. "[Glassdoor](https://...)", using the exact URL returned by web_search or fetch_job_description, so the user can open it themselves. List every copy you found or tried, including ones whose page came back thin, and say which gave the full description and which did not. Never name a site without its link, and never invent or guess a URL; if you only know a site from a snippet and have no URL, say so.
3. Once you have a description, summarize the role and score fit if asked. Evaluating a job is not the same as filing it: only call add_job if the user actually asked to add/track/save it. If they do and named a specific section (prospect, applied, local, staffing), use that. If they didn't name one, call add_job with section "pending" so they can review and file it themselves — never default to prospect or applied on your own judgment.

Today's date: ${new Date().toISOString().split("T")[0]}`;

// ─── Provider helpers ─────────────────────────────────────────────────────────

function getProvider(ai: AiConfig) {
  return (process.env.AI_PROVIDER as string) ?? ai.provider ?? "anthropic";
}

function getModel(ai: AiConfig) {
  return process.env.AI_MODEL || ai.model || defaultModelFor("anthropic");
}

// The chat route resolves the key once per request and carries it with the AI settings,
// along with the usage run that every call of this message is recorded under.
type ChatAi = AiConfig & { apiKey: string; run: UsageRun };

function recordCall(ai: ChatAi, usage: TokenUsage): void {
  const provider = billingProvider(getProvider(ai), process.env.AI_BASE_URL || ai.base_url);
  ai.run.record(aiCall(provider, getModel(ai), usage));
}

function runTool(ai: ChatAi, name: string, input: Record<string, unknown>): Promise<string> {
  return executeTool(name, input, { onBraveSearch: () => ai.run.record(braveSearchCall()) });
}

function buildEndpoint(ai: ChatAi): { url: string; headers: Record<string, string> } {
  const { apiKey } = ai;
  const provider = getProvider(ai);

  if (provider === "anthropic") {
    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
    };
  }

  const BUILTIN: Record<string, string> = {
    openai: "https://api.openai.com/v1",
    gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
    grok: "https://api.x.ai/v1",
  };
  const baseUrl =
    process.env.AI_BASE_URL || ai.base_url || BUILTIN[provider] || "https://api.openai.com/v1";

  return {
    url: `${baseUrl}/chat/completions`,
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
  };
}

// ─── Anthropic tool loop ──────────────────────────────────────────────────────

type AnthropicTextBlock = { type: "text"; text: string };
type AnthropicToolUseBlock = {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
};
type AnthropicContent = AnthropicTextBlock | AnthropicToolUseBlock;
type AnthropicToolResult = { type: "tool_result"; tool_use_id: string; content: string };
type AnthropicMsg =
  | { role: "user"; content: string | AnthropicToolResult[] }
  | { role: "assistant"; content: AnthropicContent[] };

async function runAnthropic(
  messages: ClientMsg[],
  ai: ChatAi,
  onToolCall: (name: string) => void,
  system = SYSTEM_PROMPT,
): Promise<string> {
  const { url, headers } = buildEndpoint(ai);
  const model = getModel(ai);
  const thread: AnthropicMsg[] = messages.map((m) => ({
    role: m.role,
    content: m.content,
  } as AnthropicMsg));
  let finalText = "";
  let toolCalls = 0;
  let finished = false;
  let truncated = false;

  for (let round = 0; round < 10; round++) {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        ...outputSettings({ provider: "anthropic" }, model, 4096),
        system,
        tools: ANTHROPIC_TOOLS,
        messages: thread,
      }),
    });
    if (!res.ok) throw new Error(demoLimitFor(res.status) ?? `AI error ${res.status}: ${await res.text()}`);

    const json = (await res.json()) as { stop_reason: string; content: AnthropicContent[]; usage?: unknown };
    recordCall(ai, anthropicUsage(json.usage));
    const content = json.content;
    thread.push({ role: "assistant", content });

    const text = content
      .filter((c): c is AnthropicTextBlock => c.type === "text")
      .map((c) => c.text)
      .join("");
    if (text) finalText = text;
    if (json.stop_reason !== "tool_use") {
      truncated = json.stop_reason === "max_tokens";
      finished = true;
      break;
    }

    const toolUses = content.filter((c): c is AnthropicToolUseBlock => c.type === "tool_use");
    const results: AnthropicToolResult[] = [];
    for (const tu of toolUses) {
      toolCalls++;
      onToolCall(tu.name);
      results.push({
        type: "tool_result",
        tool_use_id: tu.id,
        content: await runTool(ai, tu.name, tu.input),
      });
    }
    thread.push({ role: "user", content: results });
  }

  return finalReply({ text: finalText, hitRoundLimit: !finished, toolCalls, truncated });
}

// ─── OpenAI tool loop ─────────────────────────────────────────────────────────

type OpenAIToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};
type OpenAIMsg =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: OpenAIToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

async function runOpenAI(
  messages: ClientMsg[],
  ai: ChatAi,
  onToolCall: (name: string) => void,
  system = SYSTEM_PROMPT,
): Promise<string> {
  const { url, headers } = buildEndpoint(ai);
  const model = getModel(ai);
  const thread: OpenAIMsg[] = [
    { role: "system", content: system },
    ...messages.map((m) => ({ role: m.role, content: m.content })),
  ];
  let finalText = "";
  let toolCalls = 0;
  let finished = false;
  let truncated = false;

  for (let round = 0; round < 10; round++) {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ model, ...outputSettings({ provider: getProvider(ai), baseUrl: process.env.AI_BASE_URL || ai.base_url }, model, 4096), tools: OPENAI_TOOLS, messages: thread }),
    });
    if (!res.ok) throw new Error(demoLimitFor(res.status) ?? `AI error ${res.status}: ${await res.text()}`);

    const json = await res.json() as {
      choices: {
        finish_reason: string;
        message: { role: "assistant"; content: string | null; tool_calls?: OpenAIToolCall[] };
      }[];
      usage?: unknown;
    };
    recordCall(ai, openAiUsage(json.usage));
    const choice = json.choices?.[0];
    const msg = choice?.message;
    if (!msg) {
      finished = true;
      break;
    }

    thread.push(msg);
    if (msg.content) finalText = msg.content;
    if (choice.finish_reason !== "tool_calls" || !msg.tool_calls?.length) {
      truncated = choice.finish_reason === "length";
      finished = true;
      break;
    }

    for (const tc of msg.tool_calls) {
      toolCalls++;
      onToolCall(tc.function.name);
      let input: Record<string, unknown> = {};
      try { input = JSON.parse(tc.function.arguments); } catch { /* ignore */ }
      thread.push({ role: "tool", tool_call_id: tc.id, content: await runTool(ai, tc.function.name, input) });
    }
  }

  return finalReply({ text: finalText, hitRoundLimit: !finished, toolCalls, truncated });
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const body = ChatBody.safeParse(await req.json().catch(() => null));
  const encoder = new TextEncoder();

  if (!body.success) {
    return new Response(
      JSON.stringify({ type: "error", message: "No messages" } satisfies NdjsonEvent) + "\n",
      { status: 400 }
    );
  }

  const { messages, jobContext } = body.data;
  const refusal = await refuseIfOff("chat");
  if (refusal) return refusal;

  const config = await readConfig();
  const ai: ChatAi = { ...(config.ai ?? {}), apiKey: await resolveAiKey(), run: startUsageRun("chat") };
  const provider = getProvider(ai);

  // The client can disconnect (navigate away, close the tab) while the AI request
  // is still in flight — the controller auto-closes on cancellation, so any later
  // enqueue()/close() call would throw "Controller is already closed". Shared
  // across start()/cancel() since cancel() fires on a client disconnect.
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const emit = (event: NdjsonEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          closed = true;
        }
      };
      const safeClose = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed by client disconnection
        }
      };

      const effectiveSystem = jobContext
        ? SYSTEM_PROMPT + `\n\nThe user is currently viewing this specific job:\n${jobContext}\n\nJob detail context rules: do not ask clarifying questions about what to update — the job context above provides company, role, section, and URL. Act immediately. When the user asks to update from the web, call fetch_job_description with the URL from context, then call update_job with all retrieved fields (notes, fit, scoreRationale, salary if found). Never return a question about what to update when a job URL is available.`
        : SYSTEM_PROMPT;

      const run = provider === "anthropic"
        ? () => runAnthropic(messages, ai, (name) => emit({ type: "tool_call", name }), effectiveSystem)
        : () => runOpenAI(messages, ai, (name) => emit({ type: "tool_call", name }), effectiveSystem);

      run()
        .then((text) => {
          emit({ type: "text", text });
          emit({ type: "done" });
        })
        .catch((err) =>
          emit({ type: "error", message: err instanceof Error ? err.message : String(err) })
        )
        .finally(() => {
          ai.run.done();
          safeClose();
        });
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8" },
  });
}
