const deviceRegistry = require('./deviceRegistry');
const mqttHandler = require('./mqttHandler');
const { createCommandId, createCorrelationId, DEVICE_PROTOCOL_VERSION } = require('./protocol');

const COMMAND_TYPES = {
  FAN_CONTROL: 'fan_control',
  PUMP_CONTROL: 'pump_control',
  SET_FAN_MODE: 'set_fan_mode',
  SET_CURRENT_THRESHOLD: 'set_current_threshold',
  SET_PIR_TIMEOUT: 'set_pir_timeout',
  REBOOT: 'reboot',
  EMERGENCY_STOP: 'emergency_stop'
};

const RELAY_MAP = {
  fan: 1,
  pump: 2,
  valve: 3
};

async function validateCommandPermission(user, deviceId, commandType) {
  const device = deviceRegistry.getDevice(deviceId);
  if (!device) {
    throw new Error('Device not found');
  }
  
  if (user.role === 'administrator') {
    return true;
  }
  
  if (user.role === 'owner') {
    if (device.buildingId !== user.buildingId) {
      throw new Error('Not authorized for this building');
    }
    return true;
  }
  
  if (user.role === 'user') {
    throw new Error('Users cannot send device commands');
  }
  
  throw new Error('Unknown role');
}

function validateCommandPayload(commandType, payload) {
  switch (commandType) {
    case COMMAND_TYPES.FAN_CONTROL:
      if (!payload.action || !['on', 'off'].includes(payload.action)) {
        throw new Error('Invalid fan action: must be "on" or "off"');
      }
      if (payload.durationSeconds !== undefined) {
        if (typeof payload.durationSeconds !== 'number' || payload.durationSeconds < 1 || payload.durationSeconds > 86400) {
          throw new Error('Invalid duration: must be 1-86400 seconds');
        }
      }
      break;
      
    case COMMAND_TYPES.PUMP_CONTROL:
      if (!payload.action || !['on', 'off'].includes(payload.action)) {
        throw new Error('Invalid pump action: must be "on" or "off"');
      }
      if (typeof payload.durationSeconds !== 'number' || payload.durationSeconds < 1 || payload.durationSeconds > 3600) {
        throw new Error('Invalid pump duration: must be 1-3600 seconds');
      }
      break;
      
    case COMMAND_TYPES.SET_FAN_MODE:
      if (!payload.mode || !['auto', 'manual'].includes(payload.mode)) {
        throw new Error('Invalid fan mode: must be "auto" or "manual"');
      }
      if (payload.manualOverrideDurationSeconds !== undefined) {
        if (typeof payload.manualOverrideDurationSeconds !== 'number' || payload.manualOverrideDurationSeconds < 60 || payload.manualOverrideDurationSeconds > 86400) {
          throw new Error('Invalid manual override duration: must be 60-86400 seconds');
        }
      }
      break;
      
    case COMMAND_TYPES.SET_CURRENT_THRESHOLD:
      if (typeof payload.thresholdAmps !== 'number' || payload.thresholdAmps < 0.1 || payload.thresholdAmps > 20) {
        throw new Error('Invalid current threshold: must be 0.1-20A');
      }
      if (typeof payload.shutdownDelaySeconds !== 'number' || payload.shutdownDelaySeconds < 1 || payload.shutdownDelaySeconds > 60) {
        throw new Error('Invalid shutdown delay: must be 1-60 seconds');
      }
      if (typeof payload.enabled !== 'boolean') {
        throw new Error('Invalid enabled flag: must be boolean');
      }
      break;
      
    case COMMAND_TYPES.SET_PIR_TIMEOUT:
      if (typeof payload.timeoutSeconds !== 'number' || payload.timeoutSeconds < 10 || payload.timeoutSeconds > 3600) {
        throw new Error('Invalid PIR timeout: must be 10-3600 seconds');
      }
      break;
      
    case COMMAND_TYPES.EMERGENCY_STOP:
      if (!payload.reason || typeof payload.reason !== 'string') {
        throw new Error('Emergency stop requires a reason');
      }
      if (!Array.isArray(payload.affectedRelays) || payload.affectedRelays.length === 0) {
        throw new Error('Emergency stop requires at least one affected relay');
      }
      for (const relay of payload.affectedRelays) {
        if (![1, 2, 3].includes(relay)) {
          throw new Error('Invalid relay number: must be 1, 2, or 3');
        }
      }
      break;
      
    case COMMAND_TYPES.REBOOT:
      break;
      
    default:
      throw new Error(`Unknown command type: ${commandType}`);
  }
}

async function routeCommand(user, deviceId, commandType, payload) {
  await validateCommandPermission(user, deviceId, commandType);
  validateCommandPayload(commandType, payload);
  
  const device = deviceRegistry.getDevice(deviceId);
  if (!device) {
    throw new Error('Device not found');
  }
  
  if (!device.approved) {
    throw new Error('Device not approved for commands');
  }
  
  if (device.status !== 'online' && device.status !== 'connecting') {
    throw new Error(`Device is ${device.status}, cannot accept commands`);
  }
  
  const commandId = createCommandId();
  const correlationId = createCorrelationId();
  const expiresAt = new Date(Date.now() + (device.config.network.commandTimeoutSeconds || 10) * 1000).toISOString();
  
  const command = {
    id: commandId,
    deviceId,
    buildingId: device.buildingId,
    commandType,
    payload,
    requestedBy: user.email,
    requestedAt: new Date().toISOString(),
    correlationId,
    expiresAt,
    status: 'pending'
  };
  
  try {
    const ack = await mqttHandler.sendCommand(deviceId, command);
    
    command.status = 'acknowledged';
    command.acknowledgedAt = new Date().toISOString();
    command.acknowledgedState = payload.action;
    
    return {
      success: true,
      command,
      acknowledgement: ack
    };
  } catch (error) {
    command.status = 'failed';
    command.errorMessage = error.message;
    
    return {
      success: false,
      command,
      error: error.message
    };
  }
}

async function controlFan(user, deviceId, action, durationSeconds) {
  return routeCommand(user, deviceId, COMMAND_TYPES.FAN_CONTROL, { action, durationSeconds });
}

async function controlPump(user, deviceId, action, durationSeconds) {
  return routeCommand(user, deviceId, COMMAND_TYPES.PUMP_CONTROL, { action, durationSeconds });
}

async function setFanMode(user, deviceId, mode, manualOverrideDurationSeconds) {
  return routeCommand(user, deviceId, COMMAND_TYPES.SET_FAN_MODE, { mode, manualOverrideDurationSeconds });
}

async function setCurrentThreshold(user, deviceId, thresholdAmps, shutdownDelaySeconds, enabled) {
  return routeCommand(user, deviceId, COMMAND_TYPES.SET_CURRENT_THRESHOLD, { thresholdAmps, shutdownDelaySeconds, enabled });
}

async function setPirTimeout(user, deviceId, timeoutSeconds) {
  return routeCommand(user, deviceId, COMMAND_TYPES.SET_PIR_TIMEOUT, { timeoutSeconds });
}

async function emergencyStop(user, deviceId, reason, affectedRelays) {
  return routeCommand(user, deviceId, COMMAND_TYPES.EMERGENCY_STOP, { reason, affectedRelays });
}

async function rebootDevice(user, deviceId) {
  return routeCommand(user, deviceId, COMMAND_TYPES.REBOOT, {});
}

async function updateDeviceConfigAndPush(user, deviceId, configUpdate) {
  const device = deviceRegistry.getDevice(deviceId);
  if (!device) {
    throw new Error('Device not found');
  }
  
  if (user.role !== 'administrator' && device.buildingId !== user.buildingId) {
    throw new Error('Not authorized to update this device config');
  }
  
  const updated = deviceRegistry.updateDeviceConfig(deviceId, configUpdate);
  if (!updated) {
    throw new Error('Failed to update device config');
  }
  
  if (device.status === 'online' && mqttHandler.isConnected()) {
    try {
      await mqttHandler.publishConfig(deviceId, updated.config);
    } catch (e) {
      console.warn('Failed to push config to device:', e.message);
    }
  }
  
  return updated;
}

function getDeviceState(deviceId) {
  const device = deviceRegistry.getDevice(deviceId);
  if (!device) return null;
  
  return {
    deviceId: device.deviceId,
    name: device.name,
    buildingId: device.buildingId,
    status: device.status,
    lastSeen: device.lastSeen,
    cloudConnected: device.cloudConnected,
    cloudLastSeen: device.cloudLastSeen,
    firmwareVersion: device.firmwareVersion,
    hardwareVersion: device.hardwareVersion,
    ipAddress: device.ipAddress,
    rssi: device.rssi,
    uptimeSeconds: device.uptimeSeconds,
    lastTelemetry: device.lastTelemetry,
    config: device.config,
    approved: device.approved,
    registeredAt: device.registeredAt
  };
}

function getBuildingDevices(buildingId) {
  return deviceRegistry.getDevicesByBuilding(buildingId).map(getDeviceState);
}

module.exports = {
  COMMAND_TYPES,
  RELAY_MAP,
  routeCommand,
  controlFan,
  controlPump,
  setFanMode,
  setCurrentThreshold,
  setPirTimeout,
  emergencyStop,
  rebootDevice,
  updateDeviceConfigAndPush,
  getDeviceState,
  getBuildingDevices,
  validateCommandPermission,
  validateCommandPayload
};