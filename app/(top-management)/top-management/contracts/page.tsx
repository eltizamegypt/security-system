"use client";

import { useCapabilities } from "@/lib/utils/useCapabilities";
import ContractsManager from "@/components/contracts/ContractsManager";

export default function TopManagementContractsPage() {
  const { has, ready } = useCapabilities();

  if (ready && !has("contracts.manage")) {
    return (
      <div dir="rtl" className="px-4 pt-10 text-center">
        <p className="text-sm text-gray-500">هذه الشاشة غير متاحة لحسابك حاليًا.</p>
      </div>
    );
  }
  return <div className="px-4 pt-2 pb-8"><ContractsManager /></div>;
}
