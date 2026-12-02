"use client";

import { useParams } from "next/navigation";

import { CredentialsLayout, type Chosen } from "@/components/credentials/credentials-layout";

function chosenChannel(param: string): Chosen {
  switch (param) {
    case "email":
    case "whatsapp":
      return { kind: "built-in", channel: param };
    default:
      return { kind: "not-found" };
  }
}

export default function BuiltInChannelPage() {
  const params = useParams<{ channel: string }>();
  return <CredentialsLayout chosen={chosenChannel(params?.channel ?? "")} />;
}
