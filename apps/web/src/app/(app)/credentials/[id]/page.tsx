"use client";

import { useParams } from "next/navigation";

import { CredentialsLayout } from "@/components/credentials/credentials-layout";

export default function CredentialPage() {
  const params = useParams<{ id: string }>();
  return <CredentialsLayout chosen={{ kind: "credential", id: params?.id ?? "" }} />;
}
