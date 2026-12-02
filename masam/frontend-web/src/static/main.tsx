/** Tek dosyalık (çevrimdışı) Masam giriş noktası. `npm run build:static` ile paketlenir. */
import { createRoot } from "react-dom/client";
import { Providers } from "@/app/providers";
import { RouterProvider, useRoute } from "./router";

function App() {
  const { Component, path, query } = useRoute();
  return <Providers><Component key={`${path}?${query.includes("agent=") ? query : ""}`} /></Providers>;
}

createRoot(document.getElementById("root")!).render(<RouterProvider><App /></RouterProvider>);
