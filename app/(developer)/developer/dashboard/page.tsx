import DashCard from "@/components/ui/DashCard";
import { Building2 } from "lucide-react";

export default function DeveloperDashboard() {
  return (
    <div className="px-4 pt-4 pb-6">
      <h1 className="text-lg font-bold text-brand-900 mb-4">لوحة المطوّر</h1>
      <div className="grid grid-cols-2 gap-3">
        <DashCard
          title="شاشات التأسيس"
          desc="العملاء، المواقع، الفريق، المرجعيات"
          icon={<Building2 size={20} />}
          href="/developer/foundation"
          tone="lime"
        />
      </div>
      <p className="text-[9px] text-gray-400 text-center mt-6" dir="ltr">
        Developed &amp; Architect by Major Ahmed Hadhoud
      </p>
    </div>
  );
}
