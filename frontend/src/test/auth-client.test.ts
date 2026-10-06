import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../shared/api/client";

describe("apiClient single-flight refresh", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("three concurrent 401s trigger exactly one /auth/refresh call", async () => {
    let refreshCalls = 0;
    let endpointCalls = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.endsWith("/auth/refresh")) {
        refreshCalls++;
        return new Response(JSON.stringify({ user: { id: "u1" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/test-resource")) {
        endpointCalls++;
        if (refreshCalls === 0) {
          return new Response(
            JSON.stringify({
              error: {
                code: "UNAUTHORIZED",
                message: "Expired token",
                details: {},
                request_id: "req-1",
              },
            }),
            {
              status: 401,
              headers: { "Content-Type": "application/json" },
            },
          );
        }

        return new Response(JSON.stringify({ data: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(null, { status: 404 });
    }) as unknown as typeof fetch;

    const results = await Promise.all([
      apiClient.get<{ data: string }>("/test-resource"),
      apiClient.get<{ data: string }>("/test-resource"),
      apiClient.get<{ data: string }>("/test-resource"),
    ]);

    expect(refreshCalls).toBe(1);
    expect(results).toEqual([{ data: "ok" }, { data: "ok" }, { data: "ok" }]);
    expect(endpointCalls).toBe(6);
  });
});
