import type { NextConfig } from "next";

// The dashboard is a static client application. Nginx supplies security headers
// because Next.js does not apply custom headers during static export.
const nextConfig: NextConfig = {
  output: "export",
};

export default nextConfig;
