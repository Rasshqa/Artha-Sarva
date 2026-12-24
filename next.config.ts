import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pg"],
  outputFileTracingIncludes: {
    "/**": ["./src/db/migrations/**/*"],
  },
};

export default nextConfig;
