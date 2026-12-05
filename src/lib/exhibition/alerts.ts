export interface ExhibitionAlertsInput {
  initialBoothId: string | null | undefined;
  booths: ReadonlyArray<{ id: string; slot_index: number }>;
  /** Slot indexes that have a Layout C anchor. Empty until the building has loaded. */
  anchoredSlots: readonly number[];
  failedBoothIds: readonly string[];
}

export interface ExhibitionAlertsResult {
  deepLinkMissing: boolean;
  badBoothCount: number;
}

export function computeExhibitionAlerts(
  input: ExhibitionAlertsInput
): ExhibitionAlertsResult {
  const trimmed =
    typeof input.initialBoothId === 'string' ? input.initialBoothId.trim() : '';
  const deepLinkMissing =
    trimmed.length > 0 && !input.booths.some((b) => b.id === trimmed);

  const bad = new Set<string>(input.failedBoothIds);
  if (input.anchoredSlots.length > 0) {
    const anchored = new Set(input.anchoredSlots);
    for (const booth of input.booths) {
      if (!anchored.has(booth.slot_index)) {
        bad.add(booth.id);
      }
    }
  }

  return { deepLinkMissing, badBoothCount: bad.size };
}
