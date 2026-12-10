import Image from "next/image";
import { cn } from "@/shared/lib/utils";

interface WeaponIconProps {
  src: string;
  size: number;
  alt?: string;
  className?: string;
}

export function WeaponIcon({ src, size, alt = "", className }: WeaponIconProps) {
  return (
    <Image
      src={src}
      alt={alt}
      width={size}
      height={size}
      className={cn("weapon-icon", className)}
      unoptimized
    />
  );
}
