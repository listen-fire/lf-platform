"use client";

/**
 * `/plugins`: the packages of plugins a movement can import, as a list beside
 * one package's detail. A package's own address is `/plugins/<package>`.
 */

import { PluginsLayout } from "@/components/plugins/plugins-layout";

export default function PluginsPage() {
  return <PluginsLayout chosen={null} />;
}
