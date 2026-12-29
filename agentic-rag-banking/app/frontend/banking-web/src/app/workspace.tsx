"use client";

import dynamic from "next/dynamic";

const Workspace = dynamic(() => import("../App"), {
  ssr: false,
  loading: () => <main className="p-8" aria-busy="true">Loading your workspace…</main>,
});

export default function BankingWorkspace() {
  return <Workspace />;
}
