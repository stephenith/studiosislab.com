"use client";

import { useEffect, useRef, useState } from "react";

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

  return (
    <div ref={hostRef} className="w-full">
      <div style={{ height: PAGE_H * scale }}>
        <div
          className="relative bg-white shadow-sm ring-1 ring-zinc-200"
          style={{ width: PAGE_W, height: PAGE_H, transform: `scale(${scale})`, transformOrigin: "top left" }}
          aria-label="Resume preview"
        >
          {nodesOf(snapshot).map((node, index) => {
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
                  key={`r-${index}`}
                  className="absolute"
                  style={{ ...style, background: typeof node.fill === "string" ? node.fill : "transparent" }}
                />
              );
            }
            if (typeof node.text === "string" && node.text.trim()) {
              return (
                <div
                  key={`t-${index}`}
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
      </div>
    </div>
  );
}
