"use client";

import { useParams } from "next/navigation";

import { AdaptersLayout } from "@/components/adapters/adapters-layout";

export default function AdapterPage() {
  const params = useParams<{ slug: string }>();
  return <AdaptersLayout chosen={decodeURIComponent(params?.slug ?? "")} />;
}
