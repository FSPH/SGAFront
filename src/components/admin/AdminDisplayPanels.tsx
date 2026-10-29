import { useState, useRef } from 'react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useAlert } from '@/hooks/useAlert';
import { useFetch } from '@/hooks/useFetch';
import { apiClient } from '@/lib/apiClient';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import {
  Monitor, Plus, Trash2, Edit, ExternalLink, Copy, Check,
  Video, Youtube, Upload, Layers, RotateCcw, X, PlayCircle,
  Film
} from 'lucide-react';

interface Service { id: number; name: string; prefix: string; color: string; }
interface InheritedPriority { code: string; name: string; description: string; emoji: string; }
interface Room { id: number; name: string; room_type: string; max_capacity?: number; unit_id: number; services?: { id: number; name: string }[]; }

interface DisplayPanel {
  id: number;
  name: string;
  service_id: number | null;
  service_name: string | null;
  priority_criteria: string | null;
  inherited_priorities: InheritedPriority[] | null;
  media_type: string;
  media_url: string;
  video_playlist: string[];
  youtube_loop: boolean;
  priority_text_1: string; priority_text_2: string; priority_text_3: string; priority_text_4: string;
  priority_emoji_1: string; priority_emoji_2: string; priority_emoji_3: string; priority_emoji_4: string;
  service_ids?: number[];
  room_ids?: number[];
  services?: { id: number; name: string }[];
  rooms?: { id: number; name: string }[];
}

interface VideoItem { url: string; name: string; }

const DEFAULT_FORM = {
  name: '',
  service_id: null as number | null,
  media_type: 'youtube' as 'youtube' | 'video' | 'mixed',
  media_url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
  video_playlist: [] as string[],
  youtube_loop: true,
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

// Convert YouTube watch URL to embed URL
function toYouTubeEmbed(url: string, loop: boolean): string {
  if (!url) return '';
  // Already embed
  if (url.includes('/embed/')) {
    const baseEmbed = url.split('?')[0];
    const videoId = baseEmbed.split('/embed/')[1];
    return `${baseEmbed}?autoplay=1&mute=1${loop ? `&loop=1&playlist=${videoId}` : ''}&controls=0&modestbranding=1`;
  }
  // youtu.be short link
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
  if (shortMatch) {
    const id = shortMatch[1];
    return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1${loop ? `&loop=1&playlist=${id}` : ''}&controls=0&modestbranding=1`;
  }
  // Standard watch URL
  const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]+)/);
  if (watchMatch) {
    const id = watchMatch[1];
    return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1${loop ? `&loop=1&playlist=${id}` : ''}&controls=0&modestbranding=1`;
  }
  return url;
}

function extractYouTubeId(url: string): string | null {
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
  if (shortMatch) return shortMatch[1];
  const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]+)/);
  if (watchMatch) return watchMatch[1];
  const embedMatch = url.match(/\/embed\/([a-zA-Z0-9_-]+)/);
  if (embedMatch) return embedMatch[1];
  return null;
}

const MEDIA_TYPE_OPTIONS = [
  {
    value: 'youtube',
    icon: <Youtube className="w-5 h-5 text-red-500" />,
    label: 'YouTube',
    desc: 'Reproduz um vídeo do YouTube em loop',
    gradient: 'from-red-500/10 to-orange-500/10',
    border: 'border-red-200',
    activeBorder: 'border-red-500',
    activeBg: 'bg-red-50',
  },
  {
    value: 'video',
    icon: <Film className="w-5 h-5 text-blue-500" />,
    label: 'Vídeos Locais',
    desc: 'Carrossel de até 4 vídeos enviados',
    gradient: 'from-blue-500/10 to-indigo-500/10',
    border: 'border-blue-200',
    activeBorder: 'border-blue-500',
    activeBg: 'bg-blue-50',
  },
  {
    value: 'mixed',
    icon: <Layers className="w-5 h-5 text-purple-500" />,
    label: 'Alternado',
    desc: 'YouTube + Vídeos locais se revezam',
    gradient: 'from-purple-500/10 to-pink-500/10',
    border: 'border-purple-200',
    activeBorder: 'border-purple-500',
    activeBg: 'bg-purple-50',
  },
];

export default function AdminDisplayPanels() {
  const { data: panelsData, refetch: refetchPanels } = useFetch<DisplayPanel[]>('/api/admin/display-panels');
  const { data: servicesData } = useFetch<Service[]>('/api/admin/services');
  const { data: roomsData } = useFetch<Room[]>('/api/admin/rooms');
  const { data: videosData, refetch: refetchVideos } = useFetch<VideoItem[]>('/api/admin/display-panels/videos/list');

  const panels = panelsData || [];
  const services = servicesData || [];
  const rooms = roomsData || [];
  const videos = videosData || [];

  const [openDialog, setOpenDialog] = useState(false);
  const [editingPanel, setEditingPanel] = useState<DisplayPanel | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const { confirm, showAlert, alertModal } = useAlert();
  const [formData, setFormData] = useState({ ...DEFAULT_FORM });
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useWebSocket((message) => {
    if (message.type === 'display_panels_updated') {
      refetchPanels();
      refetchVideos();
    }
  });

  const handleOpenDialog = (panel?: DisplayPanel) => {
    if (panel) {
      setEditingPanel(panel);
      // Convert embed URL back to watch URL for display
      let displayUrl = panel.media_url || '';
      const vidId = extractYouTubeId(displayUrl);
      if (vidId && displayUrl.includes('/embed/')) {
        displayUrl = `https://www.youtube.com/watch?v=${vidId}`;
      }
      setFormData({
        name: panel.name,
        service_id: panel.service_id,
        media_type: (panel.media_type as 'youtube' | 'video' | 'mixed') || 'youtube',
        media_url: displayUrl,
        video_playlist: panel.video_playlist || [],
        youtube_loop: panel.youtube_loop !== undefined ? panel.youtube_loop : true,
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
    } else {
      setEditingPanel(null);
      setFormData({ ...DEFAULT_FORM });
    }
    setOpenDialog(true);
  };

  const handleSave = async () => {
    if (!(formData.service_ids?.length) && !(formData.room_ids?.length)) {
      showAlert({ title: 'Painel sem alocação', description: 'Selecione ao menos um serviço ou uma sala. Um painel sem alocação não exibe chamadas.', type: 'error' });
      return;
    }
    try {
      // Convert YouTube URL to embed when saving
      const saveData = {
        ...formData,
        media_url: (formData.media_type === 'youtube' || formData.media_type === 'mixed')
          ? toYouTubeEmbed(formData.media_url, formData.youtube_loop)
          : formData.media_url,
      };

      if (editingPanel) {
        await apiClient(`/api/admin/display-panels/${editingPanel.id}`, { method: 'PUT', body: JSON.stringify(saveData) });
      } else {
        await apiClient('/api/admin/display-panels', { method: 'POST', body: JSON.stringify(saveData) });
      }
      setOpenDialog(false);
      refetchPanels();
    } catch (error) {
      console.error('Error saving panel:', error);
      showAlert({ title: 'Erro ao Salvar', description: 'Não foi possível salvar as configurações do painel.', type: 'error' });
    }
  };

  const handleDelete = (id: number) => {
    confirm('Confirmar Exclusão', 'Tem certeza que deseja excluir este painel?', async () => {
      try { await apiClient(`/api/admin/display-panels/${id}`, { method: 'DELETE' }); refetchPanels(); }
      catch (error) { console.error('Error deleting panel:', error); }
    });
  };

  const handleUploadVideo = async (file: File) => {
    if (!editingPanel) {
      showAlert({ title: 'Salve o painel primeiro', description: 'Crie e salve o painel antes de fazer upload de vídeos.', type: 'error' });
      return;
    }
    setUploading(true);
    try {
      const uploadFormData = new FormData();
      uploadFormData.append('video', file);
      const resp = await fetch(`/api/admin/display-panels/${editingPanel.id}/upload-video`, {
        method: 'POST',
        body: uploadFormData,
        credentials: 'include',
      });
      if (!resp.ok) throw new Error('Upload failed');
      await refetchVideos();
    } catch {
      showAlert({ title: 'Erro no Upload', description: 'Não foi possível fazer upload do vídeo.', type: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteVideo = (video: VideoItem) => {
    confirm('Apagar Vídeo', `Tem certeza que deseja apagar permanentemente "${video.name}"?`, async () => {
      try {
        await apiClient('/api/admin/display-panels/videos/delete', {
          method: 'DELETE',
          body: JSON.stringify({ path: video.url }),
        });
        // Remove from playlist if selected
        setFormData(f => ({ ...f, video_playlist: f.video_playlist.filter(u => u !== video.url) }));
        refetchVideos();
      } catch {
        showAlert({ title: 'Erro', description: 'Não foi possível apagar o vídeo.', type: 'error' });
      }
    });
  };

  const toggleVideoSelection = (url: string) => {
    setFormData(f => {
      const isSelected = f.video_playlist.includes(url);
      if (isSelected) {
        return { ...f, video_playlist: f.video_playlist.filter(u => u !== url) };
      }
      if (f.video_playlist.length >= 4) {
        showAlert({ title: 'Limite atingido', description: 'Você pode selecionar no máximo 4 vídeos por painel.', type: 'error' });
        return f;
      }
      return { ...f, video_playlist: [...f.video_playlist, url] };
    });
  };

  const getPanelUrl = (panelId: number) => `${window.location.origin}/#/display/${panelId}`;

  const copyToClipboard = async (panelId: number) => {
    try {
      await navigator.clipboard.writeText(getPanelUrl(panelId));
      setCopiedId(panelId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch { /* ignore */ }
  };

  const youtubeVideoId = extractYouTubeId(formData.media_url);
  const showYouTube = formData.media_type === 'youtube' || formData.media_type === 'mixed';
  const showVideo = formData.media_type === 'video' || formData.media_type === 'mixed';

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
          <button onClick={() => handleOpenDialog()} className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-sky-500 to-blue-600 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all">
            <Plus className="w-4 h-4" /> Criar Primeiro Painel
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {panels.map((panel) => (
            <div key={panel.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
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
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button onClick={() => handleOpenDialog(panel)} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-all"><Edit className="w-3.5 h-3.5" /></button>
                    <button onClick={() => handleDelete(panel.id)} className="p-1.5 rounded-lg bg-white/10 hover:bg-red-400/30 text-white transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                {/* Media badge */}
                <div className="mt-3 inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/15 text-white text-[10px] font-black uppercase tracking-wider">
                  {panel.media_type === 'youtube' && <Youtube className="w-3.5 h-3.5 text-red-300" />}
                  {panel.media_type === 'video' && <Film className="w-3.5 h-3.5 text-blue-300" />}
                  {panel.media_type === 'mixed' && <Layers className="w-3.5 h-3.5 text-purple-300" />}
                  <span>{panel.media_type === 'youtube' ? 'YouTube' : panel.media_type === 'video' ? `${(panel.video_playlist || []).length} Vídeo(s)` : 'Alternado'}</span>
                </div>
              </div>
              <div className="p-4 space-y-3">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">URL do Painel</p>
                  <div className="flex gap-2">
                    <Input value={getPanelUrl(panel.id)} readOnly className="text-xs h-9 rounded-xl border-slate-200 bg-slate-50 font-mono flex-1" />
                    <button onClick={() => copyToClipboard(panel.id)} className="p-2 h-9 w-9 flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-500 hover:text-sky-600 transition-all flex-shrink-0">
                      {copiedId === panel.id ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button onClick={() => window.open(getPanelUrl(panel.id), '_blank')} className="w-full h-9 flex items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-700 text-xs font-black hover:bg-sky-100 transition-all">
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
            <DialogDescription className="text-center">Configure as informações, mídia e aparência do painel</DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="basic" className="pt-4">
            <TabsList className="grid w-full grid-cols-3 h-11 rounded-xl bg-slate-100">
              <TabsTrigger value="basic" className="rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">Informações</TabsTrigger>
              <TabsTrigger value="media" className="rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">🎬 Mídia</TabsTrigger>
              <TabsTrigger value="priority" className="rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">Prioridades</TabsTrigger>
            </TabsList>

            {/* Tab: Informações */}
            <TabsContent value="basic" className="space-y-5 pt-5">
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nome do Painel *</Label>
                <Input value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Painel Recepção Principal" className="h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Serviço Vinculado</Label>
                <Select value={formData.service_id?.toString() || 'all'} onValueChange={(value) => setFormData({ ...formData, service_id: value === 'all' ? null : parseInt(value) })}>
                  <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold"><SelectValue placeholder="Selecione um serviço" /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all" className="font-medium">Todos os serviços</SelectItem>
                    {services.map((service) => (<SelectItem key={service.id} value={service.id.toString()} className="font-medium">{service.name}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 border-t pt-4">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Exibir Senhas destes Serviços</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 bg-slate-50 p-4 rounded-xl border border-slate-200/50">
                  {services.map((service) => {
                    const isChecked = formData.service_ids.includes(service.id);
                    return (
                      <label key={service.id} className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-100 hover:bg-slate-50 cursor-pointer select-none transition-colors">
                        <input type="checkbox" checked={isChecked} onChange={() => {
                          const newIds = isChecked ? formData.service_ids.filter(id => id !== service.id) : [...formData.service_ids, service.id];
                          setFormData({ ...formData, service_ids: newIds });
                        }} className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4 border-slate-300" />
                        <span className="text-xs font-bold text-slate-700 truncate">{service.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-2 border-t pt-4">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Vincular a Salas / Guichês</Label>
                {rooms.length === 0 ? (
                  <p className="text-xs text-slate-400 italic ml-1">Nenhuma sala disponível.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 bg-slate-50 p-4 rounded-xl border border-slate-200/50">
                    {rooms.filter(room => {
                      if (!formData.service_ids || formData.service_ids.length === 0) return true;
                      return room.services?.some((s: any) => formData.service_ids.includes(s.id as number));
                    }).map((room) => {
                      const isChecked = formData.room_ids.includes(room.id);
                      return (
                        <label key={room.id} className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-100 hover:bg-slate-50 cursor-pointer select-none transition-colors">
                          <input type="checkbox" checked={isChecked} onChange={() => {
                            const newIds = isChecked ? formData.room_ids.filter(id => id !== room.id) : [...formData.room_ids, room.id];
                            setFormData({ ...formData, room_ids: newIds });
                          }} className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4 border-slate-300" />
                          <span className="text-xs font-bold text-slate-700 truncate">🚪 {room.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </TabsContent>

            {/* ─────────────────────────────────────── Tab: Mídia ─────────────────────────────────────── */}
            <TabsContent value="media" className="space-y-6 pt-5">

              {/* SECTION 1: Tipo de Mídia — Radio Cards */}
              <div className="space-y-3">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider">Tipo de Mídia</Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {MEDIA_TYPE_OPTIONS.map((opt) => {
                    const isActive = formData.media_type === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFormData({ ...formData, media_type: opt.value as 'youtube' | 'video' | 'mixed' })}
                        className={`relative flex flex-col items-start gap-2 p-4 rounded-2xl border-2 transition-all text-left
                          ${isActive
                            ? `${opt.activeBorder} ${opt.activeBg} shadow-md`
                            : `border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm`
                          }`}
                      >
                        {isActive && (
                          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-sky-500 flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" />
                          </span>
                        )}
                        <div className={`p-2 rounded-xl bg-gradient-to-br ${opt.gradient}`}>{opt.icon}</div>
                        <div>
                          <p className="font-black text-slate-800 text-sm">{opt.label}</p>
                          <p className="text-xs text-slate-500 font-medium mt-0.5">{opt.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SECTION 2: YouTube Config */}
              {showYouTube && (
                <div className="space-y-4 p-4 rounded-2xl bg-red-50/60 border border-red-200/60">
                  <div className="flex items-center gap-2 mb-1">
                    <Youtube className="w-4 h-4 text-red-500" />
                    <p className="font-black text-red-800 text-sm uppercase tracking-wide">Configuração YouTube</p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-slate-600">URL do Vídeo</Label>
                    <Input
                      value={formData.media_url}
                      onChange={(e) => setFormData({ ...formData, media_url: e.target.value })}
                      placeholder="https://www.youtube.com/watch?v=VIDEO_ID"
                      className="h-11 rounded-xl border-red-200 bg-white font-mono text-sm"
                    />
                    {youtubeVideoId ? (
                      <p className="text-xs text-emerald-600 font-bold flex items-center gap-1">
                        <Check className="w-3 h-3" /> ID detectado: <span className="font-mono">{youtubeVideoId}</span>
                      </p>
                    ) : formData.media_url ? (
                      <p className="text-xs text-amber-600 font-bold">⚠️ URL não reconhecida. Use o formato youtube.com/watch?v=... ou youtu.be/...</p>
                    ) : null}
                  </div>

                  {/* Loop toggle */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-red-100">
                    <div>
                      <p className="text-sm font-bold text-slate-700 flex items-center gap-1.5"><RotateCcw className="w-4 h-4 text-red-400" /> Reproduzir em Loop</p>
                      <p className="text-xs text-slate-500 font-medium">O vídeo reinicia automaticamente ao terminar</p>
                    </div>
                    <Switch
                      checked={formData.youtube_loop}
                      onCheckedChange={(checked) => setFormData({ ...formData, youtube_loop: checked })}
                    />
                  </div>

                  {/* Audio toggle */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-red-100">
                    <div>
                      <p className="text-sm font-bold text-slate-700">🔊 Ativar Áudio</p>
                      <p className="text-xs text-slate-500 font-medium">Permite que o vídeo reproduza com som</p>
                    </div>
                    <Switch
                      checked={formData.play_media_audio}
                      onCheckedChange={(checked) => setFormData({ ...formData, play_media_audio: checked })}
                    />
                  </div>

                  {/* YouTube preview */}
                  {youtubeVideoId && (
                    <div className="rounded-xl overflow-hidden border border-red-200 aspect-video bg-black">
                      <img
                        src={`https://img.youtube.com/vi/${youtubeVideoId}/hqdefault.jpg`}
                        alt="YouTube thumbnail preview"
                        className="w-full h-full object-cover opacity-80"
                      />
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <PlayCircle className="w-12 h-12 text-white/80" />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SECTION 3: Galeria de Vídeos Locais */}
              {showVideo && (
                <div className="space-y-4 p-4 rounded-2xl bg-blue-50/60 border border-blue-200/60">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <Film className="w-4 h-4 text-blue-500" />
                      <p className="font-black text-blue-800 text-sm uppercase tracking-wide">Galeria de Vídeos</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-blue-600 bg-blue-100 px-2 py-1 rounded-full">
                        {formData.video_playlist.length}/4 selecionados
                      </span>
                      {/* Upload button */}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading || !editingPanel}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-black text-blue-700 bg-blue-100 border border-blue-200 rounded-xl hover:bg-blue-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        title={!editingPanel ? 'Salve o painel primeiro para fazer upload' : 'Fazer upload de vídeo'}
                      >
                        {uploading ? <span className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" /> : <Upload className="w-3 h-3" />}
                        Upload
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadVideo(file);
                          e.target.value = '';
                        }}
                      />
                    </div>
                  </div>

                  {/* Instructions */}
                  <div className="flex items-start gap-2 p-3 bg-blue-100/60 rounded-xl text-xs text-blue-700 font-medium">
                    <span className="text-base">💡</span>
                    <span>Clique em um vídeo para selecioná-lo. Os selecionados aparecem com borda e número de ordem. O painel reproduzirá em carrossel automático.</span>
                  </div>

                  {/* Video Grid — Always Visible */}
                  {videos.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 gap-3 rounded-xl bg-white border-2 border-dashed border-blue-200">
                      <Video className="w-10 h-10 text-blue-200" />
                      <p className="text-sm font-bold text-slate-400 text-center">Nenhum vídeo na galeria.<br />Salve o painel e faça o upload do primeiro vídeo.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {videos.map((video, idx) => {
                        const selIndex = formData.video_playlist.indexOf(video.url);
                        const isSelected = selIndex !== -1;
                        const isDisabled = !isSelected && formData.video_playlist.length >= 4;

                        return (
                          <div
                            key={idx}
                            className={`relative rounded-xl overflow-hidden border-2 transition-all group cursor-pointer
                              ${isSelected
                                ? 'border-blue-500 shadow-lg shadow-blue-200/50 ring-2 ring-blue-500/20'
                                : isDisabled
                                  ? 'border-slate-200 opacity-40 cursor-not-allowed'
                                  : 'border-transparent hover:border-blue-300 hover:shadow-md'
                              }`}
                            onClick={() => !isDisabled && toggleVideoSelection(video.url)}
                          >
                            {/* Video preview */}
                            <div className="relative aspect-video bg-black">
                              <video
                                src={video.url}
                                preload="metadata"
                                className={`w-full h-full object-cover transition-opacity ${isSelected ? 'opacity-100' : 'opacity-70 group-hover:opacity-90'}`}
                              />
                              {/* Overlay */}
                              {!isSelected && !isDisabled && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <div className="w-10 h-10 rounded-full bg-blue-500/90 flex items-center justify-center">
                                    <Check className="w-5 h-5 text-white" />
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Order Badge */}
                            {isSelected && (
                              <div className="absolute top-2 left-2 w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-black shadow-lg">
                                {selIndex + 1}
                              </div>
                            )}

                            {/* Delete button */}
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleDeleteVideo(video); }}
                              className="absolute top-2 right-2 w-6 h-6 rounded-full bg-red-500/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600 shadow"
                              title="Apagar vídeo"
                            >
                              <X className="w-3 h-3" />
                            </button>

                            {/* Video name */}
                            <div className={`px-2 py-1.5 text-[10px] font-bold truncate transition-colors ${isSelected ? 'bg-blue-600 text-white' : 'bg-slate-800/80 text-slate-200'}`}>
                              {video.name}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Selected order list */}
                  {formData.video_playlist.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-black text-blue-700 uppercase tracking-wider">Ordem de Reprodução</p>
                      <div className="space-y-1.5">
                        {formData.video_playlist.map((url, i) => {
                          const vid = videos.find(v => v.url === url);
                          return (
                            <div key={i} className="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-blue-200 group">
                              <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-black flex items-center justify-center flex-shrink-0">{i + 1}</span>
                              <span className="text-xs font-bold text-slate-700 flex-1 truncate">{vid?.name || url}</span>
                              <button
                                type="button"
                                onClick={() => setFormData(f => ({ ...f, video_playlist: f.video_playlist.filter((_, idx) => idx !== i) }))}
                                className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100"
                                title="Remover da seleção"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </TabsContent>

            {/* Tab: Prioridades */}
            <TabsContent value="priority" className="space-y-5 pt-5">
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

      {alertModal}
    </div>
  );
}
