import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Building, TabView, UserSession, AppNotification } from '../types/sense';
import {
  Activity,
  Layers,
  Cpu,
  Bell,
  Sliders,
  Sparkles,
  Shield,
  Building2,
  User,
  LogOut,
  Settings,
  Database,
  CheckCircle2,
  AlertTriangle,
  X,
  CheckCheck,
  Menu,
  HelpCircle,
} from 'lucide-react';

interface HeaderProps {
  currentTab: TabView;
  setCurrentTab: (tab: TabView) => void;
  session: UserSession;
  onLogout: () => void;
  activeAlertsCount: number;
  buildings: Building[];
  selectedBuildingId: string;
  onSelectBuilding: (buildingId: string) => void;
  notifications: AppNotification[];
  unreadCount: number;
  onMarkAllRead: () => void;
  onMarkNotificationRead: (id: string) => void;
  onDismissNotification: (id: string) => void;
}

const NAV_ITEMS: Array<{ id: TabView; icon: React.ElementType; label: string }> = [
  { id: 'dashboard', icon: Activity, label: 'Overview' },
  { id: 'digital_twin', icon: Layers, label: 'Digital Twin' },
  { id: 'analytics', icon: Cpu, label: 'DRL & Federated' },
  { id: 'alerts', icon: Bell, label: 'Alerts' },
  { id: 'controls', icon: Sliders, label: 'Actuators' },
];

const MOBILE_PRIMARY_NAV: Array<{ id: TabView; icon: React.ElementType; label: string }> = [
  { id: 'dashboard', icon: Activity, label: 'Home' },
  { id: 'controls', icon: Sliders, label: 'Controls' },
  { id: 'alerts', icon: Bell, label: 'Alerts' },
  { id: 'analytics', icon: Cpu, label: 'Analytics' },
];

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  session,
  onLogout,
  activeAlertsCount,
  buildings,
  selectedBuildingId,
  onSelectBuilding,
  notifications,
  unreadCount,
  onMarkAllRead,
  onMarkNotificationRead,
  onDismissNotification,
}) => {
  const isAdmin = session.role === 'administrator';
  const isOwner = session.role === 'owner';
  const [notifTrayOpen, setNotifTrayOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const trayRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  // Close tray on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (trayRef.current && !trayRef.current.contains(e.target as Node)) {
        setNotifTrayOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Scroll shadow effect
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on navigation
  const handleNavClick = (tab: TabView) => {
    setCurrentTab(tab);
    setMobileMenuOpen(false);
  };

  // Memoize filtered buildings for mobile selector
  const availableBuildings = useMemo(() =>
    isAdmin ? buildings : buildings.filter((b) => b.id === session.buildingId),
    [isAdmin, buildings, session.buildingId]
  );

  return (
    <>
      {/* Desktop Header */}
      <header
        ref={headerRef}
        className="header-bar header-desktop"
        style={{
          boxShadow: isScrolled ? '0 4px 24px rgba(100, 60, 20, 0.12)' : 'none',
        }}
        data-tour="brand-badge"
      >
        {/* Brand & Identity */}
        <div className="header-brand">
          <div className="brand-badge">S.E.N.S.E.</div>
          <div>
            <h1 className="brand-title">Smart Resource Dashboard</h1>
            <span className="brand-sub">ThinkSync · Smart Infrastructure · UDGAM</span>
          </div>
        </div>

        {/* Navigation Pills */}
        <nav className="header-center" aria-label="Primary Navigation" data-tour="nav-dashboard">
          {NAV_ITEMS.map((item) => {
            const isActive = currentTab === item.id;
            const showBadge = item.id === 'alerts' && activeAlertsCount > 0;
            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                className={`nav-pill ${isActive ? 'active' : ''}`}
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <item.icon size={15} />
                <span>{item.label}</span>
                {showBadge && (
                  <span
                    style={{
                      background: 'var(--accent-amber)',
                      color: '#000',
                      fontSize: 10,
                      fontWeight: 700,
                      borderRadius: '9999px',
                      padding: '1px 6px',
                      marginLeft: 4,
                    }}
                  >
                    {activeAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
          {isAdmin && (
            <button
              id="nav-firewall"
              className={`nav-pill ${currentTab === 'firewall' ? 'active' : ''}`}
              onClick={() => handleNavClick('firewall')}
            >
              <Database size={15} /> Firewall DB
            </button>
          )}
          {isAdmin && (
            <button
              id="nav-buildings"
              className={`nav-pill ${currentTab === 'settings' ? 'active' : ''}`}
              onClick={() => handleNavClick('settings')}
            >
              <Settings size={15} /> Buildings
            </button>
          )}
        </nav>

        {/* Right controls */}
        <div className="header-right">
          {/* Building Switcher (Admin only) - Desktop */}
          {isAdmin && (
            <div className="hide-mobile" data-tour="building-switcher">
              <select
                id="building-switcher"
                value={selectedBuildingId}
                onChange={(event) => onSelectBuilding(event.target.value)}
                aria-label="Switch active building"
                style={{
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  color: '#fff',
                  padding: '7px 9px',
                  maxWidth: 180,
                  fontSize: 'var(--text-sm)',
                }}
              >
                {availableBuildings.map((building) => (
                  <option key={building.id} value={building.id}>{building.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Edge AI Status Badge */}
          <div className="edge-status-badge" title="Edge node running Raspberry Pi-class inference locally">
            <div className="edge-pulse" />
            <span>Edge AI · 0ms Latency</span>
          </div>

          {/* Anomaly Test Trigger (Visible for Admin and Owner) */}
          {(isAdmin || isOwner) && (
            <a
              id="btn-inject-anomaly"
              className="panel-btn"
              href="/sensor-input/phone.html"
              style={{
                borderColor: 'rgba(236, 72, 153, 0.4)',
                color: '#f472b6',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Sparkles size={13} />
              Sensor Input
            </a>
          )}

          {/* Help Button */}
          <button
            id="btn-help"
            className="panel-btn hide-mobile"
            aria-label="Help & Tutorials"
            title="Help & Tutorials"
            style={{ borderColor: 'rgba(181, 104, 42, 0.4)', color: 'var(--accent-cyan)' }}
          >
            <HelpCircle size={15} />
          </button>

          {/* ── Notification Bell ── */}
          <div ref={trayRef} style={{ position: 'relative' }}>
            <button
              id="btn-notif-bell"
              onClick={() => {
                setNotifTrayOpen((o) => !o);
                if (!notifTrayOpen && unreadCount > 0) onMarkAllRead();
              }}
              title="Notifications"
              style={{
                position: 'relative',
                background: notifTrayOpen ? 'rgba(56,189,248,0.12)' : 'rgba(0,0,0,0.3)',
                border: `1px solid ${notifTrayOpen ? 'rgba(56,189,248,0.4)' : 'var(--border-subtle)'}`,
                borderRadius: 'var(--radius-sm)',
                color: unreadCount > 0 ? 'var(--accent-cyan)' : 'var(--text-muted)',
                cursor: 'pointer',
                padding: '7px 10px',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                transition: 'all 0.2s ease',
              }}
            >
              <Bell size={15} className={unreadCount > 0 ? 'notif-bell-ring' : ''} />
              {unreadCount > 0 && (
                <span className="notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
              )}
            </button>

            {/* Notification Tray Dropdown */}
            {notifTrayOpen && (
              <div className="notif-tray">
                <div className="notif-tray-header">
                  <span style={{ fontWeight: 700, fontSize: 13, color: '#fff' }}>
                    Notifications
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {notifications.length > 0 && (
                      <button
                        className="notif-mark-all"
                        onClick={onMarkAllRead}
                        title="Mark all as read"
                      >
                        <CheckCheck size={13} />
                        Mark all read
                      </button>
                    )}
                  </div>
                </div>

                <div className="notif-list">
                  {notifications.length === 0 ? (
                    <div className="notif-empty">
                      <Bell size={28} style={{ opacity: 0.3, margin: '0 auto 8px' }} />
                      <div>No notifications yet</div>
                      <div style={{ fontSize: 11, marginTop: 4, opacity: 0.6 }}>
                        Alerts and resolutions will appear here.
                      </div>
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`notif-item ${!n.read ? 'unread' : ''}`}
                        onClick={() => onMarkNotificationRead(n.id)}
                      >
                        <div className="notif-item-icon">
                          {n.type === 'resolved' ? (
                            <CheckCircle2 size={16} color="var(--accent-emerald)" />
                          ) : n.type === 'sensor_update' ? (
                            <Activity size={16} color="var(--accent-cyan)" />
                          ) : (
                            <AlertTriangle
                              size={16}
                              color={n.severity === 'critical' ? 'var(--accent-rose)' : 'var(--accent-amber)'}
                            />
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="notif-item-title">{n.title}</div>
                          <div className="notif-item-msg">{n.message}</div>
                          <div className="notif-item-time">{n.timestamp}</div>
                        </div>
                        <button
                          className="notif-dismiss"
                          onClick={(e) => { e.stopPropagation(); onDismissNotification(n.id); }}
                          title="Dismiss"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User Profile & Role Tag */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'rgba(0, 0, 0, 0.35)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-pill)',
              padding: '4px 12px 4px 6px',
            }}
          >
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: isAdmin
                  ? 'linear-gradient(135deg, #9a714b, #d7b27b)'
                  : isOwner
                  ? 'linear-gradient(135deg, #a7b27d, #9a714b)'
                  : 'linear-gradient(135deg, #8e7963, #5c4a3b)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
              }}
            >
              {isAdmin ? <Shield size={14} /> : isOwner ? <Building2 size={14} /> : <User size={14} />}
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', lineHeight: 1.2 }}>
                {session.name}
              </div>
              <div
                style={{
                  fontSize: 10,
                  fontFamily: 'var(--font-mono)',
                  color: isAdmin ? 'var(--accent-cyan)' : isOwner ? 'var(--accent-emerald)' : 'var(--text-muted)',
                  textTransform: 'uppercase',
                }}
              >
                {session.role} {session.unitId ? `(${session.unitId})` : ''}
              </div>
            </div>

            {/* Logout Button */}
            <button
              id="btn-logout"
              onClick={onLogout}
              title="Log Out"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                marginLeft: 6,
                display: 'flex',
                alignItems: 'center',
                padding: 4,
                borderRadius: 'var(--radius-sm)',
                transition: 'color 0.15s ease',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--accent-rose)')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Header */}
      <header className="header-bar header-mobile" data-tour="brand-badge">
        <div className="header-brand">
          <div className="brand-badge">S.E.N.S.E.</div>
          <div>
            <h1 className="brand-title" style={{ fontSize: 16 }}>Smart Resource Dashboard</h1>
          </div>
        </div>

        <div className="header-mobile-actions">
          {/* Building Switcher (Admin only) - Mobile */}
          {isAdmin && availableBuildings.length > 1 && (
            <select
              value={selectedBuildingId}
              onChange={(event) => onSelectBuilding(event.target.value)}
              aria-label="Switch active building"
              style={{
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                color: '#fff',
                padding: '6px 8px',
                fontSize: 'var(--text-xs)',
                maxWidth: 140,
              }}
              data-tour="building-switcher"
            >
              {availableBuildings.map((building) => (
                <option key={building.id} value={building.id}>{building.name}</option>
              ))}
            </select>
          )}

          {/* Notification Bell - Mobile */}
          <div ref={trayRef} style={{ position: 'relative' }}>
            <button
              onClick={() => {
                setNotifTrayOpen((o) => !o);
                if (!notifTrayOpen && unreadCount > 0) onMarkAllRead();
              }}
              title="Notifications"
              style={{
                position: 'relative',
                background: notifTrayOpen ? 'rgba(56,189,248,0.12)' : 'rgba(0,0,0,0.3)',
                border: `1px solid ${notifTrayOpen ? 'rgba(56,189,248,0.4)' : 'var(--border-subtle)'}`,
                borderRadius: 'var(--radius-sm)',
                color: unreadCount > 0 ? 'var(--accent-cyan)' : 'var(--text-muted)',
                cursor: 'pointer',
                padding: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: 44,
                minHeight: 44,
              }}
            >
              <Bell size={18} className={unreadCount > 0 ? 'notif-bell-ring' : ''} />
              {unreadCount > 0 && (
                <span className="notif-badge" style={{ top: -4, right: -4 }}>{unreadCount > 9 ? '9+' : unreadCount}</span>
              )}
            </button>

            {notifTrayOpen && (
              <div className="notif-tray" style={{ right: 0, left: 'auto', width: 'calc(100vw - 32px)', maxWidth: 360 }}>
                <div className="notif-tray-header">
                  <span style={{ fontWeight: 700, fontSize: 13, color: '#fff' }}>Notifications</span>
                  <button
                    className="notif-mark-all"
                    onClick={() => { onMarkAllRead(); setNotifTrayOpen(false); }}
                    title="Mark all as read"
                  >
                    <CheckCheck size={13} />
                    Mark all read
                  </button>
                </div>
                <div className="notif-list" style={{ maxHeight: '50vh' }}>
                  {notifications.length === 0 ? (
                    <div className="notif-empty" style={{ padding: 'var(--space-6)' }}>
                      <Bell size={28} style={{ opacity: 0.3, margin: '0 auto 8px' }} />
                      <div>No notifications yet</div>
                    </div>
                  ) : (
                    notifications.slice(0, 20).map((n) => (
                      <div
                        key={n.id}
                        className={`notif-item ${!n.read ? 'unread' : ''}`}
                        onClick={() => { onMarkNotificationRead(n.id); setNotifTrayOpen(false); }}
                        style={{ padding: 'var(--space-3)' }}
                      >
                        <div className="notif-item-icon" style={{ marginTop: 0 }}>
                          {n.type === 'resolved' ? (
                            <CheckCircle2 size={16} color="var(--accent-emerald)" />
                          ) : n.type === 'sensor_update' ? (
                            <Activity size={16} color="var(--accent-cyan)" />
                          ) : (
                            <AlertTriangle
                              size={16}
                              color={n.severity === 'critical' ? 'var(--accent-rose)' : 'var(--accent-amber)'}
                            />
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="notif-item-title" style={{ fontSize: 13 }}>{n.title}</div>
                          <div className="notif-item-msg" style={{ fontSize: 12 }}>{n.message}</div>
                          <div className="notif-item-time">{n.timestamp}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            ref={menuRef}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            style={{
              background: mobileMenuOpen ? 'rgba(56,189,248,0.12)' : 'rgba(0,0,0,0.3)',
              border: `1px solid ${mobileMenuOpen ? 'rgba(56,189,248,0.4)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-sm)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              padding: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: 44,
              minHeight: 44,
            }}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="mobile-menu-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(44, 30, 15, 0.5)',
            backdropFilter: 'blur(4px)',
            zIndex: 999,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            className="mobile-menu-panel"
            style={{
              flex: 1,
              background: 'var(--bg-surface-elevated)',
              borderRight: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              maxWidth: 320,
              width: '100%',
              boxShadow: 'var(--shadow-elevated)',
              animation: 'mobile-menu-in 0.25s ease',
              overflowY: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Menu Header */}
            <div style={{
              padding: 'var(--space-4)',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
              <span style={{ fontWeight: 700, fontSize: 'var(--text-lg)', color: 'var(--text-primary)' }}>
                Menu
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 'var(--space-1)' }}
                aria-label="Close menu"
              >
                <X size={22} />
              </button>
            </div>

            {/* Navigation */}
            <nav style={{ flex: 1, padding: 'var(--space-3)' }} aria-label="Mobile Navigation">
              {MOBILE_PRIMARY_NAV.map((item) => {
                const isActive = currentTab === item.id;
                const showBadge = item.id === 'alerts' && activeAlertsCount > 0;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-3)',
                      width: '100%',
                      padding: 'var(--space-3) var(--space-4)',
                      borderRadius: 'var(--radius-md)',
                      background: isActive ? 'linear-gradient(135deg, #8b6545, #c29a65)' : 'transparent',
                      border: isActive ? 'none' : '1px solid var(--border-subtle)',
                      color: isActive ? '#fff' : 'var(--text-secondary)',
                      fontSize: 'var(--text-base)',
                      fontWeight: isActive ? 700 : 500,
                      cursor: 'pointer',
                      marginBottom: 'var(--space-2)',
                      textAlign: 'left',
                      transition: 'all 0.2s ease',
                      minHeight: 52,
                    }}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <item.icon size={20} style={{ flexShrink: 0 }} />
                    <span style={{ flex: 1 }}>{item.label}</span>
                    {showBadge && (
                      <span style={{
                        background: 'var(--accent-amber)',
                        color: '#000',
                        fontSize: 11,
                        fontWeight: 700,
                        borderRadius: '9999px',
                        padding: '2px 8px',
                      }}>
                        {activeAlertsCount}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Secondary navigation for admin */}
              {(isAdmin || isOwner) && (
                <div style={{ marginTop: 'var(--space-4)', paddingTop: 'var(--space-4)', borderTop: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 'var(--space-2)' }}>
                    More
                  </span>
                  {isAdmin && (
                    <button
                      onClick={() => handleNavClick('firewall')}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-3)',
                        width: '100%',
                        padding: 'var(--space-3) var(--space-4)',
                        borderRadius: 'var(--radius-md)',
                        background: currentTab === 'firewall' ? 'rgba(181,104,42,0.15)' : 'transparent',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)',
                        fontSize: 'var(--text-base)',
                        fontWeight: 500,
                        cursor: 'pointer',
                        marginBottom: 'var(--space-2)',
                        textAlign: 'left',
                        transition: 'all 0.2s ease',
                        minHeight: 52,
                      }}
                    >
                      <Database size={20} />
                      <span>Firewall DB</span>
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      onClick={() => handleNavClick('settings')}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-3)',
                        width: '100%',
                        padding: 'var(--space-3) var(--space-4)',
                        borderRadius: 'var(--radius-md)',
                        background: currentTab === 'settings' ? 'rgba(181,104,42,0.15)' : 'transparent',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)',
                        fontSize: 'var(--text-base)',
                        fontWeight: 500,
                        cursor: 'pointer',
                        marginBottom: 'var(--space-2)',
                        textAlign: 'left',
                        transition: 'all 0.2s ease',
                        minHeight: 52,
                      }}
                    >
                      <Settings size={20} />
                      <span>Buildings</span>
                    </button>
                  )}
                </div>
              )}
            </nav>

            {/* User Profile at bottom */}
            <div style={{
              padding: 'var(--space-4)',
              borderTop: '1px solid var(--border-subtle)',
              background: 'rgba(0, 0, 0, 0.35)',
              borderRadius: 'var(--radius-pill)',
              margin: 'var(--space-3)',
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-3)',
              }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    background: isAdmin
                      ? 'linear-gradient(135deg, #9a714b, #d7b27b)'
                      : isOwner
                      ? 'linear-gradient(135deg, #a7b27d, #9a714b)'
                      : 'linear-gradient(135deg, #8e7963, #5c4a3b)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                  }}
                >
                  {isAdmin ? <Shield size={18} /> : isOwner ? <Building2 size={18} /> : <User size={18} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 'var(--text-base)', fontWeight: 700, color: '#fff' }}>
                    {session.name}
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)', color: isAdmin ? 'var(--accent-cyan)' : isOwner ? 'var(--accent-emerald)' : 'var(--text-muted)' }}>
                    {session.role} {session.unitId ? `(${session.unitId})` : ''}
                  </div>
                </div>
              </div>
              <button
                onClick={() => { onLogout(); setMobileMenuOpen(false); }}
                style={{
                  marginTop: 'var(--space-3)',
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 'var(--space-2)',
                  padding: 'var(--space-2) var(--space-4)',
                  background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  color: '#fff',
                  fontSize: 'var(--text-sm)',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <LogOut size={16} />
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation - Mobile */}
      <nav className="bottom-nav" aria-label="Primary Navigation" style={{ display: 'none' }}>
        {MOBILE_PRIMARY_NAV.map((item) => {
          const isActive = currentTab === item.id;
          const showBadge = item.id === 'alerts' && activeAlertsCount > 0;
          return (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                padding: 'var(--space-2) 0',
                background: 'transparent',
                border: 'none',
                color: isActive ? 'var(--accent-cyan)' : 'var(--text-muted)',
                cursor: 'pointer',
                minHeight: 56,
                transition: 'color 0.2s ease',
              }}
              aria-current={isActive ? 'page' : undefined}
              aria-label={item.label}
            >
              <item.icon size={isActive ? 22 : 20} />
              <span style={{ fontSize: 10, fontWeight: 600 }}>{item.label}</span>
              {showBadge && (
                <span style={{
                  position: 'absolute',
                  top: 4,
                  right: '50%',
                  transform: 'translateX(50%)',
                  background: 'var(--accent-amber)',
                  color: '#000',
                  fontSize: 8,
                  fontWeight: 700,
                  borderRadius: '9999px',
                  padding: '0 4px',
                  minWidth: 14,
                  textAlign: 'center',
                }}>
                  {activeAlertsCount > 9 ? '9+' : activeAlertsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      </>
  );
};