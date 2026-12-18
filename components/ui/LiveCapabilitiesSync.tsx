"use client";

import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
import { refreshCapabilities } from "@/lib/utils/useCapabilities";
import { refreshAccount } from "@/lib/access/accountCache";

export default function LiveCapabilitiesSync() {
  useLiveRefresh({
    name: "capabilities",
    tables: ["user_capabilities", "operator_capabilities"],
    debounceMs: 600,
    onRefresh: async () => { await refreshAccount(); await refreshCapabilities(); },
  });
  return null;
}
