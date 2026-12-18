export const CLIENT_COLORS = ["#7EC6EE", "#CEDA51", "#F5B94A", "#F28B82"];

export const clientColorAt = (i: number) => CLIENT_COLORS[(i < 0 ? 0 : i) % CLIENT_COLORS.length];
