import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";

export function GET(req: NextRequest) {
  const raw = Number(req.nextUrl.searchParams.get("size"));
  const size = [96, 192, 512].includes(raw) ? raw : 192;
  const d = Math.round(size * 0.26);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#13182B", display: "flex", alignItems: "center", justifyContent: "center", gap: Math.round(size * 0.1) }}>
        <div style={{ width: d, height: d, transform: "rotate(45deg)", borderRadius: Math.round(d * 0.2), background: "#7EC6EE" }} />
        <div style={{ width: d, height: d, transform: "rotate(45deg)", borderRadius: Math.round(d * 0.2), background: "#CEDA51" }} />
      </div>
    ),
    { width: size, height: size }
  );
}
