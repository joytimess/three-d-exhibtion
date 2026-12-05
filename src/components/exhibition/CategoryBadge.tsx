import React from 'react';
import { Badge } from '@/components/ui/Badge';
import type { CategoryRef } from '@/types/database';

export interface CategoryBadgeProps {
  category: CategoryRef | null | undefined;
  className?: string;
}

export function CategoryBadge({
  category,
  className,
}: CategoryBadgeProps): React.JSX.Element | null {
  if (!category?.name) {
    return null;
  }
  return (
    <Badge tone="accent" className={className}>
      {category.name}
    </Badge>
  );
}
