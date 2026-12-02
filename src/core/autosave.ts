/**
 * Debounced autosave scheduler for real-time document persistence.
 */
export class DebouncedAutosaver {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly delayMs: number;

  constructor(delayMs: number) {
    this.delayMs = delayMs;
  }

  schedule(task: () => void | Promise<void>): void {
    this.cancel();
    this.timer = setTimeout(() => {
      this.timer = null;
      void task();
    }, this.delayMs);
  }

  cancel(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  isPending(): boolean {
    return this.timer !== null;
  }
}
