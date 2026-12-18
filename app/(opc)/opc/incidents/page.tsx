"use client";

import dynamic from "next/dynamic";

const Screen = dynamic(() => import("@/app/(site-manager)/site-manager/incidents/page"), {
  ssr: false,
  loading: () => <div className="p-8 text-center text-sm text-gray-400">جارٍ التحميل…</div>,
});

export default function Page() {
  return <Screen />;
}
