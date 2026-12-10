import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { ParceiroList } from "@/components/captacao/parceiro/ParceiroList";

/** /captacao/parceiros: cadastro dos parceiros usados nas campanhas (local de parceiro e público fechado). */
export default function CaptacaoParceirosPage() {
  return (
    <CaptacaoShell title="Parceiros de captação" subtitle="Cadastre o parceiro uma vez e escolha-o nas campanhas com local de parceiro ou público fechado.">
      <ParceiroList />
    </CaptacaoShell>
  );
}
