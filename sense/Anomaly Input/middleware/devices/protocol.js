/*
 * S.E.N.S.E. Device Protocol Constants (JavaScript/CommonJS)
 * Shared constants for backend device communication
 */

const DEVICE_PROTOCOL_VERSION = '1.0.0';

function buildMqttTopics(deviceId, buildingId) {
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

function createCommandId() {
  return `cmd-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function createCorrelationId() {
  return `corr-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

module.exports = {
  DEVICE_PROTOCOL_VERSION,
  buildMqttTopics,
  createCommandId,
  createCorrelationId,
};