export default function manifest() {
  return {
    id: "/studio", name: "Vetella Voice", short_name: "Vetella Voice", description: "Turn any script into a voiceover in your own voice.",
    start_url: "/studio", scope: "/", display: "standalone", background_color: "#2447cc", theme_color: "#2447cc", categories: ["productivity", "music", "multimedia"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "New voiceover", url: "/studio" }, { name: "Add a voice", url: "/studio/voices?add=1" }, { name: "Library", url: "/studio/library" }],
  };
}
