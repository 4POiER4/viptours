import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    const addresses = {
      "/countriesru": "/tours", "/selectionru": "/tours", "/lastru": "/promotions", "/pereletru": "/flights", "/individuallyru": "/custom-travel",
      "/belru": "/excursions", "/aboutru": "/about", "/contactsru": "/contacts", "/messageru": "/contacts/feedback",
      "/politicsru": "/privacy", "/consentru": "/consent", "/visasru": "/visas", "/ssylkacontact": "/contacts",
    };
    return Object.entries(addresses).map(([source, destination]) => ({ source, destination, permanent: true }));
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    }, ...["/admin", "/admin/content", "/admin/reports", "/agents/cabinet"].map(source => ({
      source,
      headers: [{ key: "Referrer-Policy", value: "same-origin" }],
    }))];
  },
};

export default nextConfig;
