import type { Address, SafeFetchDeps, SafeResponse } from "@/lib/safe-fetch";

// Documentation-range address, so no test ever depends on a real host.
export const PUBLIC_ADDRESS: Address = { address: "93.184.216.34", family: 4 };

export interface FakePage {
  status?: number;
  body?: string;
  headers?: Record<string, string | undefined>;
}

export interface FakeNetwork extends SafeFetchDeps {
  /** Every URL that was actually sent, in order. Refused links never appear here. */
  readonly sent: string[];
}

function bodyOf(text: string): AsyncIterable<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  return (async function* () {
    yield bytes;
  })();
}

function responseOf(page: FakePage): SafeResponse {
  return { status: page.status ?? 200, headers: page.headers ?? {}, body: bodyOf(page.body ?? ""), close: () => {} };
}

/** Names resolve to a public address unless `hosts` says otherwise. Pages not listed answer 404. */
export function fakeNetwork(
  options: { pages?: Record<string, FakePage>; hosts?: Record<string, Address[]> } = {},
): FakeNetwork {
  const sent: string[] = [];
  return {
    sent,
    resolve: async (host) => options.hosts?.[host] ?? [PUBLIC_ADDRESS],
    send: async (url) => {
      sent.push(url.href);
      return responseOf(options.pages?.[url.href] ?? { status: 404 });
    },
  };
}

/**
 * Serves page requests from a fetch-style mock, so a test can script responses in order
 * the same way it does for Brave. The mock sees the request URL exactly as it was sent.
 */
export function networkFromFetch(fetchImpl: typeof fetch): SafeFetchDeps {
  return {
    resolve: async () => [PUBLIC_ADDRESS],
    send: async (url, _address, headers, signal) => {
      const response = await fetchImpl(url.href, { headers, signal });
      return {
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: bodyOf(await response.text()),
        close: () => {},
      };
    },
  };
}
