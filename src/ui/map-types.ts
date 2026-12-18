import type { MapArea } from '@/domain/map/camera';
import type { MapFailure } from '@/domain/map/counts';
import type { MapMark } from '@/domain/map/layout';
import type { PinGroup } from '@/domain/map/points';
import type { Scheme } from '@/domain/map/theme';
import type { BBox, Point } from '@/domain/places/geo';

/**
 * UX-SR-13: how a provider's map turns places into positions in its own box and back, so what is
 * drawn over the map (a drawn area and its corners) is one piece of code for every provider. A
 * provider hands over a new one each time its view changes.
 */
/** Whether the map is beside the list (at 900px and up), or has the screen with "List" over it. */
export const besideTheList = (): boolean => window.matchMedia('(width > 900px)').matches;

export interface MapProjection {
  /** Where a point is, in CSS pixels from the map's top left corner. */
  toPixel: (point: Point) => { x: number; y: number };
  toPoint: (x: number, y: number) => Point;
}

/**
 * A move asked for from outside the map: the zoom buttons go in or out a level (`zoomBy`), a
 * count opens onto its homes (`box`), and a pressed pin is kept in view (`panBy`).
 */
export interface MapMove {
  id: number;
  zoomBy?: number;
  box?: BBox;
  /**
   * The clear space, in pixels, kept between `box` and the map's edges: enough that the pins of
   * the homes at its edge are whole, and clear of Gaff's controls in the map's corners.
   */
  padding?: number;
  /**
   * The page's own nudge, in pixels: the map slides by this much to keep a pressed pin in view
   * beside its card. It is never the renter's move, so the search doesn't follow it (M127).
   */
  panBy?: { x: number; y: number };
}

/**
 * What every search map provider (Google, or the stand-in) is given. Plain data down and events
 * up, so the two behave the same and the page's rules (when to fit, whose move it was) live in
 * one place (SearchMap).
 */
export interface MapProviderProps {
  /** The box to show. A new `id` asks the map to fit it; nothing else moves the map (M127). */
  fit: { id: number; box: BBox; padding?: number };
  /**
   * What to draw (Q69, Q70, Q72): one mark for each pin in view, saying what it stands for (a
   * home, the homes at one place, or homes too close to show apart) and whether its home is
   * being looked at. A pin keeps its mark as that changes, so a map changes the mark it has and
   * never swaps one for another.
   */
  marks: MapMark[];
  /** A count was chosen: these are the pins to open the map onto. */
  onCrowd: (pins: PinGroup[]) => void;
  /**
   * The renter's move from Gaff's own controls: a new `id` zooms the map by `zoomBy` levels, or
   * shows the whole of `box`. It is their move, as a pinch or a scroll is (M127).
   */
  move: MapMove | null;
  /** A home's pin is pointed at, or has the keyboard's focus; and no longer. */
  onHover: (homeId: string | null) => void;
  /** A home's pin, or a place's, was chosen: its card or its list opens. */
  onChoose: (pins: PinGroup[]) => void;
  /**
   * The view changed and has come to rest; `byRenter` only when the renter moved it themselves
   * (M127). With it, how the map turns places into positions in that view: the pins are laid out
   * for exactly what is on the screen.
   */
  onMoved: (view: BBox, byRenter: boolean, projection: MapProjection | null) => void;
  /** The search's area, drawn on the map: a street and the distance around it. */
  area: MapArea;
  /** M129, M130: the map's own scheme, which its pins follow. */
  scheme: Scheme;
  /** UX-SR-13: told of every change of view, as it happens, for what is drawn over the map. */
  onProjection: (projection: MapProjection) => void;
  /** The map has drawn (M131). */
  onReady: () => void;
  onFailed: (kind: MapFailure) => void;
}
