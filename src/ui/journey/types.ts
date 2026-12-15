/**
 * The contract between the journey engine and each town scene.
 * All coordinates a scene sees are TOWN-LOCAL: x from 0 to TW, y from 0 to WH (top to bottom).
 */
import type { Rng } from '../../engine/rng';

/** Width of one town in world units. The screen shows about one town at a time. */
export const TW = 1800;
/** World height. */
export const WH = 640;
/** Where the sky meets the ground. Ground props live below this line. */
export const HORIZON = 250;
export const NODES_PER_TOWN = 20;

export type G = CanvasRenderingContext2D;

export interface Pt {
  x: number;
  y: number;
}

/** Something drawn in depth order with everything else on the ground (lower y draws later, on top). */
export interface Drawable {
  y: number;
  draw: (g: G) => void;
}

export interface ParticleInit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** lifetime in seconds */
  max: number;
  /** radius */
  r: number;
  /** radius growth per second (can be negative) */
  grow: number;
  /** "r,g,b" string, for example '255,255,255' */
  color: string;
  /** gravity in units per second squared (negative floats up) */
  g: number;
  /** smoke and mist fade in and out softly; glow and flake are additive or plain sparks */
  kind: 'smoke' | 'glow' | 'flake';
}

export interface TownApi {
  /** 0 to 9 */
  readonly index: number;
  /** Seeded random numbers for this town: use it for ALL placement so the scene is identical every visit. */
  readonly rnd: Rng;
  /** The 20 level nodes of this town, town-local. Keep props off them. */
  readonly nodes: readonly Pt[];
  /** Length of this town's stretch of road. */
  readonly roadLength: number;
  /** Point d units along this town's road (0..roadLength), with the road angle a in radians. */
  roadAt(d: number): Pt & { a: number };
  /** Distance from a point to the road centreline. */
  distToRoad(x: number, y: number): number;
  /** Mark a circle as taken so scatter() and isFree() avoid it (call in init before scattering props). */
  reserve(x: number, y: number, r: number): void;
  /** True when the point is on the ground, at least `margin` (default 48) from the road, off nodes and reserved areas. */
  isFree(x: number, y: number, margin?: number): boolean;
  /** Up to n free ground points at least minGap apart, sorted by y. Default band is HORIZON+40 .. WH-12. */
  scatter(n: number, minGap: number, yMin?: number, yMax?: number): Pt[];
  /**
   * Find room for a big feature (landmark, pond, hill, camp): the most open point in the box,
   * ideally at least r from the road, nodes and anything reserved. Reserves it (radius r) and returns it.
   * Box defaults: whole town width, y from HORIZON+50 to WH-30.
   */
  place(r: number, xMin?: number, xMax?: number, yMin?: number, yMax?: number): Pt;
  /** Spawn a particle at a town-local position (the engine caps the total). */
  emit(p: ParticleInit): void;
  /** Current wind, roughly -1..1, changes slowly. Use it for smoke, flags, sway. */
  readonly wind: number;
}

export interface TownScene {
  /** sky gradient top, middle, bottom */
  sky: [string, string, string];
  /** far and mid mountain ranges as [lit side, shaded side], plus the snow cap colour */
  mountains: { far: [string, string]; mid: [string, string]; cap: string };
  /** ground gradient, top (near horizon) to bottom */
  ground: [string, string];
  /** road edge, road fill, centre dashes */
  road: { edge: string; fill: string; dash: string };
  /** sun for day towns, moon for night towns */
  celestial: 'sun' | 'moon' | 'none';
  /** falling snow amount 0..1 */
  snow: number;
  /** Called once. Place everything here using api.rnd, api.reserve and api.scatter. */
  init(api: TownApi): void;
  /** Called every frame while the town is near the screen. Emit particles here. */
  update?(t: number, dt: number, api: TownApi): void;
  /** Sky layer (parallax, slower than the ground): birds, balloons, aurora, airships. y < HORIZON. */
  drawSky?(g: G, t: number, api: TownApi): void;
  /** Flat ground features under the road and props: lakes, ponds, sea, cliffs, waterfalls, ice. */
  drawGround?(g: G, t: number, api: TownApi): void;
  /** Every prop and character, each with its ground y for depth sorting. Called every frame. */
  actors(t: number, api: TownApi): Drawable[];
  /** Drawn above props and particles but below level nodes: beams, glows, foreground snow. */
  drawFront?(g: G, t: number, api: TownApi): void;
}
