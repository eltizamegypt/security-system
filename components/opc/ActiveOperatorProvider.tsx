"use client";

import { createContext,useCallback,useContext,useEffect,useRef,useState } from "react";
import { createClient } from "@/lib/supabase/client";
import ChangePinModal from "@/components/opc/ChangePinModal";
import { operationalToday } from "@/lib/utils/operationalDay";
import {
fetchActiveOperators,
siteUsesSharedAccount,
verifyOperatorPin,
type SiteOperator,
type OperatorRole,
} from "@/lib/utils/siteOperators";
import OperatorPicker from "@/components/opc/OperatorPicker";
import { setActiveOperatorForCaps } from "@/lib/utils/operatorCaps";

type ActiveOperator = { id: string; name: string; role: OperatorRole };

type Ctx = {
  ready: boolean;
  siteId: string | null;
  multiSite: boolean;
  operator: ActiveOperator | null;
  impersonating: boolean;
  selectSite: (siteId: string) => void;
  switchOperator: () => void;
  changePin: () => void;
};

const OperatorCtx = createContext<Ctx>({
  ready: false, siteId: null, multiSite: false, operator: null, impersonating: false,
  selectSite: () => {}, switchOperator: () => {}, changePin: () => {},
});

export function useActiveOperator(): { operatorId: string | null; operator: ActiveOperator | null } {
  const ctx = useContext(OperatorCtx);
  return { operatorId: ctx.operator?.id ?? null, operator: ctx.operator ?? null };
}

export function useActiveOperatorControls(): Ctx {
  return useContext(OperatorCtx);
}

function storageKey(siteId: string) {
  return `eltizam:activeOperator:${siteId}`;
}

export default function ActiveOperatorProvider({
  children,
  impersonating = false,
}: {
  children: React.ReactNode;
  impersonating?: boolean;
}) {
  const [ready, setReady] = useState(false);
  const [mySiteIds, setMySiteIds] = useState<string[]>([]);
  const [siteId, setSiteId] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const [operators, setOperators] = useState<SiteOperator[]>([]);
  const [operator, setOperatorState] = useState<ActiveOperator | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const bootDone = useRef(false);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { data: me } = await supabase
        .from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
      if (!me) { bootDone.current = true; setReady(true); return; }
      const { data: rows } = await supabase
        .from("user_site_assignments")
        .select("site_id")
        .eq("user_id", me.id)
        .eq("status", "active");
      const ids = (rows ?? []).map((r) => r.site_id as string);
      setMySiteIds(ids);
      bootDone.current = true;
      if (ids.length === 1) {
        setSiteId(ids[0]);
      } else {
        setReady(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!siteId) return;
    let cancelled = false;
    (async () => {
      setReady(false);
      const supabase = createClient();
      const usesShared = await siteUsesSharedAccount(supabase, siteId);
      if (cancelled) return;
      setShared(usesShared);
      if (!usesShared) {
        setOperators([]); setOperatorState(null); setPickerOpen(false); setReady(true);
        return;
      }
      const list = await fetchActiveOperators(supabase, siteId);
      if (cancelled) return;
      setOperators(list);

      let restored: ActiveOperator | null = null;
      try {
        const raw = localStorage.getItem(storageKey(siteId));
        if (raw) {
          const p = JSON.parse(raw) as { id: string; name: string; role: OperatorRole; day: string };
          if (p.day === operationalToday() && list.some((o) => o.id === p.id)) {
            restored = { id: p.id, name: p.name, role: p.role };
          }
        }
      } catch {  }

      setOperatorState(restored);
      setPickerOpen(!restored && !impersonating);
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [siteId, impersonating]);

  useEffect(() => {
    setActiveOperatorForCaps(operator?.id ?? null, operator?.role ?? null);
  }, [operator?.id, operator?.role]);
  useEffect(() => () => setActiveOperatorForCaps(null), []);

  const selectSite = useCallback((sid: string) => {
    setSiteId((cur) => (cur === sid ? cur : sid));
  }, []);

  const commit = useCallback((op: ActiveOperator) => {
    setOperatorState(op);
    setPickerOpen(false);
    if (siteId) {
      try {
        localStorage.setItem(storageKey(siteId), JSON.stringify({ ...op, day: operationalToday() }));
      } catch {  }
    }
  }, [siteId]);

  const choose = useCallback(async (operatorId: string, pin: string): Promise<boolean> => {
    const o = operators.find((x) => x.id === operatorId);
    if (!o) return false;
    if (!impersonating) {
      const supabase = createClient();
      const ok = await verifyOperatorPin(supabase, operatorId, pin);
      if (!ok) return false;
    }
    commit({ id: o.id, name: o.full_name, role: o.role });
    return true;
  }, [operators, commit, impersonating]);

  const switchOperator = useCallback(() => setPickerOpen(true), []);
  const changePin = useCallback(() => setPinModalOpen(true), []);

  return (
    <OperatorCtx.Provider value={{
      ready, siteId, multiSite: mySiteIds.length > 1, operator, impersonating,
      selectSite, switchOperator, changePin,
    }}>
      {pinModalOpen && operator && (
        <ChangePinModal
          operatorId={operator.id}
          operatorName={operator.name}
          onClose={() => setPinModalOpen(false)}
        />
      )}
      {children}
      {shared && pickerOpen && (
        <OperatorPicker
          operators={operators}
          onChoose={choose}
          onClose={(operator || impersonating) ? () => setPickerOpen(false) : undefined}
          bypassPin={impersonating}
        />
      )}
    </OperatorCtx.Provider>
  );
}
