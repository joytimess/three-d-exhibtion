'use client';

import React, { Suspense } from 'react';
import { Text } from '@react-three/drei';
import { PEDESTAL_HEIGHT } from '@/lib/constants/exhibition';

export interface BoothErrorBoundaryProps {
  boothTitle: string;
  boothDescription?: string | null;
  baseY?: number;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

interface BoothErrorBoundaryState {
  hasError: boolean;
}

export class BoothErrorBoundary extends React.Component<
  BoothErrorBoundaryProps,
  BoothErrorBoundaryState
> {
  constructor(props: BoothErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): BoothErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    if (process.env.NODE_ENV !== 'test') {
      console.error(
        `[BoothErrorBoundary] Failed to render booth "${this.props.boothTitle}":`,
        error
      );
    }
  }

  override render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.fallback) {
      return this.props.fallback;
    }

    const baseY = this.props.baseY ?? PEDESTAL_HEIGHT;
    const shortDesc = this.props.boothDescription
      ? this.props.boothDescription.slice(0, 80)
      : 'Model 3D gagal dimuat';

    return (
      <group
        name="Booth_Error_Fallback"
        {...({ 'data-base-y': String(baseY) } as Record<string, string>)}
      >
        <mesh position={[0, baseY + 0.45, 0]}>
          <boxGeometry args={[0.7, 0.7, 0.7]} />
          <meshStandardMaterial color="#7f1d1d" wireframe />
        </mesh>
        <Suspense fallback={null}>
          <Text
            position={[0, baseY + 0.96, 0]}
            fontSize={0.14}
            color="#fca5a5"
            anchorX="center"
            anchorY="middle"
            maxWidth={1.6}
            textAlign="center"
          >
            {this.props.boothTitle}
          </Text>
          <Text
            position={[0, baseY + 0.8, 0]}
            fontSize={0.09}
            color="#cbd5e1"
            anchorX="center"
            anchorY="middle"
            maxWidth={1.6}
            textAlign="center"
          >
            {shortDesc}
          </Text>
        </Suspense>
      </group>
    );
  }
}
