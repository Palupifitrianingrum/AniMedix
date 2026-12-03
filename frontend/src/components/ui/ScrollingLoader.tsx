/*
 * From Uiverse.io by andrew-manzyk - https://uiverse.io/andrew-manzyk/unlucky-mouse-21
 * MIT License, Copyright (c) andrew-manzyk (Andrew Manzyk)
 */

import * as React from "react";
import { cn } from "@/lib/utils";
import styles from "./ScrollingLoader.module.css";

export interface ScrollingLoaderProps {
  label?: string;
  className?: string;
}

export default function ScrollingLoader({
  label = "Loading",
  className,
}: ScrollingLoaderProps) {
  return (
    <div
      className={cn(styles.loader, className)}
      role="status"
      aria-label={label}
    >
      {Array.from({ length: 9 }).map((_, idx) => (
        <div key={idx} className={styles.text} aria-hidden="true">
          <span>{label}</span>
        </div>
      ))}
      <div className={styles.line} aria-hidden="true" />
    </div>
  );
}

