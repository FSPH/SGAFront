import { useState, useEffect } from 'react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useAlert } from '@/hooks/useAlert';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Monitor, Plus, Trash2, Edit, ExternalLink, Copy, Check, Image, Video, Youtube } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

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
}

export default function AdminDisplayPanels() {
  const [panels, setPanels] = useState<DisplayPanel[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingPanel, setEditingPanel] = useState<DisplayPanel | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const { confirm, showAlert, alertModal } = useAlert();

  const [formData, setFormData] = useState({
    name: '',
    service_id: null as number | null,
    media_type: 'youtube',
    media_url: 'https://www.youtube.com/embed/jfKfPfyJRdk?autoplay=1&mute=1&loop=1&playlist=jfKfPfyJRdk&controls=0&modestbranding=1',
    priority_text_1: 'Pessoas idosas (60 anos ou mais)',
    priority_text_2: 'Gestantes e lactantes',
    priority_text_3: 'Pessoas com deficiência',
    priority_text_4: 'Pessoas com crianças de colo',
    priority_emoji_1: '👴',
    priority_emoji_2: '🤰',
    priority_emoji_3: '♿',
    priority_emoji_4: '👶',
  });



  useWebSocket((message) => {
    if (message.type === 'display_panels_updated') {
      fetchData();
    }
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [panelsRes, servicesRes] = await Promise.all([
        fetch('/api/admin/display-panels'),
        fetch('/api/admin/services'),
      ]);
      setPanels(await panelsRes.json());
      setServices(await servicesRes.json());
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  };

  const handleOpenDialog = (panel?: DisplayPanel) => {
    if (panel) {
      if (editingPanel?.id === panel.id) {
        setOpenDialog(true);
        return;
      }
      setEditingPanel(panel);

      // If panel has inherited priorities, use them to populate the form
      if (panel.service_id && panel.inherited_priorities && panel.inherited_priorities.length > 0) {
        const formDefaults = {
          priority_text_1: 'Pessoas idosas (60 anos ou mais)',
          priority_text_2: 'Gestantes e lactantes',
          priority_text_3: 'Pessoas com deficiência',
          priority_text_4: 'Pessoas com crianças de colo',
          priority_emoji_1: '👴',
          priority_emoji_2: '🤰',
          priority_emoji_3: '♿',
          priority_emoji_4: '👶',
        };

        // Override with inherited priorities
        panel.inherited_priorities.forEach((priority, index) => {
          if (index < 4) {
            formDefaults[`priority_text_${index + 1}` as keyof typeof formDefaults] = priority.description;
            formDefaults[`priority_emoji_${index + 1}` as keyof typeof formDefaults] = priority.emoji;
          }
        });

        setFormData({
          name: panel.name,
          service_id: panel.service_id,
          media_type: panel.media_type,
          media_url: panel.media_url,
          ...formDefaults,
        });
      } else {
        setFormData({
          name: panel.name,
          service_id: panel.service_id,
          media_type: panel.media_type,
          media_url: panel.media_url,
          priority_text_1: panel.priority_text_1,
          priority_text_2: panel.priority_text_2,
          priority_text_3: panel.priority_text_3,
          priority_text_4: panel.priority_text_4,
          priority_emoji_1: panel.priority_emoji_1,
          priority_emoji_2: panel.priority_emoji_2,
          priority_emoji_3: panel.priority_emoji_3,
          priority_emoji_4: panel.priority_emoji_4,
        });
      }
    } else {
      setEditingPanel(null);
      setFormData({
        name: '',
        service_id: null,
        media_type: 'youtube',
        media_url: 'https://www.youtube.com/embed/jfKfPfyJRdk?autoplay=1&mute=1&loop=1&playlist=jfKfPfyJRdk&controls=0&modestbranding=1',
        priority_text_1: 'Pessoas idosas (60 anos ou mais)',
        priority_text_2: 'Gestantes e lactantes',
        priority_text_3: 'Pessoas com deficiência',
        priority_text_4: 'Pessoas com crianças de colo',
        priority_emoji_1: '👴',
        priority_emoji_2: '🤰',
        priority_emoji_3: '♿',
        priority_emoji_4: '👶',
      });
    }
    setOpenDialog(true);
  };

  const handleSave = async () => {
    try {
      if (editingPanel) {
        await fetch(`/api/admin/display-panels/${editingPanel.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
      } else {
        await fetch('/api/admin/display-panels', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
      }
      setOpenDialog(false);
      fetchData();
    } catch (error) {
      console.error('Error saving panel:', error);
      showAlert({
        title: 'Erro ao Salvar',
        description: 'Não foi possível salvar as configurações do painel.',
        type: 'error'
      });
    }
  };

  const handleDelete = (id: number) => {
    confirm(
      'Confirmar Exclusão',
      'Tem certeza que deseja excluir este painel de display? Esta ação não pode ser desfeita.',
      async () => {
        try {
          await fetch(`/api/admin/display-panels/${id}`, { method: 'DELETE' });
          fetchData();
        } catch (error) {
          console.error('Error deleting panel:', error);
        }
      }
    );
  };

  const getPanelUrl = (panelId: number) => {
    return `${window.location.origin}/display/${panelId}`;
  };

  const copyToClipboard = async (panelId: number) => {
    const url = getPanelUrl(panelId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(panelId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (error) {
      console.error('Error copying to clipboard:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Painéis de Display</h2>
          <p className="text-gray-600">Gerencie os painéis de exibição do sistema</p>
        </div>
        <Button onClick={() => handleOpenDialog()} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" />
          Novo Painel
        </Button>
      </div>

      {panels.length === 0 ? (
        <Card className="border-2 border-dashed">
          <CardContent className="pt-12 pb-12 text-center">
            <div className="mb-6">
              <div className="w-24 h-24 mx-auto rounded-full bg-blue-100 flex items-center justify-center mb-4">
                <Monitor className="w-12 h-12 text-blue-600" />
              </div>
              <h3 className="text-2xl font-bold mb-2">Nenhum Painel Configurado</h3>
              <p className="text-gray-600 mb-6">Crie painéis de exibição para mostrar as senhas chamadas em TVs ou monitores</p>
              <Button onClick={() => handleOpenDialog()} className="bg-blue-600 hover:bg-blue-700">
                <Plus className="w-4 h-4 mr-2" />
                Criar Primeiro Painel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {panels.map((panel) => (
            <Card key={panel.id} className="border-2 shadow-lg">
              <CardHeader className="bg-gradient-to-r from-blue-500 to-purple-600 text-white py-5 px-6 rounded-t-xl">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <Monitor className="w-6 h-6 icon-shrink-0" />
                    <CardTitle className="text-xl truncate">{panel.name}</CardTitle>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenDialog(panel)}
                      className="text-white hover:bg-white/20"
                    >
                      <Edit className="w-4 h-4 icon-shrink-0" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(panel.id)}
                      className="text-white hover:bg-white/20"
                    >
                      <Trash2 className="w-4 h-4 icon-shrink-0" />
                    </Button>
                  </div>
                </div>
                {panel.service_name && (
                  <CardDescription className="text-white/90 text-sm truncate">
                    Serviço: {panel.service_name}
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent className="pt-6 space-y-4">
                <div>
                  <Label className="text-xs text-gray-500">URL do Painel</Label>
                  <div className="flex gap-2 mt-1">
                    <Input
                      value={getPanelUrl(panel.id)}
                      readOnly
                      className="text-xs"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(panel.id)}
                      className="shrink-0"
                    >
                      {copiedId === panel.id ? (
                        <Check className="w-4 h-4 text-green-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => window.open(getPanelUrl(panel.id), '_blank')}
                  >
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Abrir Painel
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="space-y-3 pb-4 border-b">
            <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center mx-auto shrink-0">
              <Monitor className="w-6 h-6 text-blue-600 icon-shrink-0" />
            </div>
            <DialogTitle className="text-2xl text-center truncate px-4">
              {editingPanel ? 'Editar Painel de Display' : 'Criar Novo Painel'}
            </DialogTitle>
            <DialogDescription className="text-center text-base">
              Configure as informações, aparência e conteúdo do painel de exibição
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="basic" className="pt-6">
            <TabsList className="grid w-full grid-cols-3 h-12">
              <TabsTrigger value="basic" className="text-base">
                Informações
              </TabsTrigger>
              <TabsTrigger value="media" className="text-base">
                Mídia
              </TabsTrigger>
              <TabsTrigger value="priority" className="text-base">
                Prioridades
              </TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="space-y-6 pt-6">
              <div className="space-y-3">
                <Label className="text-base font-semibold">Nome do Painel</Label>
                <Input
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ex: Painel Recepção Principal"
                  className="h-12 text-base"
                />
                <p className="text-sm text-muted-foreground">
                  Nome para identificação interna do painel
                </p>
              </div>

              <div className="space-y-3">
                <Label className="text-base font-semibold">Serviço Vinculado</Label>
                <Select
                  value={formData.service_id?.toString() || 'all'}
                  onValueChange={(value) => {
                    const newServiceId = value === 'all' ? null : parseInt(value);

                    // When service changes, update priorities if the service has them configured
                    if (newServiceId) {
                      const selectedService = services.find(s => s.id === newServiceId);
                      if (selectedService && (selectedService as any).priority_criteria) {
                        // Service has priorities - we'll need to fetch them
                        fetch(`/api/admin/services`)
                          .then(res => res.json())
                          .then(allServices => {
                            const service = allServices.find((s: any) => s.id === newServiceId);
                            if (service && service.priority_criteria) {
                              const codes = service.priority_criteria.split(',').filter((c: string) => c.trim());

                              // Fetch priority details
                              fetch('/api/admin/priority-types')
                                .then(res => res.json())
                                .then(priorities => {
                                  const servicePriorities = priorities
                                    .filter((p: any) => codes.includes(p.code) && p.is_active === 1)
                                    .sort((a: any, b: any) => a.display_order - b.display_order);

                                  const newFormData: any = { ...formData, service_id: newServiceId };

                                  // Update priority fields based on service priorities
                                  servicePriorities.forEach((priority: any, index: number) => {
                                    if (index < 4) {
                                      newFormData[`priority_emoji_${index + 1}`] = priority.emoji;
                                      newFormData[`priority_text_${index + 1}`] = priority.description;
                                    }
                                  });

                                  // Clear remaining slots if fewer than 4 priorities
                                  for (let i = servicePriorities.length; i < 4; i++) {
                                    newFormData[`priority_emoji_${i + 1}`] = '';
                                    newFormData[`priority_text_${i + 1}`] = '';
                                  }

                                  setFormData(newFormData);
                                });
                            }
                          });
                      } else {
                        setFormData({ ...formData, service_id: newServiceId });
                      }
                    } else {
                      setFormData({ ...formData, service_id: newServiceId });
                    }
                  }}
                >
                  <SelectTrigger className="h-12">
                    <SelectValue placeholder="Selecione um serviço" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      <span className="text-base">Todos os serviços</span>
                    </SelectItem>
                    {services.map((service) => (
                      <SelectItem key={service.id} value={service.id.toString()}>
                        <span className="text-base">{service.name}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </TabsContent>

            <TabsContent value="media" className="space-y-6 pt-6">
              <div className="space-y-3">
                <Label className="text-base font-semibold">Tipo de Mídia</Label>
                <Select
                  value={formData.media_type}
                  onValueChange={(value) => setFormData({ ...formData, media_type: value })}
                >
                  <SelectTrigger className="h-12">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="youtube">
                      <div className="flex items-center gap-2">
                        <Youtube className="w-4 h-4" />
                        <span className="text-base">YouTube (Embed)</span>
                      </div>
                    </SelectItem>
                    <SelectItem value="video">
                      <div className="flex items-center gap-2">
                        <Video className="w-4 h-4" />
                        <span className="text-base">Vídeo (URL direta)</span>
                      </div>
                    </SelectItem>
                    <SelectItem value="image">
                      <div className="flex items-center gap-2">
                        <Image className="w-4 h-4" />
                        <span className="text-base">Imagem</span>
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-3">
                <Label className="text-base font-semibold">URL da Mídia</Label>
                <Textarea
                  value={formData.media_url || ''}
                  onChange={(e) => setFormData({ ...formData, media_url: e.target.value })}
                  placeholder={
                    formData.media_type === 'youtube'
                      ? 'https://www.youtube.com/embed/VIDEO_ID?autoplay=1&mute=1&loop=1&playlist=VIDEO_ID'
                      : formData.media_type === 'video'
                        ? 'https://exemplo.com/video.mp4'
                        : 'https://exemplo.com/imagem.jpg'
                  }
                  rows={4}
                  className="text-base font-mono"
                />
                {formData.media_type === 'youtube' && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-2">
                    <p className="text-sm font-semibold text-blue-900">💡 Dica para YouTube:</p>
                    <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
                      <li>Use o formato embed: /embed/VIDEO_ID</li>
                      <li>Adicione ?autoplay=1&mute=1 para reprodução automática</li>
                      <li>Use &loop=1&playlist=VIDEO_ID para repetir</li>
                    </ul>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="priority" className="space-y-6 pt-6">
              {formData.service_id && (() => {
                const selectedService = services.find(s => s.id === formData.service_id);
                const hasPriorities = selectedService && (selectedService as any).priority_criteria;
                return hasPriorities ? (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                    <p className="text-sm font-semibold text-blue-900 mb-2">✨ Prioridades Herdadas do Serviço</p>
                    <p className="text-sm text-blue-800">
                      Este painel está vinculado ao serviço "{selectedService?.name}" e herda suas prioridades automaticamente.
                      As prioridades abaixo foram preenchidas com base nas configurações do serviço.
                    </p>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
                    <p className="text-sm text-amber-900">
                      Configure as mensagens de atendimento prioritário exibidas no painel
                    </p>
                  </div>
                );
              })()}

              {[1, 2, 3, 4].map((num) => (
                <div key={num} className="space-y-3 p-4 bg-slate-50 rounded-lg">
                  <Label className="text-base font-semibold">Prioridade {num}</Label>
                  <div className="grid grid-cols-4 gap-4">
                    <div className="col-span-1">
                      <Label className="text-sm">Emoji</Label>
                      <Input
                        value={(formData[`priority_emoji_${num}` as keyof typeof formData] as string) || ''}
                        onChange={(e) => setFormData({ ...formData, [`priority_emoji_${num}`]: e.target.value })}
                        maxLength={2}
                        className="h-12 text-2xl text-center"
                        placeholder="👴"
                      />
                    </div>
                    <div className="col-span-3">
                      <Label className="text-sm">Descrição</Label>
                      <Input
                        value={(formData[`priority_text_${num}` as keyof typeof formData] as string) || ''}
                        onChange={(e) => setFormData({ ...formData, [`priority_text_${num}`]: e.target.value })}
                        className="h-12 text-base"
                        placeholder="Ex: Pessoas idosas (60 anos ou mais)"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </TabsContent>
          </Tabs>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpenDialog(false)}
              className="h-11"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSave}
              disabled={!formData.name.trim()}
              className="h-11 bg-blue-600 hover:bg-blue-700"
            >
              {editingPanel ? 'Salvar Alterações' : 'Criar Painel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {alertModal}
    </div >
  );
}
