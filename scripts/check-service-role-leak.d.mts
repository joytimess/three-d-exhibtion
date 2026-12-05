export function findLeaks(
  files: { path: string; content: string }[],
  secret?: string
): string[];
