import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  Platform,
  Animated,
  BackHandler,
  ScrollView,
} from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useKeepAwake } from "expo-keep-awake";
import MediaManager, { MediaManagerRef } from "./MediaManager";

const IS_TV = Platform.isTV;

// Variáveis de ambiente fixas configuradas no arquivo .env
const APP_URL = process.env.EXPO_PUBLIC_APP_URL || "http://172.23.84.109:5173";
const API_URL = process.env.EXPO_PUBLIC_API_URL || "http://172.23.84.109:3001";

type AppMode = "totem-selection" | "display";

interface DisplayPanel {
  id: number;
  name: string;
  media_type: string;
}

// ─── Componente de Erro ───────────────────────────────────────────────────
function ErrorScreen({ url, onRetry, onReconfigure }: { url: string; onRetry: () => void; onReconfigure: () => void }) {
  return (
    <View style={styles.errorContainer}>
      <Text style={styles.errorIcon}>⚠️</Text>
      <Text style={styles.errorTitle}>Não foi possível conectar</Text>
      <Text style={styles.errorSubtitle}>
        Verifique se o servidor está rodando na rede local ou se há acesso à internet.
      </Text>
      <Text style={styles.errorUrl}>{url}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
        <Text style={styles.retryButtonText}>↺ Tentar Novamente</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.reconfigureButton} onPress={onReconfigure}>
        <Text style={styles.reconfigureButtonText}>⚙ Reconfigurar</Text>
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
            { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) },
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
  
  const [mode, setMode] = useState<AppMode | null>(null);
  const [panelId, setPanelId] = useState("");
  
  const [panels, setPanels] = useState<DisplayPanel[]>([]);
  const [loadingPanels, setLoadingPanels] = useState(false);
  const [focusedElement, setFocusedElement] = useState<string | null>(null);

  const mediaManagerRef = useRef<MediaManagerRef>(null);
  const webviewRef = useRef<WebView>(null);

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
    await AsyncStorage.removeItem("@app_mode");
    await AsyncStorage.removeItem("@display_panel_id");
    setPanelId("");
    setMode(null);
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
    const backHandler = BackHandler.addEventListener("hardwareBackPress", backAction);
    return () => backHandler.remove();
  }, [isConfigured, resetSettings]);

  const loadSettings = useCallback(async () => {
    try {
      const savedMode = await AsyncStorage.getItem("@app_mode");
      const savedPanelId = await AsyncStorage.getItem("@display_panel_id");
      
      if (savedMode) {
        setMode(savedMode as AppMode);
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
    loadSettings();
  }, [loadSettings]);

  const fetchPanels = async () => {
    setLoadingPanels(true);
    try {
      // Rota pública — não exige autenticação JWT
      const response = await fetch(`${API_URL}/api/display/panels`);
      if (response.ok) {
        const data = await response.json();
        setPanels(data);
      } else {
        console.warn("Falha ao buscar painéis. Status:", response.status);
      }
    } catch (err) {
      console.error("Erro na requisição de painéis:", err);
    } finally {
      setLoadingPanels(false);
    }
  };

  const selectTotemMode = async () => {
    await AsyncStorage.setItem("@app_mode", "totem-selection");
    setMode("totem-selection");
    setIsConfigured(true);
  };

  const selectDisplayMode = () => {
    setMode("display");
    fetchPanels();
  };

  const choosePanel = async (id: number) => {
    await AsyncStorage.setItem("@app_mode", "display");
    await AsyncStorage.setItem("@display_panel_id", id.toString());
    setPanelId(id.toString());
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
            {mode === "display" ? "Selecione o Painel" : "Selecione o Modo"}
          </Text>

          {mode !== "display" ? (
            <View style={styles.modeSelectionRow}>
              <TouchableOpacity
                style={[
                  styles.bigModeCard,
                  focusedElement === "btn-totem" && styles.focusedBorder,
                ]}
                onPress={selectTotemMode}
                onFocus={() => setFocusedElement("btn-totem")}
              >
                <Text style={styles.bigModeIcon}>🖥</Text>
                <Text style={styles.bigModeText}>Totem</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.bigModeCard,
                  focusedElement === "btn-display" && styles.focusedBorder,
                ]}
                onPress={selectDisplayMode}
                onFocus={() => setFocusedElement("btn-display")}
              >
                <Text style={styles.bigModeIcon}>📺</Text>
                <Text style={styles.bigModeText}>Display</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.panelsContainer}>
              {loadingPanels ? (
                <ActivityIndicator size="large" color="#10B981" />
              ) : panels.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                  {panels.map((panel) => (
                    <TouchableOpacity
                      key={panel.id}
                      style={[
                        styles.panelCard,
                        focusedElement === `panel-${panel.id}` && styles.focusedPanelCard,
                      ]}
                      onPress={() => choosePanel(panel.id)}
                      onFocus={() => setFocusedElement(`panel-${panel.id}`)}
                    >
                      <View style={styles.panelIconWrapper}>
                        <Text style={styles.panelIcon}>📺</Text>
                      </View>
                      <Text style={styles.panelName} numberOfLines={2}>{panel.name}</Text>
                      <View style={styles.panelBadge}>
                        <Text style={styles.panelBadgeText}>ID: {panel.id}</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>Nenhum painel encontrado no servidor.</Text>
                  <TouchableOpacity 
                    style={[styles.retryButton, { marginTop: 20 }]} 
                    onPress={fetchPanels}
                  >
                    <Text style={styles.retryButtonText}>Tentar Novamente</Text>
                  </TouchableOpacity>
                </View>
              )}
              
              <TouchableOpacity
                style={[
                  styles.backButton,
                  focusedElement === "btn-back" && styles.focusedBorder,
                ]}
                onPress={() => setMode(null)}
                onFocus={() => setFocusedElement("btn-back")}
              >
                <Text style={styles.backButtonText}>⬅ Voltar</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    );
  }

  // Define a URL final a ser carregada no WebView
  const urlPath = mode === "display" && panelId ? `display/${panelId}` : 'totem';
  const url = `${APP_URL}/${urlPath}?webview=true`;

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
        allowsFullscreenVideo={false}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback={true}
        userAgent={IS_TV ? undefined : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"}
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
          console.warn("WebView Nativa onError:", nativeEvent.description);
        }}
        onHttpError={({ nativeEvent }) => {
          console.warn("WebView HTTP error:", nativeEvent.statusCode);
          if (nativeEvent.statusCode === 404 || nativeEvent.statusCode === 502) {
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
  cardTV: { maxWidth: 900, alignSelf: "center", width: "100%", padding: 48 },
  title: {
    fontSize: 28,
    fontWeight: "900",
    color: "#1E293B",
    marginBottom: 32,
    textAlign: "center",
  },
  titleTV: { fontSize: 48, marginBottom: 48 },
  
  modeSelectionRow: {
    flexDirection: "row",
    gap: 24,
    justifyContent: "center",
  },
  bigModeCard: {
    backgroundColor: "#F1F5F9",
    borderRadius: 24,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    width: 200,
    height: 200,
    borderWidth: 4,
    borderColor: "transparent",
  },
  bigModeIcon: { fontSize: 64, marginBottom: 16 },
  bigModeText: { fontSize: 24, fontWeight: "800", color: "#334155" },
  
  panelsContainer: {
    minHeight: 250,
    justifyContent: "center",
  },
  scrollContent: {
    gap: 24,
    paddingHorizontal: 10,
    paddingVertical: 20,
  },
  panelCard: {
    backgroundColor: "#FFF",
    borderRadius: 20,
    padding: 24,
    width: 220,
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  focusedPanelCard: {
    borderColor: "#10B981",
    backgroundColor: "#ECFDF5",
    transform: [{ scale: 1.05 }],
  },
  panelIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  panelIcon: { fontSize: 32 },
  panelName: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1E293B",
    textAlign: "center",
    marginBottom: 12,
  },
  panelBadge: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
  },
  panelBadgeText: { fontSize: 14, fontWeight: "bold", color: "#64748B" },
  
  emptyContainer: {
    alignItems: "center",
    padding: 40,
  },
  emptyText: {
    fontSize: 20,
    color: "#64748B",
    textAlign: "center",
  },
  
  backButton: {
    marginTop: 40,
    padding: 16,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    alignSelf: "center",
    borderWidth: 3,
    borderColor: "transparent",
    minWidth: 150,
    alignItems: "center",
  },
  backButtonText: { fontSize: 18, fontWeight: "bold", color: "#475569" },
  
  focusedBorder: { borderColor: "#4F46E5", borderWidth: 4 },
  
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
  errorTitle: { fontSize: 28, fontWeight: "900", color: "#F1F5F9", marginBottom: 12 },
  errorSubtitle: { fontSize: 16, color: "#94A3B8", textAlign: "center", marginBottom: 12 },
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
  
  longPressArea: { position: "absolute", top: 0, right: 0, width: 100, height: 8 },
  longPressTouchable: { position: "absolute", top: 0, right: 0, width: 100, height: 100 },
  longPressBar: { position: "absolute", top: 0, left: 0, height: 6, backgroundColor: "#4F46E5", borderRadius: 3 },
});
