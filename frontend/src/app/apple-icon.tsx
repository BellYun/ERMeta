import { ImageResponse } from "next/og";
import { renderBrandIconMarkup } from "@/shared/lib/brandMark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(renderBrandIconMarkup({ size: 180, borderRadius: 36 }), { ...size });
}
