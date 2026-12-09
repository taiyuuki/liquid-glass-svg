/** A rounded rectangle with circular corners, in CSS pixels. */
export interface Shape {
  width: number;
  height: number;
  radius: number;
}

/** Scratch result of {@link borderDistance}, reused across pixels. */
export interface BorderField {
  /** Distance to the border in px. Negative outside the shape. */
  dist: number;
  /** Unit vector pointing from the nearest border point towards the queried point. */
  ux: number;
  uy: number;
}

/**
 * Distance to the border of a rounded rectangle and the direction back to it.
 *
 * This is the signed-distance shape every glass piece is built from: a circle
 * and a pill are just special cases, so one field serves every size and radius.
 */
export function borderDistance(s: Shape, x: number, y: number, out: BorderField): void {
  const halfW = s.width / 2;
  const halfH = s.height / 2;
  const r = s.radius;
  const sideX = x >= halfW ? 1 : -1;
  const sideY = y >= halfH ? 1 : -1;
  // position relative to the centre of the nearest corner arc
  const qx = Math.abs(x - halfW) - (halfW - r);
  const qy = Math.abs(y - halfH) - (halfH - r);
  if (qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy) || 1;
    out.dist = r - len;
    out.ux = (-sideX * qx) / len;
    out.uy = (-sideY * qy) / len;
  } else if (qx > qy) {
    out.dist = r - qx;
    out.ux = -sideX;
    out.uy = 0;
  } else {
    out.dist = r - qy;
    out.ux = 0;
    out.uy = -sideY;
  }
}
