const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const cors = require('cors');

const applyFirewall = require('./middleware/securityFirewall');
const { generateToken, authenticateJWT, JWT_SECRET } = require('./middleware/auth');
const sensorController = require('./middleware/controllers/sensorController');
const deviceRegistry = require('./middleware/devices/deviceRegistry');
const mqttHandler = require('./middleware/devices/mqttHandler');
const deviceApi = require('./middleware/devices/deviceApi');

const app = express();
app.use(cors());
app.use(express.json());

applyFirewall(app);

app.get('/phone.html', (req, res) => res.redirect('/sensor-input/phone.html'));
app.use('/sensor-input', express.static(path.join(__dirname, 'middleware', 'controllers', 'public')));
app.use(express.static(path.join(__dirname, '..', 'sense', 'dist')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

let dashboardClients = [];

wss.on('connection', (ws, req) => {
  dashboardClients.push(ws);
  console.log(`[WS] Dashboard client connected. Total: ${dashboardClients.length}`);

  ws.send(JSON.stringify({
    type: 'THRESHOLDS_UPDATED',
    thresholds: sensorController.thresholds || { power: 300, water: 10, air: 100 }
  }));

  sensorController.sendLatestReading(ws);

  ws.on('close', () => {
    dashboardClients = dashboardClients.filter(client => client !== ws);
    console.log(`[WS] Dashboard client disconnected. Total: ${dashboardClients.length}`);
  });
});

const broadcast = (data) => {
  dashboardClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(data));
    }
  });
};

sensorController.setBroadcastCallback(broadcast);

function broadcastDeviceTelemetry(deviceId, telemetry) {
  broadcast({
    type: 'DEVICE_TELEMETRY',
    deviceId,
    data: telemetry,
    timestamp: new Date().toISOString()
  });
}

function broadcastDeviceStatus(event) {
  broadcast({
    type: 'DEVICE_STATUS',
    event,
    timestamp: new Date().toISOString()
  });
}

function broadcastCommandAck(deviceId, ack) {
  broadcast({
    type: 'COMMAND_ACKNOWLEDGEMENT',
    deviceId,
    data: ack,
    timestamp: new Date().toISOString()
  });
}

mqttHandler.initializeMqtt({
  brokerUrl: process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883',
  username: process.env.MQTT_USERNAME || '',
  password: process.env.MQTT_PASSWORD || '',
  clientId: `sense-backend-${Date.now()}`,
  onTelemetry: broadcastDeviceTelemetry,
  onStatus: broadcastDeviceStatus,
  onAck: broadcastCommandAck
});

app.use('/api/devices', deviceApi);

app.post('/api/login', (req, res) => {
  const { username, password, role } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  
  const token = generateToken({ id: 1, username, role: role || 'Community Manager' });
  res.json({ success: true, token, role: role || 'Community Manager' });
});

app.get('/api/thresholds', sensorController.getThresholds);
app.post('/api/thresholds', sensorController.updateThresholds);
app.get('/api/latest-reading', sensorController.getLatestReading);
app.post('/api/sensor-data', sensorController.processSensorData);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    mqttConnected: mqttHandler.isConnected(),
    uptime: process.uptime()
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n======================================================`);
  console.log(`🚀 S.E.N.S.E. Smart Resource Server running on Port ${PORT}`);
  console.log(`🔒 Security Firewall Activated (Helmet + Rate Limiter)`);
  console.log(`💻 Laptop Dashboard: http://localhost:${PORT}`);
  console.log(`📱 Phone Client: http://<YOUR_LOCAL_IP>:${PORT}/phone.html`);
  console.log(`🌐 MQTT Broker: ${process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883'}`);
  console.log(`======================================================\n`);
});

process.on('SIGINT', () => {
  console.log('\n[Server] Shutting down...');
  mqttHandler.disconnect();
  server.close(() => {
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  console.log('\n[Server] Shutting down...');
  mqttHandler.disconnect();
  server.close(() => {
    process.exit(0);
  });
});