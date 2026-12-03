/** Shared size tokens for primitives — no arbitrary strings. */
export type PrimitiveSize = 'sm' | 'md' | 'lg';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'hud';

export type IconButtonVariant = 'surface' | 'ghost' | 'danger';

export type ChipKind = 'toggle' | 'action' | 'quick-reply';

export type BadgeTone =
  | 'neutral'
  | 'info'
  | 'warn'
  | 'danger'
  | 'success'
  | 'mews-low'
  | 'mews-mid'
  | 'mews-high';

export type RouteCode = 'PO' | 'IV' | 'IVF' | 'IM' | 'SC' | 'NEB' | 'SL';

export type ResultFlag = 'H' | 'L' | 'N';

export type CardVariant = 'floating' | 'paper' | 'solid';

export type TextFieldVariant = 'default' | 'search' | 'composer';

export type BannerTone = 'info' | 'warn' | 'danger' | 'critical';

export type ProgressMeterVariant = 'bar' | 'bag-track';

export type BagTrackState = 'done' | 'infusing' | 'pending';

/** Strip `style` and open-ended visual props from DOM attributes. */
export type PrimitiveHTMLProps<T> = Omit<T, 'style' | 'color' | 'fontSize'>;