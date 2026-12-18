type Def = { id: string; contractual: number };
type Grid = Record<string, Record<number, number>>;

export function buildDayRows(attendanceId: string, day: number, roles: Def[], equip: Def[], grid: Grid, equipGrid: Grid) {
  const lineRows = roles
    .map((r) => ({ attendance_id: attendanceId, role_id: r.id, required_count: r.contractual, present_count: grid[r.id]?.[day] ?? 0 }));
  const equipRows = equip
    .map((e) => ({ attendance_id: attendanceId, equipment_type_id: e.id, contractual_qty: e.contractual, available_qty: equipGrid[e.id]?.[day] ?? 0 }));
  return { lineRows, equipRows };
}
