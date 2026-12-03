import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { TipoAcaoList } from "@/components/captacao/tipos/TipoAcaoList";

/** /captacao/tipos-acao: categorias usadas para classificar as campanhas (cadastro editável pela gestão). */
export default function CaptacaoTiposAcaoPage() {
  return (
    <CaptacaoShell title="Tipos de ação" subtitle="Categorias usadas para classificar as campanhas, filtrar a lista e comparar resultados.">
      <TipoAcaoList />
    </CaptacaoShell>
  );
}
