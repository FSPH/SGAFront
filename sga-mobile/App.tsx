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
  // Trocamos useTVEventHandler pelo BackHandler (Universal para Android/TV)
  BackHandler,
} from 'react-native';
import { WebView } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';

const IS_TV = Platform.isTV;

// ─── Componente de Erro ───────────────────────────────────────────────────
function ErrorScreen({ url, onRetry, onReconfigure }: any) {
  return (
    <View style={styles.errorContainer}>
      <Text style={styles.errorIcon}>⚠️</Text>
      <Text style={styles.errorTitle}>Não foi possível conectar</Text>
      <Text style={styles.errorSubtitle}>Verifique se o servidor está rodando na rede.</Text>
      <Text style={styles.errorUrl}>{url}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
        <Text style={styles.retryButtonText}>↺ Tentar Novamente</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.reconfigureButton} onPress={onReconfigure}>
        <Text style={styles.reconfigureButtonText}>⚙ Reconfigurar IP</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── Long Press Exit (Totem) ─────────────────────────────────────────
function LongPressExit({ onExit }: { onExit: () => void }) {
  const progress = useRef(new Animated.Value(0)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  const handlePressIn = () => {
    animRef.current = Animated.timing(progress, { toValue: 1, duration: 3000, useNativeDriver: false });
    animRef.current.start(({ finished }) => { if (finished) onExit(); });
  };
  const handlePressOut = () => {
    animRef.current?.stop();
    Animated.timing(progress, { toValue: 0, duration: 200, useNativeDriver: false }).start();
  };

  return (
    <View style={styles.longPressArea}>
      <TouchableOpacity style={styles.longPressTouchable} onPressIn={handlePressIn} onPressOut={handlePressOut} activeOpacity={1}>
        <Animated.View style={[styles.longPressBar, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      </TouchableOpacity>
    </View>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [isConfigured, setIsConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [webviewKey, setWebviewKey] = useState(0);
  const [serverIp, setServerIp] = useState('');
  const [mode, setMode] = useState<'totem-selection' | 'display'>('totem-selection');
  const [focusedElement, setFocusedElement] = useState<string | null>(null);

  // ── FUNÇÃO DE RESET ──
  const resetSettings = useCallback(async () => {
    await AsyncStorage.removeItem('@server_ip');
    await AsyncStorage.removeItem('@app_mode');
    setHasError(false);
    setIsConfigured(false);
  }, []);

  // ── CORREÇÃO: Listener Universal para Botão Voltar (Android e Android TV) ──
  useEffect(() => {
    const backAction = () => {
      // Se estiver na tela do sistema (WebView aberta), volta para config
      if (isConfigured) {
        resetSettings();
        return true; // Bloqueia a saída do app
      }
      return false; // Deixa o Android fechar o app se estiver na tela de config
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [isConfigured, resetSettings]);

  useEffect(() => { loadSettings(); }, []);

  const loadSettings = async () => {
    try {
      const savedIp = await AsyncStorage.getItem('@server_ip');
      const savedMode = await AsyncStorage.getItem('@app_mode');
      if (savedIp && savedMode) {
        setServerIp(savedIp);
        setMode(savedMode as any);
        setIsConfigured(true);
      }
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  const saveSettings = async () => {
    if (!serverIp) return;
    await AsyncStorage.setItem('@server_ip', serverIp);
    await AsyncStorage.setItem('@app_mode', mode);
    setHasError(false);
    setIsConfigured(true);
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#4F46E5" /></View>;

  if (!isConfigured) {
    return (
      <View style={styles.configContainer}>
        <StatusBar backgroundColor="#F8FAFC" barStyle="dark-content" />
        <View style={[styles.card, IS_TV && styles.cardTV]}>
          <Text style={[styles.title, IS_TV && styles.titleTV]}>Configuração SGA</Text>
          <Text style={[styles.label, IS_TV && styles.labelTV]}>IP do Servidor:</Text>
          <TextInput
            style={[styles.input, IS_TV && styles.inputTV, focusedElement === 'ip-input' && styles.focusedBorder]}
            value={serverIp}
            onChangeText={setServerIp}
            placeholder="Ex: 192.168.1.100:5173"
            keyboardType="default"
            onFocus={() => setFocusedElement('ip-input')}
            onBlur={() => setFocusedElement(null)}
          />
          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.modeButton, mode === 'totem-selection' && styles.modeButtonActive, focusedElement === 'btn-totem' && styles.focusedBorder]}
              onPress={() => setMode('totem-selection')}
              onFocus={() => setFocusedElement('btn-totem')}
            >
              <Text style={[styles.modeText, mode === 'totem-selection' && styles.modeTextActive]}>🖥 Totem</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeButton, mode === 'display' && styles.modeButtonActive, focusedElement === 'btn-display' && styles.focusedBorder]}
              onPress={() => setMode('display')}
              onFocus={() => setFocusedElement('btn-display')}
            >
              <Text style={[styles.modeText, mode === 'display' && styles.modeTextActive]}>📺 Display</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={[styles.saveButton, focusedElement === 'btn-save' && styles.focusedSaveButton]}
            onPress={saveSettings}
            onFocus={() => setFocusedElement('btn-save')}
          >
            <Text style={styles.saveButtonText}>INICIAR SISTEMA</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const url = `${serverIp.startsWith('http') ? serverIp : `http://${serverIp}`}/${mode}`;

  return (
    <View style={styles.container}>
      <StatusBar hidden />
      <WebView
        key={webviewKey}
        source={{ uri: url }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback={true}
        onError={() => setHasError(true)}
      />
      {hasError && <ErrorScreen url={url} onRetry={() => { setHasError(false); setWebviewKey(k => k + 1); }} onReconfigure={resetSettings} />}
      {!IS_TV && <LongPressExit onExit={resetSettings} />}
    </View>
  );
}

// ... (Styles permanecem os mesmos)
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  webview: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' },
  configContainer: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#F8FAFC' },
  card: { backgroundColor: '#FFF', padding: 32, borderRadius: 24, elevation: 5 },
  cardTV: { maxWidth: 800, alignSelf: 'center', width: '100%' },
  title: { fontSize: 28, fontWeight: '900', color: '#1E293B', marginBottom: 32, textAlign: 'center' },
  titleTV: { fontSize: 42 },
  label: { fontSize: 16, fontWeight: '700', color: '#475569', marginBottom: 8 },
  labelTV: { fontSize: 24 },
  input: { backgroundColor: '#F1F5F9', borderWidth: 2, borderColor: '#E2E8F0', borderRadius: 16, padding: 16, fontSize: 18, marginBottom: 24 },
  inputTV: { fontSize: 28, padding: 24 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 32 },
  modeButton: { flex: 1, padding: 16, borderRadius: 16, borderWidth: 2, borderColor: '#E2E8F0', alignItems: 'center' },
  modeButtonActive: { borderColor: '#4F46E5', backgroundColor: '#EEF2FF' },
  modeText: { fontSize: 16, fontWeight: '700', color: '#64748B' },
  modeTextActive: { color: '#4F46E5' },
  saveButton: { backgroundColor: '#4F46E5', padding: 20, borderRadius: 16, alignItems: 'center' },
  saveButtonText: { color: '#FFF', fontSize: 18, fontWeight: '900' },
  focusedBorder: { borderColor: '#4F46E5', borderWidth: 3 },
  focusedSaveButton: { backgroundColor: '#4338CA', borderColor: '#F59E0B', borderWidth: 3 },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0F172A', padding: 40 },
  errorIcon: { fontSize: 64, marginBottom: 24 },
  errorTitle: { fontSize: 28, fontWeight: '900', color: '#F1F5F9', marginBottom: 12 },
  errorSubtitle: { fontSize: 16, color: '#94A3B8', textAlign: 'center', marginBottom: 12 },
  errorUrl: { fontSize: 14, color: '#4F46E5', marginBottom: 40 },
  retryButton: { backgroundColor: '#4F46E5', padding: 18, borderRadius: 16, width: '100%', alignItems: 'center', marginBottom: 12 },
  retryButtonText: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  reconfigureButton: { borderWidth: 2, borderColor: '#334155', padding: 18, borderRadius: 16, width: '100%', alignItems: 'center' },
  reconfigureButtonText: { color: '#94A3B8', fontSize: 16, fontWeight: '600' },
  longPressArea: { position: 'absolute', top: 0, right: 0, width: 100, height: 8 },
  longPressTouchable: { position: 'absolute', top: 0, right: 0, width: 100, height: 100 },
  longPressBar: { position: 'absolute', top: 0, left: 0, height: 6, backgroundColor: '#4F46E5', borderRadius: 3 },
});