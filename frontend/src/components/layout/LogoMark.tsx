import Image from "next/image";
import { cn } from "@/lib/utils";

export default function LogoMark({
  className,
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src="/images/logo.png"
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      priority={priority}
      className={cn(
        "shrink-0 rounded-xl object-cover ring-1 ring-white/20",
        className,
      )}
    />
  );
}
