import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useJson, useReloadableJson } from "@/components/ai-page/use-json";

afterEach(() => vi.unstubAllGlobals());

const answer = (body: unknown, ok = true) => Promise.resolve(new Response(JSON.stringify(body), { status: ok ? 200 : 500 }));

describe("useReloadableJson", () => {
  // Z — Zero: before any answer, the state is loading
  it("starts in the loading state before the first answer arrives", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));

    const { result } = renderHook(() => useReloadableJson<{ n: number }>("/x"));

    expect(result.current[0]).toEqual({ state: "loading" });
  });

  // O — One: a reload fetches again and shows the new answer
  it("shows the reloaded answer after reload is called", async () => {
    const fetchMock = vi.fn().mockReturnValueOnce(answer({ n: 1 })).mockReturnValueOnce(answer({ n: 2 }));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useReloadableJson<{ n: number }>("/x"));
    await waitFor(() => expect(result.current[0]).toEqual({ state: "ready", data: { n: 1 } }));

    act(() => result.current[1]());

    await waitFor(() => expect(result.current[0]).toEqual({ state: "ready", data: { n: 2 } }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // B — Boundary: the shown data stays on screen while the reload is in flight
  it("keeps the data on screen, not loading, while a reload is in flight", async () => {
    let finishReload: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(answer({ n: 1 })).mockReturnValueOnce(new Promise<Response>((r) => { finishReload = r; })));
    const { result } = renderHook(() => useReloadableJson<{ n: number }>("/x"));
    await waitFor(() => expect(result.current[0].state).toBe("ready"));

    act(() => result.current[1]());

    expect(result.current[0]).toEqual({ state: "ready", data: { n: 1 } });
    await act(async () => finishReload(new Response("{}", { status: 200 })));
  });

  // E — Exception: a failed reload keeps the data already shown
  it("keeps the old data when a reload fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(answer({ n: 1 })).mockReturnValueOnce(answer({}, false)));
    const { result } = renderHook(() => useReloadableJson<{ n: number }>("/x"));
    await waitFor(() => expect(result.current[0].state).toBe("ready"));

    act(() => result.current[1]());

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(result.current[0]).toEqual({ state: "ready", data: { n: 1 } });
  });
});

describe("useJson", () => {
  // E — Exception: a first load that fails still reports the failure, as before
  it("reports a failed first load with its status", async () => {
    vi.stubGlobal("fetch", vi.fn(() => answer({}, false)));

    const { result } = renderHook(() => useJson<{ n: number }>("/x"));

    await waitFor(() => expect(result.current).toEqual({ state: "failed", status: 500 }));
  });
});
