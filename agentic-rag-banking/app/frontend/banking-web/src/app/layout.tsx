import type { Metadata } from "next";
import "../index.css";

export const metadata: Metadata = {
  title: "Banking workspace",
  description: "Accounts, support cases, service requests, and reviewed outreach.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
