const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REGISTRY_FILE = path.join(__dirname, '..', 'data', 'deviceRegistry.json');
const CONFIG_DIR = path.join(__dirname, '..', 'config');

function ensureDataDir() {
  const dataDir = path.dirname(REGISTRY_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

function loadRegistry() {
  ensureDataDir();
  if (!fs.existsSync(REGISTRY_FILE)) {
    const initial = {
      devices: {},
      buildings: {},
      version: '1.0.0',
      updatedAt: new Date().toISOString()
    };
    saveRegistry(initial);
    return initial;
  }
  try {
    const data = fs.readFileSync(REGISTRY_FILE, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    console.error('Failed to load device registry:', e);
    return { devices: {}, buildings: {}, version: '1.0.0', updatedAt: new Date().toISOString() };
  }
}

function saveRegistry(registry) {
  ensureDataDir();
  registry.updatedAt = new Date().toISOString();
  fs.writeFileSync(REGISTRY_FILE, JSON.stringify(registry, null, 2));
}

function generateDeviceId() {
  return `sense-${crypto.randomBytes(6).toString('hex')}`;
}

function generateDeviceToken() {
  return `dev_${crypto.randomBytes(16).toString('hex')}`;
}

function createDefaultConfig(deviceId, buildingId) {
  return {
    deviceId,
    buildingId,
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
      wifiSsid: '',
      mqttBroker: '',
      mqttPort: 8883,
      mqttUseTls: true,
      clientId: deviceId,
      heartbeatIntervalSeconds: 30,
      commandTimeoutSeconds: 10
    },
    cloud: {
      enabled: true,
      apiEndpoint: '',
      deviceToken: generateDeviceToken()
    }
  };
}

function registerDevice(registration) {
  const registry = loadRegistry();
  const deviceId = registration.deviceId || generateDeviceId();
  
  if (registry.devices[deviceId]) {
    throw new Error(`Device ${deviceId} already registered`);
  }

  const config = createDefaultConfig(deviceId, registration.buildingId);
  if (registration.config) {
    Object.assign(config, registration.config);
  }

  const device = {
    deviceId,
    name: registration.name || `Device ${deviceId}`,
    buildingId: registration.buildingId,
    hardwareVersion: registration.hardwareVersion || 'ESP32-DevKit-v1',
    firmwareVersion: registration.firmwareVersion || '1.0.0',
    macAddress: registration.macAddress || '',
    config,
    registeredAt: new Date().toISOString(),
    registeredBy: registration.registeredBy || 'system',
    approved: false,
    approvedAt: null,
    approvedBy: null,
    status: 'offline',
    lastSeen: null,
    cloudConnected: false,
    cloudLastSeen: null,
    ipAddress: null,
    rssi: null,
    uptimeSeconds: 0
  };

  registry.devices[deviceId] = device;
  
  if (!registry.buildings[registration.buildingId]) {
    registry.buildings[registration.buildingId] = {
      deviceIds: [],
      createdAt: new Date().toISOString()
    };
  }
  registry.buildings[registration.buildingId].deviceIds.push(deviceId);

  saveRegistry(registry);
  return device;
}

function approveDevice(deviceId, approvedBy) {
  const registry = loadRegistry();
  const device = registry.devices[deviceId];
  if (!device) {
    throw new Error(`Device ${deviceId} not found`);
  }
  device.approved = true;
  device.approvedAt = new Date().toISOString();
  device.approvedBy = approvedBy;
  saveRegistry(registry);
  return device;
}

function getDevice(deviceId) {
  const registry = loadRegistry();
  return registry.devices[deviceId] || null;
}

function getDevicesByBuilding(buildingId) {
  const registry = loadRegistry();
  const building = registry.buildings[buildingId];
  if (!building) return [];
  return building.deviceIds.map(id => registry.devices[id]).filter(Boolean);
}

function getAllDevices() {
  const registry = loadRegistry();
  return Object.values(registry.devices);
}

function updateDeviceStatus(deviceId, statusUpdate) {
  const registry = loadRegistry();
  const device = registry.devices[deviceId];
  if (!device) return null;
  
  Object.assign(device, statusUpdate);
  if (statusUpdate.status === 'online') {
    device.lastSeen = new Date().toISOString();
  }
  if (statusUpdate.cloudConnected !== undefined) {
    device.cloudConnected = statusUpdate.cloudConnected;
    if (statusUpdate.cloudConnected) {
      device.cloudLastSeen = new Date().toISOString();
    }
  }
  saveRegistry(registry);
  return device;
}

function updateDeviceTelemetry(deviceId, telemetry) {
  const registry = loadRegistry();
  const device = registry.devices[deviceId];
  if (!device) return null;
  
  device.lastTelemetry = telemetry;
  device.lastSeen = new Date().toISOString();
  if (telemetry.system) {
    device.uptimeSeconds = telemetry.system.uptimeSeconds;
    device.rssi = telemetry.system.wifiRssi;
    device.cloudConnected = telemetry.system.cloudConnected;
    if (telemetry.system.cloudConnected) {
      device.cloudLastSeen = new Date().toISOString();
    }
  }
  saveRegistry(registry);
  return device;
}

function updateDeviceConfig(deviceId, configUpdate) {
  const registry = loadRegistry();
  const device = registry.devices[deviceId];
  if (!device) return null;
  
  device.config = deepMerge(device.config, configUpdate);
  saveRegistry(registry);
  return device;
}

function deepMerge(target, source) {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      result[key] = deepMerge(target[key] || {}, source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

function deleteDevice(deviceId) {
  const registry = loadRegistry();
  const device = registry.devices[deviceId];
  if (!device) return false;
  
  if (registry.buildings[device.buildingId]) {
    registry.buildings[device.buildingId].deviceIds = 
      registry.buildings[device.buildingId].deviceIds.filter(id => id !== deviceId);
  }
  
  delete registry.devices[deviceId];
  saveRegistry(registry);
  return true;
}

function exportDeviceConfig(deviceId) {
  const device = getDevice(deviceId);
  if (!device) return null;
  return {
    deviceId: device.deviceId,
    buildingId: device.buildingId,
    config: device.config
  };
}

module.exports = {
  registerDevice,
  approveDevice,
  getDevice,
  getDevicesByBuilding,
  getAllDevices,
  updateDeviceStatus,
  updateDeviceTelemetry,
  updateDeviceConfig,
  deleteDevice,
  exportDeviceConfig,
  generateDeviceId,
  generateDeviceToken,
  createDefaultConfig,
  loadRegistry,
  saveRegistry
};