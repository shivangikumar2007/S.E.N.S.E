import React, { useState } from 'react';
import { FloorZone, UserRole, DeviceCommand, CommandStatus } from '../types/sense';
import { DeviceStatusPanel } from './DeviceStatusPanel';
import {
  Zap,
  Droplets,
  Power,
  CheckCircle,
  AlertOctagon,
  RotateCcw,
  Radio,
} from 'lucide-react';

interface ControlsViewProps {
  userRole: UserRole;
  zones: FloorZone[];
  selectedBuildingId: string;
  onToggleBreaker: (floorId: string) => void;
  onToggleValve: (floorId: string) => void;
}

interface HardwareCommandState {
  id: string;
  deviceId: string;
  commandType: DeviceCommand['commandType'];
  payload: any;
  status: CommandStatus;
  requestedAt: string;
  acknowledgedAt?: string;
  errorMessage?: string;
}

export const ControlsView: React.FC<ControlsViewProps> = ({
  userRole,
  zones,
  selectedBuildingId,
  onToggleBreaker,
  onToggleValve,
}) => {
  const isUser = userRole === 'user';
  const displayZones = isUser ? zones.filter((z) => z.floor === 4) : zones;

  const [emergencyIsolation, setEmergencyIsolation] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [hardwareCommands, setHardwareCommands] = useState<HardwareCommandState[]>([]);

  const triggerToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3500);
  };

  const handleBreaker = (floorId: string, name: string) => {
    if (isUser) return;
    onToggleBreaker(floorId);
    triggerToast(`Breaker state toggled for ${name}. Signal delivered to local Edge Node.`);
  };

  const handleValve = (floorId: string, name: string) => {
    if (isUser) return;
    onToggleValve(floorId);
    triggerToast(`Solenoid valve state toggled for ${name}. Physical actuator engaged.`);
  };

  const getCommandStatusBadge = (status: CommandStatus) => {
    const styles: Record<CommandStatus, { bg: string; color: string; label: string }> = {
      pending: { bg: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-amber)', label: 'PENDING' },
      acknowledged: { bg: 'rgba(16, 185, 129, 0.15)', color: 'var(--accent-emerald)', label: 'ACKNOWLEDGED' },
      failed: { bg: 'rgba(244, 63, 94, 0.15)', color: 'var(--accent-rose)', label: 'FAILED' },
      timeout: { bg: 'rgba(244, 63, 94, 0.15)', color: 'var(--accent-rose)', label: 'TIMEOUT' },
      rejected: { bg: 'rgba(244, 63, 94, 0.15)', color: 'var(--accent-rose)', label: 'REJECTED' }
    };
    const s = styles[status];
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 'var(--radius-pill)', background: s.bg, color: s.color, fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-mono)', border: `1px solid ${s.color}40` }}>
        {s.label}
      </span>
    );
  };

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 'var(--text-2xl)', fontWeight: 700 }}>Actuator & Breaker Control Center</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', marginTop: 4 }}>
            Direct hardware command dispatch. Overrides transmitted directly to the local edge node gateway.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {/* Hardware Device Status Summary */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-subtle)' }}>
            <span style={{ fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
              Building: {selectedBuildingId}
            </span>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-cyan)' }}>
              {'▸ Hardware commands route via MQTT cloud broker'}
            </span>
          </div>

          {/* Emergency Kill Switch (Administrator and Owner only) */}
          {!isUser && (
            <button
              id="btn-emergency-kill"
              className="btn-danger"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={() => {
                setEmergencyIsolation(!emergencyIsolation);
                triggerToast(emergencyIsolation ? 'Emergency isolation disengaged.' : 'CRITICAL: Building-wide emergency isolation engaged.');
              }}
            >
              <AlertOctagon size={16} />
              {emergencyIsolation ? 'Disengage Emergency Isolation' : 'Emergency Main Cutoff'}
            </button>
          )}
        </div>
      </div>

      {successToast && (
        <div
          style={{
            background: 'rgba(56, 189, 248, 0.15)',
            border: '1px solid var(--accent-cyan)',
            padding: '12px 20px',
            borderRadius: 'var(--radius-md)',
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            color: 'var(--accent-cyan)',
            fontSize: 'var(--text-sm)',
            fontWeight: 600,
          }}
        >
          <CheckCircle size={18} />
          <span>{successToast}</span>
        </div>
      )}

      {/* Hardware Device Status Panel */}
      <DeviceStatusPanel 
        buildingId={selectedBuildingId} 
        userRole={userRole}
        onCommandSent={(_deviceId, command) => {
          setHardwareCommands(prev => [command, ...prev.slice(0, 9)]);
        }}
      />

      {/* Command History */}
      {hardwareCommands.length > 0 && (
        <div className="dashboard-panel" style={{ marginTop: 20 }} data-tour="hardware-command-history" id="hardware-command-history">
          <div className="panel-header">
            <div className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <RotateCcw size={18} color="var(--accent-cyan)" />
              Hardware Command History
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {hardwareCommands.slice(0, 10).map((cmd) => (
              <div key={cmd.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'rgba(0,0,0,0.2)', border: '1px solid var(--border-subtle)', fontSize: 11 }}>
                <div style={{ 
                  width: 8, height: 8, borderRadius: '50%', 
                  background: cmd.status === 'acknowledged' ? 'var(--accent-emerald)' : 
                            cmd.status === 'failed' ? 'var(--accent-rose)' : 
                            cmd.status === 'pending' ? 'var(--accent-amber)' : 'var(--text-muted)'
                }} />
                <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)', minWidth: 140 }}>{cmd.commandType}</div>
                <div style={{ color: 'var(--text-secondary)', flex: 1 }}>{JSON.stringify(cmd.payload)}</div>
                {getCommandStatusBadge(cmd.status)}
                <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{new Date(cmd.requestedAt).toLocaleTimeString()}</div>
                {cmd.errorMessage && (
                  <div style={{ fontSize: 10, color: 'var(--accent-rose)', fontFamily: 'var(--font-mono)', marginLeft: 8 }}>{cmd.errorMessage}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Legacy Simulated Actuators (for comparison) */}
      <div style={{ marginTop: 24 }}>
        <div style={{ marginBottom: 16, padding: 12, borderRadius: 'var(--radius-md)', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245,158,11,0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-amber)' }}>
            <Radio size={16} />
            <strong>SIMULATED ACTUATORS (Legacy)</strong> - These controls affect the simulated digital twin only, not physical hardware.
          </div>
        </div>
        
        {/* Grid of Simulated Actuators */}
        <div className="controls-grid">
          {displayZones.map((zone) => {
            const isBreakerOn = zone.breakerStatus === 'on' && !emergencyIsolation;
            const isValveOpen = zone.valveStatus === 'open' && !emergencyIsolation;

            return (
              <div key={zone.id} className="control-card" style={{ opacity: isUser ? 0.7 : 1, borderStyle: 'dashed' }}>
                <div style={{ marginBottom: 12, padding: 8, borderRadius: 'var(--radius-sm)', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', fontSize: 11, color: 'var(--accent-amber)', textAlign: 'center' }}>
                  <Radio size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> SIMULATED ZONE - No physical hardware
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: '#fff' }}>{zone.name}</h3>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10,
                        background: 'rgba(255,255,255,0.06)',
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-sm)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Floor {zone.floor} Gateway (Simulated)
                    </span>
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>
                    Active Load: <strong>{zone.powerDrawKW} kW</strong> · Water Flow:{' '}
                    <strong style={{ color: zone.waterFlowLpm > 20 ? 'var(--accent-amber)' : 'inherit' }}>
                      {zone.waterFlowLpm} L/min
                    </strong>
                  </div>

                  {/* Circuit Breaker Row */}
                  <div className="control-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div
                        style={{
                          padding: 6,
                          borderRadius: 'var(--radius-sm)',
                          background: isBreakerOn ? 'rgba(56, 189, 248, 0.15)' : 'rgba(244, 63, 94, 0.15)',
                          color: isBreakerOn ? 'var(--accent-cyan)' : 'var(--accent-rose)',
                        }}
                      >
                        <Zap size={16} />
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>Power Sub-Panel Breaker (Simulated)</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Status: {isBreakerOn ? 'ENERGIZED' : 'OPEN / ISOLATED'}
                        </div>
                      </div>
                    </div>

                    <button
                      id={`toggle-breaker-${zone.id}`}
                      className={`panel-btn ${isBreakerOn ? 'active' : ''}`}
                      onClick={() => handleBreaker(zone.id, zone.name)}
                      disabled={isUser}
                      title={isUser ? 'View-only access' : undefined}
                      style={{
                        background: isBreakerOn ? 'rgba(56, 189, 248, 0.2)' : 'rgba(244, 63, 94, 0.2)',
                        color: isBreakerOn ? 'var(--accent-cyan)' : 'var(--accent-rose)',
                        borderColor: isBreakerOn ? 'rgba(56, 189, 248, 0.4)' : 'rgba(244, 63, 94, 0.4)',
                      }}
                    >
                      {isUser ? 'View Only' : isBreakerOn ? 'Turn Off' : 'Turn On'}
                    </button>
                  </div>

                  {/* Smart Water Valve Row */}
                  <div className="control-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div
                        style={{
                          padding: 6,
                          borderRadius: 'var(--radius-sm)',
                          background: isValveOpen ? 'rgba(59, 130, 246, 0.15)' : 'rgba(244, 63, 94, 0.15)',
                          color: isValveOpen ? 'var(--accent-blue)' : 'var(--accent-rose)',
                        }}
                      >
                        <Droplets size={16} />
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>Solenoid Shutoff Valve (Simulated)</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Status: {isValveOpen ? 'OPEN (FLOWING)' : 'SHUT / RESTRICTED'}
                        </div>
                      </div>
                    </div>

                    <button
                      id={`toggle-valve-${zone.id}`}
                      className={`panel-btn ${isValveOpen ? 'active' : ''}`}
                      onClick={() => handleValve(zone.id, zone.name)}
                      disabled={isUser}
                      title={isUser ? 'View-only access' : undefined}
                      style={{
                        background: isValveOpen ? 'rgba(59, 130, 246, 0.2)' : 'rgba(244, 63, 94, 0.2)',
                        color: isValveOpen ? 'var(--accent-blue)' : 'var(--accent-rose)',
                        borderColor: isValveOpen ? 'rgba(59, 130, 246, 0.4)' : 'rgba(244, 63, 94, 0.4)',
                      }}
                    >
                      {isUser ? 'View Only' : isValveOpen ? 'Close Valve' : 'Open Valve'}
                    </button>
                  </div>

                  {/* HVAC Thermal Target */}
                  <div className="control-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div
                        style={{
                          padding: 6,
                          borderRadius: 'var(--radius-sm)',
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: 'var(--accent-emerald)',
                        }}
                      >
                        <Power size={16} />
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>Thermostat Setpoint (Simulated)</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Target: {zone.targetTempC}°C · Current: {zone.temperatureC}°C
                        </div>
                      </div>
                    </div>

                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--accent-emerald)',
                        background: 'rgba(16, 185, 129, 0.1)',
                        padding: '4px 8px',
                        borderRadius: 'var(--radius-sm)',
                      }}
                    >
                      {zone.hvacStatus.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};