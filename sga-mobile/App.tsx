import React, { useState, useEffect, useRef, useCallback } from "react";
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
  BackHandler,
} from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useKeepAwake } from "expo-keep-awake";
import MediaManager, { MediaManagerRef } from "./MediaManager";

const IS_TV = Platform.isTV;

type AppMode = "totem-selection" | "display";

type ErrorScreenProps = {
  url: string;
  onRetry: () => void;
  onReconfigure: () => void;
};

// ─── Componente de Erro ───────────────────────────────────────────────────
function ErrorScreen({ url, onRetry, onReconfigure }: ErrorScreenProps) {
  return (
    <View style={styles.errorContainer}>
      <Text style={styles.errorIcon}>⚠️</Text>
      <Text style={styles.errorTitle}>Não foi possível conectar</Text>
      <Text style={styles.errorSubtitle}>
        Verifique se o servidor está rodando na rede local ou se há acesso à
        internet.
      </Text>
      <Text style={styles.errorUrl}>{url}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
        <Text style={styles.retryButtonText}>↺ Tentar Novamente</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.reconfigureButton}
        onPress={onReconfigure}
      >
        <Text style={styles.reconfigureButtonText}>⚙ Reconfigurar IP</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── Long Press Exit (Totem) ─────────────────────────────────────────
function LongPressExit({ onExit }: { onExit: () => void }) {
  const progress = useState(() => new Animated.Value(0))[0];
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
    Animated.timing(progress, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };

  return (
    <View style={styles.longPressArea}>
      <TouchableOpacity
        style={styles.longPressTouchable}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={1}
      >
        <Animated.View
          style={[
            styles.longPressBar,
            {
              width: progress.interpolate({
                inputRange: [0, 1],
                outputRange: ["0%", "100%"],
              }),
            },
          ]}
        />
      </TouchableOpacity>
    </View>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  useKeepAwake();

  const [isConfigured, setIsConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [webviewKey, setWebviewKey] = useState(0);
  const [serverIp, setServerIp] = useState("");
  const [mode, setMode] = useState<AppMode>("totem-selection");
  const [panelId, setPanelId] = useState("");
  const [focusedElement, setFocusedElement] = useState<string | null>(null);

  const mediaManagerRef = useRef<MediaManagerRef>(null);
  const webviewRef = useRef<WebView>(null);

  // ── Helper: Injeta evento corrigido na janela da Webview usando postMessage padrão do navegador ──
  const injectDuckingEvent = (eventName: "ducking_start" | "ducking_end") => {
    const jsCode = `
      (function() {
        var data = JSON.stringify({ type: "${eventName}" });
        window.dispatchEvent(new CustomEvent("${eventName}"));
        window.postMessage(data, "*");
      })();
      true;
    `;
    webviewRef.current?.injectJavaScript(jsCode);
  };

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === "speak" && data.text) {
        mediaManagerRef.current?.speak(data.text);
      }
    } catch (err) {
      console.warn("Erro ao processar mensagem da WebView:", err);
    }
  };

  const resetSettings = useCallback(async () => {
    await AsyncStorage.removeItem("@server_ip");
    await AsyncStorage.removeItem("@app_mode");
    await AsyncStorage.removeItem("@display_panel_id");
    setPanelId("");
    setHasError(false);
    setIsConfigured(false);
  }, []);

  useEffect(() => {
    const backAction = () => {
      if (isConfigured) {
        resetSettings();
        return true;
      }
      return false;
    };

    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      backAction,
    );
    return () => backHandler.remove();
  }, [isConfigured, resetSettings]);

  const loadSettings = useCallback(async () => {
    try {
      const savedIp = await AsyncStorage.getItem("@server_ip");
      const savedMode = await AsyncStorage.getItem("@app_mode");
      const savedPanelId = await AsyncStorage.getItem("@display_panel_id");
      if (savedIp && savedMode) {
        setServerIp(savedIp);
        setMode(savedMode === "display" ? "display" : "totem-selection");
        if (savedPanelId) setPanelId(savedPanelId);
        setIsConfigured(true);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSettings();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadSettings]);

  const saveSettings = async () => {
    if (!serverIp) return;
    await AsyncStorage.setItem("@server_ip", serverIp);
    await AsyncStorage.setItem("@app_mode", mode);
    if (mode === "display" && panelId) {
      await AsyncStorage.setItem("@display_panel_id", panelId);
    } else {
      await AsyncStorage.removeItem("@display_panel_id");
    }
    setHasError(false);
    setIsConfigured(true);
  };

  if (loading)
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );

  if (!isConfigured) {
    return (
      <View style={styles.configContainer}>
        <StatusBar backgroundColor="#F8FAFC" barStyle="dark-content" />
        <View style={[styles.card, IS_TV && styles.cardTV]}>
          <Text style={[styles.title, IS_TV && styles.titleTV]}>
            Configuração SGA
          </Text>
          <Text style={[styles.label, IS_TV && styles.labelTV]}>
            IP do Servidor:
          </Text>
          <TextInput
            style={[
              styles.input,
              IS_TV && styles.inputTV,
              focusedElement === "ip-input" && styles.focusedBorder,
            ]}
            value={serverIp}
            onChangeText={setServerIp}
            placeholder="Ex: 192.168.1.100:5173"
            keyboardType="default"
            onFocus={() => setFocusedElement("ip-input")}
            onBlur={() => setFocusedElement(null)}
          />
          <View style={styles.row}>
            <TouchableOpacity
              style={[
                styles.modeButton,
                mode === "totem-selection" && styles.modeButtonActive,
                focusedElement === "btn-totem" && styles.focusedBorder,
              ]}
              onPress={() => setMode("totem-selection")}
              onFocus={() => setFocusedElement("btn-totem")}
            >
              <Text
                style={[
                  styles.modeText,
                  mode === "totem-selection" && styles.modeTextActive,
                ]}
              >
                🖥 Totem
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.modeButton,
                mode === "display" && styles.modeButtonActive,
                focusedElement === "btn-display" && styles.focusedBorder,
              ]}
              onPress={() => setMode("display")}
              onFocus={() => setFocusedElement("btn-display")}
            >
              <Text
                style={[
                  styles.modeText,
                  mode === "display" && styles.modeTextActive,
                ]}
              >
                📺 Display
              </Text>
            </TouchableOpacity>
          </View>

          {mode === "display" && (
            <View style={{ marginBottom: 24 }}>
              <Text style={[styles.label, IS_TV && styles.labelTV]}>
                ID do Painel (Opcional):
              </Text>
              <TextInput
                style={[
                  styles.input,
                  IS_TV && styles.inputTV,
                  focusedElement === "panel-input" && styles.focusedBorder,
                ]}
                value={panelId}
                onChangeText={setPanelId}
                placeholder="Ex: 1 (Vazio para ver a lista)"
                keyboardType="numeric"
                onFocus={() => setFocusedElement("panel-input")}
                onBlur={() => setFocusedElement(null)}
              />
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.saveButton,
              focusedElement === "btn-save" && styles.focusedSaveButton,
            ]}
            onPress={saveSettings}
            onFocus={() => setFocusedElement("btn-save")}
          >
            <Text style={styles.saveButtonText}>INICIAR SISTEMA</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const urlPath = mode === "display" && panelId ? `display/${panelId}` : mode;
  const url = `${serverIp.startsWith("http") ? serverIp : `http://${serverIp}`}/${urlPath}?webview=true`;

  return (
    <View style={styles.container}>
      <StatusBar hidden />
      <MediaManager
        ref={mediaManagerRef}
        onSpeechStart={() => injectDuckingEvent("ducking_start")}
        onSpeechEnd={() => injectDuckingEvent("ducking_end")}
      />
      <WebView
        ref={webviewRef}
        key={webviewKey}
        source={{ uri: url }}
        style={styles.webview}
        originWhitelist={["*"]}
        mixedContentMode="always"
        javaScriptEnabled={true}
        domStorageEnabled={true}
        androidLayerType="hardware"
        allowsFullscreenVideo={false} // Mantém o vídeo rigidamente preso ao layout do painel
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback={true}
        // UserAgent padrão na TV para evitar o player pesado de desktop do YouTube e bloqueios
        userAgent={
          IS_TV
            ? undefined
            : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
        }
        startInLoadingState={true}
        renderLoading={() => (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#4F46E5" />
          </View>
        )}
        renderError={(errorDomain) => (
          <View style={styles.errorOverlay}>
            <Text style={styles.errorTitle}>Erro de Comunicação</Text>
            <Text style={styles.errorSubtitle}>{errorDomain}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => {
                setHasError(false);
                setWebviewKey((k) => k + 1);
              }}
            >
              <Text style={styles.retryButtonText}>Tentar Novamente</Text>
            </TouchableOpacity>
          </View>
        )}
        onMessage={handleMessage}
        onError={({ nativeEvent }) => {
          // TVs disparam erros menores de certificado local.
          // Logamos o erro no console em vez de matar a tela de senhas.
          console.warn("WebView Nativa onError:", nativeEvent.description);
        }}
        onHttpError={({ nativeEvent }) => {
          // Filtramos apenas erros fatais de carregamento do app (como o servidor cair).
          // Erros da API do clima (404/500 externo) ou do YouTube não quebram mais a tela.
          console.warn("WebView HTTP error:", nativeEvent.statusCode);
          if (
            nativeEvent.statusCode === 404 ||
            nativeEvent.statusCode === 502
          ) {
            setHasError(true);
          }
        }}
      />
      {hasError && (
        <View style={styles.errorOverlay}>
          <ErrorScreen
            url={url}
            onRetry={() => {
              setHasError(false);
              setWebviewKey((k) => k + 1);
            }}
            onReconfigure={resetSettings}
          />
        </View>
      )}
      {!IS_TV && <LongPressExit onExit={resetSettings} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  webview: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  configContainer: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#F8FAFC",
  },
  card: {
    backgroundColor: "#FFF",
    padding: 32,
    borderRadius: 24,
    elevation: 5,
  },
  cardTV: { maxWidth: 800, alignSelf: "center", width: "100%" },
  title: {
    fontSize: 28,
    fontWeight: "900",
    color: "#1E293B",
    marginBottom: 32,
    textAlign: "center",
  },
  titleTV: { fontSize: 42 },
  label: { fontSize: 16, fontWeight: "700", color: "#475569", marginBottom: 8 },
  labelTV: { fontSize: 24 },
  input: {
    backgroundColor: "#F1F5F9",
    borderWidth: 2,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 16,
    fontSize: 18,
    marginBottom: 24,
  },
  inputTV: { fontSize: 28, padding: 24 },
  row: { flexDirection: "row", gap: 12, marginBottom: 32 },
  modeButton: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#E2E8F0",
    alignItems: "center",
  },
  modeButtonActive: { borderColor: "#4F46E5", backgroundColor: "#EEF2FF" },
  modeText: { fontSize: 16, fontWeight: "700", color: "#64748B" },
  modeTextActive: { color: "#4F46E5" },
  saveButton: {
    backgroundColor: "#4F46E5",
    padding: 20,
    borderRadius: 16,
    alignItems: "center",
  },
  saveButtonText: { color: "#FFF", fontSize: 18, fontWeight: "900" },
  focusedBorder: { borderColor: "#4F46E5", borderWidth: 3 },
  focusedSaveButton: {
    backgroundColor: "#4338CA",
    borderColor: "#F59E0B",
    borderWidth: 3,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0F172A",
    padding: 40,
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15,23,42,0.95)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    zIndex: 10,
  },
  errorIcon: { fontSize: 64, marginBottom: 24 },
  errorTitle: {
    fontSize: 28,
    fontWeight: "900",
    color: "#F1F5F9",
    marginBottom: 12,
  },
  errorSubtitle: {
    fontSize: 16,
    color: "#94A3B8",
    textAlign: "center",
    marginBottom: 12,
  },
  errorUrl: { fontSize: 14, color: "#4F46E5", marginBottom: 40 },
  retryButton: {
    backgroundColor: "#4F46E5",
    padding: 18,
    borderRadius: 16,
    width: "100%",
    alignItems: "center",
    marginBottom: 12,
  },
  retryButtonText: { color: "#FFF", fontSize: 18, fontWeight: "700" },
  reconfigureButton: {
    borderWidth: 2,
    borderColor: "#334155",
    padding: 18,
    borderRadius: 16,
    width: "100%",
    alignItems: "center",
  },
  reconfigureButtonText: { color: "#94A3B8", fontSize: 16, fontWeight: "600" },
  longPressArea: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 100,
    height: 8,
  },
  longPressTouchable: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 100,
    height: 100,
  },
  longPressBar: {
    position: "absolute",
    top: 0,
    left: 0,
    height: 6,
    backgroundColor: "#4F46E5",
    borderRadius: 3,
  },
});
