import React, { useRef, useEffect, useImperativeHandle, forwardRef } from 'react';
import * as Speech from 'expo-speech';
import { Audio } from 'expo-av';

export interface MediaManagerRef {
  speak: (text: string) => void;
}

interface MediaManagerProps {
  onSpeechStart?: () => void;
  onSpeechEnd?: () => void;
}

// ─── MediaManager ─────────────────────────────────────────────────────────────
// Responsabilidade: gerenciar apenas o áudio/voz nativa do dispositivo.
// O vídeo de fundo é renderizado normalmente no iframe da WebView (Display.tsx).
// Isso evita conflito de sobreposição de camadas com o player do YouTube.
const MediaManager = forwardRef<MediaManagerRef, MediaManagerProps>(({ onSpeechStart, onSpeechEnd }, ref) => {
  const isSpeakingRef = useRef(false);

  // Configura o modo de áudio nativo para Ducking: quando falar,
  // outros sons de mídia (incluindo o áudio do iframe na WebView) abaixam automaticamente.
  useEffect(() => {
    async function configureAudio() {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          shouldDuckAndroid: true, // Android vai abaixar outros áudios automaticamente
          playThroughEarpieceAndroid: false,
        });
        // Pré-carrega/inicializa o motor TTS para evitar silêncio na primeira chamada
        await Speech.speak(" ", { language: 'pt-BR' });
      } catch (error) {
        console.error('Erro ao configurar áudio nativo:', error);
      }
    }
    configureAudio();
  }, []);

  useImperativeHandle(ref, () => ({
    speak: (text: string) => {
      if (isSpeakingRef.current) {
        Speech.stop();
      }
      isSpeakingRef.current = true;
      if (onSpeechStart) onSpeechStart();

      Speech.speak(text, {
        language: 'pt-BR',
        rate: 0.9,
        pitch: 1.0,
        onDone: () => {
          isSpeakingRef.current = false;
          if (onSpeechEnd) onSpeechEnd();
        },
        onError: () => {
          isSpeakingRef.current = false;
          if (onSpeechEnd) onSpeechEnd();
        },
      });
    },
  }));

  // Componente invisível — só gerencia o motor de áudio do sistema
  return null;
});

export default MediaManager;
