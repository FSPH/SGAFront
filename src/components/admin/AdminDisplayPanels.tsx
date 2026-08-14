import { useState } from 'react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useAlert } from '@/hooks/useAlert';
import { useFetch } from '@/hooks/useFetch';
import { apiClient } from '@/lib/apiClient';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Monitor, Plus, Trash2, Edit, ExternalLink, Copy, Check, Image, Video, Youtube } from 'lucide-react';

interface Service {
  id: number;
  name: string;
  prefix: string;
  color: string;
}

interface InheritedPriority {
  code: string;
  name: string;
  description: string;
  emoji: string;
}

interface Room {
  id: number;
  name: string;
  room_type: string;
  max_capacity?: number;
  unit_id: number;
  services?: { id: number; name: string }[];
}

interface DisplayPanel {
  id: number;
  name: string;
  service_id: number | null;
  service_name: string | null;
  priority_criteria: string | null;
  inherited_priorities: InheritedPriority[] | null;
  media_type: string;
  media_url: string;
  priority_text_1: string;
  priority_text_2: string;
  priority_text_3: string;
  priority_text_4: string;
  priority_emoji_1: string;
  priority_emoji_2: string;
  priority_emoji_3: string;
  priority_emoji_4: string;
  service_ids?: number[];
  room_ids?: number[];
  services?: { id: number; name: string }[];
  rooms?: { id: number; name: string }[];
}

const DEFAULT_FORM = {
  name: '',
  service_id: null as number | null,
  media_type: 'youtube',
  media_url: 'https://www.youtube.com/embed/jfKfPfyJRdk?autoplay=1&mute=1&loop=1&playlist=jfKfPfyJRdk&controls=0&modestbranding=1',
  play_media_audio: false,
  priority_text_1: 'Pessoas idosas (60 anos ou mais)',
  priority_text_2: 'Gestantes e lactantes',
  priority_text_3: 'Pessoas com deficiência',
  priority_text_4: 'Pessoas com crianças de colo',
  priority_emoji_1: '👴',
  priority_emoji_2: '🤰',
  priority_emoji_3: '♿',
  priority_emoji_4: '👶',
  service_ids: [] as number[],
  room_ids: [] as number[],
};

const MEDIA_TYPE_ICONS: Record<string, React.ReactNode> = {
  youtube: <Youtube className="w-4 h-4 text-red-500" />,
  video: <Video className="w-4 h-4 text-blue-500" />,
  image: <Image className="w-4 h-4 text-emerald-500" />,
};

export default function AdminDisplayPanels() {
  const { data: panelsData, refetch: refetchPanels } = useFetch<DisplayPanel[]>('/api/admin/display-panels');
  const { data: servicesData } = useFetch<Service[]>('/api/admin/services');
  const { data: roomsData } = useFetch<Room[]>('/api/admin/rooms');
  const { data: videosData, refetch: refetchVideos } = useFetch<{url: string, name: string}[]>('/api/admin/display-panels/videos/list');

  const panels = panelsData || [];
  const services = servicesData || [];
  const rooms = roomsData || [];

  const [openDialog, setOpenDialog] = useState(false);
  const [openGallery, setOpenGallery] = useState(false);
  const [editingPanel, setEditingPanel] = useState<DisplayPanel | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const { confirm, showAlert, alertModal } = useAlert();
  const [formData, setFormData] = useState({ ...DEFAULT_FORM });
  const [videoFile, setVideoFile] = useState<File | null>(null);

  useWebSocket((message) => {
    if (message.type === 'display_panels_updated') {
      refetchPanels();
      refetchVideos();
    }
  });

  const handleOpenDialog = (panel?: DisplayPanel) => {
    if (panel) {
      if (editingPanel?.id === panel.id) { setOpenDialog(true); return; }
      setEditingPanel(panel);
      if (panel.service_id && panel.inherited_priorities && panel.inherited_priorities.length > 0) {
        const formDefaults = { ...DEFAULT_FORM };
        panel.inherited_priorities.forEach((priority, index) => {
          if (index < 4) {
            (formDefaults as any)[`priority_text_${index + 1}`] = priority.description;
            (formDefaults as any)[`priority_emoji_${index + 1}`] = priority.emoji;
          }
        });
        setFormData({
          ...formDefaults,
          name: panel.name,
          service_id: panel.service_id,
          media_type: panel.media_type,
          media_url: panel.media_url,
          play_media_audio: (panel as any).play_media_audio || false,
          service_ids: panel.service_ids || [],
          room_ids: panel.room_ids || [],
        });
      } else {
        setFormData({
          name: panel.name,
          service_id: panel.service_id,
          media_type: panel.media_type,
          media_url: panel.media_url,
          play_media_audio: (panel as any).play_media_audio || false,
          priority_text_1: panel.priority_text_1,
          priority_text_2: panel.priority_text_2,
          priority_text_3: panel.priority_text_3,
          priority_text_4: panel.priority_text_4,
          priority_emoji_1: panel.priority_emoji_1,
          priority_emoji_2: panel.priority_emoji_2,
          priority_emoji_3: panel.priority_emoji_3,
          priority_emoji_4: panel.priority_emoji_4,
          service_ids: panel.service_ids || [],
          room_ids: panel.room_ids || [],
        });
      }
    } else {
      setEditingPanel(null);
      setFormData({ ...DEFAULT_FORM });
    }
    setVideoFile(null);
    setOpenDialog(true);
  };

  const handleSave = async () => {
    try {
      let panelId = editingPanel?.id;

      if (editingPanel) {
        await apiClient(`/api/admin/display-panels/${editingPanel.id}`, { method: 'PUT', body: JSON.stringify(formData) });
      } else {
        const response = await apiClient('/api/admin/display-panels', { method: 'POST', body: JSON.stringify(formData) }) as any;
        panelId = response.id;
      }

      if (videoFile && panelId && formData.media_type === 'video') {
        const uploadFormData = new FormData();
        uploadFormData.append('video', videoFile);
        
        await fetch(`/api/admin/display-panels/${panelId}/upload-video`, {
          method: 'POST',
          body: uploadFormData,
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        });
      }

      setOpenDialog(false);
      refetchPanels();
    } catch (error) {
      console.error('Error saving panel:', error);
      showAlert({ title: 'Erro ao Salvar', description: 'Não foi possível salvar as configurações do painel.', type: 'error' });
    }
  };

  const handleDelete = (id: number) => {
    confirm('Confirmar Exclusão', 'Tem certeza que deseja excluir este painel? Esta ação não pode ser desfeita.', async () => {
      try { await apiClient(`/api/admin/display-panels/${id}`, { method: 'DELETE' }); refetchPanels(); }
      catch (error) { console.error('Error deleting panel:', error); }
    });
  };

  const getPanelUrl = (panelId: number) => `${window.location.origin}/#/display/${panelId}`;

  const copyToClipboard = async (panelId: number) => {
    try {
      await navigator.clipboard.writeText(getPanelUrl(panelId));
      setCopiedId(panelId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (error) { console.error('Error copying:', error); }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Painéis de Display</h3>
          <p className="text-xs text-slate-400 font-medium mt-0.5">{panels.length} painel{panels.length !== 1 ? 'is' : ''} configurado{panels.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={() => handleOpenDialog()}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-sky-500 to-blue-600 text-white text-sm font-black rounded-xl shadow-sm hover:shadow-blue-200 hover:-translate-y-0.5 active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4" /> Novo Painel
        </button>
      </div>

      {/* Empty state */}
      {panels.length === 0 ? (
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-sky-200/60 p-12 text-center">
          <div className="w-20 h-20 mx-auto rounded-full bg-sky-100 flex items-center justify-center mb-4">
            <Monitor className="w-10 h-10 text-sky-600" />
          </div>
          <h3 className="text-xl font-black text-slate-800 mb-2">Nenhum Painel Configurado</h3>
          <p className="text-slate-400 text-sm font-medium mb-6">Crie painéis de exibição para mostrar as senhas em TVs ou monitores</p>
          <button
            onClick={() => handleOpenDialog()}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-sky-500 to-blue-600 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-4 h-4" /> Criar Primeiro Painel
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {panels.map((panel) => (
            <div key={panel.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
              {/* Card Header — gradient with icon */}
              <div className="bg-gradient-to-br from-sky-500 to-blue-600 px-5 py-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                      <Monitor className="w-5 h-5 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-black text-white text-base leading-none truncate">{panel.name}</h4>
                      <div className="flex flex-col gap-1 mt-1.5 text-sky-100 text-[10px] font-bold uppercase tracking-wider">
                        {panel.services && panel.services.length > 0 ? (
                          <div className="truncate">🎫 {panel.services.map((s: any) => s.name).join(', ')}</div>
                        ) : panel.service_name ? (
                          <div className="truncate">🎫 {panel.service_name}</div>
                        ) : (
                          <div>🎫 Todos os Serviços</div>
                        )}
                        {panel.rooms && panel.rooms.length > 0 && (
                          <div className="truncate">🚪 {panel.rooms.map((r: any) => r.name).join(', ')}</div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button onClick={() => handleOpenDialog(panel)} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-all">
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDelete(panel.id)} className="p-1.5 rounded-lg bg-white/10 hover:bg-red-400/30 text-white transition-all">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {/* Media type badge */}
                <div className="mt-3 inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/15 text-white text-[10px] font-black uppercase tracking-wider">
                  {MEDIA_TYPE_ICONS[panel.media_type]}
                  <span>{panel.media_type}</span>
                </div>
              </div>

              {/* Card Body — URL + actions */}
              <div className="p-4 space-y-3">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">URL do Painel</p>
                  <div className="flex gap-2">
                    <Input value={getPanelUrl(panel.id)} readOnly className="text-xs h-9 rounded-xl border-slate-200 bg-slate-50 font-mono flex-1" />
                    <button
                      onClick={() => copyToClipboard(panel.id)}
                      className="p-2 h-9 w-9 flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-500 hover:text-sky-600 transition-all flex-shrink-0"
                    >
                      {copiedId === panel.id ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  onClick={() => window.open(getPanelUrl(panel.id), '_blank')}
                  className="w-full h-9 flex items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-700 text-xs font-black hover:bg-sky-100 transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Abrir Painel
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dialog */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="w-[95vw] sm:w-full sm:max-w-4xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          <DialogHeader className="space-y-3 pb-4 border-b">
            <div className="w-12 h-12 rounded-2xl bg-sky-100 flex items-center justify-center mx-auto flex-shrink-0">
              <Monitor className="w-6 h-6 text-sky-600" />
            </div>
            <DialogTitle className="font-black text-slate-800 text-xl text-center">
              {editingPanel ? 'Editar Painel de Display' : 'Criar Novo Painel'}
            </DialogTitle>
            <DialogDescription className="text-center">
              Configure as informações, aparência e conteúdo do painel de exibição
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="basic" className="pt-4">
            <TabsList className="grid w-full grid-cols-3 h-11 rounded-xl bg-slate-100">
              <TabsTrigger value="basic" className="rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">Informações</TabsTrigger>
              <TabsTrigger value="media" className="rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">Mídia</TabsTrigger>
              <TabsTrigger value="priority" className="rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">Prioridades</TabsTrigger>
            </TabsList>

            {/* Tab: Informações */}
            <TabsContent value="basic" className="space-y-5 pt-5">
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nome do Painel *</Label>
                <Input value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Painel Recepção Principal" className="h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold" />
                <p className="text-xs text-slate-400 ml-1">Nome para identificação interna do painel</p>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Serviço Vinculado</Label>
                <Select value={formData.service_id?.toString() || 'all'} onValueChange={(value) => {
                  const newServiceId = value === 'all' ? null : parseInt(value);
                  if (newServiceId) {
                    const selectedService = services.find(s => s.id === newServiceId);
                    if (selectedService && (selectedService as any).priority_criteria) {
                      fetch('/api/admin/services').then(res => res.json()).then(allServices => {
                        const service = allServices.find((s: any) => s.id === newServiceId);
                        if (service && service.priority_criteria) {
                          const codes = service.priority_criteria.split(',').filter((c: string) => c.trim());
                          fetch('/api/admin/priority-types').then(res => res.json()).then(priorities => {
                            const sp = priorities.filter((p: any) => codes.includes(p.code as string) && p.is_active === 1).sort((a: any, b: any) => (a.display_order as number) - (b.display_order as number));
                            const nfd: any = { ...formData, service_id: newServiceId };
                            sp.forEach((p: any, i: number) => { if (i < 4) { nfd[`priority_emoji_${i + 1}`] = p.emoji; nfd[`priority_text_${i + 1}`] = p.description; } });
                            for (let i = sp.length; i < 4; i++) { nfd[`priority_emoji_${i + 1}`] = ''; nfd[`priority_text_${i + 1}`] = ''; }
                            setFormData(nfd);
                          });
                        }
                      });
                    } else {
                      setFormData({ ...formData, service_id: newServiceId });
                    }
                  } else {
                    setFormData({ ...formData, service_id: newServiceId });
                  }
                }}>
                  <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold"><SelectValue placeholder="Selecione um serviço" /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all" className="font-medium">Todos os serviços</SelectItem>
                    {services.map((service) => (
                      <SelectItem key={service.id} value={service.id.toString()} className="font-medium">{service.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-slate-400 ml-1">Serviço principal para herança de critérios de prioridade</p>
              </div>

              {/* Vínculo de Múltiplos Serviços */}
              <div className="space-y-2 border-t pt-4">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Exibir Senhas destes Serviços</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 bg-slate-50 p-4 rounded-xl border border-slate-200/50">
                  {services.map((service) => {
                    const isChecked = formData.service_ids.includes(service.id);
                    return (
                      <label key={service.id} className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-100 hover:bg-slate-50 cursor-pointer select-none transition-colors">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            const newIds = isChecked
                              ? formData.service_ids.filter(id => id !== service.id)
                              : [...formData.service_ids, service.id];
                            setFormData({ ...formData, service_ids: newIds });
                          }}
                          className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4 border-slate-300"
                        />
                        <span className="text-xs font-bold text-slate-700 truncate" title={service.name}>
                          {service.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-400 ml-1">Se nenhum serviço for marcado, o painel exibirá senhas de todos os serviços por padrão.</p>
              </div>

              {/* Vínculo de Múltiplas Salas */}
              <div className="space-y-2 border-t pt-4">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Vincular a Salas / Guichês Específicos</Label>
                {rooms.length === 0 ? (
                  <p className="text-xs text-slate-400 italic ml-1">Nenhuma sala física disponível.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 bg-slate-50 p-4 rounded-xl border border-slate-200/50">
                    {rooms
                      .filter((room) => {
                        if (!formData.service_ids || formData.service_ids.length === 0) return true;
                        return room.services?.some((s: any) => formData.service_ids.includes(s.id as number));
                      })
                      .map((room) => {
                        const isChecked = formData.room_ids.includes(room.id);
                        return (
                          <label key={room.id} className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-100 hover:bg-slate-50 cursor-pointer select-none transition-colors">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                const newIds = isChecked
                                  ? formData.room_ids.filter(id => id !== room.id)
                                  : [...formData.room_ids, room.id];
                                setFormData({ ...formData, room_ids: newIds });
                              }}
                              className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4 border-slate-300"
                            />
                            <span className="text-xs font-bold text-slate-700 truncate" title={room.name}>
                              🚪 {room.name}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                )}
                <p className="text-xs text-slate-400 ml-1">O painel exibirá apenas chamadas direcionadas para os guichês/salas marcadas. Deixe tudo desmarcado para mostrar todas.</p>
              </div>
            </TabsContent>

            {/* Tab: Mídia */}
            <TabsContent value="media" className="space-y-5 pt-5">
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Tipo de Mídia</Label>
                <Select value={formData.media_type} onValueChange={(value) => setFormData({ ...formData, media_type: value })}>
                  <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="youtube"><div className="flex items-center gap-2"><Youtube className="w-4 h-4 text-red-500" /> YouTube (Embed)</div></SelectItem>
                    <SelectItem value="video"><div className="flex items-center gap-2"><Video className="w-4 h-4 text-blue-500" /> Vídeo (URL direta)</div></SelectItem>
                    <SelectItem value="image"><div className="flex items-center gap-2"><Image className="w-4 h-4 text-emerald-500" /> Imagem</div></SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Mídia do Painel</Label>
                {formData.media_type === 'video' ? (
                  <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div>
                      <Label className="text-xs font-bold text-slate-500 mb-1 block">Fazer Upload de Vídeo</Label>
                      <Input 
                        type="file" 
                        accept="video/*" 
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setVideoFile(file);
                        }}
                        className="bg-white"
                      />
                      {videoFile && <p className="text-[10px] text-emerald-600 font-bold mt-1">✓ {videoFile.name} selecionado para upload.</p>}
                    </div>
                    {videosData && videosData.length > 0 && (
                      <div>
                        <Label className="text-xs font-bold text-slate-500 mb-1 block">Galeria de Vídeos</Label>
                        <button 
                          type="button"
                          onClick={() => setOpenGallery(true)}
                          className="w-full h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold flex items-center justify-center gap-2 hover:bg-sky-100 transition-colors"
                        >
                          <Video className="w-4 h-4" />
                          Abrir Galeria para Selecionar Vídeo e Pré-visualizar
                        </button>
                      </div>
                    )}
                    <div>
                      <Label className="text-xs font-bold text-slate-500 mb-1 block">URLs configuradas (uma por linha)</Label>
                      <Textarea 
                        value={formData.media_url || ''} 
                        onChange={(e) => setFormData({ ...formData, media_url: e.target.value })} 
                        placeholder="/video1.mp4\n/video2.mp4"
                        rows={2} 
                        className="font-mono text-xs rounded-xl bg-white" 
                      />
                    </div>
                  </div>
                ) : (
                  <Textarea 
                    value={formData.media_url || ''} 
                    onChange={(e) => setFormData({ ...formData, media_url: e.target.value })} 
                    placeholder={
                      formData.media_type === 'youtube' 
                        ? 'https://www.youtube.com/embed/VIDEO_ID?autoplay=1&mute=1' 
                        : 'https://exemplo.com/imagem.jpg'
                    } 
                    rows={4} 
                    className="font-mono text-sm rounded-xl border-slate-200 bg-slate-50" 
                  />
                )}
                
                {formData.media_type === 'youtube' && (
                  <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 space-y-1.5">
                    <p className="text-xs font-black text-sky-800 uppercase tracking-wide">💡 Dica YouTube</p>
                    <ul className="text-xs text-sky-700 space-y-0.5 list-disc list-inside font-medium">
                      <li>Use o formato embed: /embed/VIDEO_ID</li>
                      <li>Adicione ?autoplay=1&mute=1 para reprodução automática</li>
                      <li>Use &loop=1&playlist=VIDEO_ID para repetir</li>
                    </ul>
                  </div>
                )}
                {formData.media_type === 'video' && (
                  <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 space-y-1.5">
                    <p className="text-xs font-black text-sky-800 uppercase tracking-wide">🎬 Playlist de Vídeos</p>
                    <ul className="text-xs text-sky-700 space-y-0.5 list-disc list-inside font-medium">
                      <li>Adicione um caminho de vídeo por linha ou separado por vírgulas.</li>
                      <li>O painel reproduzirá um vídeo atrás do outro sequencialmente e em loop infinito.</li>
                    </ul>
                  </div>
                )}
              </div>
              <div className="space-y-2 border-t pt-4">
                <label className="flex items-center gap-2 p-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer select-none transition-colors">
                  <input
                    type="checkbox"
                    checked={formData.play_media_audio}
                    onChange={(e) => setFormData({ ...formData, play_media_audio: e.target.checked })}
                    className="rounded text-sky-600 focus:ring-sky-500 w-5 h-5 border-slate-300"
                  />
                  <div>
                    <div className="text-sm font-bold text-slate-700">Ativar Áudio da Mídia</div>
                    <div className="text-xs font-medium text-slate-500">Permitir que o vídeo reproduza som por padrão</div>
                  </div>
                </label>
              </div>
            </TabsContent>

            {/* Tab: Prioridades */}
            <TabsContent value="priority" className="space-y-5 pt-5">
              {formData.service_id && (() => {
                const selectedService = services.find(s => s.id === formData.service_id);
                const hasPriorities = selectedService && (selectedService as any).priority_criteria;
                return hasPriorities ? (
                  <div className="bg-sky-50 border border-sky-200 rounded-xl p-4">
                    <p className="text-xs font-black text-sky-800 uppercase tracking-wide mb-1">✨ Prioridades Herdadas do Serviço</p>
                    <p className="text-xs text-sky-700 font-medium">Este painel está vinculado ao serviço &quot;{selectedService?.name}&quot; e herda suas prioridades automaticamente.</p>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                    <p className="text-xs text-amber-800 font-medium">Configure as mensagens de atendimento prioritário exibidas no painel</p>
                  </div>
                );
              })()}
              <div className="space-y-4">
                {[1, 2, 3, 4].map((num) => (
                  <div key={num} className="p-4 bg-slate-50/80 rounded-2xl border border-slate-100 space-y-3">
                    <p className="text-xs font-black text-slate-500 uppercase tracking-widest">Prioridade {num}</p>
                    <div className="grid grid-cols-4 gap-3">
                      <div className="col-span-1 space-y-1.5">
                        <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Emoji</Label>
                        <Input value={(formData[`priority_emoji_${num}` as keyof typeof formData] as string) || ''} onChange={(e) => setFormData({ ...formData, [`priority_emoji_${num}`]: e.target.value })} maxLength={2} className="h-11 rounded-xl text-2xl text-center border-slate-200 bg-white" placeholder="👴" />
                      </div>
                      <div className="col-span-3 space-y-1.5">
                        <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Descrição</Label>
                        <Input value={(formData[`priority_text_${num}` as keyof typeof formData] as string) || ''} onChange={(e) => setFormData({ ...formData, [`priority_text_${num}`]: e.target.value })} className="h-11 rounded-xl border-slate-200 bg-white font-medium" placeholder={`Ex: Prioridade ${num}`} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={!formData.name.trim()} className="bg-gradient-to-r from-sky-500 to-blue-600 text-white font-black">
              {editingPanel ? 'Salvar Alterações' : 'Criar Painel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={openGallery} onOpenChange={setOpenGallery}>
        <DialogContent className="max-w-4xl bg-slate-50 border-slate-200">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-slate-800">Galeria de Vídeos</DialogTitle>
            <DialogDescription className="text-sm text-slate-500 font-medium">Selecione um vídeo para adicionar à lista de reprodução deste painel.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 max-h-[60vh] overflow-y-auto p-2">
            {videosData?.map((v, idx) => (
              <div key={idx} className="bg-black rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all group relative flex flex-col h-48 ring-1 ring-slate-200 hover:ring-sky-400">
                <video src={v.url} controls preload="metadata" className="w-full h-full object-cover opacity-75 group-hover:opacity-100 transition-opacity" />
                <div className="absolute top-0 left-0 w-full p-3 bg-gradient-to-b from-black/80 to-transparent pointer-events-none">
                  <p className="text-xs font-bold text-white truncate drop-shadow-md" title={v.name}>{v.name}</p>
                </div>
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                   <Button size="sm" className="bg-sky-500 hover:bg-sky-600 text-white font-bold shadow-xl pointer-events-auto scale-90 group-hover:scale-100 transition-transform" onClick={() => {
                      const currentUrls = formData.media_url ? formData.media_url.split('\n').filter(Boolean) : [];
                      if (!currentUrls.includes(v.url)) {
                        setFormData({ ...formData, media_url: currentUrls.length > 0 ? `${formData.media_url}\n${v.url}` : v.url });
                        setOpenGallery(false);
                      }
                   }}>
                     <Check className="w-4 h-4 mr-2" /> Selecionar Vídeo
                   </Button>
                </div>
              </div>
            ))}
            {(!videosData || videosData.length === 0) && (
              <div className="col-span-full py-16 text-center text-slate-400 font-medium text-sm flex flex-col items-center gap-3">
                 <Video className="w-12 h-12 text-slate-300" />
                 Nenhum vídeo encontrado na galeria.<br/>Faça o upload do seu primeiro vídeo na tela anterior.
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {alertModal}
    </div>
  );
}
