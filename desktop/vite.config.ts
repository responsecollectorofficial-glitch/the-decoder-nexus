import path from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  // Load public Supabase URL & publishable/anon key from desktop/ OR repo root .env.local.
  // Never injects or reads any service_role secret.
  const rootDir = path.resolve(__dirname, "..");
  const rootEnv = loadEnv(mode, rootDir, "");
  const desktopEnv = loadEnv(mode, __dirname, "");

  const publicSupabaseUrl = (
    process.env.VITE_SUPABASE_URL ||
    desktopEnv.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    rootEnv.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).trim();

  const publicSupabaseAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    desktopEnv.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    rootEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  return {
    plugins: [react()],
    clearScreen: false,
    define: {
      __NEXUS_SUPABASE_URL__: JSON.stringify(publicSupabaseUrl),
      __NEXUS_SUPABASE_ANON_KEY__: JSON.stringify(publicSupabaseAnonKey),
    },
    server: {
      port: 1420,
      strictPort: true,
    },
    build: {
      outDir: "dist",
      target: "es2022",
    },
  };
});
