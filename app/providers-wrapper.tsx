"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";

const DynamicProviders = dynamic(
  () => import("./providers").then((m) => m.Providers),
  { ssr: false }
);

export function ProvidersWrapper({ children }: { children: ReactNode }) {
  return <DynamicProviders>{children}</DynamicProviders>;
}
