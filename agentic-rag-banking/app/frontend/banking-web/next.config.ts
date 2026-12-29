import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Preserve existing public endpoint configuration during the Vite-to-Next migration.
  env: {
    NEXT_PUBLIC_RESPONSES_BFF_URL: process.env.NEXT_PUBLIC_RESPONSES_BFF_URL || process.env.VITE_RESPONSES_BFF_URL || "",
    NEXT_PUBLIC_RESPONSES_API_URL: process.env.NEXT_PUBLIC_RESPONSES_API_URL || process.env.VITE_RESPONSES_API_URL || "/responses",
    NEXT_PUBLIC_ACCOUNT_API_URL: process.env.NEXT_PUBLIC_ACCOUNT_API_URL || process.env.VITE_ACCOUNT_API_URL || "",
    NEXT_PUBLIC_TRANSACTION_API_URL: process.env.NEXT_PUBLIC_TRANSACTION_API_URL || process.env.VITE_TRANSACTION_API_URL || "",
  },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "X-Frame-Options", value: "DENY" },
    ] }];
  },
};

export default config;
