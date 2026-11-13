import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { ParceiroList } from "@/components/captacao/parceiro/ParceiroList";

/** /captacao/parceiros: cadastro dos parceiros usados nas campanhas (local de parceiro e público fechado). */
export default function CaptacaoParceirosPage() {
  return (
    <CaptacaoShell title="Parceiros" subtitle="Empresas, escolas e órgãos das campanhas">
      <ParceiroList />
    </CaptacaoShell>
  );
}
