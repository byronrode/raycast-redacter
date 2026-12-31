import { showToast, Toast } from "@raycast/api";

// Short operations finish without flashing a toast.
export async function withProgress<T>(
  title: string,
  work: (update: (stage: string) => void) => Promise<T>,
): Promise<T> {
  const started = Date.now();
  let stage = title;
  let changed = started;
  let toast: Promise<Toast> | undefined;
  const timer = setInterval(() => {
    const now = Date.now();
    const stalled = now - changed >= 60_000;
    const message = `${Math.floor((now - started) / 1000)}s${stalled ? " · No progress. Try again (WAIT01)." : ""}`;
    toast ??= showToast({ style: Toast.Style.Animated, title: stage, message });
    void toast.then((active) => {
      active.title = stage;
      active.message = message;
      active.style = stalled ? Toast.Style.Failure : Toast.Style.Animated;
    });
  }, 1000);
  try {
    return await work((next) => {
      stage = next;
      changed = Date.now();
    });
  } finally {
    clearInterval(timer);
    if (toast) await (await toast).hide();
  }
}
