import * as React from "react"
import { cn } from "@/lib/utils"

interface SectionProps extends Omit<React.ComponentProps<"section">, "title"> {
  title: string
  /** Conteúdo à direita do título (link, resumo). */
  aside?: React.ReactNode
}

/** Cartão de seção do protótipo: borda, raio 14px, título 15px/800 e conteúdo livre. */
function Section({ title, aside, className, children, ...props }: SectionProps) {
  return (
    <section data-slot="section" className={cn("flex flex-col gap-2.5 rounded-[14px] border border-border bg-card px-[18px] py-4", className)} {...props}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-extrabold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export { Section }
