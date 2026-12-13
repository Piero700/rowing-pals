import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The coach web app (rowingpals.com/coach), built beside /go into dist/coach. envDir is the web/ folder so the
// same .env.<mode> files give both builds their Supabase variables.
export default defineConfig({
  root: "coach",
  base: "/coach/",
  envDir: "..",
  build: { outDir: "../dist/coach", emptyOutDir: true },
  server: { fs: { allow: [".."] } },
  plugins: [react()],
});
