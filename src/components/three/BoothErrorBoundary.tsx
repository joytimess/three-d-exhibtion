'use client';

import React from 'react';
import { Text } from '@react-three/drei';
import { PEDESTAL_HEIGHT } from '@/lib/constants/exhibition';

export interface BoothErrorBoundaryProps {
  boothTitle: string;
  boothDescription?: string | null;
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

    const shortDesc = this.props.boothDescription
      ? this.props.boothDescription.slice(0, 80)
      : 'Model 3D gagal dimuat';

    return (
      <group name="Booth_Error_Fallback">
        <mesh position={[0, PEDESTAL_HEIGHT + 0.45, 0]}>
          <boxGeometry args={[0.7, 0.7, 0.7]} />
          <meshStandardMaterial color="#7f1d1d" wireframe />
        </mesh>
        <Text
          position={[0, PEDESTAL_HEIGHT + 1.05, 0]}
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
          position={[0, PEDESTAL_HEIGHT + 0.85, 0]}
          fontSize={0.09}
          color="#cbd5e1"
          anchorX="center"
          anchorY="middle"
          maxWidth={1.6}
          textAlign="center"
        >
          {shortDesc}
        </Text>
      </group>
    );
  }
}
