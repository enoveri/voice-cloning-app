// The studio runs isolated, which lets the on-device speech model use more than one processor core.
// Google's One Tap can't open on isolated pages, so the home and sign-in pages are not. Moving between the two is always a full page load.
const isolated = [{ key: "Cross-Origin-Opener-Policy", value: "same-origin" }, { key: "Cross-Origin-Embedder-Policy", value: "require-corp" }];
export default {
  headers: async () => [
    { source: "/:path*", headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }] },
    { source: "/studio", headers: isolated }, { source: "/studio/:path*", headers: isolated }, { source: "/pocket/:path*", headers: isolated },
    { source: "/speech/:path*", headers: isolated },
  ],
};
