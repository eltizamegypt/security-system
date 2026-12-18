import { denyUnlessCan } from "@/lib/server/requireAction";
import { NextRequest,NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { generateIncidentDocx } from "@/lib/utils/incidentDocx";
import type { IncidentReportData } from "@/components/incidents/IncidentReportVisual";

export async function POST(req: NextRequest) {
  try {
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ ok: false, message: "غير مصرح" }, { status: 401 });

    const denied = await denyUnlessCan(supabase, "incident.export");
    if (denied) return denied;

    const data = (await req.json()) as IncidentReportData;
    const buffer = await generateIncidentDocx(data);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="incident-${data.code || "report"}.docx"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, message: err instanceof Error ? err.message : "فشل توليد ملف الوورد" },
      { status: 500 }
    );
  }
}
