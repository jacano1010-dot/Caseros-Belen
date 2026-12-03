/* Configuración pública para el frontend.
   El anon key de Supabase es público por diseño; el service role NUNCA se entrega aquí. */

const env = typeof process !== "undefined" && process.env ? process.env : {};
const supabaseUrl = String(env.SUPABASE_URL || "").trim().replace(/\/$/, "");
const supabaseAnonKey = String(env.SUPABASE_ANON_KEY || "").trim();

const config = {
  supabaseUrl,
  supabaseAnonKey,
  demoMode: env.NEXT_PUBLIC_DEMO_MODE === "1" || !supabaseUrl || !supabaseAnonKey,
};

// En Vercel se usa como función serverless.
if (typeof module !== "undefined" && module.exports) {
  module.exports = function handler(_req, res) {
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.end(`window.LCB_CONFIG=${JSON.stringify(config)};\n`);
  };
} else if (typeof window !== "undefined") {
  // Vista previa local con un servidor estático: cae en modo demostración.
  window.LCB_CONFIG = config;
}
