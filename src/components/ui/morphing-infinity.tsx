"use client";

import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

const circleA =
  "M 12 8 C 14.21 8 16 9.79 16 12 C 16 14.21 14.21 16 12 16 C 9.79 16 8 14.21 8 12 C 8 9.79 9.79 8 12 8 Z";

const infinity =
  "M 12 12 C 14 8.5 19 8.5 19 12 C 19 15.5 14 15.5 12 12 C 10 8.5 5 8.5 5 12 C 5 15.5 10 15.5 12 12 Z";

const circleB =
  "M 12 16 C 14.21 16 16 14.21 16 12 C 16 9.79 14.21 8 12 8 C 9.79 8 8 9.79 8 12 C 8 14.21 9.79 16 12 16 Z";

/** Animated Morphing Infinity loader (adapted from @loading-ui) with Metro emerald green styling. */
export function MorphingInfinity({
  className,
  strokeWidth = 1.75,
  ...props
}: React.ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="status"
      aria-label="Loading"
      className={cn("size-14 text-[#018556]", className)}
      {...props}
    >
      <motion.path
        initial={{ d: circleA }}
        animate={{
          d: [circleA, infinity, circleB, infinity, circleA],
        }}
        transition={{
          d: {
            duration: 5,
            ease: "easeInOut",
            repeat: Infinity,
            times: [0, 0.25, 0.5, 0.75, 1.0],
          },
        }}
      />
    </svg>
  );
}

interface LoadingScreenProps {
  label?: string;
  fullScreen?: boolean;
  className?: string;
  iconClassName?: string;
}

/** Centered full-page or section loading state featuring the green MorphingInfinity indicator. */
export function LoadingScreen({
  label,
  fullScreen = true,
  className,
  iconClassName,
}: LoadingScreenProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3",
        fullScreen ? "min-h-screen bg-gray-50" : "min-h-[80vh]",
        className,
      )}
    >
      <MorphingInfinity className={iconClassName} />
      {label ? (
        <p className="text-sm font-medium text-gray-600 animate-pulse">
          {label}
        </p>
      ) : null}
    </div>
  );
}
