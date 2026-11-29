# S.E.N.S.E. Device Communication Protocol v1.0.0

## Overview

This document describes the communication protocol between S.E.N.S.E. ESP32 hardware devices and the cloud backend. The protocol uses MQTT over TLS with JSON payloads.

## Architecture

```
ESP32 Device ←→ MQTT Broker (TLS) ←→ S.E.N.S.E. Backend ←→ WebSocket ←→ Frontend Dashboard
```

## MQTT Topic Structure

All topics follow the pattern: `sense/{buildingId}/{deviceId}/{topic}`

| Topic Suffix | Direction | QoS | Description |
|-------------|-----------|-----|-------------|
| `telemetry` | Device → Cloud | 1 | Periodic sensor readings and device state |
| `commands` | Cloud → Device | 1 | Control commands from dashboard |
| `acks` | Device → Cloud | 1 | Command acknowledgements |
| `heartbeat` | Device → Cloud | 1 | Periodic liveness signal |
| `status` | Device → Cloud | 1 | Device online/offline status |
| `config` | Cloud → Device | 1 | Configuration updates |

## Common Message Fields

All messages include these fields:

```json
{
  "deviceId": "sense-esp32-001",
  "timestamp": "2026-01-15T10:30:45Z",
  "protocolVersion": "1.0.0"
}
```

- `deviceId`: Unique device identifier (matches registration)
- `timestamp`: ISO 8601 UTC timestamp (device uses uptime-based timestamp if no NTP)
- `protocolVersion`: Protocol version string (currently "1.0.0")

---

## 1. Telemetry Message (Device → Cloud)

**Topic:** `sense/{buildingId}/{deviceId}/telemetry`
**Frequency:** Every 5 seconds (configurable)
**QoS:** 1

```json
{
  "deviceId": "sense-esp32-001",
  "timestamp": "2026-01-15T10:30:45Z",
  "protocolVersion": "1.0.0",
  "pir": {
    "motionDetected": true,
    "lastMotionSecondsAgo": 12
  },
  "currentSensor": {
    "rawAdc": 2147,
    "voltage": 1.728,
    "currentAmps": 0.432,
    "calibrated": true,
    "calibrationFactor": 0.185,
    "anomalyDetected": false,
    "anomalyThresholdAmps": 2.0
  },
  "fan": {
    "state": "on",
    "mode": "auto",
    "relayPin": 15,
    "activeHigh": false,
    "currentAnomaly": false,
    "protectionTriggered": false,
    "manualOverrideRemainingSeconds": null
  },
  "pump": {
    "state": "off",
    "relayPin": 18,
    "activeHigh": false,
    "maxRunDurationSeconds": 600,
    "remainingRunSeconds": null
  },
  "valve": {
    "state": "off",
    "relayPin": 19,
    "activeHigh": false,
    "connected": false,
    "note": "Future hardware - 24V solenoid valve not connected"
  },
  "system": {
    "freeHeap": 245760,
    "uptimeSeconds": 3665,
    "wifiRssi": -52,
    "cloudConnected": true
  }
}
```

### Field Descriptions

#### PIR Object
| Field | Type | Description |
|-------|------|-------------|
| `motionDetected` | boolean | Current PIR sensor state |
| `lastMotionSecondsAgo` | integer (optional) | Seconds since last motion detected |

#### CurrentSensor Object
| Field | Type | Description |
|-------|------|-------------|
| `rawAdc` | integer | Raw 12-bit ADC value (0-4095) |
| `voltage` | float | Calculated voltage (0-3.3V) |
| `currentAmps` | float (optional) | Calibrated current in Amperes (only if calibrated) |
| `calibrated` | boolean | Whether calibration factor is configured |
| `calibrationFactor` | float (optional) | V/A calibration factor (only if calibrated) |
| `anomalyDetected` | boolean | Whether current exceeds threshold |
| `anomalyThresholdAmps` | float | Configured anomaly threshold |

#### Fan Object
| Field | Type | Description |
|-------|------|-------------|
| `state` | string | `"on"` or `"off"` |
| `mode` | string | `"auto"` or `"manual"` |
| `relayPin` | integer | GPIO pin number |
| `activeHigh` | boolean | Relay logic polarity |
| `currentAnomaly` | boolean | Current anomaly detected |
| `protectionTriggered` | boolean | Protection shutdown active |
| `manualOverrideRemainingSeconds` | integer/null | Remaining manual override time |

#### Pump Object
| Field | Type | Description |
|-------|------|-------------|
| `state` | string | `"on"` or `"off"` |
| `relayPin` | integer | GPIO pin number |
| `activeHigh` | boolean | Relay logic polarity |
| `maxRunDurationSeconds` | integer | Maximum run duration |
| `remainingRunSeconds` | integer/null | Remaining run time (if on) |

#### Valve Object
| Field | Type | Description |
|-------|------|-------------|
| `connected` | boolean | Always `false` in current prototype |
| `note` | string | Explanation of status |

#### System Object
| Field | Type | Description |
|-------|------|-------------|
| `freeHeap` | integer | Free heap memory in bytes |
| `uptimeSeconds` | integer | Device uptime |
| `wifiRssi` | integer | WiFi signal strength (dBm) |
| `cloudConnected` | boolean | MQTT connection status |

---

## 2. Command Message (Cloud → Device)

**Topic:** `sense/{buildingId}/{deviceId}/commands`
**QoS:** 1

```json
{
  "id": "cmd-1705315845-abc123",
  "deviceId": "sense-esp32-001",
  "buildingId": "tower-alpha",
  "commandType": "fan_control",
  "payload": {
    "action": "on",
    "durationSeconds": 300
  },
  "requestedBy": "admin@sense.com",
  "requestedAt": "2026-01-15T10:30:45Z",
  "correlationId": "corr-1705315845-def456",
  "expiresAt": "2026-01-15T10:30:55Z",
  "status": "pending",
  "protocolVersion": "1.0.0"
}
```

### Command Types

| Type | Payload Fields | Description |
|------|----------------|-------------|
| `fan_control` | `action` ("on"\|"off"), `durationSeconds` (optional) | Control fan relay |
| `pump_control` | `action` ("on"\|"off"), `durationSeconds` (required, 1-3600) | Control pump relay |
| `set_fan_mode` | `mode` ("auto"\|"manual"), `manualOverrideDurationSeconds` (optional) | Set fan operating mode |
| `set_current_threshold` | `thresholdAmps` (0.1-20), `shutdownDelaySeconds` (1-60), `enabled` (boolean) | Configure current protection |
| `set_pir_timeout` | `timeoutSeconds` (10-3600) | Set PIR auto-off timeout |
| `emergency_stop` | `reason` (string), `affectedRelays` (array of 1,2,3) | Emergency shutdown |
| `reboot` | (none) | Reboot device |

---

## 3. Acknowledgement Message (Device → Cloud)

**Topic:** `sense/{buildingId}/{deviceId}/acks`
**QoS:** 1

```json
{
  "commandId": "cmd-1705315845-abc123",
  "deviceId": "sense-esp32-001",
  "correlationId": "corr-1705315845-def456",
  "status": "acknowledged",
  "resultingState": "on",
  "timestamp": "2026-01-15T10:30:46Z",
  "protocolVersion": "1.0.0"
}
```

### Fields
| Field | Type | Description |
|-------|------|-------------|
| `commandId` | string | Original command ID |
| `deviceId` | string | Device identifier |
| `correlationId` | string | Correlation ID for matching |
| `status` | string | `"acknowledged"` or `"failed"` |
| `resultingState` | string (optional) | New relay state if applicable |
| `errorMessage` | string (optional) | Error description if failed |

---

## 4. Heartbeat Message (Device → Cloud)

**Topic:** `sense/{buildingId}/{deviceId}/heartbeat`
**Frequency:** Every 30 seconds
**QoS:** 1

```json
{
  "deviceId": "sense-esp32-001",
  "timestamp": "2026-01-15T10:30:45Z",
  "uptimeSeconds": 3665,
  "rssi": -52,
  "freeHeap": 245760,
  "protocolVersion": "1.0.0"
}
```

---

## 5. Status Message (Device → Cloud)

**Topic:** `sense/{buildingId}/{deviceId}/status`
**Trigger:** On connect, disconnect, IP change
**QoS:** 1

```json
{
  "deviceId": "sense-esp32-001",
  "timestamp": "2026-01-15T10:30:45Z",
  "status": "online",
  "ipAddress": "192.168.1.142",
  "rssi": -52,
  "firmwareVersion": "1.0.0",
  "protocolVersion": "1.0.0"
}
```

---

## 6. Configuration Message (Cloud → Device)

**Topic:** `sense/{buildingId}/{deviceId}/config`
**QoS:** 1

```json
{
  "deviceId": "sense-esp32-001",
  "config": {
    "fan": {
      "pirTimeoutSeconds": 300,
      "defaultMode": "auto",
      "currentProtection": {
        "enabled": true,
        "thresholdAmps": 2.0,
        "shutdownDelaySeconds": 5,
        "calibrationFactor": 0.185,
        "offsetVoltage": 1.65
      }
    },
    "pump": {
      "maxRunDurationSeconds": 600,
      "safeStartupPolicy": "off"
    },
    "currentSensor": {
      "anomalyThresholdAmps": 2.0
    }
  },
  "timestamp": "2026-01-15T10:30:45Z",
  "protocolVersion": "1.0.0"
}
```

---

## Device Behavior Specifications

### Fan Control Logic

**AUTO Mode:**
- Motion detected → Fan ON immediately
- Motion ends → Fan stays ON for `pirTimeoutSeconds`
- Timeout expires → Fan OFF
- Current anomaly → Protection shutdown after `shutdownDelaySeconds`

**MANUAL Mode:**
- Dashboard command → Fan ON/OFF immediately
- Optional `durationSeconds` → Auto-revert to AUTO after timeout
- Manual override expiry → Return to AUTO mode
- Current protection still active (safety override)

### Current Protection
- Only active when `calibrated = true` AND `currentProtectionEnabled = true`
- Samples ACS712 at configured rate (default 20 samples @ 2ms intervals)
- Anomaly if `currentAmps > anomalyThresholdAmps`
- Shutdown delay prevents false trips from inrush current
- Local execution - works without cloud connectivity

### Pump Safeguards
- Maximum run duration enforced locally (default 600s)
- Auto-off at timeout even if cloud disconnected
- Safe startup: stays OFF on boot unless explicitly configured
- No flow sensor - flow not verified

### Valve (Future)
- Relay 3 (GPIO19) reserved
- `connected: false` always reported
- No commands sent to valve in current prototype

### Fail-Safe Behavior
- All local control loops run independently of MQTT
- WiFi/MQTT reconnection automatic with exponential backoff
- No actuator energization on boot (safe startup)
- Stale commands rejected (command expiry enforced)
- Watchdog-friendly main loop (10ms delay)

---

## Security Considerations

1. **TLS Required**: Production deployments must use `mqtts://` (port 8883) with certificate validation
2. **Authentication**: MQTT username/password or client certificate authentication
3. **Authorization**: Backend validates user permissions before publishing commands
4. **Command Expiry**: Commands have `expiresAt` timestamp (default 10s)
5. **Device Approval**: Devices must be approved in backend before accepting commands
6. **No Secrets in Firmware**: Credentials stored in separate `config.h` (gitignored)

---

## Error Handling

| Scenario | Device Behavior |
|----------|-----------------|
| WiFi lost | Continue local control, queue telemetry, auto-reconnect |
| MQTT lost | Continue local control, auto-reconnect, publish status on reconnect |
| Command timeout | Reject command, send failed ack |
| Invalid command | Send failed ack with error message |
| Current anomaly | Local protection shutdown, report in telemetry |
| Boot/power loss | Safe startup (all relays OFF), re-read config from cloud |

---

## Testing Commands (Mosquitto CLI)

```bash
# Subscribe to all device topics
mosquitto_sub -t 'sense/tower-alpha/sense-esp32-001/#' -v

# Send fan ON command
mosquitto_pub -t 'sense/tower-alpha/sense-esp32-001/commands' -m '{
  "id": "cmd-test-001",
  "deviceId": "sense-esp32-001",
  "buildingId": "tower-alpha",
  "commandType": "fan_control",
  "payload": {"action": "on"},
  "requestedBy": "test",
  "requestedAt": "2026-01-15T10:30:45Z",
  "correlationId": "corr-test-001",
  "expiresAt": "2026-01-15T10:30:55Z",
  "status": "pending",
  "protocolVersion": "1.0.0"
}'

# Send pump ON for 60 seconds
mosquitto_pub -t 'sense/tower-alpha/sense-esp32-001/commands' -m '{
  "id": "cmd-test-002",
  "deviceId": "sense-esp32-001",
  "buildingId": "tower-alpha",
  "commandType": "pump_control",
  "payload": {"action": "on", "durationSeconds": 60},
  "requestedBy": "test",
  "requestedAt": "2026-01-15T10:30:45Z",
  "correlationId": "corr-test-002",
  "expiresAt": "2026-01-15T10:30:55Z",
  "status": "pending",
  "protocolVersion": "1.0.0"
}'
```

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | 2026-01-15 | Initial release |