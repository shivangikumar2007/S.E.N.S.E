# S.E.N.S.E. Hardware Connection Guide

> **Version:** 1.1.0 | **Last Updated:** 2026-11-29  
> **Target Hardware:** ESP32 DevKit + 8-Channel Relay + PIR + ACS712  
> **Firmware Version:** 1.1.0+  
> **Protocol Version:** 1.1.0

---

## ⚠️ BEFORE YOU START

> **⚠️ SAFETY FIRST**
> - Work with power DISCONNECTED until explicitly told to power on
> - Double-check ALL connections before applying power
> - Use a multimeter to verify voltages at each step
> - Keep a fire extinguisher nearby when working with mains-powered equipment
> - If unsure about any connection, STOP and verify with a multimeter

---

## 1. Hardware Inventory

| Component | Qty | Purpose | Status |
|-----------|-----|---------|--------|
| ESP32 DevKit (ESP32-WROOM-32) | 1 | Main controller | ✅ REQUIRED |
| PIR Motion Sensor (HC-SR501) | 1 | Occupancy detection | ✅ REQUIRED |
| ACS712 Current Sensor (5A) | 1 | Fan current monitoring | ✅ REQUIRED |
| 8-Channel 5V Relay Module | 1 | Actuator control | ✅ REQUIRED |
| 5V DC Fan | 1 | Cooling actuator | ✅ CONNECTED |
| 5V Water Pump | 0 | Water management | ❌ BROKEN - SIMULATED |
| 12V DC Power Adapter | 1 | Main power input | ✅ REQUIRED |
| HW-045 Buck Converter | 1 | 12V → 5V step-down | ✅ REQUIRED |
| Breadboard + Jumper Wires | 1 set | Prototyping | ✅ REQUIRED |

### NOT Physically Connected (Software Simulation Only)
| Component | Status | Notes |
|-----------|--------|-------|
| 24V Solenoid Valve | ❌ NOT CONNECTED | Relay 3 reserved for future |
| Water Flow Sensor | ❌ NOT AVAILABLE | Simulated in software |
| Water Pump | ❌ BROKEN | Simulated in software |
| Water Leak Sensor | ❌ NOT AVAILABLE | Simulated in software |

---

## 2. ESP32 Pin Mapping (VERIFIED)

| Component | ESP32 Pin | Function | Voltage | Notes |
|-----------|-----------|----------|---------|-------|
| **PIR Sensor OUT** | **GPIO 25** | Digital Input | 3.3V | PIR VCC → 3.3V, GND → GND |
| **ACS712 VOUT** | **GPIO 34** | ADC Input (ADC1_CH6) | 0-3.3V | **USE VOLTAGE DIVIDER** (see below) |
| **Relay 1 IN** | **GPIO 15** | Digital Output | 3.3V/5V | Fan (Channel 1) |
| **Relay 2 IN** | **GPIO 18** | Digital Output | 3.3V/5V | Pump - RESERVED |
| **Relay 3 IN** | **GPIO 19** | Digital Output | 3.3V/5V | Valve - RESERVED |
| **3.3V** | **3V3** | Power | 3.3V | PIR VCC, ACS712 VCC, Relay VCC |
| **GND** | **GND** | Ground | 0V | Common ground for ALL |

---

## 3. PIR Sensor Wiring (HC-SR501)

```
PIR Sensor          ESP32
┌─────────┐         ┌─────────┐
│ VCC     │────────►│ 3.3V    │  ← 3.3V (NOT 5V!)
│ OUT     │────────►│ GPIO 25 │  ← GPIO 25 (D25)
│ GND     │────────►│ GND     │  ← Common ground
└─────────┘         └─────────┘
```

### PIR Testing Procedure
1. Connect PIR VCC → 3.3V, GND → GND, OUT → GPIO 25
2. Power on ESP32, open Serial Monitor (115200 baud)
3. Wait for "[PIR] Ready" message (30s stabilization)
4. Wave hand in front of sensor
5. Verify: "[PIR] Motion detected" → "[PIR] Motion ended, timeout started"
6. Adjust sensitivity potentiometer on PIR if needed

### PIR Configuration (in config.h)
```cpp
const int PIR_PIN = 25;
const unsigned long PIR_DEBOUNCE_MS = 50;        // Debounce time
const unsigned long FAN_PIR_TIMEOUT_MS = 300000; // 5 min auto-off delay
```

---

## 4. ACS712 Current Sensor Wiring (CRITICAL)

### ⚠️ VOLTAGE DIVIDER REQUIRED
The ACS712 outputs 0-5V but ESP32 ADC max is 3.3V. **You MUST use a voltage divider.**

```
ACS712 VOUT ──[10kΩ]───┬───[20kΩ]─── GND
                       │
                   GPIO 34 (ADC1_CH6)
```

**Resistor Values:**
- R1 (top): 10kΩ
- R2 (bottom): 20kΩ
- Ratio: 20k/(10k+20k) = 2/3 → 5V × 2/3 = 3.33V (safe for ESP32)

### ACS712 Wiring
```
ACS712 Module          ESP32 / Power
┌─────────────┐        ┌─────────────┐
│ VCC         │───────►│ 5V (from buck converter) │
│ GND         │───────►│ GND (common)             │
│ VOUT        │───────►│ Voltage Divider → GPIO 34│
└─────────────┘        └─────────────┘
```

### ACS712 Calibration Procedure (REQUIRED)
1. **Upload firmware** with default calibration
2. **Open Serial Monitor** (115200 baud)
3. **With Fan OFF**, note "Sensor Voltage" → this is your **OFFSET_VOLTAGE**
4. Apply **KNOWN current** (e.g., 1.0A through fan)
5. Note new voltage reading
6. Calculate: `factor = (voltage - offset) / known_current`
7. Update `config.h` with measured values

### Calibration Values (in config.h)
```cpp
// For ACS712 5A module:
const float ACS712_CALIBRATION_FACTOR = 0.185;  // V/A (from datasheet)
const float ACS712_OFFSET_VOLTAGE = 1.65;       // MEASURE THIS: voltage with NO current
```

---

## 5. 8-Channel Relay Module Wiring

### Relay Module Specifications
- **Type:** 8-Channel 5V Relay Module (Active-LOW typical)
- **Logic:** LOW = Relay ON, HIGH = Relay OFF (Active-LOW)
- **Supply:** 5V (from buck converter)
- **Logic Level:** 3.3V compatible (ESP32 GPIO)

### Relay Channel Assignments

| Relay Channel | ESP32 GPIO | Device | Status | Notes |
|---------------|------------|--------|--------|-------|
| **Channel 1** | **GPIO 15** | **Fan** | ✅ CONNECTED | Active-LOW |
| **Channel 2** | **GPIO 18** | Pump | ⚠️ RESERVED | Not connected |
| **Channel 3** | **GPIO 19** | Valve | ⚠️ RESERVED | Future use |
| Channels 4-8 | - | - | ❌ UNUSED | Do not connect |

### Relay Wiring Diagram

```
                    8-Channel Relay Module
    ┌─────────────────────────────────────────────────┐
    │  VCC ◄──── 5V (from buck converter)            │
    │  GND  ◄──── GND (common)                       │
    │  IN1  ◄──── GPIO 15 (Fan)                      │
    │  IN2  ◄──── GPIO 18 (Pump - RESERVED)          │
    │  IN3  ◄──── GPIO 19 (Valve - RESERVED)         │
    │  IN4-IN8 ◄──── NOT CONNECTED                   │
    │                                                 │
    │  COM1 ──┬── Fan (+)                             │
    │  NO1  ──┘                                       │
    │  COM2 ──┬── Pump (+) - NOT CONNECTED            │
    │  NO2  ──┘                                       │
    │  COM3 ──┬── Valve (+) - NOT CONNECTED           │
    │  NO3  ──┘                                       │
    └─────────────────────────────────────────────────┘
```

### Relay Logic Verification (CRITICAL)
```cpp
// In config.h - MOST RELAY MODULES ARE ACTIVE-LOW
const bool RELAY_ACTIVE_HIGH = false;  // false = Active-LOW (typical)

// Test with multimeter:
// 1. Set GPIO 15 HIGH → Measure relay COM-NO continuity
// 2. Set GPIO 15 LOW  → Measure relay COM-NO continuity
// If continuity when LOW → ACTIVE-LOW (keep false)
// If continuity when HIGH → ACTIVE-HIGH (change to true)
```

### Relay Power Supply
- **Relay VCC** → 5V from buck converter
- **Relay GND** → Common GND (shared with ESP32)
- **Relay IN pins** → ESP32 GPIOs (3.3V logic compatible)

---

## 6. Fan Wiring (5V DC Fan)

```
5V Power Supply (from buck converter)
       │
       ▼
┌──────────────────┐
│   Relay Channel 1 │
│   (GPIO 15)       │
│       │           │
│     COM ──────────┼──────► Fan Positive (+)
│       │           │
│     NO  ──────────┘
│       │
└───────┼──────────────► Fan Negative (-) ──► GND (common)
        │
        ▼
      GND (common)
```

**Fan Specifications:**
- Voltage: 5V DC
- Current: ~0.5-0.8A (measure actual!)
- Power: ~2.5-4W

---

## 7. Power Supply Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        POWER DISTRIBUTION                        │
└─────────────────────────────────────────────────────────────────┘

     12V DC Adapter (2A+)
           │
           ▼
    ┌─────────────┐
    │ HW-045 Buck │
    │ Converter   │
    │ 12V → 5V    │
    └──────┬──────┘
           │ 5V Output
           ▼
    ┌──────┴──────┐
    │             │
    ▼             ▼
┌─────────┐   ┌─────────┐
│ ESP32   │   │ 8-Ch    │
│ DevKit  │   │ Relay   │
│ (5V/VIN)│   │ Module  │
└────┬────┘   └────┬────┘
     │             │
     ▼             ▼
  3.3V Pin      5V to Relay
  (ESP32 VCC)   VCC & Fan/Pump
     │             │
     └──────┬──────┘
            │
            ▼
         COMMON GND ◄──────────────────────────────────────┐
                                                          │
    ┌──────────────────────────────────────────────────────┘
    │
    ▼
┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐
│  PIR    │ │ ACS712  │ │ Relay   │ │  Fan    │
│ Sensor  │ │ Sensor  │ │ Module  │ │ (Load)  │
│ 3.3V/GND│ │ 5V/GND  │ │ 5V/GND  │ │ 5V/GND  │
└─────────┘ └─────────┘ └─────────┘ └─────────┘
```

### Power Supply Verification Checklist
- [ ] 12V adapter outputs ~12V (measure with multimeter)
- [ ] Buck converter outputs 5.0V ±0.1V under load
- [ ] ESP32 3.3V pin reads 3.3V
- [ ] Relay module VCC reads 5V
- [ ] All grounds are common (continuity test)
- [ ] No short circuits between 5V and GND

---

## 8. Connection Diagram (Mermaid)

```mermaid
graph TB
    subgraph Power["Power Supply"]
        A12V[12V DC Adapter] --> Buck[HW-045 Buck Converter]
        Buck -->|5V| ESP32_5V[ESP32 5V/VIN]
        Buck -->|5V| Relay_VCC[Relay Module VCC]
        Buck -->|5V| Fan_PWR[Fan Power]
        Buck -->|5V| ACS712_5V[ACS712 VCC]
        Buck -.->|Common| GND[Common Ground]
    end
    
    subgraph ESP32["ESP32 DevKit"]
        ESP32_5V --> ESP32_3V3[3.3V Regulator]
        ESP32_3V3 --> PIR_VCC[PIR VCC]
        ESP32_3V3 --> ACS712_VCC[ACS712 VCC]
        GND --> PIR_GND[PIR GND]
        GND --> ACS712_GND[ACS712 GND]
        GPIO25 --> PIR_OUT[PIR OUT]
        GPIO34 --> ACS712_VOUT[ACS712 VOUT*]
        GPIO15 --> Relay1[Relay IN1]
        GPIO18 --> Relay2[Relay IN2]
        GPIO19 --> Relay3[Relay IN3]
    end
    
    subgraph Relay["8-Channel Relay Module"]
        Relay_VCC --> Relay_GND[GND]
        Relay1 --> Ch1[Channel 1]
        Relay2 -.-> Ch2[Channel 2 - Reserved]
        Relay3 -.-> Ch3[Channel 3 - Reserved]
        Ch1 -->|COM/NO| Fan_PWR
    end
    
    subgraph Sensors["Sensors"]
        PIR_VCC --> PIR[PIR Sensor]
        PIR_OUT --> GPIO25
        PIR_GND --> GND
        ACS712_5V --> ACS712[ACS712]
        ACS712_VOUT -.->|Voltage Divider| GPIO34
        ACS712_GND --> GND
    end
    
    subgraph Loads["Loads"]
        Fan_PWR -->|Relay COM/NO| Fan[5V DC Fan]
        Fan -.-> GND
    end
    
    classDef power fill:#ffe0b2,stroke:#e65100;
    classDef control fill:#e3f2fd,stroke:#1565c0;
    classDef sensor fill:#f3e5f5,stroke:#7b1fa2;
    classDef load fill:#e8f5e9,stroke:#2e7d32;
```

---

## 9. Safe Testing Sequence (STEP BY STEP)

### Phase 1: ESP32 Alone (No Loads Connected)
```bash
# 1. Connect ESP32 via USB only
# 2. Upload firmware with config.h configured
# 3. Open Serial Monitor (115200 baud)
# 4. Verify:
#    - "[BOOT] Setup complete, entering main loop"
#    - "[WiFi] Connected! IP: xxx.xxx.xxx.xxx"
#    - "[MQTT] Connected to broker"
#    - "[PIR] Ready" (after 30s)
#    - "[CURRENT] Initial: raw=xxx, V=x.xxx"
```

### Phase 2: PIR Sensor Test
```bash
# 1. Connect PIR: VCC→3.3V, GND→GND, OUT→GPIO25
# 2. Wave hand in front of PIR
# 3. Serial Monitor should show:
#    "[PIR] Motion detected"
#    "[FAN] Auto ON (motion/timeout)"  (if fan relay connected)
#    "[PIR] Motion ended, timeout started"
#    (after 5 min) "[FAN] Auto OFF (timeout expired)"
```

### Phase 3: Relay & Fan Test (NO FAN CONNECTED YET)
```bash
# 1. Connect Relay Module: VCC→5V, GND→GND, IN1→GPIO15
# 2. In dashboard: Click "Turn ON" for Fan
# 3. Verify: Relay clicks, LED on relay module lights
# 4. Serial: "[FAN] Manual ON" or "[FAN] Auto ON"
# 5. Click "Turn OFF" → Relay clicks off
```

### Phase 4: Fan Connection
```bash
# 1. DISCONNECT POWER
# 2. Connect Fan: Relay COM→Fan+, Relay NO→Fan-, Fan- to GND
# 3. RECONNECT POWER
# 4. Test Fan ON/OFF from dashboard
# 5. Verify fan spins correctly
```

### Phase 5: ACS712 Current Sensor Calibration
```bash
# 1. With Fan OFF: Note "Sensor Voltage" in Serial (e.g., 1.65V)
#    → This is your OFFSET_VOLTAGE
# 2. With Fan ON: Note current reading
#    If using known load (e.g., 1A): 
#    factor = (voltage - offset) / 1.0
# 3. Update config.h with measured values
# 4. Re-upload firmware
# 5. Verify dashboard shows correct current
```

### Phase 6: Cloud Integration Test
```bash
# 1. Configure MQTT broker (EMQX Cloud / HiveMQ)
# 2. Update config.h with broker URL, credentials
# 3. Register device in dashboard (Admin → Devices)
# 4. Approve device in dashboard
# 4. Verify:
#    - Dashboard shows "LIVE HARDWARE"
#    - PIR motion → Fan auto-on
#    - Dashboard "Turn ON/OFF" works
#    - Current readings appear
#    - Current protection triggers at threshold
```

---

## 10. Troubleshooting Quick Reference

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| ESP32 won't connect WiFi | Wrong credentials / 5GHz | Check SSID/pass, use 2.4GHz only |
| MQTT connection failed | Wrong port/TLS | Port 8883 for TLS, 1883 for plain; check certs |
| MQTT auth failed | Wrong user/pass | Check broker credentials |
| PIR always HIGH/LOW | Wiring / faulty sensor | Check wiring, test with multimeter |
| Relay doesn't click | Logic inverted / power | Check RELAY_ACTIVE_HIGH, verify 5V to relay VCC |
| Fan doesn't spin | Relay wiring / power | Check relay COM/NO, fan power supply |
| Current always 0A | ACS712 wiring / calibration | Check voltage divider, measure offset voltage |
| Current reads wrong | Wrong calibration | Recalibrate with known load |
| Fan won't turn off | Protection triggered | Check current threshold, reset protection |
| MQTT disconnects | Keepalive / network | Increase keepalive, check WiFi stability |
| Dashboard shows "SIMULATED" | No telemetry received | Check MQTT connection, device approval |

---

## 11. Verification Checklist (Pre-Deployment)

### Hardware
- [ ] All connections verified with multimeter
- [ ] No short circuits (continuity test)
- [ ] All grounds common
- [ ] Voltage divider on ACS712 correct (3.3V max)
- [ ] Relay module logic verified (Active-LOW/High)
- [ ] PIR sensor tested and calibrated
- [ ] ACS712 offset voltage measured
- [ ] Fan spins correctly on relay activation

### Firmware
- [ ] `config.h` updated with credentials
- [ ] Device ID matches backend registration
- [ ] Building ID matches backend
- [ ] MQTT broker URL uses `mqtts://` for TLS
- [ ] CA certificate configured (production)

### Dashboard
- [ ] Device shows "LIVE HARDWARE" (not SIMULATED)
- [ ] PIR motion triggers fan in AUTO mode
- [ ] Manual fan ON/OFF works
- [ ] Current readings appear and update
- [ ] Current protection triggers at threshold
- [ ] Pump control works (simulated)
- [ ] Valve shows "NOT CONNECTED"
- [ ] Command history shows acknowledgements
- [ ] Reconnection works after WiFi/MQTT drop

---

## 📞 Emergency Stop Procedure

If anything behaves dangerously:
1. **Immediate:** Unplug 12V adapter from wall
2. **Secondary:** Press ESP32 EN (reset) button
3. **Dashboard:** Click "Emergency Main Cutoff" button
4. **Verify:** All relays OFF, fan stopped, pump stopped

---

*Generated for S.E.N.S.E. v1.1.0 | Keep this guide with your hardware*