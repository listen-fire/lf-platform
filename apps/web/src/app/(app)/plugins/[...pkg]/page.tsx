"use client";

import { useParams, useSearchParams } from "next/navigation";

import { packageOfSegments } from "@/components/plugins/plugin-items";
import { PluginsLayout } from "@/components/plugins/plugins-layout";

export default function PluginPage() {
  const params = useParams<{ pkg: string[] }>();
  const module = useSearchParams()?.get("module") ?? null;
  return <PluginsLayout chosen={{ package: packageOfSegments(params?.pkg ?? []), slug: module }} />;
}
