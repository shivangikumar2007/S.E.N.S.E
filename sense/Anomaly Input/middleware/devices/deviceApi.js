const express = require('express');
const { authenticateJWT } = require('../auth');
const deviceRegistry = require('./deviceRegistry');
const commandRouter = require('./commandRouter');

const router = express.Router();

router.use(authenticateJWT);

router.get('/', (req, res) => {
  const buildingId = req.query.buildingId;
  let devices;
  
  if (req.user.role === 'administrator') {
    devices = buildingId 
      ? deviceRegistry.getDevicesByBuilding(buildingId)
      : deviceRegistry.getAllDevices();
  } else {
    if (!req.user.buildingId) {
      return res.status(403).json({ error: 'User not associated with a building' });
    }
    devices = deviceRegistry.getDevicesByBuilding(req.user.buildingId);
  }
  
  const deviceStates = devices.map(deviceRegistry.exportDeviceConfig).filter(Boolean);
  res.json({ success: true, devices: deviceStates });
});

router.get('/:deviceId', (req, res) => {
  const device = deviceRegistry.getDevice(req.params.deviceId);
  if (!device) {
    return res.status(404).json({ error: 'Device not found' });
  }
  
  if (req.user.role !== 'administrator' && device.buildingId !== req.user.buildingId) {
    return res.status(403).json({ error: 'Not authorized for this device' });
  }
  
  res.json({ success: true, device: deviceRegistry.exportDeviceConfig(device.deviceId) });
});

router.post('/', (req, res) => {
  if (req.user.role !== 'administrator') {
    return res.status(403).json({ error: 'Only administrators can register devices' });
  }
  
  const { buildingId, name, hardwareVersion, firmwareVersion, macAddress, config } = req.body;
  
  if (!buildingId || !name) {
    return res.status(400).json({ error: 'buildingId and name are required' });
  }
  
  try {
    const device = deviceRegistry.registerDevice({
      buildingId,
      name,
      hardwareVersion,
      firmwareVersion,
      macAddress,
      config,
      registeredBy: req.user.username
    });
    res.status(201).json({ success: true, device: deviceRegistry.exportDeviceConfig(device.deviceId) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/:deviceId/approve', (req, res) => {
  if (req.user.role !== 'administrator') {
    return res.status(403).json({ error: 'Only administrators can approve devices' });
  }
  
  try {
    const device = deviceRegistry.approveDevice(req.params.deviceId, req.user.username);
    res.json({ success: true, device: deviceRegistry.exportDeviceConfig(device.deviceId) });
  } catch (e) {
    res.status(404).json({ error: e.message });
  }
});

router.delete('/:deviceId', (req, res) => {
  if (req.user.role !== 'administrator') {
    return res.status(403).json({ error: 'Only administrators can delete devices' });
  }
  
  const deleted = deviceRegistry.deleteDevice(req.params.deviceId);
  if (!deleted) {
    return res.status(404).json({ error: 'Device not found' });
  }
  
  res.json({ success: true, message: 'Device deleted' });
});

router.patch('/:deviceId/config', async (req, res) => {
  try {
    const device = await commandRouter.updateDeviceConfigAndPush(req.user, req.params.deviceId, req.body);
    res.json({ success: true, device: deviceRegistry.exportDeviceConfig(device.deviceId) });
  } catch (e) {
    const status = e.message.includes('authorized') ? 403 : e.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: e.message });
  }
});

router.post('/:deviceId/commands/fan', async (req, res) => {
  const { action, durationSeconds } = req.body;
  if (!action || !['on', 'off'].includes(action)) {
    return res.status(400).json({ error: 'action must be "on" or "off"' });
  }
  
  try {
    const result = await commandRouter.controlFan(req.user, req.params.deviceId, action, durationSeconds);
    const status = result.success ? 200 : 400;
    res.status(status).json(result);
  } catch (e) {
    const status = e.message.includes('authorized') ? 403 : e.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: e.message });
  }
});

router.post('/:deviceId/commands/pump', async (req, res) => {
  const { action, durationSeconds } = req.body;
  if (!action || !['on', 'off'].includes(action)) {
    return res.status(400).json({ error: 'action must be "on" or "off"' });
  }
  if (!durationSeconds || typeof durationSeconds !== 'number' || durationSeconds < 1 || durationSeconds > 3600) {
    return res.status(400).json({ error: 'durationSeconds must be 1-3600' });
  }
  
  try {
    const result = await commandRouter.controlPump(req.user, req.params.deviceId, action, durationSeconds);
    const status = result.success ? 200 : 400;
    res.status(status).json(result);
  } catch (e) {
    const status = e.message.includes('authorized') ? 403 : e.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: e.message });
  }
});

router.post('/:deviceId/commands/fan-mode', async (req, res) => {
  const { mode, manualOverrideDurationSeconds } = req.body;
  if (!mode || !['auto', 'manual'].includes(mode)) {
    return res.status(400).json({ error: 'mode must be "auto" or "manual"' });
  }
  
  try {
    const result = await commandRouter.setFanMode(req.user, req.params.deviceId, mode, manualOverrideDurationSeconds);
    const status = result.success ? 200 : 400;
    res.status(status).json(result);
  } catch (e) {
    const status = e.message.includes('authorized') ? 403 : e.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: e.message });
  }
});

router.post('/:deviceId/commands/current-threshold', async (req, res) => {
  const { thresholdAmps, shutdownDelaySeconds, enabled } = req.body;
  if (typeof thresholdAmps !== 'number' || thresholdAmps < 0.1 || thresholdAmps > 20) {
    return res.status(400).json({ error: 'thresholdAmps must be 0.1-20' });
  }
  if (typeof shutdownDelaySeconds !== 'number' || shutdownDelaySeconds < 1 || shutdownDelaySeconds > 60) {
    return res.status(400).json({ error: 'shutdownDelaySeconds must be 1-60' });
  }
  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'enabled must be boolean' });
  }
  
  try {
    const result = await commandRouter.setCurrentThreshold(req.user, req.params.deviceId, thresholdAmps, shutdownDelaySeconds, enabled);
    const status = result.success ? 200 : 400;
    res.status(status).json(result);
  } catch (e) {
    const status = e.message.includes('authorized') ? 403 : e.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: e.message });
  }
});

router.post('/:deviceId/commands/pir-timeout', async (req, res) => {
  const { timeoutSeconds } = req.body;
  if (typeof timeoutSeconds !== 'number' || timeoutSeconds < 10 || timeoutSeconds > 3600) {
    return res.status(400).json({ error: 'timeoutSeconds must be 10-3600' });
  }
  
  try {
    const result = await commandRouter.setPirTimeout(req.user, req.params.deviceId, timeoutSeconds);
    const status = result.success ? 200 : 400;
    res.status(status).json(result);
  } catch (e) {
    const status = e.message.includes('authorized') ? 403 : e.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: e.message });
  }
});

router.post('/:deviceId/commands/emergency-stop', async (req, res) => {
  const { reason, affectedRelays } = req.body;
  if (!reason || typeof reason !== 'string') {
    return res.status(400).json({ error: 'reason is required' });
  }
  if (!Array.isArray(affectedRelays) || affectedRelays.length === 0) {
    return res.status(400).json({ error: 'affectedRelays must be a non-empty array' });
  }
  
  try {
    const result = await commandRouter.emergencyStop(req.user, req.params.deviceId, reason, affectedRelays);
    const status = result.success ? 200 : 400;
    res.status(status).json(result);
  } catch (e) {
    const status = e.message.includes('authorized') ? 403 : e.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: e.message });
  }
});

router.post('/:deviceId/commands/reboot', async (req, res) => {
  try {
    const result = await commandRouter.rebootDevice(req.user, req.params.deviceId);
    const status = result.success ? 200 : 400;
    res.status(status).json(result);
  } catch (e) {
    const status = e.message.includes('authorized') ? 403 : e.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: e.message });
  }
});

router.get('/:deviceId/state', (req, res) => {
  const device = deviceRegistry.getDevice(req.params.deviceId);
  if (!device) {
    return res.status(404).json({ error: 'Device not found' });
  }
  
  if (req.user.role !== 'administrator' && device.buildingId !== req.user.buildingId) {
    return res.status(403).json({ error: 'Not authorized for this device' });
  }
  
  const state = commandRouter.getDeviceState(req.params.deviceId);
  res.json({ success: true, state });
});

router.get('/building/:buildingId', (req, res) => {
  if (req.user.role !== 'administrator' && req.user.buildingId !== req.params.buildingId) {
    return res.status(403).json({ error: 'Not authorized for this building' });
  }
  
  const devices = commandRouter.getBuildingDevices(req.params.buildingId);
  res.json({ success: true, devices });
});

module.exports = router;