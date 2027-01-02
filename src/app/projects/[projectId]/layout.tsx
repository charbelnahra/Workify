import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "Project Board",
    template: "%s | Workify",
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
