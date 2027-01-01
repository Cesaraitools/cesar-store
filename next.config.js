/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    unoptimized: true,
    domains: ["bdmumdbykzbozgkxtsmk.supabase.co"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "bdmumdbykzbozgkxtsmk.supabase.co",
      },
      {
        protocol: "https",
        hostname: "www.cesareshop.com",
      },
      {
        protocol: "https",
        hostname: "cesareshop.com",
      },
    ],
    deviceSizes: [360, 414, 640, 768, 1024, 1280],
    imageSizes: [48, 64, 96, 128, 192, 256, 384],
    formats: ["image/webp"],
    minimumCacheTTL: 604800,
  },
  async headers() {
    const noIndexHeaders = [
      {
        key: "X-Robots-Tag",
        value: "noindex, nofollow, noarchive",
      },
    ];
    const longLivedStaticAssetHeaders = [
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      },
    ];
    const catalogAssetHeaders = [
      {
        key: "Cache-Control",
        value: "public, max-age=604800, s-maxage=31536000, stale-while-revalidate=604800",
      },
    ];

    return [
      // Keep sensitive pages out of shared caches and third-party frames.
      ...[
        "/admin/:path*",
        "/admin-login",
        "/auth/:path*",
        "/cart",
        "/checkout",
        "/confirm",
        "/review",
        "/orders/:path*",
        "/wholesale/account/:path*",
        "/wholesale/orders/:path*",
        "/wholesale/apply",
        "/wholesale/status",
      ].map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      })),
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: "/",
        headers: [
          {
            key: "Link",
            value:
              '</llms.txt>; rel="alternate"; type="text/plain", </sitemap.xml>; rel="sitemap"; type="application/xml", </products.json>; rel="alternate"; type="application/json"',
          },
        ],
      },
      // Keep private and transactional pages out of search results without
      // changing their runtime behavior or the customer purchase flow.
      ...[
        "/admin/:path*",
        "/admin-login",
        "/auth/:path*",
        "/cart",
        "/checkout",
        "/confirm",
        "/review",
        "/orders/:path*",
        "/wholesale/account/:path*",
        "/wholesale/apply",
        "/wholesale/cart/:path*",
        "/wholesale/catalog/:path*",
        "/wholesale/order/:path*",
        "/wholesale/orders/:path*",
        "/wholesale/product/:path*",
        "/wholesale/status",
        "/sentry-example-page",
      ].map((source) => ({
        source,
        headers: noIndexHeaders,
      })),
      {
        source: "/slides/:path*",
        headers: longLivedStaticAssetHeaders,
      },
      {
        source: "/products/:path*",
        headers: catalogAssetHeaders,
      },
      {
        source: "/categories/:path*",
        headers: catalogAssetHeaders,
      },
      {
        source: "/uploads/:path*",
        headers: catalogAssetHeaders,
      },
      {
        source: "/promos/:path*",
        headers: catalogAssetHeaders,
      },
      {
        source: "/collecting/:path*",
        headers: catalogAssetHeaders,
      },
      {
        source: "/credits/:path*",
        headers: catalogAssetHeaders,
      },
      {
        source: "/fonts/:path*",
        headers: longLivedStaticAssetHeaders,
      },
      {
        source: "/navlogo.png",
        headers: longLivedStaticAssetHeaders,
      },
      {
        source: "/cesar-logo-nav.png",
        headers: longLivedStaticAssetHeaders,
      },
      {
        source: "/logo-v2.png",
        headers: longLivedStaticAssetHeaders,
      },
      {
        source: "/placeholder.png",
        headers: longLivedStaticAssetHeaders,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "cesareshop.com",
          },
        ],
        destination: "https://www.cesareshop.com/:path*",
        permanent: true,
      },
    ];
  },
  outputFileTracingExcludes: {
    "/api/upload": ["./.git/**/*", "./.next/cache/**/*", "./public/**/*"],
    "/api/products": ["./.git/**/*", "./.next/cache/**/*", "./public/**/*"],
    "/api/admin/products/import": [
      "./.git/**/*",
      "./.next/cache/**/*",
      "./public/**/*",
    ],
    "/api/admin/products/import/*": [
      "./.git/**/*",
      "./.next/cache/**/*",
      "./public/**/*",
    ],
  },
};

module.exports = nextConfig;


// Injected content via Sentry wizard below

const { withSentryConfig } = require("@sentry/nextjs");

module.exports = withSentryConfig(module.exports, {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "cesar-store",
  project: "javascript-nextjs",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
      // Storefront performance traces are disabled in instrumentation-client.ts.
      // Removing their implementation keeps browser error reporting while
      // avoiding the tracing payload on every customer visit.
      removeTracing: true,
    },
  },
});
