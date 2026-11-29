/*
 * S.E.N.S.E. ESP32 Firmware v1.1.0
 * Smart Resource & Energy Network System for Efficiency
 * 
 * Hardware: ESP32 DevKit
 * Sensors: PIR (GPIO25), ACS712 Current Sensor (GPIO34)
 * Actuators: 8-Channel Relay Module (GPIO15=Fan, GPIO18=Pump-RESERVED, GPIO19=Valve-RESERVED)
 * Power: 12V DC adapter → HW-045 buck converter → 5V for ESP32 + Relay module
 * 
 * Features:
 * - Local PIR-based automatic fan control (AUTO mode)
 * - ACS712 current monitoring with anomaly detection & protection
 * - Manual override with configurable timeout (MANUAL mode)
 * - MQTT over TLS cloud communication
 * - Command/acknowledgement protocol with correlation IDs
 * - Heartbeat and telemetry publishing
 * - Safe startup and fail-safe behavior
 * - Watchdog-friendly non-blocking loop
 * - Local fallback operation during cloud outage
 * 
 * Hardware Connections:
 * - PIR OUT → GPIO25
 * - ACS712 VOUT → GPIO34 (through voltage divider: 10k/20k for 0-3.3V)
 * - Relay 1 IN → GPIO15 (Fan)
 * - Relay 2 IN → GPIO18 (Pump - RESERVED, not connected)
 * - Relay 3 IN → GPIO19 (Valve - RESERVED, not connected)
 * - Relay VCC → 5V (from buck converter)
 * - Relay GND → GND (common ground)
 * - PIR VCC → 3.3V, PIR GND → GND
 * - ACS712 VCC → 5V, ACS712 GND → GND
 * 
 * Protocol Version: 1.1.0
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <WiFiClientSecure.h>

// Include configuration (copy ESP32_config.example.h to config.h and edit)
#include "config.h"

// ──────────────────────────────────────────────────────────────
// DEVICE CONFIGURATION (mirrors backend DeviceConfig)
// Uses values from config.h
// ──────────────────────────────────────────────────────────────

struct FanConfig {
  unsigned long pirTimeoutMs = FAN_PIR_TIMEOUT_MS;
  bool defaultModeAuto = FAN_DEFAULT_MODE_AUTO;
  bool currentProtectionEnabled = FAN_CURRENT_PROTECTION_ENABLED;
  float currentThresholdAmps = FAN_CURRENT_THRESHOLD_AMPS;
  unsigned long shutdownDelayMs = FAN_SHUTDOWN_DELAY_MS;
  float calibrationFactor = ACS712_CALIBRATION_FACTOR;
  float offsetVoltage = ACS712_OFFSET_VOLTAGE;
} fanConfig;

struct PumpConfig {
  unsigned long maxRunDurationMs = PUMP_MAX_RUN_DURATION_MS;
  bool safeStartupPolicyOff = PUMP_SAFE_STARTUP_OFF;
} pumpConfig;

struct ValveConfig {
  bool connected = VALVE_CONNECTED;
  String note = "Future hardware - 24V solenoid valve not connected in current prototype";
} valveConfig;

struct PIRConfig {
  unsigned long debounceMs = PIR_DEBOUNCE_MS;
} pirConfig;

struct CurrentSensorConfig {
  int samplesPerReading = CURRENT_SAMPLES_PER_READING;
  unsigned long sampleIntervalMs = CURRENT_SAMPLE_INTERVAL_MS;
  float anomalyThresholdAmps = CURRENT_ANOMALY_THRESHOLD_AMPS;
  int adcResolution = 4095;
  float referenceVoltage = 3.3;
} currentConfig;

struct NetworkConfig {
  unsigned long heartbeatIntervalMs = HEARTBEAT_INTERVAL_MS;
  unsigned long commandTimeoutMs = COMMAND_TIMEOUT_MS;
  unsigned long telemetryIntervalMs = TELEMETRY_INTERVAL_MS;
  unsigned long reconnectIntervalMs = RECONNECT_INTERVAL_MS;
} netConfig;

// ──────────────────────────────────────────────────────────────
// RUNTIME STATE
// ──────────────────────────────────────────────────────────────

enum FanMode { MODE_AUTO, MODE_MANUAL };
enum RelayState { RELAY_OFF, RELAY_ON };

struct FanState {
  FanMode mode = MODE_AUTO;
  RelayState relayState = RELAY_OFF;
  bool motionDetected = false;
  unsigned long lastMotionTime = 0;
  unsigned long manualOverrideExpires = 0;
  bool currentAnomaly = false;
  unsigned long anomalyDetectedTime = 0;
  bool protectionTriggered = false;
} fanState;

struct PumpState {
  RelayState relayState = RELAY_OFF;
  unsigned long runExpires = 0;
  bool commandPending = false;
} pumpState;

struct ValveState {
  RelayState relayState = RELAY_OFF;
  bool connected = false;
} valveState;

struct SystemState {
  unsigned long bootTime = 0;
  unsigned long lastTelemetry = 0;
  unsigned long lastHeartbeat = 0;
  unsigned long lastMqttReconnect = 0;
  unsigned long wifiReconnectAttempts = 0;
  int wifiRssi = 0;
  bool wifiConnected = false;
  bool mqttConnected = false;
  bool cloudRegistered = false;
} sysState;

// ──────────────────────────────────────────────────────────────
// MQTT TOPICS (matching backend buildMqttTopics)
// ──────────────────────────────────────────────────────────────

const String TOPIC_BASE = "sense/" + String(BUILDING_ID) + "/" + String(DEVICE_ID);
const String TOPIC_TELEMETRY = TOPIC_BASE + "/telemetry";
const String TOPIC_COMMANDS = TOPIC_BASE + "/commands";
const String TOPIC_ACKS = TOPIC_BASE + "/acks";
const String TOPIC_HEARTBEAT = TOPIC_BASE + "/heartbeat";
const String TOPIC_STATUS = TOPIC_BASE + "/status";
const String TOPIC_CONFIG = TOPIC_BASE + "/config";

const String PROTOCOL_VERSION = "1.1.0";

// ──────────────────────────────────────────────────────────────
// NETWORK & MQTT OBJECTS
// ──────────────────────────────────────────────────────────────

WiFiClientSecure wifiClient;
PubSubClient mqttClient(wifiClient);

// ──────────────────────────────────────────────────────────────
// HELPER FUNCTIONS
// ──────────────────────────────────────────────────────────────

inline void setRelay(int pin, RelayState state) {
  if (RELAY_ACTIVE_HIGH) {
    digitalWrite(pin, state == RELAY_ON ? HIGH : LOW);
  } else {
    digitalWrite(pin, state == RELAY_ON ? LOW : HIGH);
  }
}

inline RelayState getRelay(int pin) {
  if (RELAY_ACTIVE_HIGH) {
    return digitalRead(pin) == HIGH ? RELAY_ON : RELAY_OFF;
  } else {
    return digitalRead(pin) == LOW ? RELAY_ON : RELAY_OFF;
  }
}

String getRelayStateStr(RelayState state) {
  return state == RELAY_ON ? "on" : "off";
}

String getFanModeStr(FanMode mode) {
  return mode == MODE_AUTO ? "auto" : "manual";
}

unsigned long getUptimeSeconds() {
  return (millis() - sysState.bootTime) / 1000;
}

String getTimestamp() {
  // ISO8601 format - in production use NTP
  unsigned long uptime = getUptimeSeconds();
  unsigned long hours = uptime / 3600;
  unsigned long minutes = (uptime % 3600) / 60;
  unsigned long seconds = uptime % 60;
  char buf[32];
  snprintf(buf, sizeof(buf), "2026-01-01T%02lu:%02lu:%02luZ", hours, minutes, seconds);
  return String(buf);
}

// ──────────────────────────────────────────────────────────────
// CURRENT SENSOR READING
// ──────────────────────────────────────────────────────────────

struct CurrentReading {
  int rawAdc;
  float voltage;
  float currentAmps;
  bool calibrated;
  bool anomaly;
};

CurrentReading readCurrentSensor() {
  long sum = 0;
  for (int i = 0; i < currentConfig.samplesPerReading; i++) {
    sum += analogRead(CURRENT_PIN);
    delay(currentConfig.sampleIntervalMs);
  }
  int rawAdc = sum / currentConfig.samplesPerReading;
  
  float voltage = (rawAdc * currentConfig.referenceVoltage) / currentConfig.adcResolution;
  
  float currentAmps = 0;
  bool calibrated = false;
  
  if (fanConfig.calibrationFactor > 0) {
    currentAmps = fabs(voltage - fanConfig.offsetVoltage) / fanConfig.calibrationFactor;
    calibrated = true;
  }
  
  bool anomaly = calibrated && (currentAmps > currentConfig.anomalyThresholdAmps);
  
  return { rawAdc, voltage, currentAmps, calibrated, anomaly };
}

// ──────────────────────────────────────────────────────────────
// PIR HANDLING
// ──────────────────────────────────────────────────────────────

void handlePIR() {
  int pirValue = digitalRead(PIR_PIN);
  bool motionNow = (pirValue == HIGH);
  unsigned long now = millis();
  
  // Debounce
  static unsigned long lastPirChange = 0;
  if (motionNow != fanState.motionDetected && (now - lastPirChange) >= pirConfig.debounceMs) {
    lastPirChange = now;
    if (motionNow && !fanState.motionDetected) {
      fanState.motionDetected = true;
      fanState.lastMotionTime = now;
      Serial.println("[PIR] Motion detected");
    } else if (!motionNow && fanState.motionDetected) {
      // Motion ended, start timeout
      fanState.motionDetected = false;
      Serial.println("[PIR] Motion ended, timeout started");
    }
  }
  
  // In AUTO mode, handle fan based on PIR
  if (fanState.mode == MODE_AUTO && !fanState.protectionTriggered) {
    bool shouldRun = false;
    
    if (fanState.motionDetected) {
      shouldRun = true;
    } else if (now - fanState.lastMotionTime < fanConfig.pirTimeoutMs) {
      shouldRun = true;  // Within timeout
    }
    
    if (shouldRun && fanState.relayState == RELAY_OFF) {
      setRelay(RELAY_FAN_PIN, RELAY_ON);
      fanState.relayState = RELAY_ON;
      Serial.println("[FAN] Auto ON (motion/timeout)");
    } else if (!shouldRun && fanState.relayState == RELAY_ON) {
      setRelay(RELAY_FAN_PIN, RELAY_OFF);
      fanState.relayState = RELAY_OFF;
      Serial.println("[FAN] Auto OFF (timeout expired)");
    }
  }
  
  // Handle manual override expiry
  if (fanState.mode == MODE_MANUAL && fanState.manualOverrideExpires > 0) {
    if (now >= fanState.manualOverrideExpires) {
      fanState.mode = MODE_AUTO;
      fanState.manualOverrideExpires = 0;
      Serial.println("[FAN] Manual override expired, returning to AUTO");
    }
  }
}

// ──────────────────────────────────────────────────────────────
// CURRENT PROTECTION
// ──────────────────────────────────────────────────────────────

void handleCurrentProtection(CurrentReading reading) {
  if (!fanConfig.currentProtectionEnabled) return;
  if (!reading.calibrated) return;  // Only protect if calibrated
  
  unsigned long now = millis();
  
  if (reading.anomaly) {
    if (!fanState.currentAnomaly) {
      fanState.currentAnomaly = true;
      fanState.anomalyDetectedTime = now;
      Serial.printf("[CURRENT] ANOMALY: %.3f A > %.3f A threshold\n", 
                    reading.currentAmps, currentConfig.anomalyThresholdAmps);
    }
    
    // Check if shutdown delay has passed
    if (!fanState.protectionTriggered && 
        (now - fanState.anomalyDetectedTime >= fanConfig.shutdownDelayMs)) {
      fanState.protectionTriggered = true;
      if (fanState.relayState == RELAY_ON) {
        setRelay(RELAY_FAN_PIN, RELAY_OFF);
        fanState.relayState = RELAY_OFF;
        Serial.println("[PROTECTION] Fan shut down due to current anomaly");
      }
    }
  } else {
    // Current normal - reset anomaly state
    if (fanState.currentAnomaly) {
      fanState.currentAnomaly = false;
      Serial.println("[CURRENT] Anomaly cleared");
    }
    
    // Auto-recover from protection if in AUTO mode and conditions allow
    if (fanState.protectionTriggered && fanState.mode == MODE_AUTO) {
      fanState.protectionTriggered = false;
      Serial.println("[PROTECTION] Protection reset, auto mode may restart fan");
    }
  }
}

// ──────────────────────────────────────────────────────────────
// PUMP HANDLING (RESERVED - NOT CONNECTED)
// ──────────────────────────────────────────────────────────────

void handlePump() {
  unsigned long now = millis();
  
  if (pumpState.relayState == RELAY_ON) {
    if (pumpState.runExpires > 0 && now >= pumpState.runExpires) {
      setRelay(RELAY_PUMP_PIN, RELAY_OFF);
      pumpState.relayState = RELAY_OFF;
      pumpState.runExpires = 0;
      pumpState.commandPending = false;
      Serial.println("[PUMP] Auto OFF (max duration reached)");
    }
  }
}

// ──────────────────────────────────────────────────────────────
// MQTT COMMAND HANDLING
// ──────────────────────────────────────────────────────────────

void handleCommand(JsonDocument& doc) {
  String commandId = doc["id"] | "";
  String commandType = doc["commandType"] | "";
  String correlationId = doc["correlationId"] | "";
  JsonObject payload = doc["payload"];
  
  if (commandId.isEmpty() || commandType.isEmpty() || correlationId.isEmpty()) {
    Serial.println("[MQTT] Invalid command: missing required fields");
    return;
  }
  
  Serial.printf("[MQTT] Received command: %s (corr: %s)\n", commandType.c_str(), correlationId.c_str());
  
  bool success = false;
  String errorMsg = "";
  String resultingState = "";
  
  if (commandType == "fan_control") {
    String action = payload["action"] | "";
    if (action == "on") {
      if (!fanState.protectionTriggered) {
        setRelay(RELAY_FAN_PIN, RELAY_ON);
        fanState.relayState = RELAY_ON;
        if (payload.containsKey("durationSeconds")) {
          fanState.mode = MODE_MANUAL;
          fanState.manualOverrideExpires = millis() + (payload["durationSeconds"].as<unsigned long>() * 1000);
        }
        success = true;
        resultingState = "on";
      } else {
        errorMsg = "Current protection active";
      }
    } else if (action == "off") {
      setRelay(RELAY_FAN_PIN, RELAY_OFF);
      fanState.relayState = RELAY_OFF;
      if (fanState.mode == MODE_MANUAL) {
        fanState.manualOverrideExpires = 0;
      }
      success = true;
      resultingState = "off";
    }
  } 
  else if (commandType == "pump_control") {
    String action = payload["action"] | "";
    unsigned long duration = payload["durationSeconds"] | 0;
    if (action == "on" && duration > 0) {
      if (duration > pumpConfig.maxRunDurationMs / 1000) {
        duration = pumpConfig.maxRunDurationMs / 1000;
      }
      setRelay(RELAY_PUMP_PIN, RELAY_ON);
      pumpState.relayState = RELAY_ON;
      pumpState.runExpires = millis() + (duration * 1000);
      pumpState.commandPending = true;
      success = true;
      resultingState = "on";
    } else if (action == "off") {
      setRelay(RELAY_PUMP_PIN, RELAY_OFF);
      pumpState.relayState = RELAY_OFF;
      pumpState.runExpires = 0;
      pumpState.commandPending = false;
      success = true;
      resultingState = "off";
    }
  }
  else if (commandType == "set_fan_mode") {
    String mode = payload["mode"] | "";
    if (mode == "auto") {
      fanState.mode = MODE_AUTO;
      fanState.manualOverrideExpires = 0;
      success = true;
    } else if (mode == "manual") {
      fanState.mode = MODE_MANUAL;
      if (payload.containsKey("manualOverrideDurationSeconds")) {
        fanState.manualOverrideExpires = millis() + (payload["manualOverrideDurationSeconds"].as<unsigned long>() * 1000);
      }
      success = true;
    }
  }
  else if (commandType == "set_current_threshold") {
    float threshold = payload["thresholdAmps"] | 0;
    unsigned long delay = payload["shutdownDelaySeconds"] | 0;
    bool enabled = payload["enabled"] | true;
    if (threshold >= 0.1 && threshold <= 20 && delay >= 1 && delay <= 60) {
      fanConfig.currentThresholdAmps = threshold;
      fanConfig.shutdownDelayMs = delay * 1000;
      fanConfig.currentProtectionEnabled = enabled;
      currentConfig.anomalyThresholdAmps = threshold;
      success = true;
    } else {
      errorMsg = "Invalid parameters";
    }
  }
  else if (commandType == "set_pir_timeout") {
    unsigned long timeout = payload["timeoutSeconds"] | 0;
    if (timeout >= 10 && timeout <= 3600) {
      fanConfig.pirTimeoutMs = timeout * 1000;
      success = true;
    } else {
      errorMsg = "Invalid timeout";
    }
  }
  else if (commandType == "emergency_stop") {
    String reason = payload["reason"] | "";
    JsonArray relays = payload["affectedRelays"];
    for (JsonVariant v : relays) {
      int relay = v.as<int>();
      if (relay == 1) {
        setRelay(RELAY_FAN_PIN, RELAY_OFF);
        fanState.relayState = RELAY_OFF;
        fanState.protectionTriggered = true;
      } else if (relay == 2) {
        setRelay(RELAY_PUMP_PIN, RELAY_OFF);
        pumpState.relayState = RELAY_OFF;
        pumpState.runExpires = 0;
      } else if (relay == 3) {
        setRelay(RELAY_VALVE_PIN, RELAY_OFF);
        valveState.relayState = RELAY_OFF;
      }
    }
    success = true;
    resultingState = "emergency_stop";
    Serial.printf("[EMERGENCY] Stop triggered: %s\n", reason.c_str());
  }
  else if (commandType == "reboot") {
    Serial.println("[CMD] Reboot requested");
    sendAcknowledgement(commandId, correlationId, true, "rebooting", "");
    delay(100);
    ESP.restart();
    return;
  }
  
  sendAcknowledgement(commandId, correlationId, success, resultingState, errorMsg);
}

void sendAcknowledgement(String commandId, String correlationId, bool success, String state, String error) {
  JsonDocument doc;
  doc["commandId"] = commandId;
  doc["deviceId"] = DEVICE_ID;
  doc["correlationId"] = correlationId;
  doc["status"] = success ? "acknowledged" : "failed";
  if (state.length() > 0) doc["resultingState"] = state;
  if (error.length() > 0) doc["errorMessage"] = error;
  doc["timestamp"] = getTimestamp();
  doc["protocolVersion"] = PROTOCOL_VERSION;
  
  String output;
  serializeJson(doc, output);
  mqttClient.publish(TOPIC_ACKS.c_str(), output.c_str(), true);
  Serial.printf("[MQTT] Ack sent: %s\n", success ? "OK" : "FAILED");
}

// ──────────────────────────────────────────────────────────────
// MQTT CALLBACK
// ──────────────────────────────────────────────────────────────

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  String topicStr = String(topic);
  String payloadStr = "";
  for (unsigned int i = 0; i < length; i++) {
    payloadStr += (char)payload[i];
  }
  
  Serial.printf("[MQTT] Received on %s: %s\n", topicStr.c_str(), payloadStr.c_str());
  
  if (topicStr == TOPIC_COMMANDS) {
    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, payloadStr);
    if (!err) {
      handleCommand(doc);
    } else {
      Serial.println("[MQTT] Failed to parse command");
    }
  }
  else if (topicStr == TOPIC_CONFIG) {
    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, payloadStr);
    if (!err) {
      applyConfig(doc["config"]);
    }
  }
}

// ──────────────────────────────────────────────────────────────
// CONFIG APPLICATION
// ──────────────────────────────────────────────────────────────

void applyConfig(JsonObject config) {
  if (config.containsKey("fan")) {
    JsonObject fan = config["fan"];
    if (fan.containsKey("pirTimeoutSeconds")) fanConfig.pirTimeoutMs = fan["pirTimeoutSeconds"].as<unsigned long>() * 1000;
    if (fan.containsKey("defaultMode")) fanState.mode = (fan["defaultMode"] == "auto") ? MODE_AUTO : MODE_MANUAL;
    if (fan.containsKey("currentProtection")) {
      JsonObject cp = fan["currentProtection"];
      if (cp.containsKey("enabled")) fanConfig.currentProtectionEnabled = cp["enabled"];
      if (cp.containsKey("thresholdAmps")) {
        fanConfig.currentThresholdAmps = cp["thresholdAmps"];
        currentConfig.anomalyThresholdAmps = cp["thresholdAmps"];
      }
      if (cp.containsKey("shutdownDelaySeconds")) fanConfig.shutdownDelayMs = cp["shutdownDelaySeconds"].as<unsigned long>() * 1000;
      if (cp.containsKey("calibrationFactor")) fanConfig.calibrationFactor = cp["calibrationFactor"];
      if (cp.containsKey("offsetVoltage")) fanConfig.offsetVoltage = cp["offsetVoltage"];
    }
  }
  if (config.containsKey("pump")) {
    JsonObject pump = config["pump"];
    if (pump.containsKey("maxRunDurationSeconds")) pumpConfig.maxRunDurationMs = pump["maxRunDurationSeconds"].as<unsigned long>() * 1000;
    if (pump.containsKey("safeStartupPolicy")) pumpConfig.safeStartupPolicyOff = (pump["safeStartupPolicy"] == "off");
  }
  if (config.containsKey("currentSensor")) {
    JsonObject cs = config["currentSensor"];
    if (cs.containsKey("anomalyThresholdAmps")) currentConfig.anomalyThresholdAmps = cs["anomalyThresholdAmps"];
  }
  Serial.println("[CONFIG] Updated from cloud");
}

// ──────────────────────────────────────────────────────────────
// TELEMETRY PUBLISHING
// ──────────────────────────────────────────────────────────────

void publishTelemetry(CurrentReading current) {
  JsonDocument doc;
  doc["deviceId"] = DEVICE_ID;
  doc["timestamp"] = getTimestamp();
  doc["protocolVersion"] = PROTOCOL_VERSION;
  
  // PIR
  doc["pir"]["motionDetected"] = fanState.motionDetected;
  if (fanState.lastMotionTime > 0) {
    unsigned long secsAgo = (millis() - fanState.lastMotionTime) / 1000;
    doc["pir"]["lastMotionSecondsAgo"] = secsAgo;
  }
  
  // Current Sensor
  doc["currentSensor"]["rawAdc"] = current.rawAdc;
  doc["currentSensor"]["voltage"] = current.voltage;
  if (current.calibrated) {
    doc["currentSensor"]["currentAmps"] = current.currentAmps;
  }
  doc["currentSensor"]["calibrated"] = current.calibrated;
  if (current.calibrated) {
    doc["currentSensor"]["calibrationFactor"] = fanConfig.calibrationFactor;
  }
  doc["currentSensor"]["anomalyDetected"] = current.anomaly;
  doc["currentSensor"]["anomalyThresholdAmps"] = currentConfig.anomalyThresholdAmps;
  
  // Fan
  doc["fan"]["state"] = getRelayStateStr(fanState.relayState);
  doc["fan"]["mode"] = getFanModeStr(fanState.mode);
  doc["fan"]["relayPin"] = RELAY_FAN_PIN;
  doc["fan"]["activeHigh"] = RELAY_ACTIVE_HIGH;
  doc["fan"]["currentAnomaly"] = fanState.currentAnomaly;
  doc["fan"]["protectionTriggered"] = fanState.protectionTriggered;
  if (fanState.mode == MODE_MANUAL && fanState.manualOverrideExpires > 0) {
    doc["fan"]["manualOverrideRemainingSeconds"] = (fanState.manualOverrideExpires - millis()) / 1000;
  }
  
  // Pump
  doc["pump"]["state"] = getRelayStateStr(pumpState.relayState);
  doc["pump"]["relayPin"] = RELAY_PUMP_PIN;
  doc["pump"]["activeHigh"] = RELAY_ACTIVE_HIGH;
  doc["pump"]["maxRunDurationSeconds"] = pumpConfig.maxRunDurationMs / 1000;
  if (pumpState.relayState == RELAY_ON && pumpState.runExpires > 0) {
    doc["pump"]["remainingRunSeconds"] = (pumpState.runExpires - millis()) / 1000;
  }
  
  // Valve (always report as not connected)
  doc["valve"]["state"] = getRelayStateStr(valveState.relayState);
  doc["valve"]["relayPin"] = RELAY_VALVE_PIN;
  doc["valve"]["activeHigh"] = RELAY_ACTIVE_HIGH;
  doc["valve"]["connected"] = false;
  doc["valve"]["note"] = valveConfig.note;
  
  // System
  doc["system"]["freeHeap"] = ESP.getFreeHeap();
  doc["system"]["uptimeSeconds"] = getUptimeSeconds();
  doc["system"]["wifiRssi"] = sysState.wifiRssi;
  doc["system"]["cloudConnected"] = sysState.mqttConnected;
  
  String output;
  serializeJson(doc, output);
  mqttClient.publish(TOPIC_TELEMETRY.c_str(), output.c_str(), true);
}

void publishHeartbeat() {
  JsonDocument doc;
  doc["deviceId"] = DEVICE_ID;
  doc["timestamp"] = getTimestamp();
  doc["uptimeSeconds"] = getUptimeSeconds();
  doc["rssi"] = sysState.wifiRssi;
  doc["freeHeap"] = ESP.getFreeHeap();
  doc["protocolVersion"] = PROTOCOL_VERSION;
  
  String output;
  serializeJson(doc, output);
  mqttClient.publish(TOPIC_HEARTBEAT.c_str(), output.c_str(), true);
}

void publishStatus() {
  JsonDocument doc;
  doc["deviceId"] = DEVICE_ID;
  doc["timestamp"] = getTimestamp();
  doc["status"] = sysState.mqttConnected ? "online" : "offline";
  doc["ipAddress"] = WiFi.localIP().toString();
  doc["rssi"] = sysState.wifiRssi;
  doc["firmwareVersion"] = "1.1.0";
  doc["protocolVersion"] = PROTOCOL_VERSION;
  
  String output;
  serializeJson(doc, output);
  mqttClient.publish(TOPIC_STATUS.c_str(), output.c_str(), true);
}

// ──────────────────────────────────────────────────────────────
// NETWORK MANAGEMENT
// ──────────────────────────────────────────────────────────────

void connectWiFi() {
  Serial.printf("[WiFi] Connecting to %s...\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) {
    delay(500);
    Serial.print(".");
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    sysState.wifiConnected = true;
    sysState.wifiRssi = WiFi.RSSI();
    sysState.wifiReconnectAttempts = 0;
    Serial.printf("\n[WiFi] Connected! IP: %s, RSSI: %d dBm\n", 
                  WiFi.localIP().toString().c_str(), sysState.wifiRssi);
  } else {
    sysState.wifiConnected = false;
    sysState.wifiReconnectAttempts++;
    Serial.println("\n[WiFi] Connection failed");
  }
}

void connectMQTT() {
  if (!sysState.wifiConnected) return;
  
  if (MQTT_USE_TLS) {
    wifiClient.setInsecure();  // For testing - use proper cert validation in production
    // wifiClient.setCACert(ca_cert);  // Add proper CA cert for production
  }
  
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setCallback(mqttCallback);
  mqttClient.setBufferSize(4096);
  mqttClient.setKeepAlive(60);
  
  String clientId = String(DEVICE_ID) + "-" + String(random(0xFFFF), HEX);
  
  bool connected = false;
  if (strlen(MQTT_USERNAME) > 0) {
    connected = mqttClient.connect(clientId.c_str(), MQTT_USERNAME, MQTT_PASSWORD);
  } else {
    connected = mqttClient.connect(clientId.c_str());
  }
  
  if (connected) {
    sysState.mqttConnected = true;
    sysState.cloudRegistered = true;
    Serial.println("[MQTT] Connected to broker");
    
    // Subscribe to command and config topics
    mqttClient.subscribe(TOPIC_COMMANDS.c_str(), 1);
    mqttClient.subscribe(TOPIC_CONFIG.c_str(), 1);
    
    // Publish initial status
    publishStatus();
  } else {
    sysState.mqttConnected = false;
    Serial.printf("[MQTT] Connection failed, rc=%d\n", mqttClient.state());
  }
}

void maintainConnections() {
  unsigned long now = millis();
  
  // WiFi reconnection
  if (WiFi.status() != WL_CONNECTED) {
    if (now - sysState.lastMqttReconnect > netConfig.reconnectIntervalMs) {
      sysState.lastMqttReconnect = now;
      Serial.println("[WiFi] Reconnecting...");
      connectWiFi();
    }
    return;
  }
  
  sysState.wifiRssi = WiFi.RSSI();
  sysState.wifiConnected = true;
  
  // MQTT reconnection
  if (!mqttClient.connected()) {
    sysState.mqttConnected = false;
    if (now - sysState.lastMqttReconnect > netConfig.reconnectIntervalMs) {
      sysState.lastMqttReconnect = now;
      Serial.println("[MQTT] Reconnecting...");
      connectMQTT();
    }
    return;
  }
  
  sysState.mqttConnected = true;
  mqttClient.loop();
}

// ──────────────────────────────────────────────────────────────
// SAFE STARTUP
// ──────────────────────────────────────────────────────────────

void safeStartup() {
  Serial.println("[BOOT] Safe startup sequence");
  
  // Ensure all relays OFF initially
  setRelay(RELAY_FAN_PIN, RELAY_OFF);
  setRelay(RELAY_PUMP_PIN, RELAY_OFF);
  setRelay(RELAY_VALVE_PIN, RELAY_OFF);
  
  fanState.relayState = RELAY_OFF;
  pumpState.relayState = RELAY_OFF;
  valveState.relayState = RELAY_OFF;
  
  fanState.mode = fanConfig.defaultModeAuto ? MODE_AUTO : MODE_MANUAL;
  fanState.protectionTriggered = false;
  fanState.currentAnomaly = false;
  fanState.motionDetected = false;
  fanState.lastMotionTime = 0;
  fanState.manualOverrideExpires = 0;
  
  pumpState.runExpires = 0;
  pumpState.commandPending = false;
  
  // PIR stabilization (30 seconds fixed for sensor warmup)
  Serial.println("[PIR] Stabilizing (30s)...");
  for (int i = 30; i > 0; i--) {
    Serial.printf("[PIR] %ds remaining\n", i);
    delay(1000);
  }
  Serial.println("[PIR] Ready");
  
  // Initial sensor reading
  CurrentReading initial = readCurrentSensor();
  Serial.printf("[CURRENT] Initial: raw=%d, V=%.3f", initial.rawAdc, initial.voltage);
  if (initial.calibrated) {
    Serial.printf(", I=%.3fA", initial.currentAmps);
  }
  Serial.println();
  
  sysState.bootTime = millis();
}

// ──────────────────────────────────────────────────────────────
// ARDUINO SETUP & LOOP
// ──────────────────────────────────────────────────────────────

void setup() {
  Serial.begin(115200);
  delay(1000);
  
  Serial.println("\n============================================");
  Serial.println("  S.E.N.S.E. ESP32 Firmware v1.1.0");
  Serial.println("  Smart Resource & Energy Network System");
  Serial.println("============================================");
  Serial.printf("Device ID: %s\n", DEVICE_ID);
  Serial.printf("Building: %s\n", BUILDING_ID);
  Serial.printf("Protocol: %s\n", PROTOCOL_VERSION);
  Serial.printf("Fan Relay: GPIO%d (Channel 1)\n", RELAY_FAN_PIN);
  Serial.printf("Pump Relay: GPIO%d (Channel 2 - RESERVED)\n", RELAY_PUMP_PIN);
  Serial.printf("Valve Relay: GPIO%d (Channel 3 - RESERVED)\n", RELAY_VALVE_PIN);
  Serial.printf("PIR Sensor: GPIO%d\n", PIR_PIN);
  Serial.printf("Current Sensor: GPIO%d (ADC1_CH6)\n", CURRENT_PIN);
  Serial.printf("Relay Logic: %s\n", RELAY_ACTIVE_HIGH ? "ACTIVE-HIGH" : "ACTIVE-LOW");
  
  // Pin setup
  pinMode(PIR_PIN, INPUT);
  pinMode(RELAY_FAN_PIN, OUTPUT);
  pinMode(RELAY_PUMP_PIN, OUTPUT);
  pinMode(RELAY_VALVE_PIN, OUTPUT);
  
  // ADC setup
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);
  
  // Safe startup
  safeStartup();
  
  // Connect WiFi
  connectWiFi();
  
  // Connect MQTT
  if (sysState.wifiConnected) {
    connectMQTT();
  }
  
  Serial.println("[BOOT] Setup complete, entering main loop");
}

void loop() {
  unsigned long now = millis();
  
  // Maintain network connections
  maintainConnections();
  
  // Read sensors
  CurrentReading current = readCurrentSensor();
  
  // Local control logic (runs regardless of cloud connectivity)
  handlePIR();
  handleCurrentProtection(current);
  handlePump();
  
  // Valve remains OFF (not connected)
  if (valveState.relayState != RELAY_OFF) {
    setRelay(RELAY_VALVE_PIN, RELAY_OFF);
    valveState.relayState = RELAY_OFF;
  }
  
  // Publish telemetry
  if (now - sysState.lastTelemetry >= netConfig.telemetryIntervalMs) {
    sysState.lastTelemetry = now;
    if (sysState.mqttConnected) {
      publishTelemetry(current);
    }
  }
  
  // Publish heartbeat
  if (now - sysState.lastHeartbeat >= netConfig.heartbeatIntervalMs) {
    sysState.lastHeartbeat = now;
    if (sysState.mqttConnected) {
      publishHeartbeat();
    }
  }
  
  // MQTT loop (non-blocking)
  if (sysState.mqttConnected) {
    mqttClient.loop();
  }
  
  // Small delay to prevent watchdog issues
  delay(10);
}