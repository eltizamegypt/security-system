"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import SiteWizard from "@/components/foundation/site-wizard/SiteWizard";

export default function SiteWizardPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Suspense fallback={<p className="text-center text-sm text-gray-400 py-20">جاري التحميل...</p>}>
      <SiteWizard key={id === "new" ? "new" : id} siteId={id} />
    </Suspense>
  );
}
