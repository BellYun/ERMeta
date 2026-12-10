import { ImageResponse } from "next/og";
import { renderBrandIconMarkup } from "@/shared/lib/brandMark";

export const size = { width: 48, height: 48 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(renderBrandIconMarkup({ size: 48, borderRadius: 10 }), { ...size });
}
