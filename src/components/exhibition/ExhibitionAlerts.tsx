'use client';

import React, { useState } from 'react';
import { Banner } from '@/components/ui/Banner';

export interface ExhibitionAlertsProps {
  deepLinkMissing: boolean;
  badBoothCount: number;
}

export function ExhibitionAlerts({
  deepLinkMissing,
  badBoothCount,
}: ExhibitionAlertsProps): React.JSX.Element | null {
  const [dismissedDeepLink, setDismissedDeepLink] = useState(false);
  const [dismissedBadCount, setDismissedBadCount] = useState<number | null>(null);

  const showDeepLink = deepLinkMissing && !dismissedDeepLink;
  const showBad = badBoothCount > 0 && dismissedBadCount !== badBoothCount;

  if (!showDeepLink && !showBad) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed left-1/2 top-16 z-30 flex w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 flex-col gap-2">
      {showDeepLink && (
        <Banner
          tone="warning"
          className="pointer-events-auto"
          onDismiss={() => setDismissedDeepLink(true)}
        >
          Karya pada tautan belum tayang atau tidak ditemukan — Anda ditempatkan
          di Lobi.
        </Banner>
      )}
      {showBad && (
        <Banner
          tone="warning"
          className="pointer-events-auto"
          onDismiss={() => setDismissedBadCount(badBoothCount)}
        >
          {`${badBoothCount} karya gagal dimuat dan disembunyikan sementara.`}
        </Banner>
      )}
    </div>
  );
}
