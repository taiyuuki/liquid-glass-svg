import { resolve } from "node:path";
import { defineConfig } from "vite";

// The playground imports the library straight from `src`, so it always shows
// the code you are editing. `pnpm build` produces the publishable `dist`.
export default defineConfig({
  root: "demo",
  server: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, "demo/index.html"),
        verify: resolve(import.meta.dirname, "demo/verify/index.html"),
        calibrate: resolve(import.meta.dirname, "demo/calibrate/index.html"),
      },
    },
  },
});
