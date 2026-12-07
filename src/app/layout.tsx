import type { Metadata } from "next";
import { Providers } from "@/components/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "RouteSphere | Fleet, Shipment, Dispatch & Real-Time Delivery Tracking",
  description:
    "Enterprise logistics platform for dispatchers, drivers, warehouse operators, fleet administrators, and customers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
