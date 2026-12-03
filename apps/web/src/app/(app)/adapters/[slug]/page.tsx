"use client";

import { useParams } from "next/navigation";

import { slugFromAddress } from "@/components/adapters/adapter-items";
import { AdaptersLayout } from "@/components/adapters/adapters-layout";

export default function AdapterPage() {
  const params = useParams<{ slug: string }>();
  return <AdaptersLayout chosen={slugFromAddress(params?.slug ?? "")} />;
}
