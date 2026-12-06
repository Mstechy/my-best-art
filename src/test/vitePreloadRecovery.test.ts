import { describe, expect, it } from "vitest";
import { shouldReloadAfterVitePreloadError } from "@/lib/vitePreloadRecovery";

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe("Vite lazy-chunk recovery", () => {
  it("allows one reload and suppresses repeated failures during the cooldown", () => {
    const storage = createStorage();

    expect(shouldReloadAfterVitePreloadError(storage, 100_000)).toBe(true);
    expect(shouldReloadAfterVitePreloadError(storage, 110_000)).toBe(false);
    expect(shouldReloadAfterVitePreloadError(storage, 161_000)).toBe(true);
  });
});
