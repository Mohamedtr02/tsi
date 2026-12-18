import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./style.css";
export const metadata = {
  title: "TSI Connect",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.png" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
