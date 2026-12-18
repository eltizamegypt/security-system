"use client";

import dynamic from "next/dynamic";

const Screen = dynamic(() => import("@/app/(site-manager)/site-manager/overview/page"), {
  ssr: false,
  loading: () => <div className="p-8 text-center text-sm text-gray-400">جارٍ التحميل…</div>,
});

export default function Page() {
  return <Screen />;
}
