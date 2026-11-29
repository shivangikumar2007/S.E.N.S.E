/**
 * Virtual ESP32 Device Simulator for S.E.N.S.E.
 * 
 * This simulator mimics the ESP32 firmware behavior for testing without physical hardware.
 * It connects to the MQTT broker, registers as a device, and simulates:
 * - PIR motion detection
 * - Fan control (AUTO/MANUAL modes)
 * - ACS712 current sensor readings
 * - Pump control
 * - Telemetry publishing
 * - Command handling and acknowledgements
 * - Heartbeat and status updates
 * 
 * Usage:
 *   node virtualDevice.js [options]
 * 
 * Options:
 *   --device-id <id>       Device ID (default: auto-generated)
 *   --building-id <id>     Building ID (default: tower-alpha)
 *   --mqtt-url <url>       MQTT broker URL (default: mqtt://localhost:1883)
 *   --username <user>      MQTT username
 *   --password <pass>      MQTT password
 *   --tls                  Use TLS (mqtts://)
 *   --interval <ms>        Telemetry interval in ms (default: 5000)
 *   --pir-interval <ms>    PIR motion simulation interval (default: 30000)
 *   --no-pir               Disable PIR simulation
 *   --help                 Show this help
 * 
 * Environment variables (alternative to CLI options):
 *   MQTT_BROKER_URL, MQTT_USERNAME, MQTT_PASSWORD, DEVICE_ID, BUILDING_ID
 */

const mqtt = require('mqtt');
const { buildMqttTopics, DEVICE_PROTOCOL_VERSION, createCommandId, createCorrelationId } = require('./middleware/devices/protocol');

class VirtualDevice {
  constructor(options = {}) {
    this.deviceId = options.deviceId || `sim-${require('crypto').randomBytes(6).toString('hex')}`;
    this.buildingId = options.buildingId || 'tower-alpha';
    this.mqttUrl = options.mqttUrl || process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';
    this.username = options.username || process.env.MQTT_USERNAME || '';
    this.password = options.password || process.env.MQTT_PASSWORD || '';
    this.useTls = options.tls || this.mqttUrl.startsWith('mqtts://') || this.mqttUrl.startsWith('wss://');
    this.telemetryInterval = options.interval || 5000;
    this.pirInterval = options.pirInterval || 30000;
    this.enablePir = options.enablePir !== false;
    
    // Device configuration (mirrors ESP32 firmware)
    this.config = {
      deviceId: this.deviceId,
      buildingId: this.buildingId,
      firmwareVersion: '1.0.0-sim',
      hardwareVersion: 'ESP32-Simulator',
      macAddress: this.generateMacAddress(),
      fan: {
        pirTimeoutSeconds: 300,
        defaultMode: 'auto',
        relayPin: 15,
        activeHigh: true,
        currentProtection: {
          enabled: true,
          thresholdAmps: 2.0,
          shutdownDelaySeconds: 5,
          calibrationFactor: 0.185,
          offsetVoltage: 1.65
        }
      },
      pump: {
        relayPin: 18,
        activeHigh: true,
        maxRunDurationSeconds: 600,
        safeStartupPolicy: 'off'
      },
      valve: {
        relayPin: 19,
        activeHigh: true,
        connected: false,
        note: 'Future hardware - 24V solenoid valve not connected in current prototype'
      },
      pir: {
        pin: 25,
        debounceMs: 50
      },
      currentSensor: {
        pin: 34,
        adcResolution: 4095,
        referenceVoltage: 3.3,
        samplesPerReading: 20,
        calibrationFactor: 0.185,
        offsetVoltage: 1.65,
        anomalyThresholdAmps: 2.0
      },
      network: {
        mqttBroker: this.mqttUrl,
        mqttPort: this.mqttUrl.includes('8883') ? 8883 : 1883,
        mqttUseTls: this.useTls,
        clientId: this.deviceId,
        heartbeatIntervalSeconds: 30,
        commandTimeoutSeconds: 10
      },
      cloud: {
        enabled: true,
        apiEndpoint: '',
        deviceToken: `dev_${require('crypto').randomBytes(16).toString('hex')}`
      }
    };

    // Runtime state
    this.state = {
      fan: {
        mode: 'auto',
        relayState: 'off',
        motionDetected: false,
        lastMotionTime: 0,
        manualOverrideExpires: 0,
        currentAnomaly: false,
        anomalyDetectedTime: 0,
        protectionTriggered: false
      },
      pump: {
        relayState: 'off',
        runExpires: 0,
        commandPending: false
      },
      valve: {
        relayState: 'off',
        connected: false
      },
      system: {
        bootTime: Date.now(),
        lastTelemetry: 0,
        lastHeartbeat: 0,
        lastMqttReconnect: 0,
        wifiReconnectAttempts: 0,
        wifiRssi: -45,
        wifiConnected: true,
        mqttConnected: false,
        cloudRegistered: true
      },
      pir: {
        motionDetected: false,
        lastMotionTime: 0
      },
      currentSensor: {
        rawAdc: 2048,
        voltage: 1.65,
        currentAmps: 0,
        calibrated: true,
        anomalyDetected: false,
        anomalyThresholdAmps: 2.0
      }
    };

    this.mqttClient = null;
    this.topics = null;
    this.commandCallbacks = new Map();
    this.telemetryTimer = null;
    this.heartbeatTimer = null;
    this.pirTimer = null;
    this.reconnectTimer = null;
    this.mqttConnected = false;
    this.running = false;
    
    // Bind methods
    this.handleCommand = this.handleCommand.bind(this);
    this.handleConfig = this.handleConfig.bind(this);
  }

  generateMacAddress() {
    const bytes = require('crypto').randomBytes(6);
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join(':');
  }

  getRelayStateStr(state) {
    return state === 'on' ? 'on' : 'off';
  }

  getFanModeStr(mode) {
    return mode === 'auto' ? 'auto' : 'manual';
  }

  getUptimeSeconds() {
    return Math.floor((Date.now() - this.state.system.bootTime) / 1000);
  }

  getTimestamp() {
    const now = new Date();
    return now.toISOString();
  }

  // ──────────────────────────────────────────────────────────────
  // MQTT CONNECTION
  // ──────────────────────────────────────────────────────────────

  async connect() {
    return new Promise((resolve, reject) => {
      const mqttOptions = {
        clientId: this.config.deviceId,
        username: this.username,
        password: this.password,
        clean: true,
        reconnectPeriod: 5000,
        connectTimeout: 10000,
        keepalive: 60,
        rejectUnauthorized: false // For testing with self-signed certs
      };

      console.log(`[SIM] Connecting to ${this.mqttUrl} as ${this.config.deviceId}`);
      
      this.mqttClient = mqtt.connect(this.mqttUrl, mqttOptions);

      this.mqttClient.on('connect', () => {
        this.mqttConnected = true;
        console.log('[SIM] Connected to MQTT broker');
        
        this.topics = this.buildTopics();
        this.subscribeToTopics();
        this.publishStatus();
        
        this.startTimers();
        this.running = true;
        resolve();
      });

      this.mqttClient.on('reconnect', () => {
        console.log('[SIM] Reconnecting...');
      });

      this.mqttClient.on('close', () => {
        this.mqttConnected = false;
        console.log('[SIM] MQTT connection closed');
      });

      this.mqttClient.on('error', (err) => {
        console.error('[SIM] MQTT Error:', err.message);
        if (!this.mqttConnected) {
          reject(err);
        }
      });

      this.mqttClient.on('message', (topic, message) => {
        this.handleMessage(topic, message.toString());
      });

      // Connection timeout
      setTimeout(() => {
        if (!this.mqttConnected) {
          reject(new Error('Connection timeout'));
        }
      }, 15000);
    });
  }

  buildTopics() {
    const base = `sense/${this.buildingId}/${this.deviceId}`;
    return {
      telemetry: `${base}/telemetry`,
      commands: `${base}/commands`,
      acks: `${base}/acks`,
      heartbeat: `${base}/heartbeat`,
      status: `${base}/status`,
      config: `${base}/config`
    };
  }

  subscribeToTopics() {
    if (!this.mqttClient || !this.mqttConnected) return;

    const patterns = [
      this.topics.commands,
      this.topics.config
    ];

    for (const pattern of patterns) {
      this.mqttClient.subscribe(pattern, { qos: 1 }, (err) => {
        if (err) {
          console.error(`[SIM] Failed to subscribe to ${pattern}:`, err.message);
        } else {
          console.log(`[SIM] Subscribed to ${pattern}`);
        }
      });
    }
  }

  // ──────────────────────────────────────────────────────────────
  // MESSAGE HANDLING
  // ──────────────────────────────────────────────────────────────

  handleMessage(topic, payloadStr) {
    try {
      const data = JSON.parse(payloadStr);
      
      if (topic === this.topics.commands) {
        this.handleCommand(data);
      } else if (topic === this.topics.config) {
        this.handleConfig(data);
      }
    } catch (e) {
      console.error('[SIM] Failed to parse message:', e.message, 'Topic:', topic);
    }
  }

  handleCommand(data) {
    const commandId = data.id || '';
    const commandType = data.commandType || '';
    const correlationId = data.correlationId || '';
    const payload = data.payload || {};

    if (!commandId || !commandType || !correlationId) {
      console.log('[SIM] Invalid command: missing required fields');
      return;
    }

    console.log(`[SIM] Received command: ${commandType} (corr: ${correlationId})`);

    let success = false;
    let errorMsg = '';
    let resultingState = '';

    switch (commandType) {
      case 'fan_control':
        this.handleFanControl(payload, (success, errorMsg, resultingState) => {
          this.sendAcknowledgement(commandId, correlationId, success, resultingState, errorMsg);
        });
        return;

      case 'pump_control':
        this.handlePumpControl(payload, (success, errorMsg, resultingState) => {
          this.sendAcknowledgement(commandId, correlationId, success, resultingState, errorMsg);
        });
        return;

      case 'set_fan_mode':
        this.handleSetFanMode(payload, (success, errorMsg, resultingState) => {
          this.sendAcknowledgement(commandId, correlationId, success, resultingState, errorMsg);
        });
        return;

      case 'set_current_threshold':
        this.handleSetCurrentThreshold(payload, (success, errorMsg, resultingState) => {
          this.sendAcknowledgement(commandId, correlationId, success, resultingState, errorMsg);
        });
        return;

      case 'set_pir_timeout':
        this.handleSetPirTimeout(payload, (success, errorMsg, resultingState) => {
          this.sendAcknowledgement(commandId, correlationId, success, resultingState, errorMsg);
        });
        return;

      case 'emergency_stop':
        this.handleEmergencyStop(payload, (success, errorMsg, resultingState) => {
          this.sendAcknowledgement(commandId, correlationId, success, resultingState, errorMsg);
        });
        return;

      case 'reboot':
        console.log('[SIM] Reboot requested');
        this.sendAcknowledgement(commandId, correlationId, true, 'rebooting', '');
        setTimeout(() => {
          console.log('[SIM] Simulated reboot');
          this.restart();
        }, 100);
        return;

      default:
        console.log(`[SIM] Unknown command type: ${commandType}`);
        this.sendAcknowledgement(commandId, correlationId, false, '', `Unknown command type: ${commandType}`);
    }
  }

  handleFanControl(payload, callback) {
    const action = payload.action || '';
    
    if (action === 'on') {
      if (this.state.fan.protectionTriggered) {
        callback(false, 'Current protection active', '');
        return;
      }
      
      this.state.fan.relayState = 'on';
      
      if (payload.durationSeconds) {
        this.state.fan.mode = 'manual';
        this.state.fan.manualOverrideExpires = Date.now() + (payload.durationSeconds * 1000);
      }
      
      console.log('[SIM] Fan ON');
      callback(true, '', 'on');
      
    } else if (action === 'off') {
      this.state.fan.relayState = 'off';
      
      if (this.state.fan.mode === 'manual') {
        this.state.fan.manualOverrideExpires = 0;
      }
      
      console.log('[SIM] Fan OFF');
      callback(true, '', 'off');
      
    } else {
      callback(false, 'Invalid action: must be "on" or "off"', '');
    }
  }

  handlePumpControl(payload, callback) {
    const action = payload.action || '';
    const duration = payload.durationSeconds || 0;
    
    if (action === 'on' && duration > 0) {
      const maxDuration = this.config.pump.maxRunDurationSeconds;
      const actualDuration = Math.min(duration, maxDuration);
      
      this.state.pump.relayState = 'on';
      this.state.pump.runExpires = Date.now() + (actualDuration * 1000);
      this.state.pump.commandPending = true;
      
      console.log(`[SIM] Pump ON for ${actualDuration}s`);
      callback(true, '', 'on');
      
    } else if (action === 'off') {
      this.state.pump.relayState = 'off';
      this.state.pump.runExpires = 0;
      this.state.pump.commandPending = false;
      
      console.log('[SIM] Pump OFF');
      callback(true, '', 'off');
      
    } else {
      callback(false, 'Invalid action or duration', '');
    }
  }

  handleSetFanMode(payload, callback) {
    const mode = payload.mode || '';
    
    if (mode === 'auto') {
      this.state.fan.mode = 'auto';
      this.state.fan.manualOverrideExpires = 0;
      callback(true, '', 'auto');
    } else if (mode === 'manual') {
      this.state.fan.mode = 'manual';
      if (payload.manualOverrideDurationSeconds) {
        this.state.fan.manualOverrideExpires = Date.now() + (payload.manualOverrideDurationSeconds * 1000);
      }
      callback(true, '', 'manual');
    } else {
      callback(false, 'Invalid mode: must be "auto" or "manual"', '');
    }
  }

  handleSetCurrentThreshold(payload, callback) {
    const threshold = payload.thresholdAmps || 0;
    const delay = payload.shutdownDelaySeconds || 0;
    const enabled = payload.enabled !== undefined ? payload.enabled : true;
    
    if (threshold >= 0.1 && threshold <= 20 && delay >= 1 && delay <= 60) {
      this.config.fan.currentProtection.thresholdAmps = threshold;
      this.config.fan.currentProtection.shutdownDelaySeconds = delay;
      this.config.fan.currentProtection.enabled = enabled;
      this.config.currentSensor.anomalyThresholdAmps = threshold;
      
      console.log(`[SIM] Current threshold updated: ${threshold}A, delay: ${delay}s, enabled: ${enabled}`);
      callback(true, '', '');
    } else {
      callback(false, 'Invalid parameters', '');
    }
  }

  handleSetPirTimeout(payload, callback) {
    const timeout = payload.timeoutSeconds || 0;
    
    if (timeout >= 10 && timeout <= 3600) {
      this.config.fan.pirTimeoutSeconds = timeout;
      this.state.fan.pirTimeoutMs = timeout * 1000;
      
      console.log(`[SIM] PIR timeout updated: ${timeout}s`);
      callback(true, '', '');
    } else {
      callback(false, 'Invalid timeout', '');
    }
  }

  handleEmergencyStop(payload, callback) {
    const reason = payload.reason || '';
    const affectedRelays = payload.affectedRelays || [];
    
    for (const relay of affectedRelays) {
      if (relay === 1) {
        this.state.fan.relayState = 'off';
        this.state.fan.protectionTriggered = true;
      } else if (relay === 2) {
        this.state.pump.relayState = 'off';
        this.state.pump.runExpires = 0;
      } else if (relay === 3) {
        this.state.valve.relayState = 'off';
      }
    }
    
    console.log(`[SIM] Emergency stop: ${reason}`);
    callback(true, '', 'emergency_stop');
  }

  handleConfig(data) {
    const config = data.config || {};
    let updated = false;
    
    if (config.fan) {
      const fan = config.fan;
      if (fan.pirTimeoutSeconds) this.config.fan.pirTimeoutSeconds = fan.pirTimeoutSeconds;
      if (fan.defaultMode) this.config.fan.defaultMode = fan.defaultMode;
      if (fan.currentProtection) {
        const cp = fan.currentProtection;
        if (cp.enabled !== undefined) this.config.fan.currentProtection.enabled = cp.enabled;
        if (cp.thresholdAmps) {
          this.config.fan.currentProtection.thresholdAmps = cp.thresholdAmps;
          this.config.currentSensor.anomalyThresholdAmps = cp.thresholdAmps;
        }
        if (cp.shutdownDelaySeconds) this.config.fan.currentProtection.shutdownDelaySeconds = cp.shutdownDelaySeconds;
        if (cp.calibrationFactor) this.config.fan.currentProtection.calibrationFactor = cp.calibrationFactor;
        if (cp.offsetVoltage) this.config.fan.currentProtection.offsetVoltage = cp.offsetVoltage;
      }
      updated = true;
    }
    
    if (config.pump) {
      const pump = config.pump;
      if (pump.maxRunDurationSeconds) this.config.pump.maxRunDurationSeconds = pump.maxRunDurationSeconds;
      if (pump.safeStartupPolicy) this.config.pump.safeStartupPolicy = pump.safeStartupPolicy;
      updated = true;
    }
    
    if (config.currentSensor) {
      const cs = config.currentSensor;
      if (cs.anomalyThresholdAmps) this.config.currentSensor.anomalyThresholdAmps = cs.anomalyThresholdAmps;
      updated = true;
    }
    
    if (updated) {
      console.log('[SIM] Config updated from cloud');
    }
  }

  sendAcknowledgement(commandId, correlationId, success, state, error) {
    const doc = {
      commandId,
      deviceId: this.deviceId,
      correlationId,
      status: success ? 'acknowledged' : 'failed',
      timestamp: new Date().toISOString(),
      protocolVersion: '1.0.0'
    };
    
    if (state) doc.resultingState = state;
    if (error) doc.errorMessage = error;
    
    const output = JSON.stringify(doc);
    this.mqttClient.publish(this.topics.acks, output, { qos: 1 });
    console.log(`[SIM] Ack sent: ${success ? 'OK' : 'FAILED'}`);
  }

  // ──────────────────────────────────────────────────────────────
  // TELEMETRY & SENSORS
  // ──────────────────────────────────────────────────────────────

  readCurrentSensor() {
    // Simulate ACS712 readings with some noise
    const baseVoltage = this.config.fan.currentProtection.offsetVoltage || 1.65;
    const noise = (Math.random() - 0.5) * 0.02; // ±10mV noise
    const voltage = baseVoltage + noise;
    
    const rawAdc = Math.round((voltage / this.config.currentSensor.referenceVoltage) * this.config.currentSensor.adcResolution);
    
    let currentAmps = 0;
    let calibrated = false;
    
    if (this.config.fan.currentProtection.calibrationFactor > 0) {
      currentAmps = Math.abs(voltage - this.config.fan.currentProtection.offsetVoltage) / 
                    this.config.fan.currentProtection.calibrationFactor;
      calibrated = true;
    }
    
    // Add fan current when fan is on
    if (this.state.fan.relayState === 'on') {
      currentAmps += 0.5 + Math.random() * 0.3; // 0.5-0.8A fan current
    }
    
    const anomaly = calibrated && (currentAmps > this.config.currentSensor.anomalyThresholdAmps);
    
    // Update state
    this.state.currentSensor = {
      rawAdc,
      voltage: parseFloat(voltage.toFixed(3)),
      currentAmps: calibrated ? parseFloat(currentAmps.toFixed(3)) : undefined,
      calibrated,
      anomalyDetected: anomaly,
      anomalyThresholdAmps: this.config.currentSensor.anomalyThresholdAmps
    };
    
    // Handle current protection
    if (this.config.fan.currentProtection.enabled && calibrated && anomaly) {
      if (!this.state.fan.currentAnomaly) {
        this.state.fan.currentAnomaly = true;
        this.state.fan.anomalyDetectedTime = Date.now();
        console.log(`[SIM] CURRENT ANOMALY: ${currentAmps.toFixed(3)}A > ${this.config.currentSensor.anomalyThresholdAmps}A`);
      }
      
      if (!this.state.fan.protectionTriggered && 
          (Date.now() - this.state.fan.anomalyDetectedTime >= this.config.fan.currentProtection.shutdownDelaySeconds * 1000)) {
        this.state.fan.protectionTriggered = true;
        if (this.state.fan.relayState === 'on') {
          this.state.fan.relayState = 'off';
          console.log('[SIM] PROTECTION: Fan shut down due to current anomaly');
        }
      }
    } else {
      if (this.state.fan.currentAnomaly) {
        this.state.fan.currentAnomaly = false;
        console.log('[SIM] Current anomaly cleared');
      }
      
      if (this.state.fan.protectionTriggered && this.state.fan.mode === 'auto') {
        this.state.fan.protectionTriggered = false;
        console.log('[SIM] Protection reset, auto mode may restart fan');
      }
    }
    
    return this.state.currentSensor;
  }

  handlePIR() {
    if (!this.enablePir) return;
    
    // Simulate random motion detection
    const motionNow = Math.random() < 0.15; // 15% chance of motion per check
    const now = Date.now();
    
    if (motionNow && !this.state.pir.motionDetected) {
      this.state.pir.motionDetected = true;
      this.state.pir.lastMotionTime = now;
      console.log('[SIM] PIR: Motion detected');
    } else if (!motionNow && this.state.pir.motionDetected) {
      this.state.pir.motionDetected = false;
      console.log('[SIM] PIR: Motion ended, timeout started');
    }
    
    // In AUTO mode, handle fan based on PIR
    if (this.state.fan.mode === 'auto' && !this.state.fan.protectionTriggered) {
      let shouldRun = false;
      
      if (this.state.pir.motionDetected) {
        shouldRun = true;
      } else if (now - this.state.pir.lastMotionTime < this.config.fan.pirTimeoutSeconds * 1000) {
        shouldRun = true;
      }
      
      if (shouldRun && this.state.fan.relayState === 'off' && !this.state.fan.protectionTriggered) {
        this.state.fan.relayState = 'on';
        console.log('[SIM] Fan Auto ON (motion/timeout)');
      } else if (!shouldRun && this.state.fan.relayState === 'on') {
        this.state.fan.relayState = 'off';
        console.log('[SIM] Fan Auto OFF (timeout expired)');
      }
    }
    
    // Handle manual override expiry
    if (this.state.fan.mode === 'manual' && this.state.fan.manualOverrideExpires > 0) {
      if (Date.now() >= this.state.fan.manualOverrideExpires) {
        this.state.fan.mode = 'auto';
        this.state.fan.manualOverrideExpires = 0;
        console.log('[SIM] Manual override expired, returning to AUTO');
      }
    }
  }

  handlePump() {
    const now = Date.now();
    
    if (this.state.pump.relayState === 'on') {
      if (this.state.pump.runExpires > 0 && now >= this.state.pump.runExpires) {
        this.state.pump.relayState = 'off';
        this.state.pump.runExpires = 0;
        this.state.pump.commandPending = false;
        console.log('[SIM] Pump Auto OFF (max duration reached)');
      }
    }
  }

  // ──────────────────────────────────────────────────────────────
  // TELEMETRY PUBLISHING
  // ──────────────────────────────────────────────────────────────

  publishTelemetry() {
    const current = this.readCurrentSensor();
    this.handlePIR();
    this.handlePump();
    
    // Valve remains OFF (not connected)
    if (this.state.valve.relayState !== 'off') {
      this.state.valve.relayState = 'off';
    }
    
    const doc = {
      deviceId: this.deviceId,
      timestamp: this.getTimestamp(),
      protocolVersion: '1.0.0',
      
      pir: {
        motionDetected: this.state.pir.motionDetected,
        lastMotionSecondsAgo: this.state.pir.lastMotionTime > 0 ? 
          Math.floor((Date.now() - this.state.pir.lastMotionTime) / 1000) : null
      },
      
      currentSensor: {
        rawAdc: this.state.currentSensor.rawAdc,
        voltage: this.state.currentSensor.voltage,
        currentAmps: this.state.currentSensor.currentAmps,
        calibrated: this.state.currentSensor.calibrated,
        calibrationFactor: this.state.currentSensor.calibrated ? this.config.fan.currentProtection.calibrationFactor : undefined,
        anomalyDetected: this.state.currentSensor.anomalyDetected,
        anomalyThresholdAmps: this.state.currentSensor.anomalyThresholdAmps
      },
      
      fan: {
        state: this.getRelayStateStr(this.state.fan.relayState),
        mode: this.getFanModeStr(this.state.fan.mode),
        relayPin: this.config.fan.relayPin,
        activeHigh: true,
        currentAnomaly: this.state.fan.currentAnomaly,
        protectionTriggered: this.state.fan.protectionTriggered,
        manualOverrideRemainingSeconds: this.state.fan.mode === 'manual' && this.state.fan.manualOverrideExpires > 0 ?
          Math.ceil((this.state.fan.manualOverrideExpires - Date.now()) / 1000) : null
      },
      
      pump: {
        state: this.getRelayStateStr(this.state.pump.relayState),
        relayPin: this.config.pump.relayPin,
        activeHigh: true,
        maxRunDurationSeconds: this.config.pump.maxRunDurationSeconds,
        remainingRunSeconds: this.state.pump.relayState === 'on' && this.state.pump.runExpires > 0 ?
          Math.ceil((this.state.pump.runExpires - Date.now()) / 1000) : null
      },
      
      valve: {
        state: this.getRelayStateStr(this.state.valve.relayState),
        relayPin: this.config.valve.relayPin,
        activeHigh: true,
        connected: false,
        note: this.config.valve.note
      },
      
      system: {
        freeHeap: Math.floor(Math.random() * 50000) + 200000,
        uptimeSeconds: this.getUptimeSeconds(),
        wifiRssi: this.state.system.wifiRssi,
        cloudConnected: this.mqttConnected
      }
    };
    
    const output = JSON.stringify(doc);
    this.mqttClient.publish(this.topics.telemetry, output, { qos: 1 });
  }

  publishHeartbeat() {
    const doc = {
      deviceId: this.deviceId,
      timestamp: this.getTimestamp(),
      uptimeSeconds: this.getUptimeSeconds(),
      rssi: this.state.system.wifiRssi,
      freeHeap: Math.floor(Math.random() * 50000) + 200000,
      protocolVersion: '1.0.0'
    };
    
    const output = JSON.stringify(doc);
    this.mqttClient.publish(this.topics.heartbeat, output, { qos: 1 });
  }

  publishStatus() {
    const doc = {
      deviceId: this.deviceId,
      timestamp: this.getTimestamp(),
      status: this.mqttConnected ? 'online' : 'offline',
      ipAddress: '192.168.1.100',
      rssi: this.state.system.wifiRssi,
      firmwareVersion: '1.0.0-sim',
      protocolVersion: '1.0.0'
    };
    
    const output = JSON.stringify(doc);
    this.mqttClient.publish(this.topics.status, output, { qos: 1 });
  }

  // ──────────────────────────────────────────────────────────────
  // TIMERS & MAINTENANCE
  // ──────────────────────────────────────────────────────────────

  startTimers() {
    // Telemetry timer
    this.telemetryTimer = setInterval(() => {
      if (this.mqttConnected) {
        this.publishTelemetry();
      }
    }, this.telemetryInterval);
    
    // Heartbeat timer
    this.heartbeatTimer = setInterval(() => {
      if (this.mqttConnected) {
        this.publishHeartbeat();
      }
    }, this.config.network.heartbeatIntervalSeconds * 1000);
    
    // PIR simulation timer
    if (this.enablePir) {
      this.pirTimer = setInterval(() => {
        this.handlePIR();
      }, this.pirInterval);
    }
    
    // Pump timer (check every second)
    setInterval(() => {
      this.handlePump();
    }, 1000);
  }

  stopTimers() {
    if (this.telemetryTimer) clearInterval(this.telemetryTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.pirTimer) clearInterval(this.pirTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
  }

  // ──────────────────────────────────────────────────────────────
  // LIFECYCLE
  // ──────────────────────────────────────────────────────────────

  async start() {
    try {
      await this.connect();
      console.log('[SIM] Virtual device started successfully');
      console.log(`[SIM] Device ID: ${this.deviceId}`);
      console.log(`[SIM] Building: ${this.buildingId}`);
      console.log(`[SIM] MQTT Topics: sense/${this.buildingId}/${this.deviceId}/*`);
    } catch (error) {
      console.error('[SIM] Failed to start:', error.message);
      process.exit(1);
    }
  }

  async restart() {
    console.log('[SIM] Restarting...');
    this.stopTimers();
    this.state.system.bootTime = Date.now();
    this.state.fan.relayState = 'off';
    this.state.pump.relayState = 'off';
    this.state.valve.relayState = 'off';
    this.state.fan.mode = this.config.fan.defaultModeAuto ? 'auto' : 'manual';
    this.state.fan.protectionTriggered = false;
    this.state.fan.currentAnomaly = false;
    this.state.fan.motionDetected = false;
    this.state.fan.lastMotionTime = 0;
    this.state.fan.manualOverrideExpires = 0;
    this.state.pump.runExpires = 0;
    this.state.pump.commandPending = false;
    
    // Reconnect MQTT
    if (this.mqttClient) {
      this.mqttClient.end(true);
    }
    await this.connect();
    this.startTimers();
  }

  stop() {
    console.log('[SIM] Stopping virtual device...');
    this.running = false;
    this.stopTimers();
    
    if (this.mqttClient) {
      this.publishStatus(); // Send offline status
      setTimeout(() => {
        this.mqttClient.end(true);
      }, 500);
    }
    
    console.log('[SIM] Virtual device stopped');
  }
}

// ──────────────────────────────────────────────────────────────
// CLI INTERFACE
// ──────────────────────────────────────────────────────────────

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {};
  
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    
    switch (arg) {
      case '--device-id':
        options.deviceId = args[++i];
        break;
      case '--building-id':
        options.buildingId = args[++i];
        break;
      case '--mqtt-url':
        options.mqttUrl = args[++i];
        break;
      case '--username':
        options.username = args[++i];
        break;
      case '--password':
        options.password = args[++i];
        break;
      case '--tls':
        options.tls = true;
        break;
      case '--interval':
        options.interval = parseInt(args[++i], 10);
        break;
      case '--pir-interval':
        options.pirInterval = parseInt(args[++i], 10);
        break;
      case '--no-pir':
        options.enablePir = false;
        break;
      case '--help':
        printHelp();
        process.exit(0);
      default:
        console.error(`Unknown option: ${arg}`);
        printHelp();
        process.exit(1);
    }
  }
  
  return options;
}

function printHelp() {
  console.log(`
Virtual ESP32 Device Simulator for S.E.N.S.E.

Usage:
  node virtualDevice.js [options]

Options:
  --device-id <id>       Device ID (default: auto-generated)
  --building-id <id>     Building ID (default: tower-alpha)
  --mqtt-url <url>       MQTT broker URL (default: mqtt://localhost:1883)
  --username <user>      MQTT username
  --password <pass>      MQTT password
  --tls                  Use TLS (mqtts://)
  --interval <ms>        Telemetry interval in ms (default: 5000)
  --pir-interval <ms>    PIR motion simulation interval (default: 30000)
  --no-pir               Disable PIR simulation
  --help                 Show this help

Environment variables (alternative to CLI options):
  MQTT_BROKER_URL, MQTT_USERNAME, MQTT_PASSWORD, DEVICE_ID, BUILDING_ID

Examples:
  # Basic local testing
  node virtualDevice.js
  
  # With cloud MQTT broker (EMQX Cloud, HiveMQ, etc.)
  node virtualDevice.js --mqtt-url mqtts://broker.emqx.io:8883 --username user --password pass --tls
  
  # Custom device and building
  node virtualDevice.js --device-id sense-test-001 --building-id my-building
  
  # Faster telemetry for testing
  node virtualDevice.js --interval 1000 --pir-interval 5000
`);
}

// ──────────────────────────────────────────────────────────────
// MAIN
// ──────────────────────────────────────────────────────────────

const options = parseArgs();
const device = new VirtualDevice(options);

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n[SIM] Received SIGINT, shutting down...');
  device.stop();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n[SIM] Received SIGTERM, shutting down...');
  device.stop();
  process.exit(0);
});

// Start the simulator
device.start().catch(err => {
  console.error('[SIM] Fatal error:', err);
  process.exit(1);
});