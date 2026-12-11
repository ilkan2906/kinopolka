import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/unbounded";
import "./globals.css";
import { ServiceWorkerRegistrar } from "@/components/service-worker";

const themeScript = `
try {
  var s = JSON.parse(localStorage.getItem("kinopolka.settings.v1") || "{}");
  var r = document.documentElement;
  if (s.theme) r.dataset.theme = s.theme;
  if (s.accent) r.dataset.accent = s.accent;
  if (s.density) r.dataset.density = s.density;
  if (s.poster) r.dataset.poster = s.poster;
} catch (e) {}
`;

export const metadata: Metadata = {
  title: "КиноПолка — семейная фильмотека",
  description:
    "Личная и общая фильмотека: фильмы, сериалы, мультфильмы и аниме. История изменений, оценки, списки и статистика.",
  applicationName: "КиноПолка",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "КиноПолка",
    statusBarStyle: "black-translucent",
  },
  other: {
    // iOS Safari до сих пор ориентируется на этот тег при запуске с экрана
    // «Домой»: без него страница откроется с адресной строкой.
    "apple-mobile-web-app-capable": "yes",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#090a0c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ru"
      data-theme="dark"
      data-accent="gold"
      data-density="cozy"
      data-poster="md"
      suppressHydrationWarning
      className="h-full"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <ServiceWorkerRegistrar />
        {children}
      </body>
    </html>
  );
}
