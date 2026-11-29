import { Tour, TourStep } from '../../context/TutorialContext';

/* ═══════════════════════════════════════════════════════════════
   TOUR DEFINITIONS
   Page-specific interactive tutorials for S.E.N.S.E.
   ═══════════════════════════════════════════════════════════════ */

// Helper to create steps with consistent structure
const step = (id: string, target: string, title: string, content: string, options: Partial<TourStep> = {}): TourStep => ({
  id,
  target,
  title,
  content,
  skipable: true,
  scrollIntoView: true,
  ...options,
});

/* ═══════════════════════════════════════════════════════════════
   ONBOARDING TOUR - First-time user experience
   ═══════════════════════════════════════════════════════════════ */

export const onboardingTour: Tour = {
  id: 'onboarding',
  name: 'S.E.N.S.E. Orientation',
  description: 'Learn the basics of navigating and using the S.E.N.S.E. platform',
  steps: [
    step(
      'welcome',
      'brand-badge',
      'Welcome to S.E.N.S.E.',
      'This is the Smart Resource & Energy Network System for Efficiency. The brand badge always takes you back to the dashboard.'
    ),
    step(
      'navigation',
      'nav-dashboard',
      'Main Navigation',
      'Use these tabs to move between Dashboard, Digital Twin, Analytics, Alerts, and Controls. Your role determines which tabs are visible.',
      { position: 'bottom' }
    ),
    step(
      'building-selector',
      'building-switcher',
      'Building Selector',
      'Choose which building to monitor. Administrators can switch between all buildings; owners and residents see only their assigned buildings.',
      { position: 'bottom' }
    ),
    step(
      'notifications',
      'btn-notif-bell',
      'Notifications',
      'Click the bell to see real-time alerts, sensor updates, and resolution notifications. Unread count is shown on the badge.',
      { position: 'bottom' }
    ),
    step(
      'user-menu',
      'btn-logout',
      'User Profile & Logout',
      'Your name, role, and unit are shown here. Click the logout icon to sign out.',
      { position: 'left' }
    ),
    step(
      'dashboard-overview',
      'dashboard-kpi-grid',
      'Key Performance Indicators',
      'These four cards show Resource Health, Energy Today, Water Usage, and Active Alerts at a glance. They update in real-time.',
      { position: 'top' }
    ),
    step(
      'charts',
      'chart-energy',
      'Consumption Charts',
      'Toggle between Energy and Water views. Hover or tap data points for details. The live indicator shows the current hour\'s actual reading.',
      { position: 'top' }
    ),
    step(
      'floor-status',
      'floor-health-panel',
      'Floor Health Status',
      'Quick overview of each floor\'s power, water, temperature, and alert status. Click any floor to explore in the Digital Twin.',
      { position: 'left' }
    ),
    step(
      'alerts-panel',
      'alerts-panel',
      'Live Alerts Monitor',
      'Active and recent alerts appear here. Click an alert (if you have permission) to simulate a fix in the Digital Twin.',
      { position: 'top' }
    ),
    step(
      'ready',
      'nav-controls',
      'You\'re Ready!',
      'Start exploring! Use the Help button (bottom-right) to access guided tours for specific pages anytime.',
      { position: 'left' }
    ),
  ],
  page: 'dashboard',
  roles: ['administrator', 'owner', 'user'],
};

/* ═══════════════════════════════════════════════════════════════
   DASHBOARD TOUR
   ═══════════════════════════════════════════════════════════════ */

export const dashboardTour: Tour = {
  id: 'dashboard',
  name: 'Dashboard Walkthrough',
  description: 'Learn to read and interact with the main dashboard',
  steps: [
    step(
      'kpi-cards',
      'dashboard-kpi-grid',
      'KPI Cards',
      'Four key metrics: Resource Health (0-100 score), Energy Today (kWh), Water Usage (kL), and Active Alerts count. Color-coded for instant status.',
    ),
    step(
      'energy-chart',
      'chart-energy',
      'Energy Consumption Trend',
      '24-hour energy consumption with baseline comparison. Switch to Water view using the buttons above. Live data point updates every few seconds.',
    ),
    step(
      'floor-health',
      'floor-health-panel',
      'Floor Health Panel',
      'Each floor shows live power (kW), water flow (L/min), temperature, and alert count. Click to open Digital Twin for that floor.',
    ),
    step(
      'alerts',
      'alerts-panel',
      'Alert Monitor',
      'Real-time alerts with severity badges. Resolved alerts show green checkmarks. Click to investigate in Digital Twin (owner/admin only).',
    ),
    step(
      'bess-indicator',
      'bess-badge',
      'BESS Battery Status',
      'When active, shows solar/battery contribution offsetting grid power. Adjustable in Digital Twin.',
    ),
  ],
  page: 'dashboard',
};

/* ════════════════════════════════════════════════════════════════
   CONTROLS TOUR
   ═══════════════════════════════════════════════════════════════ */

export const controlsTour: Tour = {
  id: 'controls',
  name: 'Hardware Controls Walkthrough',
  description: 'Learn to safely control physical actuators and understand device status',
  steps: [
    step(
      'device-status',
      'device-status-panel',
      'Device Status Panel',
      'Real-time connection status, data source (Live Hardware vs Simulated), and device identity. Green = online and streaming data.',
    ),
    step(
      'pir-sensor',
      'pir-motion-sensor',
      'PIR Motion Sensor',
      'Shows live occupancy detection. Motion triggers automatic fan control in AUTO mode. Last motion timestamp is displayed.',
    ),
    step(
      'fan-control',
      'fan-control-card',
      'Fan Control (Relay 1)',
      'Manual ON/OFF buttons. Toggle between AUTO (PIR-based) and MANUAL mode. Manual mode has a 5-minute override timer. Current protection can shut down the fan if current exceeds threshold.',
    ),
    step(
      'current-sensor',
      'current-sensor-card',
      'ACS712 Current Sensor',
      'Shows raw ADC value, sensor voltage, and calibrated current (if configured). UNCALIBRATED badge means readings are voltage-only. Set calibration factor in device config for accurate amperage.',
    ),
    step(
      'pump-control',
      'pump-control-card',
      'Water Pump Control (Relay 2)',
      'Timed ON button (max 10 minutes). Auto-off enforced locally on ESP32 even if cloud disconnects. No flow sensor installed - flow not verified.',
    ),
    step(
      'valve-reserved',
      'valve-reserved-card',
      'Valve (Relay 3) - Not Connected',
      'Reserved for future 24V solenoid valve. Software architecture ready; hardware not present in current prototype.',
    ),
    step(
      'command-history',
      'hardware-command-history',
      'Command History',
      'Shows last 10 commands with status: PENDING -> ACKNOWLEDGED/FAILED/TIMEOUT. Never assume a button press equals physical action - wait for acknowledgement.',
    ),
    step(
      'diagnostics',
      'connection-diagnostics',
      'Connection Diagnostics',
      'MQTT broker status, WiFi signal (RSSI), device uptime, free heap memory, and MQTT topic structure for debugging.',
    ),
  ],
  page: 'controls',
};

/* ═══════════════════════════════════════════════════════════════
   ALERTS TOUR
   ══════════════════════════════════════════════════════════════ */

export const alertsTour: Tour = {
  id: 'alerts',
  name: 'Alerts Center Walkthrough',
  description: 'Learn to monitor, acknowledge, and resolve building anomalies',
  steps: [
    step(
      'alert-list',
      'alerts-list',
      'Alert List',
      'All alerts for the current building. Filter by status, severity, or category. Critical alerts appear first.',
    ),
    step(
      'severity',
      'alert-severity-badge',
      'Severity Levels',
      'Critical (red) = immediate action needed. Warning (amber) = investigate soon. Info (blue) = informational.',
    ),
    step(
      'details',
      'alert-detail-card',
      'Alert Details',
      'Click any alert to see root cause, recommended action, potential savings, and location. Edge-confirmed badges indicate sensor-verified anomalies.',
    ),
    step(
      'resolve',
      'resolve-button',
      'Resolving Alerts',
      'Owner/Admin can click Resolve to mark fixed and restore zone baselines. Residents see resolution notifications only.',
    ),
    step(
      'filter',
      'alert-filters',
      'Filters & Search',
      'Filter by category (water/energy/air/occupancy), status (active/resolved), or search by title/location.',
    ),
  ],
  page: 'alerts',
};

/* ═══════════════════════════════════════════════════════════════
   ANALYTICS TOUR
   ══════════════════════════════════════════════════════════════ */

export const analyticsTour: Tour = {
  id: 'analytics',
  name: 'Analytics & AI Walkthrough',
  description: 'Understand the AI-powered optimization and forecasting features',
  steps: [
    step(
      'drl-weights',
      'drl-weights-panel',
      'DRL Objective Weights',
      'Adjust Comfort, Cost, and Carbon priorities (0-100). The optimizer balances these objectives when recommending setpoints.',
    ),
    step(
      'federated',
      'federated-learning-panel',
      'Federated Learning',
      'Multiple buildings train local models without sharing raw data. Encryption status and model accuracy shown per node.',
    ),
    step(
      'whatif',
      'whatif-scenario-panel',
      'What-If Scenarios',
      'Simulate temperature setpoints, valve throttling, BESS dispatch, and ventilation changes before applying to hardware.',
    ),
    step(
      'projections',
      'projection-results',
      'Projected Impact',
      'See estimated cost savings, energy reduction, water conserved, carbon saved, and comfort impact before committing.',
    ),
  ],
  page: 'analytics',
};

/* ══════════════════════════════════════════════════════════════
   BUILDINGS TOUR
   ═════════════════════════════════════════════════════════════ */

export const buildingsTour: Tour = {
  id: 'buildings',
  name: 'Building Management Walkthrough',
  description: 'Admin-only: Manage buildings, floors, and ownership',
  steps: [
    step(
      'building-list',
      'buildings-list',
      'Building Portfolio',
      'List of all registered buildings with location, area, floor count, and owner. Click to select for dashboard.',
    ),
    step(
      'add-building',
      'add-building-form',
      'Add New Building',
      'Enter name, location, area (m²), floor count, and owner email. Creates floor zones automatically.',
    ),
    step(
      'delete-building',
      'delete-building-btn',
      'Delete Building',
      'Removes building and all associated zones/alerts. At least one building must remain. Admin only.',
    ),
  ],
  page: 'settings',
  roles: ['administrator'],
};

/* ══════════════════════════════════════════════════════════════
   DIGITAL TWIN TOUR
   ═════════════════════════════════════════════════════════════ */

export const digitalTwinTour: Tour = {
  id: 'digital-twin',
  name: 'Digital Twin Walkthrough',
  description: 'Simulate and validate changes before applying to hardware',
  steps: [
    step(
      'building-model',
      'building-stack',
      'Building Spatial Model',
      'Click floors to select. Shows live alerts, occupancy, temperature, power, water, and air quality per floor.',
    ),
    step(
      'temperature-slider',
      'slider-temp-50c',
      'Temperature Setpoint (15-50°C)',
      'Adjust target temperature. Higher = energy savings in cooling. Comfort impact shown in real-time.',
    ),
    step(
      'valve-throttle',
      'slider-valve-throttle-100',
      'Valve Throttling (0-100%)',
      'Throttle water flow to contain leaks. 100% = complete isolation. Real-time flow projection shown.',
    ),
    step(
      'bess-slider',
      'slider-solar-dispatch-500kw',
      'BESS Battery Dispatch (0-500 kW)',
      'Inject clean battery power to offset grid consumption. Useful during peak tariffs or solar deficits.',
    ),
    step(
      'air-quality',
      'slider-air-quality-control',
      'Fresh Air Ventilation (0-100%)',
      'Economizer flush for CO2 purging. 100% = emergency purge. ASHRAE 62.1 compliance indicator.',
    ),
    step(
      'peak-tariff',
      'toggle-peak-tariff',
      'Peak Tariff Mode',
      'Auto-curtail non-essential circuits when grid spot price quadruples. Combines with BESS for maximum savings.',
    ),
    step(
      'live-sync',
      'toggle-live-sync',
      'Live Platform Sync',
      'When ON, slider changes instantly update the main dashboard. When OFF, changes are sandboxed until you click Deploy.',
    ),
    step(
      'apply',
      'btn-apply-simulation',
      'Deploy to Hardware',
      'Validates simulation, then sends commands to physical actuators. Shows confirmation when acknowledged by device.',
    ),
  ],
  page: 'digital_twin',
};

/* ═══════════════════════════════════════════════════════════════
   ALL TOURS ARRAY
   ═══════════════════════════════════════════════════════════════ */

export const tours: Tour[] = [
  onboardingTour,
  dashboardTour,
  controlsTour,
  alertsTour,
  analyticsTour,
  buildingsTour,
  digitalTwinTour,
];

/* ═══════════════════════════════════════════════════════════════
   TOUR BY PAGE LOOKUP
   ══════════════════════════════════════════════════════════════ */

export const getToursForPage = (page: string, role: string): Tour[] => {
  return tours.filter(tour => {
    if (tour.page && tour.page !== page) return false;
    if (tour.roles && !tour.roles.includes(role)) return false;
    return true;
  });
};

export const getTourById = (id: string): Tour | undefined => {
  return tours.find(t => t.id === id);
};