import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  Platform,
  Animated,
  TVEventHandler,
} from 'react-native';
import { WebView } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Detect if running on a TV (Android TV / Fire TV)
const IS_TV = Platform.isTV;

// ─── Error Screen Component ───────────────────────────────────────────────────
function ErrorScreen({
  url,
  onRetry,
  onReconfigure,
}: {
  url: string;
  onRetry: () => void;
  onReconfigure: () => void;
}) {
  return (
    <View style={styles.errorContainer}>
      <Text style={styles.errorIcon}>⚠️</Text>
      <Text style={styles.errorTitle}>Não foi possível conectar</Text>
      <Text style={styles.errorSubtitle}>Verifique se o servidor está rodando e acessível na rede.</Text>
      <Text style={styles.errorUrl}>{url}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
        <Text style={styles.retryButtonText}>↺  Tentar Novamente</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.reconfigureButton} onPress={onReconfigure}>
        <Text style={styles.reconfigureButtonText}>⚙  Reconfigurar IP</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── Long Press Exit Trigger (Totem) ─────────────────────────────────────────
function LongPressExit({ onExit }: { onExit: () => void }) {
  const progress = useRef(new Animated.Value(0)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  const handlePressIn = () => {
    animRef.current = Animated.timing(progress, {
      toValue: 1,
      duration: 3000,
      useNativeDriver: false,
    });
    animRef.current.start(({ finished }) => {
      if (finished) onExit();
    });
  };

  const handlePressOut = () => {
    animRef.current?.stop();
    Animated.timing(progress, { toValue: 0, duration: 200, useNativeDriver: false }).start();
  };

  const barWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={styles.longPressArea}>
      <TouchableOpacity
        style={styles.longPressTouchable}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={1}
      >
        <Animated.View style={[styles.longPressBar, { width: barWidth }]} />
      </TouchableOpacity>
    </View>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [isConfigured, setIsConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [webviewKey, setWebviewKey] = useState(0); // used to force WebView reload

  const [serverIp, setServerIp] = useState('172.23.84.109:5173');
  const [mode, setMode] = useState<'totem-selection' | 'display'>('totem-selection');

  // Keep track of which component is currently focused by the TV D-Pad
  const [focusedElement, setFocusedElement] = useState<string | null>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const savedIp = await AsyncStorage.getItem('@server_ip');
      const savedMode = await AsyncStorage.getItem('@app_mode');
      if (savedIp && savedMode) {
        setServerIp(savedIp);
        setMode(savedMode as 'totem-selection' | 'display');
        setIsConfigured(true);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async () => {
    try {
      await AsyncStorage.setItem('@server_ip', serverIp);
      await AsyncStorage.setItem('@app_mode', mode);
      setHasError(false);
      setIsConfigured(true);
    } catch (e) {
      console.error(e);
    }
  };

  const resetSettings = useCallback(async () => {
    try {
      await AsyncStorage.removeItem('@server_ip');
      await AsyncStorage.removeItem('@app_mode');
      setHasError(false);
      setIsConfigured(false);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const handleRetry = () => {
    setHasError(false);
    setWebviewKey(k => k + 1); // remounts the WebView, forcing a fresh request
  };

  // ── TV Remote Button Listener ──────────────────────────────────────────────
  useEffect(() => {
    if (!IS_TV) return;
    const tvEventHandler = new TVEventHandler();

    tvEventHandler.enable(null, (cmp, evt) => {
      // If the user presses "back" or "menu" on the TV remote, return to config screen
      if (evt && (evt.eventType === 'back' || evt.eventType === 'menu')) {
        resetSettings();
      }
    });

    return () => {
      tvEventHandler.disable();
    };
  }, [resetSettings]);

  // ── Loading Splash ────────────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  // ── Config Screen ─────────────────────────────────────────────────────────
  if (!isConfigured) {
    return (
      <View style={styles.configContainer}>
        <StatusBar backgroundColor="#F8FAFC" barStyle="dark-content" />
        <View style={[styles.card, IS_TV && styles.cardTV]}>
          <Text style={[styles.title, IS_TV && styles.titleTV]}>Configuração SGA</Text>

          <Text style={[styles.label, IS_TV && styles.labelTV]}>IP do Servidor (Frontend):</Text>
          <TextInput
            style={[
              styles.input,
              IS_TV && styles.inputTV,
              focusedElement === 'ip-input' && styles.focusedBorder
            ]}
            value={serverIp}
            onChangeText={setServerIp}
            placeholder="Ex: 192.168.1.100:5173"
            keyboardType="default"
            autoCapitalize="none"
            onFocus={() => setFocusedElement('ip-input')}
            onBlur={() => setFocusedElement(null)}
          />

          <Text style={[styles.label, IS_TV && styles.labelTV]}>Modo do Dispositivo:</Text>
          <View style={styles.row}>
            <TouchableOpacity
              style={[
                styles.modeButton,
                mode === 'totem-selection' && styles.modeButtonActive,
                focusedElement === 'btn-totem' && styles.focusedBorder
              ]}
              onPress={() => setMode('totem-selection')}
              onFocus={() => setFocusedElement('btn-totem')}
              onBlur={() => setFocusedElement(null)}
              hasTVPreferredFocus={IS_TV && mode === 'totem-selection'}
            >
              <Text style={[styles.modeText, IS_TV && styles.modeTextTV, mode === 'totem-selection' && styles.modeTextActive]}>
                🖥  Totem
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeButton,
                mode === 'display' && styles.modeButtonActive,
                focusedElement === 'btn-display' && styles.focusedBorder
              ]}
              onPress={() => setMode('display')}
              onFocus={() => setFocusedElement('btn-display')}
              onBlur={() => setFocusedElement(null)}
              hasTVPreferredFocus={IS_TV && mode === 'display'}
            >
              <Text style={[styles.modeText, IS_TV && styles.modeTextTV, mode === 'display' && styles.modeTextActive]}>
                📺  Display (TV)
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[
              styles.saveButton,
              focusedElement === 'btn-save' && styles.focusedSaveButton
            ]}
            onPress={saveSettings}
            onFocus={() => setFocusedElement('btn-save')}
            onBlur={() => setFocusedElement(null)}
          >
            <Text style={[styles.saveButtonText, IS_TV && styles.saveButtonTextTV]}>INICIAR SISTEMA</Text>
          </TouchableOpacity>

          {IS_TV && (
            <Text style={styles.tvHint}>
              Navegue com os direcionais • OK para selecionar • Pressione VOLTAR para reconfigurar
            </Text>
          )}
        </View>
      </View>
    );
  }

  // ── WebView ───────────────────────────────────────────────────────────────
  const formattedIp = serverIp.startsWith('http') ? serverIp : `http://${serverIp}`;
  const url = `${formattedIp}/${mode}`;

  if (hasError) {
    return <ErrorScreen url={url} onRetry={handleRetry} onReconfigure={resetSettings} />;
  }

  return (
    <View style={styles.container}>
      <StatusBar hidden />
      <WebView
        key={webviewKey}
        source={{ uri: url }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled={false}
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={false} // Allow audio to autoplay without manual interaction
        allowsInlineMediaPlayback={true}
        onError={() => setHasError(true)}
        onHttpError={(e) => {
          if (e.nativeEvent.statusCode >= 500) setHasError(true);
        }}
      />
      {/* Totem: Zona invisível no canto superior direito — segure 3s para reconfigurar */}
      {!IS_TV && <LongPressExit onExit={resetSettings} />}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  webview: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' },

  // Config screen
  configContainer: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#F8FAFC' },
  card: {
    backgroundColor: '#FFF', padding: 32, borderRadius: 24,
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1, shadowRadius: 20, elevation: 5,
  },
  cardTV: { maxWidth: 700, alignSelf: 'center', width: '100%' },
  title: { fontSize: 28, fontWeight: '900', color: '#1E293B', marginBottom: 32, textAlign: 'center' },
  titleTV: { fontSize: 36 },
  label: { fontSize: 16, fontWeight: '700', color: '#475569', marginBottom: 8 },
  labelTV: { fontSize: 22 },
  input: {
    backgroundColor: '#F1F5F9', borderWidth: 2, borderColor: '#E2E8F0',
    borderRadius: 16, padding: 16, fontSize: 18, color: '#0F172A', marginBottom: 24,
  },
  inputTV: { fontSize: 24, padding: 20 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 32 },
  modeButton: {
    flex: 1, padding: 16, borderRadius: 16, borderWidth: 2,
    borderColor: '#E2E8F0', backgroundColor: '#FFF', alignItems: 'center',
  },
  modeButtonActive: { borderColor: '#4F46E5', backgroundColor: '#EEF2FF' },
  modeText: { fontSize: 16, fontWeight: '700', color: '#64748B' },
  modeTextTV: { fontSize: 22 },
  modeTextActive: { color: '#4F46E5' },
  saveButton: { backgroundColor: '#4F46E5', padding: 20, borderRadius: 16, alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  saveButtonText: { color: '#FFF', fontSize: 18, fontWeight: '900' },
  saveButtonTextTV: { fontSize: 26 },
  tvHint: { marginTop: 20, textAlign: 'center', color: '#94A3B8', fontSize: 14 },

  // TV D-Pad Focus Visual Styles
  focusedBorder: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
    borderWidth: 2,
  },
  focusedSaveButton: {
    backgroundColor: '#4338CA',
    borderColor: '#F59E0B', // Highlight color (Amber/Gold) for maximum focus visibility
    borderWidth: 2,
  },

  // Error screen
  errorContainer: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
    backgroundColor: '#0F172A', padding: 40,
  },
  errorIcon: { fontSize: 64, marginBottom: 24 },
  errorTitle: { fontSize: 28, fontWeight: '900', color: '#F1F5F9', marginBottom: 12 },
  errorSubtitle: { fontSize: 16, color: '#94A3B8', textAlign: 'center', marginBottom: 12 },
  errorUrl: { fontSize: 14, color: '#4F46E5', marginBottom: 40, fontFamily: 'monospace' },
  retryButton: {
    backgroundColor: '#4F46E5', padding: 18, borderRadius: 16,
    width: '100%', alignItems: 'center', marginBottom: 12,
  },
  retryButtonText: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  reconfigureButton: {
    borderWidth: 2, borderColor: '#334155', padding: 18,
    borderRadius: 16, width: '100%', alignItems: 'center',
  },
  reconfigureButtonText: { color: '#94A3B8', fontSize: 16, fontWeight: '600' },

  // Long press exit (Totem)
  longPressArea: {
    position: 'absolute', top: 0, right: 0,
    width: 80, height: 6, overflow: 'hidden',
  },
  longPressTouchable: {
    position: 'absolute', top: 0, right: 0,
    width: 80, height: 80, backgroundColor: 'transparent',
  },
  longPressBar: {
    position: 'absolute', top: 0, left: 0,
    height: 6, backgroundColor: '#4F46E5', borderRadius: 3,
  },
});
