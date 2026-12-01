import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Tag } from "lucide-react";
import Badge from "./Badge";

export interface LivestockCardProps {
  id: string;
  tagId: string;
  name: string;
  breed: string;
  gender?: string;
  age: string;
  recentHistory?: string;
  imageUrl?: string;
  href?: string;
  className?: string;
}

export default function LivestockCard({
  tagId,
  name,
  breed,
  gender,
  age,
  recentHistory,
  imageUrl,
  href,
  className,
}: LivestockCardProps) {
  const content = (
    <div
      className={cn(
        "group bg-surface-card border border-slate-200/85 rounded-2xl overflow-hidden shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] hover:shadow-[0_8px_24px_-4px_rgba(19,53,57,0.08)] hover:border-slate-300 transition-all duration-200 flex flex-col",
        className
      )}
    >
      {/* Photo / Visual Container */}
      <div className="relative w-full h-44 bg-gradient-to-br from-slate-100 to-teal-tint/50 flex items-center justify-center overflow-hidden">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={name}
            fill
            className="object-cover group-hover:scale-103 transition-transform duration-300"
          />
        ) : (
          <Tag className="w-10 h-10 text-teal-base/40 stroke-[1.5]" />
        )}

        <div className="absolute top-3 left-3 z-10">
          <Badge variant="id-tag" size="sm" shape="rounded">
            {tagId}
          </Badge>
        </div>
      </div>

      {/* Info Container */}
      <div className="p-5 flex flex-col flex-1 gap-2">
        <h4 className="font-display font-bold text-lg text-teal-dark group-hover:text-teal-base transition-colors">
          {name}
        </h4>

        <div className="flex items-center justify-between text-xs font-body text-slate-600 font-medium">
          <span>
            {breed} {gender ? `(${gender})` : ""}
          </span>
          <span className="tabular-nums text-slate-500">Usia {age}</span>
        </div>

        {recentHistory && (
          <div className="mt-auto pt-2">
            <div className="bg-slate-50 rounded-xl px-3 py-2 text-xs font-body text-slate-600 leading-relaxed border border-slate-100">
              <span className="font-semibold text-olive-dark">Riwayat: </span>
              {recentHistory}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (href) {
    return <Link href={href}>{content}</Link>;
  }

  return content;
}
