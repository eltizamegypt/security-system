import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#13182B",
          borderRadius: 34,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
        }}
      >
        <div style={{ width: 50, height: 50, transform: "rotate(45deg)", borderRadius: 10, background: "#7EC6EE" }} />
        <div style={{ width: 50, height: 50, transform: "rotate(45deg)", borderRadius: 10, background: "#CEDA51" }} />
      </div>
    ),
    { ...size }
  );
}
