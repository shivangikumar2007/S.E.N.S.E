const mqtt = require('mqtt');
const deviceRegistry = require('./deviceRegistry');
const { buildMqttTopics, DEVICE_PROTOCOL_VERSION } = require('./protocol');

let mqttClient = null;
let commandCallbacks = new Map();
let telemetryCallback = null;
let statusCallback = null;
let ackCallback = null;
let connected = false;
let reconnectTimer = null;
const PENDING_COMMANDS_TTL_MS = 60000;

function initializeMqtt(options = {}) {
  const {
    brokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883',
    username = process.env.MQTT_USERNAME || '',
    password = process.env.MQTT_PASSWORD || '',
    clientId = `sense-backend-${Date.now()}`,
    tlsOptions = {},
    onTelemetry,
    onStatus,
    onAck
  } = options;

  if (mqttClient) {
    mqttClient.end(true);
  }

  telemetryCallback = onTelemetry;
  statusCallback = onStatus;
  ackCallback = onAck;

  const mqttOptions = {
    clientId,
    username,
    password,
    clean: true,
    reconnectPeriod: 5000,
    connectTimeout: 10000,
    keepalive: 60,
    ...tlsOptions
  };

  if (brokerUrl.startsWith('mqtts://') || brokerUrl.startsWith('wss://')) {
    mqttOptions.protocol = brokerUrl.startsWith('wss://') ? 'wss' : 'mqtts';
    if (tlsOptions.rejectUnauthorized === undefined) {
      mqttOptions.rejectUnauthorized = false;
    }
  }

  console.log(`[MQTT] Connecting to ${brokerUrl} as ${clientId}`);
  mqttClient = mqtt.connect(brokerUrl, mqttOptions);

  mqttClient.on('connect', () => {
    connected = true;
    console.log('[MQTT] Connected to broker');
    
    subscribeToAllDevices();
    
    if (statusCallback) {
      statusCallback({ type: 'mqtt_connected', timestamp: new Date().toISOString() });
    }
  });

  mqttClient.on('reconnect', () => {
    console.log('[MQTT] Reconnecting...');
  });

  mqttClient.on('close', () => {
    connected = false;
    console.log('[MQTT] Connection closed');
    if (statusCallback) {
      statusCallback({ type: 'mqtt_disconnected', timestamp: new Date().toISOString() });
    }
  });

  mqttClient.on('error', (err) => {
    console.error('[MQTT] Error:', err.message);
  });

  mqttClient.on('message', (topic, message) => {
    handleMessage(topic, message.toString());
  });

  return mqttClient;
}

function subscribeToAllDevices() {
  if (!mqttClient || !connected) return;
  
  const registry = deviceRegistry.loadRegistry();
  for (const device of Object.values(registry.devices)) {
    if (device.approved && device.config.cloud.enabled) {
      const topics = buildMqttTopics(device.deviceId, device.buildingId);
      subscribeToDeviceTopics(device.deviceId, device.buildingId, topics);
    }
  }
}

function subscribeToDeviceTopics(deviceId, buildingId, topics) {
  if (!mqttClient || !connected) return;
  
  const patterns = [
    topics.telemetry,
    topics.acknowledgements,
    topics.heartbeats,
    topics.status
  ];
  
  for (const pattern of patterns) {
    mqttClient.subscribe(pattern, { qos: 1 }, (err) => {
      if (err) {
        console.error(`[MQTT] Failed to subscribe to ${pattern}:`, err.message);
      } else {
        console.log(`[MQTT] Subscribed to ${pattern}`);
      }
    });
  }
}

function handleMessage(topic, payload) {
  try {
    const data = JSON.parse(payload);
    
    if (topic.endsWith('/telemetry')) {
      handleTelemetry(topic, data);
    } else if (topic.endsWith('/acks')) {
      handleAcknowledgement(topic, data);
    } else if (topic.endsWith('/heartbeat')) {
      handleHeartbeat(topic, data);
    } else if (topic.endsWith('/status')) {
      handleStatus(topic, data);
    }
  } catch (e) {
    console.error('[MQTT] Failed to parse message:', e.message, 'Topic:', topic);
  }
}

function handleTelemetry(topic, data) {
  const deviceId = extractDeviceIdFromTopic(topic, 'telemetry');
  if (!deviceId) return;
  
  if (data.protocolVersion !== DEVICE_PROTOCOL_VERSION) {
    console.warn(`[MQTT] Protocol version mismatch: expected ${DEVICE_PROTOCOL_VERSION}, got ${data.protocolVersion}`);
  }
  
  deviceRegistry.updateDeviceTelemetry(deviceId, data);
  
  if (telemetryCallback) {
    telemetryCallback(deviceId, data);
  }
}

function handleAcknowledgement(topic, data) {
  const deviceId = extractDeviceIdFromTopic(topic, 'acks');
  if (!deviceId) return;
  
  const correlationId = data.correlationId;
  const pending = commandCallbacks.get(correlationId);
  
  if (pending) {
    clearTimeout(pending.timeout);
    commandCallbacks.delete(correlationId);
    
    pending.resolve({
      ...data,
      deviceId,
      receivedAt: new Date().toISOString()
    });
  }
  
  if (ackCallback) {
    ackCallback(deviceId, data);
  }
}

function handleHeartbeat(topic, data) {
  const deviceId = extractDeviceIdFromTopic(topic, 'heartbeat');
  if (!deviceId) return;
  
  deviceRegistry.updateDeviceStatus(deviceId, {
    status: 'online',
    cloudConnected: true,
    uptimeSeconds: data.uptimeSeconds,
    rssi: data.rssi,
    freeHeap: data.freeHeap
  });
  
  if (statusCallback) {
    statusCallback({ type: 'heartbeat', deviceId, data, timestamp: new Date().toISOString() });
  }
}

function handleStatus(topic, data) {
  const deviceId = extractDeviceIdFromTopic(topic, 'status');
  if (!deviceId) return;
  
  deviceRegistry.updateDeviceStatus(deviceId, {
    status: data.status || 'online',
    cloudConnected: true,
    ipAddress: data.ipAddress,
    rssi: data.rssi,
    firmwareVersion: data.firmwareVersion
  });
  
  if (statusCallback) {
    statusCallback({ type: 'status', deviceId, data, timestamp: new Date().toISOString() });
  }
}

function extractDeviceIdFromTopic(topic, suffix) {
  const parts = topic.split('/');
  const idx = parts.indexOf(suffix);
  if (idx > 0) {
    return parts[idx - 1];
  }
  return null;
}

function sendCommand(deviceId, command) {
  return new Promise((resolve, reject) => {
    if (!mqttClient || !connected) {
      return reject(new Error('MQTT not connected'));
    }
    
    const device = deviceRegistry.getDevice(deviceId);
    if (!device) {
      return reject(new Error(`Device ${deviceId} not found`));
    }
    
    if (!device.approved) {
      return reject(new Error(`Device ${deviceId} not approved`));
    }
    
    const topics = buildMqttTopics(deviceId, device.buildingId);
    const correlationId = command.correlationId || `corr-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    
    const message = {
      ...command,
      correlationId,
      timestamp: new Date().toISOString(),
      protocolVersion: DEVICE_PROTOCOL_VERSION
    };
    
    const timeout = setTimeout(() => {
      commandCallbacks.delete(correlationId);
      reject(new Error(`Command timeout after ${device.config.network.commandTimeoutSeconds}s`));
    }, (device.config.network.commandTimeoutSeconds || 10) * 1000);
    
    commandCallbacks.set(correlationId, { resolve, reject, timeout, deviceId });
    
    mqttClient.publish(topics.commands, JSON.stringify(message), { qos: 1 }, (err) => {
      if (err) {
        clearTimeout(timeout);
        commandCallbacks.delete(correlationId);
        reject(err);
      }
    });
  });
}

function publishConfig(deviceId, config) {
  if (!mqttClient || !connected) {
    return Promise.reject(new Error('MQTT not connected'));
  }
  
  const device = deviceRegistry.getDevice(deviceId);
  if (!device) {
    return Promise.reject(new Error(`Device ${deviceId} not found`));
  }
  
  const topics = buildMqttTopics(deviceId, device.buildingId);
  const message = {
    deviceId,
    config,
    timestamp: new Date().toISOString(),
    protocolVersion: DEVICE_PROTOCOL_VERSION
  };
  
  return new Promise((resolve, reject) => {
    mqttClient.publish(topics.config, JSON.stringify(message), { qos: 1 }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

function broadcastToBuilding(buildingId, message, topicSuffix = 'broadcast') {
  if (!mqttClient || !connected) {
    return Promise.reject(new Error('MQTT not connected'));
  }
  
  const topic = `sense/${buildingId}/${topicSuffix}`;
  return new Promise((resolve, reject) => {
    mqttClient.publish(topic, JSON.stringify(message), { qos: 1 }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

function isConnected() {
  return connected && mqttClient && mqttClient.connected;
}

function disconnect() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (mqttClient) {
    mqttClient.end(true);
    mqttClient = null;
    connected = false;
  }
  commandCallbacks.clear();
}

function getPendingCommands() {
  const result = [];
  for (const [correlationId, pending] of commandCallbacks) {
    result.push({
      correlationId,
      deviceId: pending.deviceId,
      ageMs: Date.now() - (pending.sentAt || Date.now())
    });
  }
  return result;
}

module.exports = {
  initializeMqtt,
  sendCommand,
  publishConfig,
  broadcastToBuilding,
  subscribeToDeviceTopics,
  isConnected,
  disconnect,
  getPendingCommands,
  setTelemetryCallback: (cb) => { telemetryCallback = cb; },
  setStatusCallback: (cb) => { statusCallback = cb; },
  setAckCallback: (cb) => { ackCallback = cb; }
};