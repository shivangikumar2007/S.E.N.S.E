/*
 * S.E.N.S.E. ESP32 Configuration Template
 * Copy this file to config.h and fill in your values
 * NEVER commit config.h to version control!
 */

#ifndef CONFIG_H
#define CONFIG_H

// ──────────────────────────────────────────────────────────────
// WiFi Credentials
// ──────────────────────────────────────────────────────────────
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// ──────────────────────────────────────────────────────────────
// MQTT Broker Configuration
// ──────────────────────────────────────────────────────────────
// Use mqtts:// for TLS (port 8883) or mqtt:// for plain (port 1883)
// For local testing with Mosquitto: mqtt://192.168.x.x:1883
// For cloud: mqtts://your-broker.example.com:8883
const char* MQTT_BROKER = "YOUR_MQTT_BROKER_HOST";
const int MQTT_PORT = 8883;
const char* MQTT_USERNAME = "YOUR_MQTT_USERNAME";
const char* MQTT_PASSWORD = "YOUR_MQTT_PASSWORD";
const bool MQTT_USE_TLS = true;

// ──────────────────────────────────────────────────────────────
// Device Identity (must match backend registration)
// ──────────────────────────────────────────────────────────────
const char* DEVICE_ID = "sense-esp32-001";  // Unique per device
const char* BUILDING_ID = "tower-alpha";    // Building association

// ──────────────────────────────────────────────────────────────
// Hardware Pin Mapping (DO NOT CHANGE unless rewiring)
// ──────────────────────────────────────────────────────────────
const int PIR_PIN = 25;
const int CURRENT_PIN = 34;        // ADC1_CH6, input-only
const int RELAY_FAN_PIN = 15;      // Relay Channel 1 (Fan)
const int RELAY_PUMP_PIN = 18;     // Relay Channel 2 (Pump) - RESERVED
const int RELAY_VALVE_PIN = 19;    // Relay Channel 3 (Valve) - RESERVED

// ──────────────────────────────────────────────────────────────
// Relay Logic Configuration
// ──────────────────────────────────────────────────────────────
// true = ACTIVE-HIGH (HIGH = ON), false = ACTIVE-LOW (LOW = ON)
// Most relay modules are ACTIVE-LOW. Verify with multimeter!
const bool RELAY_ACTIVE_HIGH = false;

// ──────────────────────────────────────────────────────────────
// ACS712 Current Sensor Calibration
// ──────────────────────────────────────────────────────────────
// ACS712 5A:  0.185 V/A, ACS712 20A: 0.100 V/A, ACS712 30A: 0.066 V/A
// Offset voltage is typically VCC/2 = 1.65V for bidirectional
// Measure actual offset with no current flowing and adjust
const float ACS712_CALIBRATION_FACTOR = 0.185;  // V/A for your sensor model
const float ACS712_OFFSET_VOLTAGE = 1.65;       // V (measure with no load)

// ──────────────────────────────────────────────────────────────
// Device Behavior Configuration
// ──────────────────────────────────────────────────────────────

// Fan Configuration
const unsigned long FAN_PIR_TIMEOUT_MS = 300000;       // 5 minutes
const bool FAN_DEFAULT_MODE_AUTO = true;               // true = AUTO, false = MANUAL
const bool FAN_CURRENT_PROTECTION_ENABLED = true;
const float FAN_CURRENT_THRESHOLD_AMPS = 2.0;          // Amps
const unsigned long FAN_SHUTDOWN_DELAY_MS = 5000;      // 5 seconds

// Pump Configuration (NOT CONNECTED - simulated only)
const unsigned long PUMP_MAX_RUN_DURATION_MS = 600000; // 10 minutes
const bool PUMP_SAFE_STARTUP_OFF = true;               // Stay OFF on boot

// Valve Configuration (NOT CONNECTED)
const bool VALVE_CONNECTED = false;

// PIR Configuration
const unsigned long PIR_DEBOUNCE_MS = 50;

// Current Sensor Sampling
const int CURRENT_SAMPLES_PER_READING = 20;
const unsigned long CURRENT_SAMPLE_INTERVAL_MS = 2;
const float CURRENT_ANOMALY_THRESHOLD_AMPS = 2.0;

// Network Timing
const unsigned long HEARTBEAT_INTERVAL_MS = 30000;
const unsigned long COMMAND_TIMEOUT_MS = 10000;
const unsigned long TELEMETRY_INTERVAL_MS = 5000;
const unsigned long RECONNECT_INTERVAL_MS = 5000;

#endif // CONFIG_H