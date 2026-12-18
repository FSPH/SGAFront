import React, { useState } from "react";
import type { NotifChannel } from "@/shared/notificacoesInternas";
import { CanalSwitch } from "./CanalSwitch";
import { ChannelPanel } from "./ChannelPanel";

/** Administração > Notificações do Sistema: avisos de estoque sanguíneo crítico por e-mail (SMTP) ou WhatsApp (Evolution). */
export const NotificacoesInternas: React.FC = () => {
  const [channel, setChannel] = useState<NotifChannel>("email");
  return (
    <div className="flex flex-col gap-4">
      <CanalSwitch value={channel} onChange={setChannel} />
      <ChannelPanel key={channel} channel={channel} />
    </div>
  );
};
