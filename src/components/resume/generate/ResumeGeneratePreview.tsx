"use client";

import { useEffect, useRef, useState } from "react";
import { generatedFabricPages } from "@/lib/resumeGenerate/drafts";

type PreviewNode = {
  type?: string;
  text?: string;
  visible?: boolean;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  fill?: string;
  fontSize?: number;
  fontWeight?: number | string;
  fontFamily?: string;
  lineHeight?: number;
  textAlign?: "left" | "center" | "right";
  objects?: PreviewNode[];
};

const PAGE_W = 794;
const PAGE_H = 1123;

function nodesOf(snapshot: unknown): PreviewNode[] {
  const root = snapshot as { objects?: PreviewNode[] } | null;
  return Array.isArray(root?.objects) ? root.objects : [];
}

function pageHeight(snapshot: unknown): number {
  const height = Number((snapshot as { height?: unknown } | null)?.height);
  return height > 0 ? height : PAGE_H;
}

export default function ResumeGeneratePreview({ snapshot }: { snapshot: unknown }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => {
      const width = host.clientWidth;
      setScale(width > 0 ? Math.min(1, width / PAGE_W) : 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const pages = generatedFabricPages(snapshot);
  const totalHeight = pages.reduce<number>((sum, page, index) => sum + pageHeight(page) + (index > 0 ? 16 : 0), 0);

  return (
    <div ref={hostRef} className="w-full">
      <div style={{ height: totalHeight * scale }}>
        <div className="flex flex-col gap-4" style={{ width: PAGE_W, transform: `scale(${scale})`, transformOrigin: "top left" }}>
          {pages.map((page, pageIndex) => (
            <div
              key={`page-${pageIndex}`}
              className="relative bg-white shadow-sm ring-1 ring-zinc-200"
              style={{ width: PAGE_W, height: pageHeight(page) }}
              aria-label={pages.length > 1 ? `Generated resume page ${pageIndex + 1}` : "Generated resume"}
            >
              {nodesOf(page).map((node, index) => {
                if (node.visible === false) return null;
                const style = {
                  left: node.left || 0,
                  top: node.top || 0,
                  width: node.width || 0,
                  height: node.height || 0,
                };
                if (node.type === "Rect") {
                  return (
                    <div
                      key={`r-${pageIndex}-${index}`}
                      className="absolute"
                      style={{ ...style, background: typeof node.fill === "string" ? node.fill : "transparent" }}
                    />
                  );
                }
                if (typeof node.text === "string" && node.text.trim()) {
                  return (
                    <div
                      key={`t-${pageIndex}-${index}`}
                      className="absolute overflow-hidden whitespace-pre-wrap"
                      style={{
                        ...style,
                        color: typeof node.fill === "string" ? node.fill : "#111",
                        fontSize: node.fontSize || 12,
                        fontWeight: node.fontWeight || 400,
                        fontFamily: node.fontFamily || "sans-serif",
                        lineHeight: node.lineHeight || 1.3,
                        textAlign: node.textAlign || "left",
                      }}
                    >
                      {node.text}
                    </div>
                  );
                }
                return null;
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
