import type { ReactElement } from "react";

interface BrandIconMarkupOptions {
  size: number;
  borderRadius?: number;
}

/**
 * Shared Satori-compatible brand mark for Next.js `ImageResponse` icons and OG badges.
 * Matches `public/brand/ergg-mark.svg` (Clean Single-Line: dark slate + #facc15 `&` & underline).
 */
export function renderBrandIconMarkup({
  size,
  borderRadius,
}: BrandIconMarkupOptions): ReactElement {
  const radius = borderRadius ?? Math.round(size * 0.22);
  const fontSize = Math.round(size * 0.242);
  const letterSpacing = Number((-size * 0.012).toFixed(2));
  const barWidth = Math.round(size * 0.28);
  const barHeight = Math.max(2, Math.round(size * 0.024));
  const barMarginTop = Math.max(3, Math.round(size * 0.065));

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "#0f1420",
        borderRadius: `${radius}px`,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          fontSize: `${fontSize}px`,
          fontWeight: 800,
          letterSpacing: `${letterSpacing}px`,
          lineHeight: 1,
          marginTop: `${Math.round(size * 0.04)}px`,
        }}
      >
        <span style={{ color: "#f8fafc" }}>ER</span>
        <span style={{ color: "#facc15" }}>&amp;</span>
        <span style={{ color: "#f8fafc" }}>GG</span>
      </div>
      <div
        style={{
          display: "flex",
          marginTop: `${barMarginTop}px`,
          width: `${barWidth}px`,
          height: `${barHeight}px`,
          borderRadius: "999px",
          background: "#facc15",
          opacity: 0.92,
        }}
      />
    </div>
  );
}
