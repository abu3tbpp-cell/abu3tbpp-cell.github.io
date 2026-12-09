"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function StatusChart({
  data,
}: {
  data: { name: string; value: number }[];
}) {
  if (!data.length) {
    return <p className="text-sm text-muted">لا بيانات رسم بعد.</p>;
  }

  return (
    <div className="h-56 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid stroke="rgba(0,229,255,0.08)" vertical={false} />
          <XAxis dataKey="name" stroke="#7fa8b3" fontSize={11} />
          <YAxis stroke="#7fa8b3" fontSize={11} allowDecimals={false} />
          <Tooltip
            contentStyle={{
              background: "#05090b",
              border: "1px solid rgba(0,229,255,0.25)",
              borderRadius: 8,
            }}
          />
          <Bar dataKey="value" fill="#00e5ff" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
