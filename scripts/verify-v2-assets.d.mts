export interface GlbInspection {
  nodeNames: string[];
  animationNames: string[];
  skinCount: number;
  extensions: string[];
}
export function inspectGlb(buffer: Buffer | Uint8Array): GlbInspection;
