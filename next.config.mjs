// These two headers let the on-device speech model use more than one processor core.
export default {
  headers: async () => [{ source: "/:path*", headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin" }, { key: "Cross-Origin-Embedder-Policy", value: "require-corp" }] }],
};
