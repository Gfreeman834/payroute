// Next.js instrumentation — runs once at server startup before any page rendering.
//
// Problem: Turbopack passes `--localstorage-file` to its worker processes to
// provide a server-side localStorage for SSR. When the path is empty/invalid,
// it creates a broken global.localStorage where .getItem is not a function.
// RainbowKit, WalletConnect and other wallet packages then crash during SSR.
//
// Fix: replace global.localStorage with a working in-memory implementation
// so these packages can run safely in Node.js.

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const storage = new Map<string, string>();
    const workingStorage = {
      getItem(key: string): string | null {
        return storage.get(key) ?? null;
      },
      setItem(key: string, value: string): void {
        storage.set(key, String(value));
      },
      removeItem(key: string): void {
        storage.delete(key);
      },
      clear(): void {
        storage.clear();
      },
      key(index: number): string | null {
        return Array.from(storage.keys())[index] ?? null;
      },
      get length(): number {
        return storage.size;
      },
    };

    try {
      Object.defineProperty(globalThis, "localStorage", {
        get: () => workingStorage,
        configurable: true,
      });
    } catch {
      (globalThis as Record<string, unknown>).localStorage = workingStorage;
    }
  }
}
