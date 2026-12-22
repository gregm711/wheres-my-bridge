import type { NextConfig } from "next";

const config: NextConfig = {
  // Share images read fonts and art from disk, and the paths depend on the page.
  outputFileTracingIncludes: { "/**/opengraph-image": ["./assets/**", "./public/art/**"], "/**/opengraph-image-*": ["./assets/**", "./public/art/**"], "/**/opengraph-image/route": ["./assets/**", "./public/art/**"] },
  async headers() {
    return [
      { source: "/api/:path*", headers: [
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "Cache-Control", value: "public, max-age=300, s-maxage=3600" },
      ] },
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ] },
    ];
  },
};
export default config;
