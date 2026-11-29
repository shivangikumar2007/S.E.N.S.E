# S.E.N.S.E. Deployment & Hardware Integration Guide

> **S.E.N.S.E.** — Smart-resource & Energy Network System for Efficiency  
> **Version:** 1.1.0 | **Updated:** 2026-11-29

---

## 📋 Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Original Colour Palette & Design System](#2-original-colour-palette--design-system)
3. [GitHub Repository & Branching Strategy](#3-github-repository--branching-strategy)
4. [Vercel Deployment Configuration](#4-vercel-deployment-configuration)
5. [MQTT Broker Setup](#5-mqtt-broker-setup)
6. [Backend Deployment](#6-backend-deployment)
7. [Frontend Deployment](#7-frontend-deployment)
8. [Virtual Device Simulator](#8-virtual-device-simulator)
9. [Physical Hardware Integration](#9-physical-hardware-integration)
10. [Troubleshooting Guide](#10-troubleshooting-guide)
11. [Architecture Diagrams](#11-architecture-diagrams)

---

## 1. Architecture Overview

### 1.1 System Components

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           S.E.N.S.E. SYSTEM ARCHITECTURE                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐               │
│  │   ESP32      │     │  MQTT Cloud  │     │   Backend    │               │
│  │  Hardware    │◄───►│   Broker     │◄───►│   (Node.js)  │               │
│  │              │     │  (EMQX/Hive) │     │              │               │
│  │ • PIR GPIO25 │     │              │     │ • Express    │               │
│  │ • ACS712     │     │  TLS/SSL     │     │ • WebSocket  │               │
│  │   GPIO34     │     │  Auth        │     │ • Device API │               │
│  │ • Relay 15   │     │  Topics:     │     │ • Auth       │               │
│  │   (Fan)      │     │  sense/      │     │              │               │
│  │ • Relay 18   │     │  {building}/ │     │              │               │
│  │   (Pump)     │     │  {device}/   │     │              │               │
│  │ • Relay 19   │     │   telemetry  │     │              │               │
│  │   (Valve)    │     │   commands   │     │              │               │
│  └──────────────┘     │   acks       │     └──────┬───────┘               │
│                       │   heartbeat  │            │                       │
│                       │   status     │            │                       │
│                       └──────┬───────┘            │                       │
│                              │                    │                       │
│                              ▼                    ▼                       │
│                       ┌──────────────────────────────────────┐           │
│                       │         VERCEL FRONTEND              │           │
│                       │  (React + TypeScript + Vite)         │           │
│                       │                                      │           │
│                       │  • Dashboard Overview                │           │
│                       │  • Digital Twin                      │           │
│                       │  • Analytics / AI Engine             │           │
│                       │  • Alerts Center                     │           │
│                       │  • Controls (Hardware)               │           │
│                       │  • Building Management               │           │
│                       │  • Tutorial / Onboarding             │           │
│                       └──────────────────────────────────────┘           │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Data Flow

```
ESP32 Hardware                    MQTT Broker                    Backend                    Frontend
    │                                 │                              │                          │
    ├── Telemetry ─────────────────►  │                              │                          │
    │    (5s interval)               │                              │                          │
    │                                 ├────────────────────────────► │                          │
    │                                 │         Telemetry            │                          │
    │                                 │                              ├──────────────────────► │
    │                                 │                              │      WebSocket         │
    │                                 │                              │                          │
    │                                 │◄─────────────────────────────┤      Commands          │
    │      Commands                   │          Commands            │                          │
    ◄─────────────────────────────────┤                              │                          │
    │                                 │                              │                          │
    │   Acknowledgements ──────────►  │                              │                          │
    │                                 ├────────────────────────────► │                          │
    │                                 │        Acknowledgements      │                          │
    │                                 │                              │                          │
```

---

## 2. Original Colour Palette & Design System

### 2.1 Verified Original Palette

The **original S.E.N.S.E. colour palette** is a **warm light beige/brown theme** (not blue/dark). This palette is defined in `sense/src/index.css` and must be preserved.

```css
:root {
  /* Warm light beige palette */
  --bg-base: #f5efe6;                    /* Main background - warm off-white */
  --bg-surface: #ede3d5;                 /* Card/surface background */
  --bg-surface-elevated: #faf5ee;        /* Elevated surfaces */
  --bg-surface-translucent: rgba(245, 239, 230, 0.92);
  --bg-card: rgba(255, 251, 244, 0.85);
  --bg-card-hover: rgba(255, 248, 236, 0.97);

  --border-subtle: rgba(160, 120, 70, 0.2);
  --border-focus: rgba(180, 130, 70, 0.55);
  --border-highlight: rgba(190, 145, 90, 0.5);

  --text-primary: #2c1e0f;               /* Dark brown - primary text */
  --text-secondary: #6b4f35;             /* Medium brown - secondary text */
  --text-muted: #9e7a56;                 /* Muted brown - hints/labels */
  --text-brand: #b5682a;                 /* Brand brown */

  /* Accent colours (warm palette) */
  --accent-cyan: #b5682a;        /* Actually warm brown - primary accent */
  --accent-blue: #7a5230;        /* Darker brown */
  --accent-teal: #6b7a42;        /* Olive green */
  --accent-emerald: #5e7a3a;     /* Green - success */
  --accent-amber: #c98a2a;       /* Amber - warning */
  --accent-rose: #c0553a;        /* Rose - error/critical */
  --accent-purple: #7a5c6e;      /* Mauve */

  /* Glow effects */
  --glow-cyan: 0 0 25px rgba(181, 104, 42, 0.18);
  --glow-emerald: 0 0 25px rgba(94, 122, 58, 0.18);
  --glow-amber: 0 0 25px rgba(201, 138, 42, 0.18);
  --glow-rose: 0 0 25px rgba(192, 85, 58, 0.22);
}
```

### 2.2 Typography

```css
--font-main: 'Outfit', -apple-system, BlinkMacSystemFont, sans-serif;
--font-mono: 'JetBrains Mono', monospace;
```

### 2.3 Spacing & Radius Scale

```css
--space-1: 4px;   --space-2: 8px;   --space-3: 12px;
--space-4: 16px;  --space-5: 20px;  --space-6: 24px;
--space-8: 32px;  --space-10: 40px; --space-12: 48px;

--radius-sm: 6px;    --radius-md: 12px;
--radius-lg: 16px;   --radius-xl: 24px;
--radius-pill: 9999px;
```

### 2.4 Breakpoints (Mobile-First)

| Breakpoint | Variable | Width |
|------------|----------|-------|
| Mobile | --bp-xs | 320px |
| Mobile Large | --bp-sm | 480px |
| Tablet | --bp-md | 768px |
| Desktop | --bp-lg | 1024px |
| Large Desktop | --bp-xl | 1280px |
| XL Desktop | --bp-xxl | 1440px |

### 2.5 Preservation Rules

> **CRITICAL**: Do NOT change the colour palette. The warm beige/brown theme IS the original S.E.N.S.E. identity. The "blue/dark theme" seen on some Vercel deployments is a caching/branch issue, not the intended design.

- ✅ Preserve all CSS variables exactly as defined
- ✅ Use semantic colour names (`--accent-emerald` for success, `--accent-rose` for errors)
- ❌ Do NOT introduce blue/purple as primary colours
- ❌ Do NOT replace the warm palette with a "modern" blue theme
- ✅ All new components must use existing CSS variables

---

## 3. GitHub Repository & Branching Strategy

### 3.1 Repository Structure

```
https://github.com/shivangikumar2007/S.E.N.S.E.git
├── sense/                          # React Frontend (Vite + React + TS)
│   ├── src/
│   │   ├── components/             # React components
│   │   ├── context/                # React contexts (Tutorial)
│   │   ├── hooks/                  # Custom hooks
│   │   ├── services/               # Business logic
│   │   ├── styles/                 # CSS (responsive.css)
│   │   ├── types/                  # TypeScript types
│   │   └── App.tsx                 # Main app component
│   ├── public/                     # Static assets
│   ├── dist/                       # Build output (gitignored)
│   ├── vercel.json                 # Vercel config
│   └── package.json
├── Anomaly Input/                  # Backend (Node.js + Express)
│   ├── middleware/
│   │   ├── auth.js                 # JWT auth
│   │   ├── devices/                # Device management
│   │   ├── controllers/            # Sensor data handling
│   │   └── securityFirewall.js     # Helmet + Rate limiting
│   ├── virtualDevice.js            # Virtual ESP32 simulator
│   └── server.js                   # Express + WebSocket + MQTT
├── ESP32_PIR_CURRENT_SENSOR.ino    # ESP32 Firmware
├── ESP32_config.example.h          # ESP32 config template
├── DEVICE_PROTOCOL.md              # MQTT protocol spec
├── HARDWARE_INTEGRATION_GUIDE.md   # Hardware wiring guide
├── SENSE_DEPLOYMENT_AND_HARDWARE_GUIDE.md  # This file
└── README.md
```

### 3.2 Branching Strategy

| Branch | Purpose | Deployment |
|--------|---------|------------|
| `master` | Production-ready code | Vercel Production |
| `develop` | Integration branch | Vercel Preview |
| `feature/*` | Feature branches | Vercel Preview (auto) |
| `hotfix/*` | Emergency fixes | Vercel Production (manual) |

### 3.3 Commit Convention

```
<type>(<scope>): <description>

Types: feat, fix, docs, style, refactor, test, chore, perf
Scopes: frontend, backend, hardware, tutorial, responsive, mqtt, auth

Examples:
feat(frontend): add mobile bottom navigation
fix(backend): mqtt reconnection logic
docs(hardware): update wiring diagram
```

---

## 4. Vercel Deployment Configuration

### 4.1 vercel.json (Already Created)

Location: `sense/vercel.json`

Key settings:
- **Framework**: Vite (auto-detected)
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Root Directory**: `sense` (configured in Vercel dashboard)
- **Build Command**: `npm run build` (runs `tsc && vite build`)

### 4.2 Vercel Dashboard Configuration

| Setting | Value |
|---------|-------|
| **Project Name** | `sense-smart-resource-dashboard` |
| **Framework Preset** | Vite |
| **Root Directory** | `sense` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Install Command** | `npm install` |
| **Node.js Version** | 20.x (or 18.x) |

### 4.3 Environment Variables (Vercel Dashboard)

| Variable | Value | Scope |
|----------|-------|-------|
| `NODE_ENV` | `production` | Production |
| `VITE_API_URL` | `https://your-backend-domain.railway.app` | Production |
| `VITE_WS_URL` | `wss://your-backend-domain.railway.app` | Production |

### 4.5 Deployment Verification

```bash
# Check build output
npm run build

# Verify CSS variables in build output
grep "bg-base" dist/assets/index-*.css

# Test locally with production build
npm run preview
```

### 4.6 Vercel Deployment Discrepancy Fix

**Problem**: Different colour themes on production vs preview deployments.

**Root Cause**: The `master` branch in Vercel may be deploying an older commit, or the production URL points to an older deployment.

**Fix**:
1. Go to Vercel Dashboard → Project → Settings → Git
2. Set **Production Branch** to `master`
3. Ensure **Production Deployment** is triggered on push to `master`
4. Check **Deployment Logs** for the commit hash being deployed
5. Verify the commit matches `HEAD` of `master`

```bash
# Check current HEAD
git rev-parse HEAD

# Compare with Vercel deployment (check in Vercel dashboard)
# They should match!
```

---

## 5. MQTT Broker Setup

### 5.1 Recommended Brokers

| Broker | Free Tier | TLS | Max Connections | Best For |
|--------|-----------|-----|-----------------|----------|
| **EMQX Cloud** | 100 connections | ✅ | 100 | Production |
| **HiveMQ Cloud** | 100 devices | ✅ | 100 | Production |
| **Mosquitto (self-hosted)** | Unlimited | ✅ | Unlimited | Development |
| **Eclipse Mosquitto (local)** | Unlimited | Optional | Unlimited | Testing |

### 5.2 EMQX Cloud Setup (Recommended)

1. **Create Account**: Go to https://cloud.emqx.com/
2. **Create Deployment**:
   - Plan: Free (100 connections)
   - Region: Closest to your users
   - Version: EMQX 5.x
3. **Configure Authentication**:
   - Enable **Username/Password** authentication
   - Create user: `sense_device` / `strong_password_here`
4. **Configure ACL** (Access Control):
   ```
   Topic: sense/+/+/telemetry  → Publish/Subscribe
   Topic: sense/+/+/commands   → Subscribe
   Topic: sense/+/+/acks       → Publish
   Topic: sense/+/+/heartbeat  → Publish
   Topic: sense/+/+/status     → Publish
   Topic: sense/+/+/config     → Subscribe
   ```
5. **Get Connection Details**:
   - Host: `your-deployment.emqx.cloud`
   - Port: `8883` (TLS) or `1883` (non-TLS)
   - Username: `sense_device`
   - Password: `your_password`

### 5.3 Environment Variables for Backend

```bash
# .env file (Anomaly Input/.env)
MQTT_BROKER_URL=mqtts://your-deployment.emqx.cloud:8883
MQTT_USERNAME=sense_device
MQTT_PASSWORD=your_strong_password
PORT=3000
JWT_SECRET=your_super_secret_jwt_key_64_chars_min
NODE_ENV=production
FRONTEND_URL=https://your-vercel-app.vercel.app
```

### 5.4 ESP32 Firmware Configuration

Update `ESP32_config.example.h` → copy to `config.h`:

```cpp
// config.h - COPY THIS FILE AND EDIT
#ifndef CONFIG_H
#define CONFIG_H

// WiFi
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// MQTT Broker (EMQX Cloud example)
const char* MQTT_BROKER = "your-deployment.emqx.cloud";
const int MQTT_PORT = 8883;
const char* MQTT_USERNAME = "sense_device";
const char* MQTT_PASSWORD = "your_password";
const bool MQTT_USE_TLS = true;

// Device Identity
const char* DEVICE_ID = "sense-esp32-001";
const char* BUILDING_ID = "tower-alpha";

// Hardware Pins
const int PIR_PIN = 25;
const int CURRENT_PIN = 34;
const int RELAY_FAN_PIN = 15;
const int RELAY_PUMP_PIN = 18;
const int RELAY_VALVE_PIN = 19;

// Relay Logic (false = ACTIVE-LOW, typical for relay modules)
const bool RELAY_ACTIVE_HIGH = false;

// ACS712 Calibration (MEASURE THESE!)
const float ACS712_CALIBRATION_FACTOR = 0.185;  // V/A for 5A model
const float ACS712_OFFSET_VOLTAGE = 1.65;       // Measure with no load

#endif
```

---

## 6. Backend Deployment

### 6.1 Hosting Options (Student-Friendly)

| Platform | Free Tier | Persistent | WebSocket | MQTT | Best For |
|----------|-----------|------------|-----------|------|----------|
| **Railway** | $5 credit/mo | ✅ | ✅ | ✅ | Best overall |
| **Render** | Free tier | ✅ | ✅ | ❌* | Good alternative |
| **Fly.io** | Free allowance | ✅ | ✅ | ✅ | Advanced |
| **VPS (DigitalOcean)** | $4/mo | ✅ | ✅ | ✅ | Full control |

*Render doesn't support persistent MQTT connections well.

### 6.2 Railway Deployment (Recommended)

1. **Connect GitHub**:
   - Go to https://railway.app/
   - New Project → Deploy from GitHub repo
   - Select `shivangikumar2007/S.E.N.S.E`
   - Root Directory: `Anomaly Input`

2. **Configure Environment Variables** (Railway Dashboard → Variables):
   ```env
   MQTT_BROKER_URL=mqtts://your-deployment.emqx.cloud:8883
   MQTT_USERNAME=sense_device
   MQTT_PASSWORD=your_password
   JWT_SECRET=your_super_secret_jwt_key_64_chars_min
   NODE_ENV=production
   PORT=3000
   FRONTEND_URL=https://your-app.vercel.app
   ```

3. **Deploy Settings**:
   - Build Command: (none needed for Node.js)
   - Start Command: `node server.js`
   - Port: `3000` (Railway assigns dynamically)

4. **Custom Domain** (Optional):
   - Settings → Domains → Add `api.yourdomain.com`

### 6.3 Backend Health Check

```bash
# Test health endpoint
curl https://your-backend.railway.app/api/health

# Expected response:
{
  "status": "ok",
  "timestamp": "2026-...",
  "mqttConnected": true,
  "uptime": 123.45
}
```

### 6.4 Backend Logs Monitoring

```bash
# Railway CLI
railway logs --tail

# Or dashboard: Railway → Project → Deployments → View Logs
```

---

## 7. Frontend Deployment

### 7.1 Vercel Deployment (Automatic)

1. **Connect Repository**:
   - Vercel Dashboard → Add New Project
   - Import `shivangikumar2007/S.E.N.S.E`
   - Root Directory: `sense`

2. **Build Settings** (Auto-detected):
   - Framework: Vite
   - Build Command: `npm run build`
   - Output: `dist`
   - Install: `npm install`

3. **Environment Variables** (Vercel Dashboard → Settings → Environment Variables):
   ```
   VITE_API_URL=https://your-backend.railway.app
   VITE_WS_URL=wss://your-backend.railway.app
   ```

4. **Deploy**:
   - Push to `master` → Auto-deploys to production
   - PRs → Preview deployments

### 7.2 Post-Deployment Verification

```bash
# 1. Check colour palette
# Visit https://your-app.vercel.app
# Verify warm beige background (#f5efe6), not blue!

# 2. Test responsive design
# Chrome DevTools → Device toolbar
# Test: 375px (mobile), 768px (tablet), 1440px (desktop)

# 3. Test onboarding
# First visit → Should show welcome modal → "Start Guided Tour"

# 4. Test WebSocket connection
# DevTools → Network → WS
# Should connect to wss://your-backend.railway.app/ws
```

---

## 8. Virtual Device Simulator

### 8.1 Purpose

Test the entire S.E.N.S.E. system **without physical hardware**. The simulator:
- Connects to the same MQTT broker as real hardware
- Simulates PIR motion, fan current, pump state
- Handles commands and sends acknowledgements
- Publishes telemetry, heartbeats, status updates

### 8.2 Installation

```bash
cd "Anomaly Input"
npm install mqtt  # Already in package.json
```

### 8.3 Running the Simulator

```bash
cd "Anomaly Input"

# Basic local testing (requires local MQTT broker)
node virtualDevice.js

# With cloud MQTT (EMQX Cloud)
node virtualDevice.js \
  --mqtt-url mqtts://your-broker.emqx.cloud:8883 \
  --username sense_device \
  --password your_password \
  --tls \
  --device-id sense-sim-001 \
  --building-id tower-alpha

# Using environment variables
MQTT_BROKER_URL=mqtts://your-broker.emqx.cloud:8883 \
MQTT_USERNAME=sense_device \
MQTT_PASSWORD=your_password \
node virtualDevice.js

# Custom intervals for faster testing
node virtualDevice.js --interval 1000 --pir-interval 5000

# Disable PIR simulation
node virtualDevice.js --no-pir
```

### 8.4 Simulator Capabilities

| Feature | Simulated | Details |
|---------|-----------|---------|
| PIR Motion | ✅ | Random 15% chance per interval |
| Fan AUTO Mode | ✅ | PIR-based with timeout |
| Fan MANUAL Mode | ✅ | Timed override |
| Current Sensor | ✅ | Simulated noise + fan current |
| Current Protection | ✅ | Anomaly detection + shutdown |
| Pump Control | ✅ | Timed ON with auto-off |
| Telemetry | ✅ | Every 5s (configurable) |
| Heartbeat | ✅ | Every 30s |
| Commands | ✅ | Fan, Pump, Mode, Threshold, PIR |
| Acknowledgements | ✅ | Correlation IDs |
| Config Updates | ✅ | Remote config push |

### 8.5 Testing Checklist with Simulator

```bash
# 1. Start backend
cd "Anomaly Input"
npm start

# 2. Start frontend
cd ../sense
npm run dev

# 3. Start simulator
cd ../Anomaly Input
node virtualDevice.js --interval 1000 --pir-interval 5000

# 4. Test flow:
# - Open http://localhost:5173
# - Login as Administrator
# - Go to Controls tab
# - Verify Device Status Panel shows "LIVE HARDWARE"
# - Click Fan ON → Verify acknowledgement → Verify telemetry
# - Click Pump ON → Verify auto-off after 5min
# - Test Fan AUTO mode → Simulate PIR motion
# - Test Current Protection → Lower threshold to 0.1A
```

---

## 9. Physical Hardware Integration

### 9.1 Hardware Bill of Materials

| Component | Qty | Part Number | Notes |
|-----------|-----|-------------|-------|
| ESP32 DevKit | 1 | ESP32-WROOM-32 | DevKit C v4 recommended |
| PIR Sensor | 1 | HC-SR501 | 3.3V compatible |
| ACS712 Current Sensor | 1 | ACS712-05A | 5A recommended for fan |
| 3-Channel Relay Module | 1 | SRD-05VDC-SL-C | Active-LOW typical |
| 5V DC Fan | 1 | 40x40x10mm | Connected to Relay 1 |
| 12V DC Power Adapter | 1 | 12V 2A | For fan/pump power |
| HW-045 Buck Converter | 1 | LM2596 based | 12V → 5V |
| Breadboard + Jumper Wires | - | - | For prototyping |

### 9.2 NOT Used in Current Phase
| Component | Status |
|-----------|--------|
| 24V Solenoid Valve | Reserved for Relay 3 |
| Water Flow Sensor | Not available |
| Water Pump | Broken - simulated only |

---

### 9.3 Wiring Diagram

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
                    └────────┬────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
        ┌──────────┐   ┌──────────┐   ┌──────────┐
        │  Fan     │   │  Pump    │   │ Valve    │
        │ (Relay 1)│   │ (Relay 2)│   │ (Relay 3)│
        │ CONNECTED│   │ RESERVED │   │ RESERVED │
        └──────────┘   └──────────┘   └──────────┘
```

### 9.4 ACS712 Voltage Divider (Important!)
The ESP32 ADC max input is 3.3V. ACS712 outputs 0-5V. Use a voltage divider:
```
ACS712 VOUT ──[10kΩ]───┬───[20kΩ]─── GND
                       │
                   GPIO34
```
This gives 0-3.3V range for 0-5V input.

### 9.5 Relay Logic Verification
**Most relay modules are ACTIVE-LOW** (LOW = ON, HIGH = OFF).
Test with multimeter before connecting loads:
- Measure relay COM-NO continuity when GPIO is LOW
- If closed when LOW → ACTIVE-LOW (default in config)
- If closed when HIGH → ACTIVE-HIGH (change `RELAY_ACTIVE_HIGH = true`)

---

## 10. Troubleshooting Guide

### 10.1 Quick Diagnostic Commands

```bash
# Frontend build test
cd sense && npm run build

# Frontend tests
cd sense && npm run test

# Backend start
cd "Anomaly Input" && npm start

# ESP32 Serial Monitor (Arduino IDE)
# Tools → Serial Monitor (115200 baud)
```

### 10.2 Common Issues & Fixes

| Symptom | Cause | Fix |
|---------|-------|-----|
| **Blue/dark theme on Vercel** | Wrong deployment / cache | Hard refresh (Ctrl+Shift+R), check Vercel deploy commit |
| **Two headers on mobile** | CSS import order | Ensure responsive.css loads AFTER index.css in main.tsx |
| **MQTT connection failed** | Wrong port/TLS | Check port 8883 for TLS, 1883 for plain |
| **No telemetry in dashboard** | MQTT not connected | Check broker URL, credentials, TLS |
| **Fan doesn't turn on** | Relay logic wrong | Check RELAY_ACTIVE_HIGH matches hardware |
| **Current reads 0A** | ACS712 wiring/calibration | Measure offset voltage, check voltage divider |
| **Pump doesn't run** | Power/relay issue | Check 12V→5V buck, relay wiring |
| **WebSocket fails** | Proxy config | Check vite.config.ts proxy settings |
| **Vercel shows old version** | Deploy commit mismatch | Check Vercel deploy logs, force redeploy |

### 10.3 ESP32 Serial Monitor Debugging

Key log messages to watch for:
```
[BOOT] Setup complete, entering main loop
[WiFi] Connected! IP: 192.168.x.x, RSSI: -45 dBm
[MQTT] Connected to broker
[MQTT] Subscribed to sense/tower-alpha/sense-esp32-001/commands
[PIR] Stabilizing (30s)... → [PIR] Ready
[CURRENT] Initial: raw=2048, V=1.650, I=0.000A
[MQTT] Telemetry published
[MQTT] Heartbeat published
```

---

## 11. Architecture Diagrams

### 11.1 Complete System (Mermaid)

```mermaid
graph TB
    subgraph Hardware["🔧 Hardware Layer"]
        ESP32[ESP32 DevKit]
        PIR[PIR Sensor GPIO25]
        ACS712[ACS712 Current GPIO34]
        Relay1[Relay 1 Fan GPIO15]
        Relay2[Relay 2 Pump GPIO18]
        Relay3[Relay 3 Valve GPIO19]
    end

    subgraph Network["🌐 Network Layer"]
        WiFi[(WiFi 2.4GHz)]
        MQTTBroker[MQTT Broker<br/>EMQX Cloud / HiveMQ]
        TLS[TLS 1.2/1.3]
    end

    subgraph Cloud["☁️ Cloud Layer"]
        Backend[Node.js Backend<br/>Express + WebSocket + MQTT]
        DeviceReg[(Device Registry<br/>JSON File)]
        WebSocket[WebSocket Server]
        REST[REST API]
    end

    subgraph Frontend["💻 Frontend (Vercel)"]
        Dashboard[Dashboard Overview]
        DigitalTwin[Digital Twin]
        Analytics[Analytics/AI]
        Alerts[Alerts Center]
        Controls[Controls Panel]
    end

    ESP32 --> PIR
    ESP32 --> ACS712
    ESP32 --> Relay1
    ESP32 --> Relay2
    ESP32 --> Relay3
    
    ESP32 --> WiFi
    WiFi --> MQTTBroker
    MQTTBroker -.->|TLS| TLS
    
    MQTTBroker <--->|MQTT over TLS| Backend
    Backend --> DeviceReg
    Backend --> WebSocket
    Backend --> REST
    
    Frontend -.->|HTTPS/WSS| Backend
    Dashboard --> Frontend
    DigitalTwin --> Frontend
    Analytics --> Frontend
    Alerts --> Frontend
    Controls --> Frontend
```

### 11.2 MQTT Topic Structure

```mermaid
graph LR
    subgraph Building["Building: tower-alpha"]
        subgraph Device["Device: sense-esp32-001"]
            Telemetry[telemetry]
            Commands[commands]
            Acks[acks]
            Heartbeat[heartbeat]
            Status[status]
            Config[config]
        end
    end

    Telemetry -->|QoS 1| MQTT
    Commands -->|QoS 1| MQTT
    Acks -->|QoS 1| MQTT
    Heartbeat -->|QoS 1| MQTT
    Status -->|QoS 1| MQTT
    Config -->|QoS 1| MQTT

    MQTT -->|Subscribe| Backend
    Backend -->|Publish| MQTT
```

### 11.3 Command Flow Sequence

```mermaid
sequenceDiagram
    participant User as 👤 User (Frontend)
    participant Backend as ☁️ Backend API
    participant MQTT as 📡 MQTT Broker
    participant ESP32 as 🔧 ESP32 Device

    User->>Backend: POST /api/devices/{id}/commands/fan {action: "on"}
    Backend->>Backend: Validate permissions & payload
    Backend->>MQTT: Publish to sense/{building}/{device}/commands
    MQTT-->>ESP32: Deliver command (QoS 1)
    ESP32->>ESP32: Execute fan ON
    ESP32->>MQTT: Publish ack to sense/.../acks
    MQTT-->>Backend: Deliver acknowledgement
    Backend-->>User: Return {success: true, acknowledgement}
    ESP32->>MQTT: Publish telemetry (fan state: on)
    MQTT-->>Backend: Deliver telemetry
    Backend->>Frontend: WebSocket broadcast
    Frontend->>User: Update UI (Fan: ON ✅)
```

---

## 📋 Quick Reference Card

### Essential Commands

```bash
# Development
cd sense && npm run dev          # Frontend dev server
cd "Anomaly Input" && npm start  # Backend dev server
npm run build                    # Production build
npm run test                     # Run tests

# Virtual Device
cd "Anomaly Input" && node virtualDevice.js --interval 1000

# ESP32 Firmware
# 1. Copy ESP32_config.example.h → config.h
# 2. Edit config.h with credentials
# 3. Open ESP32_PIR_CURRENT_SENSOR.ino in Arduino IDE
# 4. Select ESP32 Dev Module board
# 5. Install PubSubClient + ArduinoJson libraries
# 6. Upload to ESP32

# Login Credentials (Demo)
# Administrator: agrimaagnihotri10@gmail.com / 1234
# Owner: owner.thinksync@smartinfra.io / owner2026
# Resident: any email/password + select building
```

---

## 🎯 Final Verification Checklist

Before considering deployment complete:

- [ ] **Colour Palette**: Warm beige (`#f5efe6`) visible, not blue
- [ ] **Responsive**: Mobile (375px), Tablet (768px), Desktop (1440px) all work
- [ ] **No Duplicate Headers**: Only one header visible per viewport
- [ ] **Tutorial Works**: Welcome modal → Guided tour → Skip/Complete
- [ ] **Simulator Runs**: Connects to MQTT, publishes telemetry
- [ ] **Commands Work**: Fan ON/OFF, Pump ON/OFF, Mode switching
- [ ] **MQTT TLS**: Backend connects to cloud broker securely
- [ ] **Auth Works**: Login → Role-based navigation
- [ ] **WebSocket**: Frontend receives real-time updates
- [ ] **Auth Works**: Login → Role-based navigation

The system is now ready for genuine remote hardware control with a fully functional simulation fallback! 🚀