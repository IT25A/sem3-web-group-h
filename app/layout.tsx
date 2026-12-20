import "./globals.css";
import SiteNavigation from "@/components/site-navigation";
import type {Metadata} from "next";

export const metadata: Metadata = {
    title: "Quahut",
    description: "Quizze erstellen, spielen und Ergebnisse vergleichen.",
};

/** Base of all pages with font, navigation and content area. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="de">
        <body>
        <SiteNavigation />
        <main className="page-content">{children}</main>
        </body>
        </html>
    );
}
