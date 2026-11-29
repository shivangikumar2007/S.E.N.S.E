export type UserRole = 'administrator' | 'owner' | 'user';

export type TabView = 'dashboard' | 'digital_twin' | 'analytics' | 'alerts' | 'controls' | 'settings' | 'firewall';

export interface UserSession {
  email: string;
  name: string;
  role: UserRole;
  unitId?: string;
  avatar?: string;
  buildingId?: string;
}

export interface Building {
  id: string;
  name: string;
  location: string;
  areaSqM: number;
  floorCount: number;
  ownerEmail: string;
}

export interface SensorReading {
  timestamp: string;
  energyKW: number;
  waterFlowLpm: number;
  temperatureC: number;
  humidityPct: number;
  co2Ppm: number;
  occupancyCount: number;
}

export interface AnomalyAlert {
  id: string;
  title: string;
  description: string;
  severity: 'critical' | 'warning' | 'info';
  category: 'water' | 'energy' | 'air' | 'occupancy';
  location: string;
  unitId?: string;
  floor: number;
  timestamp: string;
  resolved: boolean;
  rootCause: string;
  recommendedAction: string;
  potentialSavings: string;
  edgeConfirmed: boolean;
  buildingId?: string;
}

export interface AppNotification {
  id: string;
  type: 'new_alert' | 'resolved' | 'sensor_update';
  audience: 'user';
  title: string;
  message: string;
  severity?: 'critical' | 'warning' | 'info';
  alertId: string;
  buildingId: string;
  timestamp: string;
  read: boolean;
}

export interface FloorZone {
  id: string;
  name: string;
  floor: number;
  areaSqM: number;
  occupants: number;
  temperatureC: number;
  targetTempC: number;
  powerDrawKW: number;
  waterFlowLpm: number;
  airQualityScore: number;
  hvacStatus: 'active' | 'eco' | 'off';
  valveStatus: 'open' | 'throttled' | 'closed';
  breakerStatus: 'on' | 'off';
  alertCount: number;
  buildingId?: string;
}

export interface WhatIfScenario {
  targetTempC: number;
  tempSetpointDelta: number;
  waterValveThrottlePct: number;
  solarBatteryContributionKW: number;
  peakTariffMode: boolean;
  livePlatformSync: boolean;
  airQualityControlPct: number;
}

export interface SimulationResult {
  projectedCostSavingsPct: number;
  projectedEnergyReductionKWh: number;
  projectedWaterSavedKL: number;
  projectedCarbonSavedKg: number;
  comfortImpactScore: number;
  feasible: boolean;
  recommendation: string;
}

export interface DrlWeights {
  comfort: number;
  cost: number;
  carbon: number;
}

export interface FederatedBuildingNode {
  id: string;
  name: string;
  location: string;
  unitsCount: number;
  modelAccuracyPct: number;
  roundNumber: number;
  lastWeightSync: string;
  encryptionStatus: 'AES-256 GCM' | 'Homomorphic';
  dataLeakageRate: '0.00% (Strict Edge)';
}

/* ──────────────────────────────────────────────────────────────
   HARDWARE / DEVICE INTEGRATION TYPES
   ────────────────────────────────────────────────────────────── */

export type DeviceStatus = 'online' | 'offline' | 'connecting' | 'error';
export type DeviceConnectionType = 'wifi' | 'ethernet' | 'cellular';
export type FanMode = 'auto' | 'manual';
export type RelayState = 'on' | 'off';
export type CommandStatus = 'pending' | 'acknowledged' | 'failed' | 'timeout' | 'rejected';
export type DataSource = 'simulated' | 'hardware' | 'unknown';

export interface DeviceInfo {
  deviceId: string;
  id?: string;
  name: string;
  buildingId: string;
  firmwareVersion: string;
  hardwareVersion: string;
  macAddress: string;
  ipAddress?: string;
  connectionType: DeviceConnectionType;
  lastSeen: string;
  status: DeviceStatus;
  uptimeSeconds: number;
  rssi?: number;
  cloudConnected: boolean;
  cloudLastSeen?: string;
  approved?: boolean;
  registeredAt?: string;
  config?: DeviceConfig;
}

export interface HardwareTelemetry {
  deviceId: string;
  timestamp: string;
  protocolVersion: string;
  pir: {
    motionDetected: boolean;
    lastMotionTimestamp?: string;
    lastMotionSecondsAgo?: number;
  };
  currentSensor: {
    rawAdc: number;
    voltage: number;
    currentAmps?: number;
    calibrated: boolean;
    calibrationFactor?: number;
    anomalyDetected: boolean;
    anomalyThresholdAmps: number;
  };
  fan: {
    state: RelayState;
    mode: FanMode;
    relayPin: number;
    activeHigh: boolean;
    currentAnomaly: boolean;
    protectionTriggered: boolean;
    manualOverrideRemainingSeconds?: number;
    currentProtectionEnabled: boolean;
  };
  pump: {
    state: RelayState;
    relayPin: number;
    activeHigh: boolean;
    maxRunDurationSeconds: number;
    remainingRunSeconds?: number;
  };
  valve: {
    state: RelayState;
    relayPin: number;
    activeHigh: boolean;
    connected: false;
    note: string;
  };
  system: {
    freeHeap: number;
    uptimeSeconds: number;
    wifiRssi: number;
    cloudConnected: boolean;
  };
}

export interface DeviceCommand {
  id: string;
  deviceId: string;
  buildingId: string;
  commandType: 'fan_control' | 'pump_control' | 'set_fan_mode' | 'set_current_threshold' | 'set_pir_timeout' | 'reboot' | 'emergency_stop';
  payload: FanControlPayload | PumpControlPayload | SetFanModePayload | SetCurrentThresholdPayload | SetPirTimeoutPayload | EmergencyStopPayload;
  requestedBy: string;
  requestedAt: string;
  correlationId: string;
  expiresAt: string;
  status: CommandStatus;
  acknowledgedAt?: string;
  acknowledgedState?: RelayState;
  errorMessage?: string;
}

export interface FanControlPayload {
  action: 'on' | 'off';
  durationSeconds?: number;
}

export interface PumpControlPayload {
  action: 'on' | 'off';
  durationSeconds: number;
}

export interface SetFanModePayload {
  mode: FanMode;
  manualOverrideDurationSeconds?: number;
}

export interface SetCurrentThresholdPayload {
  thresholdAmps: number;
  shutdownDelaySeconds: number;
  enabled: boolean;
}

export interface SetPirTimeoutPayload {
  timeoutSeconds: number;
}

export interface EmergencyStopPayload {
  reason: string;
  affectedRelays: number[];
}

export interface CommandAcknowledgement {
  commandId: string;
  deviceId: string;
  correlationId: string;
  status: 'acknowledged' | 'failed';
  resultingState?: RelayState;
  errorMessage?: string;
  timestamp: string;
}

export interface DeviceConfig {
  deviceId: string;
  buildingId: string;
  fan: {
    pirTimeoutSeconds: number;
    defaultMode: FanMode;
    relayPin: number;
    activeHigh: boolean;
    currentProtection: {
      enabled: boolean;
      thresholdAmps: number;
      shutdownDelaySeconds: number;
      calibrationFactor: number;
      offsetVoltage: number;
    };
  };
  pump: {
    relayPin: number;
    activeHigh: boolean;
    maxRunDurationSeconds: number;
    safeStartupPolicy: 'off' | 'restore' | 'scheduled';
  };
  valve: {
    relayPin: number;
    activeHigh: boolean;
    connected: false;
    note: string;
  };
  pir: {
    pin: number;
    debounceMs: number;
  };
  currentSensor: {
    pin: number;
    adcResolution: number;
    referenceVoltage: number;
    samplesPerReading: number;
    calibrationFactor: number;
    offsetVoltage: number;
    anomalyThresholdAmps: number;
  };
  network: {
    wifiSsid: string;
    mqttBroker: string;
    mqttPort: number;
    mqttUseTls: boolean;
    clientId: string;
    heartbeatIntervalSeconds: number;
    commandTimeoutSeconds: number;
  };
  cloud: {
    enabled: boolean;
    apiEndpoint?: string;
    deviceToken?: string;
  };
}

export interface DeviceRegistration {
  deviceId: string;
  buildingId: string;
  name: string;
  hardwareVersion: string;
  firmwareVersion: string;
  macAddress: string;
  config: Partial<DeviceConfig>;
  registeredAt: string;
  registeredBy: string;
  approved: boolean;
  approvedAt?: string;
  approvedBy?: string;
}

export interface DeviceStateSnapshot {
  deviceId: string;
  buildingId: string;
  lastTelemetry: HardwareTelemetry | null;
  pendingCommands: DeviceCommand[];
  commandHistory: DeviceCommand[];
  lastUpdated: string;
  dataSource: DataSource;
}

export interface MqttTopics {
  telemetry: string;
  commands: string;
  acknowledgements: string;
  heartbeats: string;
  status: string;
  config: string;
}

export const DEVICE_PROTOCOL_VERSION = '1.0.0';

export function buildMqttTopics(deviceId: string, buildingId: string): MqttTopics {
  const base = `sense/${buildingId}/${deviceId}`;
  return {
    telemetry: `${base}/telemetry`,
    commands: `${base}/commands`,
    acknowledgements: `${base}/acks`,
    heartbeats: `${base}/heartbeat`,
    status: `${base}/status`,
    config: `${base}/config`,
  };
}

export function createCommandId(): string {
  return `cmd-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export function createCorrelationId(): string {
  return `corr-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}
