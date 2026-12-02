"use client";

/**
 * `/credentials`: the credentials a program connects with, as a list beside
 * one credential's detail. With nothing chosen, a wide screen shows the first
 * item's detail and a phone shows the list alone; each item's own address is
 * `/credentials/<id>`, or `/credentials/builtin/<channel>` for the
 * deployment's own channels.
 */

import { CredentialsLayout } from "@/components/credentials/credentials-layout";

export default function CredentialsPage() {
  return <CredentialsLayout chosen={null} />;
}
