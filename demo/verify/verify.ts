// Verification page: marker lines at known positions go under three glass
// shapes. The automation measures where they end up. Keeps the page itself
// free of logic: every setting comes from CSS variables so the measurement
// can flip them (`--lg-neutral`, `--lg-mode`) between runs.
import "../../src/element";

export const layout = {
  rows: { bar: 180, circle: 180, pill: 350 },
  columns: { circle: 740 },
};
