import { ImageResponse } from "next/og";
import { renderBrandIconMarkup } from "@/shared/lib/brandMark";

export async function GET() {
  return new ImageResponse(renderBrandIconMarkup({ size: 192, borderRadius: 40 }), {
    width: 192,
    height: 192,
  });
}
