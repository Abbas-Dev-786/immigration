import type { NextConfig } from "next";

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Native / binary-heavy packages must not be bundled by the server compiler.
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "sharp"],
  // The demo loader reads committed fixtures from disk at runtime; make sure
  // they are traced into the serverless bundle on Vercel.
  outputFileTracingIncludes: {
    "/api/demo-case": ["./fixtures/synthetic-case/files/**/*"],
  },
  async headers() {
    return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
