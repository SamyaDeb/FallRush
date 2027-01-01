// The Rushling model is shared with web/site (alias @site in vite.config.ts). Only what the lobby uses is typed here.
declare module '@site/three/Rushling' {
  import type { Group } from 'three';
  export class RushlingRig {
    constructor(preset: object, o?: { shadows?: boolean });
    group: Group; tilt: Group; preset: object; pose: 'auto' | 'celebrate' | string;
    update(dt: number, s: never): void;
    jump(h: number): void;
    hit(seconds?: number): void; cheer(seconds: number, hop?: boolean): void;
    dispose(): void;
  }
}
declare module '@site/lib/presets' { export const PRESETS: { name: string; personality: string }[]; }
