import React, { useState, useEffect, useCallback } from 'react';
import { 
  DeviceInfo, 
  HardwareTelemetry, 
  DeviceCommand, 
  FanMode, 
  RelayState, 
  DataSource,
} from '../types/sense';
import {
  Wifi,
  WifiOff,
  Cpu,
  HardDrive,
  Zap,
  Fan,
  Droplets,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  Settings,
  Shield,
  Radio,
  Info,
  TrendingUp,
  Plus,
  AlertCircle,
  X,
} from 'lucide-react';

interface DeviceStatusPanelProps {
  buildingId: string;
  userRole: 'administrator' | 'owner' | 'user';
  onCommandSent?: (deviceId: string, command: DeviceCommand) => void;
}

interface DeviceStatusState {
  device: DeviceInfo | null;
  telemetry: HardwareTelemetry | null;
  pendingCommands: DeviceCommand[];
  commandHistory: DeviceCommand[];
  connectionStatus: 'connecting' | 'connected' | 'disconnected' | 'error';
  lastUpdate: Date | null;
  dataSource: DataSource;
}

export const DeviceStatusPanel: React.FC<DeviceStatusPanelProps> = ({ 
  buildingId, 
  userRole,
  onCommandSent 
}) => {
  const [state, setState] = useState<DeviceStatusState>({
    device: null,
    telemetry: null,
    pendingCommands: [],
    commandHistory: [],
    connectionStatus: 'connecting',
    lastUpdate: null,
    dataSource: 'unknown'
  });

  const [showConfig, setShowConfig] = useState(false);
  const [commandInProgress, setCommandInProgress] = useState<string | null>(null);
  const [showRegistrationModal, setShowRegistrationModal] = useState(false);
  const [registrationForm, setRegistrationForm] = useState({
    name: '',
    hardwareVersion: 'ESP32-DevKit-v1',
    firmwareVersion: '1.0.0',
    macAddress: '',
    buildingId: '',
  });
  const [registrationError, setRegistrationError] = useState<string | null>(null);
  const [registrationLoading, setRegistrationLoading] = useState(false);

  const isAdmin = userRole === 'administrator';
  const isOwner = userRole === 'owner';
  const canControl = isAdmin || isOwner;

  const fetchDevices = useCallback(async () => {
    try {
      const response = await fetch(`/api/devices?buildingId=${buildingId}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('sense_token') || ''}` }
      });
      if (response.ok) {
        const data = await response.json();
        if (data.devices && data.devices.length > 0) {
          const device = data.devices[0];
          setState(prev => ({ 
            ...prev, 
            device: device,
            connectionStatus: device.status === 'online' ? 'connected' : 'disconnected',
            dataSource: device.lastTelemetry ? 'hardware' : 'unknown'
          }));
          
          if (device.lastTelemetry) {
            setState(prev => ({ ...prev, telemetry: device.lastTelemetry, lastUpdate: new Date() }));
          }
        } else {
          setState(prev => ({ ...prev, connectionStatus: 'disconnected', dataSource: 'simulated' }));
        }
      }
    } catch (e) {
      console.error('Failed to fetch devices:', e);
      setState(prev => ({ ...prev, connectionStatus: 'error' }));
    }
  }, [buildingId]);

  const sendCommand = async (deviceId: string, commandType: DeviceCommand['commandType'], payload: any) => {
    if (!canControl) return;
    
    setCommandInProgress(commandType);
    try {
      const response = await fetch(`/api/devices/${deviceId}/commands/${commandType}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('sense_token') || ''}`
        },
        body: JSON.stringify(payload)
      });
      
      const result = await response.json();
      if (result.success) {
        onCommandSent?.(deviceId, result.command);
        fetchDevices();
      } else {
        console.error('Command failed:', result.error);
      }
    } catch (e) {
      console.error('Command error:', e);
    } finally {
      setCommandInProgress(null);
    }
  };

  const handleFanControl = (action: 'on' | 'off', durationSeconds?: number) => {
    if (!state.device) return;
    sendCommand(state.device.deviceId, 'fan_control', { action, durationSeconds });
  };

  const handlePumpControl = (action: 'on' | 'off', durationSeconds: number) => {
    if (!state.device) return;
    sendCommand(state.device.deviceId, 'pump_control', { action, durationSeconds });
  };

  const handleFanModeChange = (mode: FanMode, durationSeconds?: number) => {
    if (!state.device) return;
    sendCommand(state.device.deviceId, 'set_fan_mode', { mode, manualOverrideDurationSeconds: durationSeconds });
  };

  const handleRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegistrationError(null);
    setRegistrationLoading(true);

    try {
      const response = await fetch(`/api/devices`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('sense_token') || ''}`
        },
        body: JSON.stringify({
          buildingId: registrationForm.buildingId,
          name: registrationForm.name,
          hardwareVersion: registrationForm.hardwareVersion,
          firmwareVersion: registrationForm.firmwareVersion,
          macAddress: registrationForm.macAddress,
        })
      });

      const result = await response.json();
      if (result.success) {
        setShowRegistrationModal(false);
        setRegistrationForm({
          name: '',
          hardwareVersion: 'ESP32-DevKit-v1',
          firmwareVersion: '1.0.0',
          macAddress: '',
          buildingId: '',
        });
        fetchDevices();
      } else {
        setRegistrationError(result.error || 'Registration failed');
      }
    } catch (e) {
      console.error('Registration error:', e);
      setRegistrationError('Registration failed. Please try again.');
    } finally {
      setRegistrationLoading(false);
    }
  };

  const handleRegistrationInputChange = (field: string, value: string) => {
    setRegistrationForm(prev => ({ ...prev, [field]: value }));
    setRegistrationError(null);
  };

  useEffect(() => {
    fetchDevices();
    const interval = setInterval(fetchDevices, 10000);
    return () => clearInterval(interval);
  }, [fetchDevices]);

  const device = state.device;
  const telemetry = state.telemetry;
  const fan = telemetry?.fan;
  const pump = telemetry?.pump;
  const current = telemetry?.currentSensor;
  const pir = telemetry?.pir;
  const sys = telemetry?.system;

  const getStatusBadge = (status: DeviceStatusState['connectionStatus']) => {
    const styles: Record<string, { bg: string; color: string; icon: React.ReactNode; label: string }> = {
      connected: { bg: 'rgba(16, 185, 129, 0.15)', color: 'var(--accent-emerald)', icon: <CheckCircle2 size={12} />, label: 'ONLINE' },
      connecting: { bg: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-amber)', icon: <RotateCcw size={12} className="spin" />, label: 'CONNECTING' },
      disconnected: { bg: 'rgba(244, 63, 94, 0.15)', color: 'var(--accent-rose)', icon: <WifiOff size={12} />, label: 'OFFLINE' },
      error: { bg: 'rgba(244, 63, 94, 0.15)', color: 'var(--accent-rose)', icon: <XCircle size={12} />, label: 'ERROR' }
    };
    const s = styles[status] || styles.disconnected;
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 'var(--radius-pill)', background: s.bg, color: s.color, fontSize: 11, fontWeight: 700, fontFamily: 'var(--font-mono)', border: `1px solid ${s.color}40` }}>
        {s.icon} {s.label}
      </span>
    );
  };

  const getDataSourceBadge = (source: DataSource) => {
    const styles: Record<DataSource, { bg: string; color: string; label: string }> = {
      hardware: { bg: 'rgba(16, 185, 129, 0.15)', color: 'var(--accent-emerald)', label: 'LIVE HARDWARE' },
      simulated: { bg: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-amber)', label: 'SIMULATED' },
      unknown: { bg: 'rgba(244, 63, 94, 0.15)', color: 'var(--accent-rose)', label: 'NO DATA' }
    };
    const s = styles[source];
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 'var(--radius-pill)', background: s.bg, color: s.color, fontSize: 11, fontWeight: 700, fontFamily: 'var(--font-mono)', border: `1px solid ${s.color}40` }}>
        <Radio size={12} /> {s.label}
      </span>
    );
  };

  const getRelayBadge = (relayState: RelayState | undefined, label: string) => {
    if (!relayState) return null;
    const on = relayState === 'on';
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12', borderRadius: 'var(--radius-sm)', background: on ? 'rgba(16, 185, 129, 0.15)' : 'rgba(244, 63, 94, 0.15)', border: `1px solid ${on ? 'var(--accent-emerald)40' : 'var(--accent-rose)40'}` }}>
        <div style={{ width: 10, height: 10, borderRadius: '50%', background: on ? 'var(--accent-emerald)' : 'var(--accent-rose)', boxShadow: on ? '0 0 8px var(--accent-emerald)' : 'none' }} />
        <span style={{ fontWeight: 600, fontSize: 13, color: on ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}>
          {label}: {on ? 'ENERGIZED' : 'DE-ENERGIZED'}
        </span>
      </div>
    );
  };

  if (!device) {
    return (
      <div className="dashboard-panel" style={{ padding: 24 }}>
        <div className="panel-header">
          <div className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cpu size={18} color="var(--accent-cyan)" />
            Hardware Device Status
          </div>
        </div>
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
          <Cpu size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No Device Registered</div>
          <div style={{ fontSize: 13 }}>Register an ESP32 device in Building Management to enable hardware integration.</div>
          
          {isAdmin && (
            <button 
              className="btn-primary" 
              style={{ marginTop: 16 }} 
              onClick={() => setShowRegistrationModal(true)}
            >
              <Plus size={14} style={{ marginRight: 6 }} /> Register Device
            </button>
          )}
          
          {/* Registration Modal */}
          {showRegistrationModal && (
            <div className="modal-backdrop" onClick={() => setShowRegistrationModal(false)}>
              <div className="modal-card" style={{ maxWidth: '500px', width: '90vw' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h3 style={{ margin: 0, fontSize: 'var(--text-lg)', fontWeight: 600 }}>Register ESP32 Device</h3>
                  <button 
                    onClick={() => setShowRegistrationModal(false)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                    aria-label="Close"
                  >
                    <X size={20} />
                  </button>
                </div>
                
                <form onSubmit={handleRegistrationSubmit}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        Device Name
                      </label>
                      <input
                        type="text"
                        value={registrationForm.name}
                        onChange={(e) => handleRegistrationInputChange('name', e.target.value)}
                        placeholder="e.g. Living Room Fan Controller"
                        required
                        style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '10px 12px', color: 'var(--text-primary)', fontSize: 'var(--text-base)', fontFamily: 'var(--font-main)', outline: 'none' }}
                      />
                    </div>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                          Hardware Version
                        </label>
                        <input
                          type="text"
                          value={registrationForm.hardwareVersion}
                          onChange={(e) => handleRegistrationInputChange('hardwareVersion', e.target.value)}
                          placeholder="ESP32-DevKit-v1"
                          style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '10px 12px', color: 'var(--text-primary)', fontSize: 'var(--text-base)', fontFamily: 'var(--font-main)', outline: 'none' }}
                        />
                      </div>
                      
                      <div>
                        <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                          Firmware Version
                        </label>
                        <input
                          type="text"
                          value={registrationForm.firmwareVersion}
                          onChange={(e) => handleRegistrationInputChange('firmwareVersion', e.target.value)}
                          placeholder="1.0.0"
                          style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '10px 12px', color: 'var(--text-primary)', fontSize: 'var(--text-base)', fontFamily: 'var(--font-main)', outline: 'none' }}
                        />
                      </div>
                    </div>
                    
                    <div>
                      <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        MAC Address (optional)
                      </label>
                      <input
                        type="text"
                        value={registrationForm.macAddress}
                        onChange={(e) => handleRegistrationInputChange('macAddress', e.target.value)}
                        placeholder="AA:BB:CC:DD:EE:FF"
                        style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '10px 12px', color: 'var(--text-primary)', fontSize: 'var(--text-base)', fontFamily: 'var(--font-main)', outline: 'none' }}
                      />
                    </div>
                    
                    <div>
                      <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        Building
                      </label>
                      <select
                        value={registrationForm.buildingId}
                        onChange={(e) => handleRegistrationInputChange('buildingId', e.target.value)}
                        required
                        style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '10px 12px', color: 'var(--text-primary)', fontSize: 'var(--text-base)', fontFamily: 'var(--font-main)', outline: 'none', cursor: 'pointer' }}
                      >
                        <option value="">Select Building</option>
                        {buildingId && <option value={buildingId} selected>{buildingId}</option>}
                      </select>
                    </div>
                    
                    {registrationError && (
                      <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'rgba(244, 63, 94, 0.15)', border: '1px solid rgba(244, 63, 94, 0.3)', color: 'var(--accent-rose)', fontSize: 'var(--text-sm)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <AlertCircle size={16} />
                        <span>{registrationError}</span>
                      </div>
                    )}
                    
                    <div style={{ display: 'flex', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setShowRegistrationModal(false)}
                        style={{ flex: 1 }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="btn-primary"
                        disabled={registrationLoading}
                        style={{ flex: 1 }}
                      >
{registrationLoading ? (
                        <>
                          <RotateCcw size={16} className="spin" style={{ marginRight: 6 }} />
                          Registering...
                        </>
                      ) : (
                        <>
                          <Plus size={16} style={{ marginRight: 6 }} />
                          Register Device
                        </>
                      )}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-panel">
      <div className="panel-header">
        <div className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Cpu size={18} color="var(--accent-cyan)" />
          Hardware Device: {device.name}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {getStatusBadge(state.connectionStatus)}
          {getDataSourceBadge(state.dataSource)}
          {canControl && !showConfig && (
            <button className="panel-btn" onClick={() => setShowConfig(true)} title="Device Configuration">
              <Settings size={14} />
            </button>
          )}
        </div>
      </div>

      {showConfig && (
        <div style={{ marginBottom: 20, padding: 16, background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ fontWeight: 600 }}>Device Configuration</div>
            <button className="panel-btn" onClick={() => setShowConfig(false)} style={{ padding: '4px 8px' }}>
              <X size={14} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, fontSize: 12 }}>
            <div><strong>Device ID:</strong> <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>{device.deviceId}</code></div>
            <div><strong>Building:</strong> {device.buildingId}</div>
            <div><strong>Firmware:</strong> {device.firmwareVersion}</div>
            <div><strong>Hardware:</strong> {device.hardwareVersion}</div>
            <div><strong>MAC:</strong> <code style={{ fontFamily: 'var(--font-mono)' }}>{device.macAddress || 'Unknown'}</code></div>
            <div><strong>IP:</strong> <code style={{ fontFamily: 'var(--font-mono)' }}>{device.ipAddress || 'Unknown'}</code></div>
            <div><strong>RSSI:</strong> {device.rssi ? `${device.rssi} dBm` : 'Unknown'}</div>
            <div><strong>Uptime:</strong> {device.uptimeSeconds ? `${Math.floor(device.uptimeSeconds / 3600)}h ${Math.floor((device.uptimeSeconds % 3600) / 60)}m` : 'Unknown'}</div>
            <div><strong>Approved:</strong> {device.approved ? 'Yes' : 'No'}</div>
            <div><strong>Registered:</strong> {device.registeredAt ? new Date(device.registeredAt).toLocaleString() : 'Unknown'}</div>
          </div>
        </div>
      )}

      <div className="controls-grid" style={{ marginBottom: 20 }}>
        {/* Device Identity Card */}
        <div className="control-card" style={{ gridColumn: '1 / -1' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>
                {device.deviceId}
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>
                Building: {device.buildingId}
              </span>
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 11, color: 'var(--text-muted)' }}>
              <span><Wifi size={12} /> RSSI: {device.rssi ?? 'N/A'} dBm</span>
              <span><HardDrive size={12} /> Heap: {sys ? `${Math.round(sys.freeHeap / 1024)} KB` : 'N/A'}</span>
              <span><Clock size={12} /> Up: {device.uptimeSeconds ? `${Math.floor(device.uptimeSeconds / 3600)}h ${Math.floor((device.uptimeSeconds % 3600) / 60)}m` : 'N/A'}</span>
              {state.lastUpdate && <span><RotateCcw size={12} /> Updated: {state.lastUpdate.toLocaleTimeString()}</span>}
            </div>
          </div>
        </div>

        {/* PIR Motion Status */}
        <div className="control-card">
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div style={{ padding: 6, borderRadius: 'var(--radius-sm)', background: 'rgba(56, 189, 248, 0.15)', color: 'var(--accent-cyan)' }}>
                <Radio size={16} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>PIR Motion Sensor</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>GPIO25 · Occupancy Detection</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ 
                width: 48, height: 48, borderRadius: '50%', 
                background: pir?.motionDetected ? 'rgba(56, 189, 248, 0.2)' : 'rgba(244, 63, 94, 0.15)',
                border: `2px solid ${pir?.motionDetected ? 'var(--accent-cyan)' : 'var(--accent-rose)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                {pir?.motionDetected ? (
                  <span style={{ fontSize: 20 }}>🚶</span>
                ) : (
                  <span style={{ fontSize: 20, opacity: 0.5 }}>🛑</span>
                )}
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-mono)', color: pir?.motionDetected ? 'var(--accent-cyan)' : 'var(--accent-rose)' }}>
                  {pir?.motionDetected ? 'MOTION' : 'CLEAR'}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {pir?.motionDetected 
                    ? `Active${pir.lastMotionTimestamp ? ` · Last: ${new Date(pir.lastMotionTimestamp).toLocaleTimeString()}` : ''}`
                    : pir?.lastMotionTimestamp 
                      ? `Last motion: ${new Date(pir.lastMotionTimestamp).toLocaleTimeString()}`
                      : 'No motion detected'}
                </div>
              </div>
            </div>
            {fan && (
              <div style={{ marginTop: 12, padding: 8, borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.04)', fontSize: 11, display: 'flex', gap: 16, color: 'var(--text-secondary)' }}>
                <span>Mode: <strong style={{ color: fan.mode === 'auto' ? 'var(--accent-cyan)' : 'var(--accent-amber)' }}>{fan.mode.toUpperCase()}</strong></span>
                <span>PIR Timeout: <strong>{Math.round((device.config?.fan?.pirTimeoutSeconds || 300))}s</strong></span>
                {fan.mode === 'manual' && fan.manualOverrideRemainingSeconds && (
                  <span style={{ color: 'var(--accent-amber)' }}>Manual Override: <strong>{fan.manualOverrideRemainingSeconds}s</strong> remaining</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Fan Control */}
        <div className="control-card">
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <div style={{ padding: 6, borderRadius: 'var(--radius-sm)', background: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent-blue)' }}>
                <Fan size={16} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Fan (Relay 1 · GPIO15)</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{fan?.activeHigh ? 'Active-HIGH' : 'Active-LOW'} Relay</div>
              </div>
            </div>
            
            {getRelayBadge(fan?.state, 'FAN')}
            
            {canControl && fan && (
              <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button 
                  className="panel-btn" 
                  style={{ flex: 1, minWidth: 100, background: fan.state === 'on' ? 'rgba(16,185,129,0.2)' : 'rgba(244,63,94,0.2)', color: fan.state === 'on' ? 'var(--accent-emerald)' : 'var(--accent-rose)', borderColor: fan.state === 'on' ? 'rgba(16,185,129,0.4)' : 'rgba(244,63,94,0.4)' }}
                  onClick={() => handleFanControl(fan.state === 'on' ? 'off' : 'on')}
                  disabled={commandInProgress === 'fan_control'}
                >
                  {fan.state === 'on' ? 'Turn OFF' : 'Turn ON'}
                </button>
                <button 
                  className="panel-btn" 
                  style={{ flex: 1, minWidth: 100 }}
                  onClick={() => handleFanModeChange(fan.mode === 'auto' ? 'manual' : 'auto', 300)}
                  disabled={commandInProgress === 'set_fan_mode'}
                >
                  {fan.mode === 'auto' ? 'Manual (5m)' : 'Auto Mode'}
                </button>
              </div>
            )}
            
            {fan && (
              <div style={{ marginTop: 12, padding: 8, borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.04)', fontSize: 11, display: 'flex', flexWrap: 'wrap', gap: 12, color: 'var(--text-secondary)' }}>
                <span>Protection: <strong style={{ color: fan.currentProtectionEnabled ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}>{fan.currentProtectionEnabled ? 'ENABLED' : 'DISABLED'}</strong></span>
                {fan.currentAnomaly && <span style={{ color: 'var(--accent-rose)' }}><AlertTriangle size={12} style={{ verticalAlign: -2 }} /> CURRENT ANOMALY</span>}
                {fan.protectionTriggered && <span style={{ color: 'var(--accent-rose)' }}><Shield size={12} style={{ verticalAlign: -2 }} /> PROTECTION ACTIVE</span>}
              </div>
            )}
          </div>
        </div>

        {/* Current Sensor */}
        <div className="control-card">
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <div style={{ padding: 6, borderRadius: 'var(--radius-sm)', background: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-amber)' }}>
                <Zap size={16} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>ACS712 Current Sensor</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>GPIO34 (ADC1_CH6) · Fan Current Monitoring</div>
              </div>
            </div>
            
            {current && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
                <div style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'rgba(0,0,0,0.2)' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', fontFamily: 'var(--font-mono)', marginBottom: 4 }}>Raw ADC</div>
                  <div style={{ fontSize: 24, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>{current.rawAdc}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>0 - 4095 (12-bit)</div>
                </div>
                <div style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'rgba(0,0,0,0.2)' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', fontFamily: 'var(--font-mono)', marginBottom: 4 }}>Sensor Voltage</div>
                  <div style={{ fontSize: 24, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--accent-amber)' }}>{current.voltage.toFixed(3)} V</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>0 - 3.3V range</div>
                </div>
                {current.calibrated && (
                  <>
                    <div style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'rgba(0,0,0,0.2)' }}>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', fontFamily: 'var(--font-mono)', marginBottom: 4 }}>Current</div>
                      <div style={{ fontSize: 24, fontWeight: 700, fontFamily: 'var(--font-mono)', color: current.anomalyDetected ? 'var(--accent-rose)' : 'var(--accent-emerald)' }}>
                        {current.currentAmps?.toFixed(3)} A
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Threshold: {current.anomalyThresholdAmps.toFixed(2)} A</div>
                    </div>
                    <div style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'rgba(0,0,0,0.2)' }}>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', fontFamily: 'var(--font-mono)', marginBottom: 4 }}>Calibration</div>
                      <div style={{ fontSize: 14, fontWeight: 600, fontFamily: 'var(--font-mono)', color: 'var(--accent-emerald)' }}>
                        {current.calibrationFactor ? `${(current.calibrationFactor * 1000).toFixed(1)} mV/A` : 'N/A'}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Offset: {device.config?.fan?.currentProtection?.offsetVoltage?.toFixed(2) ?? 'N/A'}V</div>
                    </div>
                  </>
                )}
                {!current.calibrated && (
                  <div style={{ gridColumn: '1 / -1', padding: 12, borderRadius: 'var(--radius-sm)', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245,158,11,0.3)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-amber)' }}>
                      <Info size={16} />
                      <span><strong>UNCALIBRATED:</strong> Current readings are raw voltage only. Configure calibration factor in device settings for accurate Amperage measurements.</span>
                    </div>
                  </div>
                )}
              </div>
            )}
            
            {current?.anomalyDetected && (
              <div style={{ marginTop: 12, padding: 10, borderRadius: 'var(--radius-sm)', background: 'rgba(244, 63, 94, 0.15)', border: '1px solid rgba(244,63,94,0.3)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertTriangle size={18} color="var(--accent-rose)" />
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--accent-rose)' }}>Current Anomaly Detected</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    Measured {current.currentAmps?.toFixed(3)}A exceeds threshold of {current.anomalyThresholdAmps.toFixed(2)}A. 
                    {fan?.protectionTriggered ? 'Protection shutdown active.' : 'Shutdown pending if sustained.'}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Pump Control */}
        <div className="control-card">
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <div style={{ padding: 6, borderRadius: 'var(--radius-sm)', background: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent-blue)' }}>
                <Droplets size={16} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Water Pump (Relay 2 · GPIO18)</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{pump?.activeHigh ? 'Active-HIGH' : 'Active-LOW'} Relay · Max Run: {Math.round((device.config?.pump?.maxRunDurationSeconds || 600) / 60)} min</div>
              </div>
            </div>
            
            {getRelayBadge(pump?.state, 'PUMP')}
            
            {canControl && pump && (
              <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button 
                  className="panel-btn" 
                  style={{ flex: 1, minWidth: 100, background: pump.state === 'on' ? 'rgba(16,185,129,0.2)' : 'rgba(59,130,246,0.2)', color: pump.state === 'on' ? 'var(--accent-emerald)' : 'var(--accent-blue)', borderColor: pump.state === 'on' ? 'rgba(16,185,129,0.4)' : 'rgba(59,130,246,0.4)' }}
                  onClick={() => handlePumpControl(pump.state === 'on' ? 'off' : 'on', 300)}
                  disabled={commandInProgress === 'pump_control'}
                >
                  {pump.state === 'on' ? 'Turn OFF' : 'Turn ON (5m)'}
                </button>
                {pump.state === 'on' && pump.remainingRunSeconds && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-amber)', fontSize: 11, fontFamily: 'var(--font-mono)', padding: '4px 8', background: 'rgba(245,158,11,0.1)', borderRadius: 'var(--radius-sm)' }}>
                    <Clock size={12} /> {pump.remainingRunSeconds}s remaining
                  </span>
                )}
              </div>
            )}
            
            <div style={{ marginTop: 12, padding: 8, borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.04)', fontSize: 11, color: 'var(--text-secondary)' }}>
              <strong>Safeguards:</strong> Max run duration enforced locally on ESP32. 
              Pump will auto-off after timeout even if cloud disconnects. 
              Safe startup policy: {'stay OFF on boot'}.{' '}
              <span style={{ color: 'var(--accent-amber)' }}>No flow sensor installed - flow not verified.</span>
            </div>
          </div>
        </div>

        {/* Valve (Future) */}
        <div className="control-card" style={{ opacity: 0.6 }}>
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <div style={{ padding: 6, borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.06)', color: 'var(--text-muted)' }}>
                <Settings size={16} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Solenoid Valve (Relay 3 · GPIO19)</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>RESERVED · NOT CONNECTED</div>
              </div>
            </div>
            
            <div style={{ padding: 16, borderRadius: 'var(--radius-sm)', background: 'rgba(245, 158, 11, 0.1)', border: '1px dashed rgba(245,158,11,0.4)', textAlign: 'center' }}>
              <Info size={24} color="var(--accent-amber)" style={{ marginBottom: 8, display: 'block' }} />
              <div style={{ fontWeight: 600, color: 'var(--accent-amber)', marginBottom: 4 }}>FUTURE HARDWARE</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                24V solenoid valve not connected in current prototype. 
                Relay 3 (GPIO19) reserved for future integration. 
                Software architecture supports valve control; hardware not present.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Command History */}
      {state.commandHistory.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-cyan)', textTransform: 'uppercase', marginBottom: 12 }}>
            Recent Commands
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {state.commandHistory.slice(0, 5).map((cmd) => (
              <div key={cmd.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'rgba(0,0,0,0.2)', border: '1px solid var(--border-subtle)', fontSize: 11 }}>
                <div style={{ 
                  width: 8, height: 8, borderRadius: '50%', 
                  background: cmd.status === 'acknowledged' ? 'var(--accent-emerald)' : 
                            cmd.status === 'failed' ? 'var(--accent-rose)' : 
                            cmd.status === 'pending' ? 'var(--accent-amber)' : 'var(--text-muted)'
                }} />
                <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)', flex: 1 }}>{cmd.commandType}</div>
                <div style={{ color: 'var(--text-secondary)' }}>{JSON.stringify(cmd.payload)}</div>
                <div style={{ 
                  fontSize: 10, fontFamily: 'var(--font-mono)', 
                  color: cmd.status === 'acknowledged' ? 'var(--accent-emerald)' : 
                       cmd.status === 'failed' ? 'var(--accent-rose)' : 
                       cmd.status === 'pending' ? 'var(--accent-amber)' : 'var(--text-muted)',
                  fontWeight: 600, textTransform: 'uppercase'
                }}>
                  {cmd.status}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{new Date(cmd.requestedAt).toLocaleTimeString()}</div>
                {cmd.errorMessage && (
                  <div style={{ fontSize: 10, color: 'var(--accent-rose)', fontFamily: 'var(--font-mono)', marginLeft: 8 }}>{cmd.errorMessage}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Connection Diagnostics */}
      <div style={{ marginTop: 20, padding: 16, borderRadius: 'var(--radius-md)', background: 'rgba(0,0,0,0.2)', border: '1px solid var(--border-subtle)' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-cyan)', textTransform: 'uppercase', marginBottom: 12 }}>
          Connection Diagnostics
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, fontSize: 11 }}>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>MQTT Broker</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: state.connectionStatus === 'connected' ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}>
              {state.connectionStatus === 'connected' ? <Wifi size={12} /> : <WifiOff size={12} />}
              <span>{state.connectionStatus === 'connected' ? 'Connected' : 'Disconnected'}</span>
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>WiFi Signal</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-mono)' }}>
              <TrendingUp size={12} /> {device.rssi ? `${device.rssi} dBm` : 'N/A'}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Device Uptime</div>
            <div style={{ fontFamily: 'var(--font-mono)' }}>{device.uptimeSeconds ? `${Math.floor(device.uptimeSeconds / 3600)}h ${Math.floor((device.uptimeSeconds % 3600) / 60)}m` : 'N/A'}</div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Free Heap</div>
            <div style={{ fontFamily: 'var(--font-mono)' }}>{sys ? `${Math.round(sys.freeHeap / 1024)} KB` : 'N/A'}</div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>MQTT Topics</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-secondary)' }}>
              sense/{device.buildingId}/{device.deviceId}/*
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Protocol Version</div>
            <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>1.1.0</div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Add spin animation for connecting state
const style = document.createElement('style');
style.textContent = `
  @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  .spin { animation: spin 1s linear infinite; }
`;
document.head.appendChild(style);