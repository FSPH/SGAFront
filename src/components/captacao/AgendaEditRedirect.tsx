import React from "react";
import { Navigate, useParams } from "react-router";

/** Links antigos /captacao/agendas/:id/editar: a edição agora é a aba "Dados" da configuração. */
export const AgendaEditRedirect: React.FC = () => {
  const { id = "" } = useParams();
  return <Navigate to={`/captacao/agendas/${encodeURIComponent(id)}/configurar`} replace />;
};
