"use client";

/**
 * `/adapters`: the kinds of system a program connects to, as a list beside
 * one adapter's detail. Each adapter's own address is `/adapters/<slug>`.
 */

import { AdaptersLayout } from "@/components/adapters/adapters-layout";

export default function AdaptersPage() {
  return <AdaptersLayout chosen={null} />;
}
