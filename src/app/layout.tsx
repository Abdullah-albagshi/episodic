import type { Metadata, Viewport } from "next";
import { Geist, IBM_Plex_Sans_Arabic } from "next/font/google";
import { Providers } from "@/components/Providers";
import { themeBootScript } from "@/lib/themes";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const arabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
});

// iPhone screens in CSS points (width, height, pixel ratio); matching PNGs are in public/splash
// (made by scripts/make-splash.py).
const SPLASH_SCREENS = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3], [414, 896, 2],
  [414, 736, 3], [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2],
] as const;
const SPLASH_IMAGES = SPLASH_SCREENS.map(([w, h, ratio]) => ({
  url: `/splash/${w * ratio}x${h * ratio}.png`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));

export const metadata: Metadata = {
  title: "Episodic",
  description: "Track the TV shows and movies you watch.",
  // startupImage: the splash iPhone shows while a Home Screen launch loads (instead of a black screen).
  appleWebApp: {
    capable: true,
    title: "Episodic",
    statusBarStyle: "black-translucent",
    startupImage: SPLASH_IMAGES,
  },
  icons: { icon: "/favicon.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0b0b12",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Applies the saved language and theme before first paint, so Arabic opens right to left without a flash.
// Also keeps Chrome's one-time install prompt so Settings can offer "Install app" (lib/pwa.ts).
const bootScript = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__episodicInstallPrompt=e;window.dispatchEvent(new Event("episodic-installable"))});try{var l=localStorage.getItem("episodic.locale");if(l==="ar"||l==="en"){document.documentElement.lang=l;document.documentElement.dir=l==="ar"?"rtl":"ltr"}}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr" className="dark" data-theme="midnight" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript + themeBootScript }} />
      </head>
      <body className={`${geistSans.variable} ${arabic.variable}`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
