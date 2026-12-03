import { useParams, useSearchParams } from "react-router";
import { ConviteCampanha } from "@/components/agendar/ConviteCampanha";

/** /#/convite/:slug?c=<token>: página exclusiva da campanha fechada (sem login, fora da lista pública). */
export default function ConvitePage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [params] = useSearchParams();
  const token = params.get("c") ?? "";
  return <ConviteCampanha key={`${slug}:${token}`} slug={slug} token={token} />;
}
