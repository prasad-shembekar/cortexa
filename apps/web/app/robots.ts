import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/guides", "/support"],
      disallow: ["/dashboard", "/information", "/settings", "/organizations", "/assistant", "/activity", "/notifications", "/search", "/trash", "/capture", "/invitations", "/v1/"],
    },
  };
}
