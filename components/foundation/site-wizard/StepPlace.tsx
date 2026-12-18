"use client";

import DeploymentPointsEditor from "@/components/foundation/sheets/DeploymentPointsEditor";
import { BigButton,Section } from "./WizardBits";
import PhotosPanel from "./PhotosPanel";
import type { StepProps } from "./types";

export default function StepPlace({ supabase, site, refresh, goNext }: StepProps) {
  if (!site) return null;
  return (
    <div className="space-y-4">
      <Section title="النقاط الأمنية بالموقع" hint="بوابات ونقاط توزيع">
        <DeploymentPointsEditor siteId={site.id} siteName={site.name_ar} />
      </Section>
      <Section title="صور الموقع" hint="اختياري — تظهر عند الضغط على الموقع في الخريطة">
        <PhotosPanel supabase={supabase} siteId={site.id} onChanged={refresh} />
      </Section>
      <BigButton onClick={async () => { await refresh(); goNext(); }}>التالي</BigButton>
    </div>
  );
}
