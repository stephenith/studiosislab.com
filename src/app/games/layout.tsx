import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Games | StudiosisLab",
  description: "Four free browser games on StudiosisLab: Tic Tac Toe, Snake, Memory Match, and Breakout. No account.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
