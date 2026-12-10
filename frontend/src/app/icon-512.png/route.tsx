import { ImageResponse } from "next/og";
import { renderBrandIconMarkup } from "@/shared/lib/brandMark";

export async function GET() {
  return new ImageResponse(renderBrandIconMarkup({ size: 512, borderRadius: 104 }), {
    width: 512,
    height: 512,
  });
}
