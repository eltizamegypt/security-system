"use client";

import { useState,useEffect } from "react";

export type ActiveShift = { code: "day" | "night"; emoji: string; label: string };

function computeShift(date: Date = new Date()): ActiveShift {
  const hour = date.getHours();
  const isDay = hour >= 8 && hour < 20;
  return isDay
    ? { code: "day", emoji: "☀️", label: "الوردية النهارية الآن" }
    : { code: "night", emoji: "🌙", label: "الوردية الليلية الآن" };
}

export function useActiveShift(): ActiveShift {
  const [shift, setShift] = useState<ActiveShift>(() => computeShift());

  useEffect(() => {
    const id = setInterval(() => setShift(computeShift()), 60000);
    return () => clearInterval(id);
  }, []);

  return shift;
}
