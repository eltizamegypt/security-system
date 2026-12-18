"use client";

import { useEffect,useState } from "react";
import { loadAccount,account,type Account } from "@/lib/access/accountCache";
import { useCapabilities } from "@/lib/utils/useCapabilities";
import { getOperatorCapsState,subscribeOperatorCaps } from "@/lib/utils/operatorCaps";
import { areaOfPath,decideAction,decideScreen,screenForPath,type ScreenDef } from "@/lib/access/registry";

export function useScreenAccess() {
  const { has, ready: capsReady } = useCapabilities();
  const [acc, setAcc] = useState<Account | null>(account);
  const [op, setOp] = useState(() => getOperatorCapsState());
  useEffect(() => {
    let alive = true;
    loadAccount().then((a) => { if (alive) setAcc(a); });
    const unsub = subscribeOperatorCaps(() => { if (alive) setOp({ ...getOperatorCapsState() }); });
    setOp({ ...getOperatorCapsState() });
    return () => { alive = false; unsub(); };
  }, []);

  const ready = capsReady && acc !== null;

  function canSee(screen: ScreenDef | undefined, href?: string): boolean {
    return decideScreen(
      screen,
      {
        account: acc ? { role: acc.role, packageId: acc.packageId } : null,
        operatorKeys: op.keys,
        has,
        opcManager: op.operatorRole ? op.operatorRole === "manager" : !!acc?.opcTierManager,
        mgmtLevel: acc?.mgmtLevel ?? "ops",
      },
      href ? areaOfPath(href) : undefined
    );
  }

  function can(key: string): boolean {
    return decideAction(key, {
      account: acc ? { role: acc.role, packageId: acc.packageId } : null,
      operatorKeys: op.keys,
      has,
      opcManager: op.operatorRole ? op.operatorRole === "manager" : !!acc?.opcTierManager,
      mgmtLevel: acc?.mgmtLevel ?? "ops",
    });
  }

  return {
    can,
    ready,
    managed: op.keys !== null || !!acc?.packageId,
    canSeeHref: (href: string | undefined) => {
      if (!href) return true;
      const sc = screenForPath(href);
      if (!ready && sc?.legacy) return false;
      return canSee(sc, href);
    },
    canSeeScreen: (s: ScreenDef) => canSee(s),
  };
}
