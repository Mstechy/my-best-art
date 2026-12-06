const PRELOAD_RECOVERY_KEY = "tradibu:vite-preload-reload-at";
const PRELOAD_RECOVERY_COOLDOWN_MS = 60_000;

export function shouldReloadAfterVitePreloadError(
  storage: Pick<Storage, "getItem" | "setItem">,
  now: number,
): boolean {
  const previousAttempt = storage.getItem(PRELOAD_RECOVERY_KEY);
  if (previousAttempt !== null) {
    const previousAttemptAt = Number(previousAttempt);
    if (Number.isFinite(previousAttemptAt) && now - previousAttemptAt < PRELOAD_RECOVERY_COOLDOWN_MS) {
      return false;
    }
  }

  storage.setItem(PRELOAD_RECOVERY_KEY, String(now));
  return true;
}
