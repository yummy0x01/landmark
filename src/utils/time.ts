export function nowIso(): string {
  return new Date().toISOString();
}

export function elapsedMs(startIso: string, endIso: string = nowIso()): number {
  return new Date(endIso).getTime() - new Date(startIso).getTime();
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

