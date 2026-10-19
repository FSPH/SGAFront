import React from "react";
import { Card, CardContent } from "@/components/ui/card";

interface ChartCardProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}

/** Contêiner padrão (glass do Admin) para gráficos e tabelas do analytics. */
export const ChartCard: React.FC<ChartCardProps> = ({ title, description, children, actions }) => (
  <Card className="bg-white/75 backdrop-blur-md border border-slate-200/60 shadow-sm rounded-2xl print-avoid-break">
    <CardContent className="p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-slate-800">{title}</h3>
          {description && <p className="text-xs text-slate-600">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </CardContent>
  </Card>
);
