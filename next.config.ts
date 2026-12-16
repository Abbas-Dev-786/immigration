import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native / binary-heavy packages must not be bundled by the server compiler.
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "sharp"],
  // The demo loader reads committed fixtures from disk at runtime; make sure
  // they are traced into the serverless bundle on Vercel.
  outputFileTracingIncludes: {
    "/api/demo-case": ["./fixtures/synthetic-case/files/**/*"],
  },
};

export default nextConfig;
