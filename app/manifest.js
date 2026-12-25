export default function manifest() {
  return {
    id: "/studio", name: "Vetella Voice", short_name: "Vetella Voice", description: "Turn any script into a voiceover in your own voice.",
    start_url: "/studio", scope: "/", display: "standalone", launch_handler: { client_mode: "navigate-existing" }, background_color: "#2447cc", theme_color: "#2447cc", categories: ["productivity", "music", "multimedia"],
    icons: [
      { src: "/icons/burst-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/burst-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/burst-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    screenshots: [["create", "Write a script"], ["models", "Choose a speech model"], ["library", "Your library"]].map(([f, label]) => ({ src: `/shots/${f}.png`, sizes: "780x1688", type: "image/png", form_factor: "narrow", label })).concat([{ src: "/shots/studio.png", sizes: "1440x900", type: "image/png", form_factor: "wide", label: "The studio on a computer" }]),
    shortcuts: [{ name: "New voiceover", url: "/studio" }, { name: "Add a voice", url: "/studio/voices?add=1" }, { name: "Library", url: "/studio/library" }],
  };
}
