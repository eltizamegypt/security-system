import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#13182B",
          borderRadius: 6,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 3,
        }}
      >
        <div style={{ width: 9, height: 9, transform: "rotate(45deg)", borderRadius: 2, background: "#7EC6EE" }} />
        <div style={{ width: 9, height: 9, transform: "rotate(45deg)", borderRadius: 2, background: "#CEDA51" }} />
      </div>
    ),
    { ...size }
  );
}
