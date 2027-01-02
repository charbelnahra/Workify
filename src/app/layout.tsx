import type { Metadata } from "next";
import "./global.css";
import { WebSocketProvider } from "@/components/providers/WebSocketProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";

export const metadata: Metadata = {
  title: {
    default: "Workify",
    template: "%s | Workify",
  },
  description:
    "Workify helps teams manage projects, tasks, and collaboration efficiently.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <WebSocketProvider>{children}</WebSocketProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
