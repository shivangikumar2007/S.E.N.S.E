# S.E.N.S.E. Hardware Integration Guide

Complete setup guide for connecting ESP32 hardware to the S.E.N.S.E. cloud dashboard.

---

## Table of Contents

1. [Hardware Requirements](#hardware-requirements)
2. [Wiring Diagram](#wiring-diagram)
3. [ESP32 Firmware Setup](#esp32-firmware-setup)
4. [MQTT Broker Setup](#mqtt-broker-setup)
5. [Backend Configuration](#backend-configuration)
6. [Device Registration](#device-registration)
7. [Frontend Usage](#frontend-usage)
8. [Testing & Verification](#testing--verification)
9. [Troubleshooting](#troubleshooting)
10. [Security Notes](#security-notes)
11. [Limitations](#limitations)

---

## Hardware Requirements

### Components (Current Prototype)

| Component | Quantity | Notes |
|-----------|----------|-------|
| ESP32 DevKit (ESP32-WROOM-32) | 1 | Main controller |
| PIR Motion Sensor (HC-SR501) | 1 | 3.3V compatible |
| ACS712 Current Sensor (5A/20A/30A) | 1 | 5A recommended for fan |
| 3-Channel 5V Relay Module | 1 | Active-LOW typical |
| 5V DC Fan | 1 | Connected to Relay 1 |
| 5V DC Water Pump | 1 | Connected to Relay 2 |
| 12V DC Power Adapter | 1 | For fan/pump power |
| HW-045 Buck Converter | 1 | 12V → 5V for ESP32 + relays |
| Breadboard + Jumper Wires | - | For prototyping |

### NOT Used in Current Phase
- 24V Solenoid Valve (reserved for Relay 3)
- Water Flow Sensor (not available)

---

## Wiring Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        ESP32 DevKit                              │
│                                                                  │
│  GPIO25  ──────────────────► PIR OUT (Motion Sensor)            │
│  GPIO34  ◄────────────────── ACS712 VOUT (Current Sensor)       │
│  GPIO15  ──────────────────► Relay IN1 (Fan)                    │
│  GPIO18  ──────────────────► Relay IN2 (Pump)                   │
│  GPIO19  ──────────────────► Relay IN3 (Valve - NOT CONNECTED)  │
│  3V3     ──────────────────► PIR VCC, ACS712 VCC, Relay VCC     │
│  GND     ──────────────────► PIR GND, ACS712 GND, Relay GND     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
                    ┌─────────────────┐
                    │  Power Supply   │
                    │  12V → 5V Buck  │
                    │  (HW-045)       │
                    └─────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
        ┌──────────┐    ┌──────────┐    ┌──────────┐
        │  Fan     │    │  Pump    │    │ Valve    │
        │ (Relay 1)│    │ (Relay 2)│    │ (Relay 3)│
        └──────────┘    └──────────┘    └──────────┘
        (5V DC)         (5V DC)         (24V - N/A)
```

### ACS712 Voltage Divider (Important!)
The ESP32 ADC max input is 3.3V. ACS712 outputs 0-5V. Use a voltage divider:
```
ACS712 VOUT ──[10kΩ]───┬───[20kΩ]─── GND
                       │
                   GPIO34
```
This gives 0-3.3V range for 0-5V input.

### Relay Logic Verification
**Most relay modules are ACTIVE-LOW** (LOW = ON, HIGH = OFF).
Test with multimeter before connecting loads:
- Measure relay COM-NO continuity when GPIO is LOW
- If closed when LOW → ACTIVE-LOW (default in firmware)
- If closed when HIGH → ACTIVE-HIGH (change `RELAY_ACTIVE_HIGH = true`)

---

## ESP32 Firmware Setup

### 1. Arduino IDE Configuration

**Board Manager URL:**
```
https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
```

**Install:** ESP32 by Espressif Systems (v2.0.14+)

**Board Settings:**
- Board: "ESP32 Dev Module"
- Upload Speed: 921600
- CPU Frequency: 240 MHz
- Flash Frequency: 80 MHz
- Flash Mode: QIO
- Flash Size: 4MB (32Mb)
- Partition Scheme: Default 4MB with spiffs
- Core Debug Level: None

### 2. Required Libraries

Install via Library Manager:
- `PubSubClient` by Nick O'Leary (v2.8+)
- `ArduinoJson` by Benoit Blanchon (v6.21+)

### 3. Configuration

1. Copy `ESP32_config.example.h` to `config.h`
2. Edit `config.h` with your values:

```cpp
// WiFi
const char* WIFI_SSID = "YourWiFiSSID";
const char* WIFI_PASSWORD = "YourWiFiPassword";

// MQTT (use cloud broker for remote access)
const char* MQTT_BROKER = "your-broker.example.com";
const int MQTT_PORT = 8883;
const char* MQTT_USERNAME = "mqtt_user";
const char* MQTT_PASSWORD = "mqtt_password";
const bool MQTT_USE_TLS = true;

// Device Identity (must match backend)
const char* DEVICE_ID = "sense-esp32-001";
const char* BUILDING_ID = "tower-alpha";

// ACS712 Calibration (MEASURE THESE!)
// With NO current flowing, measure GPIO34 voltage → that's your offset
// With KNOWN current (e.g., 1A), measure voltage → calculate factor
const float ACS712_CALIBRATION_FACTOR = 0.185;  // V/A for your model
const float ACS712_OFFSET_VOLTAGE = 1.65;       // Measured offset
```

### 4. Calibrate ACS712 (Critical!)

1. Upload firmware with default calibration
2. Open Serial Monitor (115200 baud)
3. With fan OFF, note "Sensor Voltage" → this is your `ACS712_OFFSET_VOLTAGE`
4. Apply known current (e.g., 1A load), note voltage
5. Calculate: `factor = (voltage - offset) / known_current`
6. Update `config.h` and re-upload

### 5. Upload Firmware

1. Connect ESP32 via USB
2. Select correct COM port
3. Click Upload
4. Open Serial Monitor (115200 baud)
5. Verify:
   - WiFi connects
   - MQTT connects
   - Telemetry publishes every 5s
   - Heartbeat every 30s

---

## MQTT Broker Setup

### Option A: Local Mosquitto (Development)

```bash
# Install
sudo apt-get install mosquitto mosquitto-clients

# Config (/etc/mosquitto/mosquitto.conf)
listener 1883
allow_anonymous true

# For TLS (production)
listener 8883
certfile /etc/mosquitto/certs/server.crt
keyfile /etc/mosquitto/certs/server.key
require_certificate false

# Restart
sudo systemctl restart mosquitto
```

### Option B: Cloud MQTT (Production - Required for Remote Access)

**Recommended Providers:**
- **EMQX Cloud** (free tier: 100 connections)
- **HiveMQ Cloud** (free tier: 100 devices)
- **AWS IoT Core** (pay per use)
- **Azure IoT Hub** (pay per use)
- **Self-hosted EMQX** on VPS

**Setup Steps (EMQX Cloud Example):**
1. Create account at cloud.emqx.com
2. Create deployment (free tier)
3. Note: Host, Port (8883), Username, Password
4. Enable TLS (automatic with EMQX)
5. Update `config.h` and `.env` with credentials

### Option C: Local + Tunnel (Testing Remote Access)

```bash
# Install cloudflared
# Run tunnel to local Mosquitto
cloudflared tunnel --url mqtt://localhost:1883
# Use the generated HTTPS URL as MQTT_BROKER (wss://)
```

---

## Backend Configuration

### 1. Install Dependencies

```bash
cd "Anomaly Input"
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env with your values
```

```env
PORT=3000
NODE_ENV=development
JWT_SECRET=your-super-secret-key-change-in-production
MQTT_BROKER_URL=mqtts://your-broker.example.com:8883
MQTT_USERNAME=mqtt_user
MQTT_PASSWORD=mqtt_password
FRONTEND_URL=http://localhost:5173
```

### 3. Start Backend

```bash
npm start
# Server runs on http://localhost:3000
```

### 4. Verify MQTT Connection

Check logs for:
```
🌐 MQTT Broker: mqtts://your-broker.example.com:8883
[MQTT] Connected to broker
[MQTT] Subscribed to sense/tower-alpha/sense-esp32-001/commands
[MQTT] Subscribed to sense/tower-alpha/sense-esp32-001/config
```

---

## Device Registration

### 1. Access Dashboard

1. Start frontend: `cd sense && npm run dev`
2. Open http://localhost:5173
3. Login as **Administrator** (agrimaagnihotri10@gmail.com / 1234)

### 2. Register Device

1. Go to **Actuators** tab
2. Device Status Panel shows "No Device Registered"
3. Click **Register Device** (or use API):

```bash
curl -X POST http://localhost:3000/api/devices \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "buildingId": "tower-alpha",
    "name": "ESP32 Prototype #1",
    "hardwareVersion": "ESP32-DevKit-v1",
    "firmwareVersion": "1.0.0",
    "macAddress": "AA:BB:CC:DD:EE:FF"
  }'
```

### 3. Approve Device

```bash
curl -X POST http://localhost:3000/api/devices/sense-esp32-001/approve \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 4. Verify Connection

- Dashboard shows device status: **ONLINE**
- Data Source: **LIVE HARDWARE**
- Telemetry updates every 5 seconds

---

## Frontend Usage

### Device Status Panel (Actuators Tab)

Shows real-time hardware state:

| Section | Information |
|---------|-------------|
| **Device Identity** | ID, Building, Firmware, MAC, IP, RSSI, Uptime |
| **PIR Motion** | Live motion detection, last motion timestamp |
| **Fan Control** | Relay state, mode (AUTO/MANUAL), current protection |
| **Current Sensor** | Raw ADC, Voltage, Calibrated Current, Anomaly status |
| **Pump Control** | Relay state, remaining run time, safeguards |
| **Valve** | Shows NOT CONNECTED (future hardware) |
| **Diagnostics** | MQTT status, WiFi signal, Free heap, Topics |

### Hardware Controls (Admin/Owner Only)

| Control | Action | Safety |
|---------|--------|--------|
| Fan ON/OFF | Immediate relay control | Current protection overrides |
| Fan Mode | AUTO ↔ MANUAL (5min override) | Auto-reverts to AUTO |
| Pump ON | Timed run (max 10 min) | Auto-off enforced locally |
| Emergency Stop | Cuts fan + pump immediately | Local protection on device |

### Command History

Shows last 10 commands with:
- Command type & payload
- Status: PENDING / ACKNOWLEDGED / FAILED / TIMEOUT
- Timestamp
- Error message (if failed)

### Status Indicators

| Badge | Meaning |
|-------|---------|
| 🟢 **ONLINE** | MQTT connected, telemetry flowing |
| 🟡 **CONNECTING** | Reconnecting to MQTT |
| 🔴 **OFFLINE** | No MQTT connection |
| 🟢 **LIVE HARDWARE** | Real sensor data from ESP32 |
| 🟡 **SIMULATED** | Demo/simulated data only |
| 🔴 **NO DATA** | Device registered but no telemetry |

---

## Testing & Verification

### 1. Local Functional Test

1. Power on ESP32
2. Verify Serial Monitor shows:
   ```
   [WiFi] Connected! IP: 192.168.x.x
   [MQTT] Connected to broker
   [MQTT] Subscribed to topics
   ```
3. Wave hand in front of PIR → Fan should turn ON
4. Wait 5 min (default) → Fan should turn OFF

### 2. Cloud Command Test

1. In Dashboard (Actuators tab), click **Turn ON** for Fan
2. Verify:
   - Command shows PENDING → ACKNOWLEDGED
   - Fan relay clicks ON
   - Telemetry shows `"state": "on"`, `"mode": "manual"`
3. Click **Turn OFF** → Fan stops

### 3. Current Protection Test

1. Configure threshold below fan current:
   ```bash
   curl -X POST http://localhost:3000/api/devices/sense-esp32-001/commands/current-threshold \
     -H "Authorization: Bearer TOKEN" \
     -d '{"thresholdAmps": 0.1, "shutdownDelaySeconds": 2, "enabled": true}'
   ```
2. Turn fan ON → Should shut down after 2 seconds
3. Telemetry shows `"protectionTriggered": true`

### 4. Pump Test

1. Click **Turn ON (5m)** for Pump
2. Verify pump runs
3. Wait 5 min → Auto-off
4. Or click **Turn OFF** to stop early

### 5. Remote Access Test

1. Deploy backend to cloud (VPS, Railway, Render, etc.)
2. Update frontend `.env` with production API URL
3. Access dashboard from different network
4. Verify commands work over internet

### 6. Fail-Safe Test

1. Disconnect ESP32 WiFi
2. Verify dashboard shows **OFFLINE** within 30s
3. Reconnect WiFi → Auto-reconnect, status **ONLINE**
4. Power cycle ESP32 → All relays OFF on boot (safe startup)

---

## Troubleshooting

### ESP32 Won't Connect to WiFi
- Check SSID/password in `config.h`
- Verify 2.4GHz network (ESP32 doesn't support 5GHz)
- Check signal strength (RSSI > -80 dBm)
- Try `WiFi.mode(WIFI_STA)` before `WiFi.begin()`

### MQTT Connection Failed
- Verify broker URL, port, credentials
- For TLS: check `wifiClient.setInsecure()` or add CA cert
- Test with `mosquitto_pub/sub` from same network
- Check firewall/security groups (port 8883/1883)

### No Telemetry in Dashboard
- Check backend logs for MQTT subscription
- Verify topic matches: `sense/{buildingId}/{deviceId}/telemetry`
- Check WebSocket connection in browser DevTools
- Verify JWT token valid (8h expiry)

### Fan Doesn't Turn On
- Check relay wiring (active-low vs active-high)
- Measure GPIO15 voltage when commanded
- Check `RELAY_ACTIVE_HIGH` setting matches hardware
- Verify fan power supply (12V→5V buck converter)

### Current Readings Wrong
- Recalibrate ACS712 (measure offset with no load)
- Verify voltage divider on GPIO34
- Check `ACS712_CALIBRATION_FACTOR` for your sensor model
- 5A model: 0.185 V/A, 20A: 0.100 V/A, 30A: 0.066 V/A

### Pump Doesn't Run
- Check Relay 2 (GPIO18) wiring
- Verify pump power supply
- Check `pumpConfig.maxRunDurationMs` not too short
- Dashboard command duration must be 1-3600 seconds

### Dashboard Shows "SIMULATED" Not "LIVE HARDWARE"
- Device not approved in backend
- No telemetry received yet (wait 10s)
- Building ID mismatch between device and registration

---

## Security Notes

### Critical Security Requirements

1. **Change Default JWT Secret**
   ```env
   JWT_SECRET=generate-with: openssl rand -hex 32
   ```

2. **Use TLS for MQTT** (Production)
   - `mqtts://` not `mqtt://`
   - Validate server certificate
   - Use client certificates if possible

3. **Never Commit Secrets**
   - `.env` and `config.h` in `.gitignore`
   - Use environment variables in production

4. **Restrict MQTT Access**
   - Unique username/password per device
   - ACL: devices only publish to own topics
   - Backend subscribes to all device topics

5. **Validate Commands Server-Side**
   - Role-based access (admin/owner only)
   - Building isolation (owners only their building)
   - Command expiry (10s default)

6. **Network Segmentation**
   - IoT VLAN separate from management
   - Firewall rules for MQTT broker access

### Recommended Production Hardening

- [ ] Rotate JWT secret periodically
- [ ] Use short-lived JWT tokens (15min) with refresh
- [ ] Implement device certificate authentication
- [ ] Add rate limiting on command endpoints
- [ ] Audit log all command executions
- [ ] Monitor for anomalous command patterns
- [ ] Implement device heartbeat alerting

---

## Limitations (Current Prototype)

| Feature | Status | Notes |
|---------|--------|-------|
| **Fan Control** | ✅ Working | PIR auto + manual override + current protection |
| **Current Monitoring** | ✅ Working | Raw ADC, voltage, calibrated amps (if calibrated) |
| **Pump Control** | ✅ Working | Timed run, auto-off, safe startup |
| **Valve Control** | ❌ Not Connected | Relay 3 reserved, software ready |
| **Water Flow Sensing** | ❌ No Sensor | Flow not verified |
| **Water Leak Detection** | ❌ No Sensor | Not implemented |
| **NTP Time Sync** | ❌ Not Implemented | Uses uptime-based timestamps |
| **OTA Firmware Update** | ❌ Not Implemented | Manual USB upload only |
| **Multiple Devices/Building** | ✅ Architecture Ready | Backend supports, frontend shows first |
| **Device Config via Dashboard** | ✅ Working | Partial (fan mode, thresholds, PIR timeout) |
| **Historical Telemetry Storage** | ❌ Not Implemented | Real-time only, no persistence |
| **Firmware Rollback** | ❌ Not Implemented | Manual only |

---

## Next Steps for Production

1. **Add NTP Time Sync** to ESP32 for accurate timestamps
2. **Implement Telemetry Persistence** (InfluxDB/TimescaleDB)
3. **Add OTA Updates** (ArduinoOTA or custom)
4. **Implement Multi-Device Dashboard** (device selector)
5. **Add Water Flow Sensor** (when hardware available)
6. **Add Valve Hardware** (24V solenoid + driver)
7. **Implement Alerting** (offline, anomaly, threshold breach)
8. **Add Grafana Dashboards** for historical analysis
9. **Implement Device Provisioning Flow** (QR code / BLE)
10. **Add End-to-End Encryption** for command payloads

---

## Support

For issues:
1. Check Serial Monitor (115200 baud) for ESP32 logs
2. Check backend console for MQTT/WebSocket logs
3. Check browser DevTools → Console/Network for frontend errors
4. Verify all config values match between device, backend, and registration

**Protocol Reference:** See `DEVICE_PROTOCOL.md` for complete message specifications.