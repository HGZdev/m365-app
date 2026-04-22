import { useEffect, useRef, useState } from 'react';
import { connectToScooter, type ScooterConnection } from './lib/m365Bluetooth';
import { emptyTelemetry, type Telemetry } from './types';

function App() {
  const [telemetry, setTelemetry] = useState<Telemetry>(() => emptyTelemetry());
  const [status, setStatus] = useState('Ready to connect.');
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const connectionRef = useRef<ScooterConnection | null>(null);

  useEffect(() => {
    return () => {
      void connectionRef.current?.disconnect();
    };
  }, []);

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);

    try {
      await connectionRef.current?.disconnect();
      setTelemetry(emptyTelemetry());

      connectionRef.current = await connectToScooter({
        onTelemetry: (updater) => {
          setTelemetry((current) => updater(current));
        },
        onStatus: setStatus,
        onError: (message) => {
          setError(message);
          setStatus('Communication error.');
        },
      });

      setStatus('Connected. Waiting for data...');
    } catch (caughtError) {
      const message = caughtError instanceof Error ? caughtError.message : 'Failed to connect to scooter.';
      setError(message);
      setStatus('Connection failed.');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await connectionRef.current?.disconnect();
    connectionRef.current = null;
    setStatus('Disconnected.');
  };

  return (
    <main className="page">
      <section className="hero">
        <div>
          <p className="eyebrow">Xiaomi M365 Pro</p>
          <h1>Browser BLE dashboard</h1>
          <p className="lead">
            Connects through Web Bluetooth and displays core scooter telemetry without a native app.
          </p>
        </div>

        <div className="heroCard">
          <div>
            <span className="label">Status</span>
            <strong>{status}</strong>
          </div>
          <div>
            <span className="label">Last frame</span>
            <strong>{formatLastSeen(telemetry.lastFrameAt)}</strong>
          </div>
          <div className="actions">
            <button className="primary" onClick={handleConnect} disabled={connecting}>
              {connecting ? 'Connecting...' : 'Connect scooter'}
            </button>
            <button className="secondary" onClick={handleDisconnect}>
              Disconnect
            </button>
          </div>
          {error ? <p className="error">{error}</p> : null}
        </div>
      </section>

      <section className="grid">
        <MetricCard title="Speed" value={formatNumber(telemetry.speedKmh, 'km/h', 1)} />
        <MetricCard title="Battery" value={formatNumber(telemetry.batteryPercent, '%')} />
        <MetricCard title="Range" value={formatNumber(telemetry.estimatedRemainingKm, 'km', 1)} />
        <MetricCard title="Trip" value={formatNumber(telemetry.tripDistanceKm, 'km', 2)} />
        <MetricCard title="Total distance" value={formatNumber(telemetry.totalDistanceKm, 'km', 1)} />
        <MetricCard title="Avg. speed" value={formatNumber(telemetry.averageSpeedKmh, 'km/h', 1)} />
        <MetricCard title="Voltage" value={formatNumber(telemetry.batteryVoltageV, 'V', 1)} />
        <MetricCard title="Current" value={formatNumber(telemetry.batteryCurrentA, 'A', 2)} />
        <MetricCard title="Capacity" value={formatNumber(telemetry.batteryRemainingMah, 'mAh')} />
        <MetricCard title="Battery health" value={formatNumber(telemetry.batteryHealthPercent, '%')} />
        <MetricCard title="Controller temp" value={formatNumber(telemetry.controllerTempC, '°C', 1)} />
        <MetricCard title="Cell temp" value={formatCellTemps(telemetry)} />
      </section>

      <section className="details">
        <InfoRow label="Controller firmware" value={telemetry.firmwareVersion ?? 'no data'} />
        <InfoRow label="BMS firmware" value={telemetry.bmsVersion ?? 'no data'} />
        <InfoRow label="Current ride time" value={formatDuration(telemetry.tripDurationSeconds)} />
        <InfoRow label="Debug: BLE notifications" value={String(telemetry.rawNotificationCount)} />
        <InfoRow label="Debug: parsed frames" value={String(telemetry.parsedFrameCount)} />
        <InfoRow label="Debug: bytes in buffer" value={String(telemetry.parserBufferBytes)} />
        <InfoRow label="Debug: last notification" value={telemetry.lastNotificationHex ?? 'no data'} />
        <InfoRow label="Debug: last frame" value={telemetry.lastParsedFrameHex ?? 'no data'} />
        <InfoRow
          label="Requirements"
          value="Chrome or Edge on desktop, HTTPS or localhost, and Bluetooth enabled."
        />
        <InfoRow
          label="Note"
          value="Different M365/M365 Pro firmware revisions can return slightly different BLE responses, so some field mappings may need adjustment after testing against your scooter."
        />
      </section>
    </main>
  );
}

function MetricCard({ title, value }: { title: string; value: string }) {
  return (
    <article className="metricCard">
      <span className="label">{title}</span>
      <strong>{value}</strong>
    </article>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="infoRow">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatNumber(value: number | null, unit: string, decimals = 0): string {
  if (value === null || Number.isNaN(value)) {
    return '--';
  }

  return `${value.toFixed(decimals)} ${unit}`;
}

function formatDuration(value: number | null): string {
  if (value === null) {
    return 'no data';
  }

  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const seconds = value % 60;

  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

function formatLastSeen(value: number | null): string {
  if (!value) {
    return 'none';
  }

  const seconds = Math.max(0, Math.round((Date.now() - value) / 1000));
  return `${seconds}s ago`;
}

function formatCellTemps(telemetry: Telemetry): string {
  const values = [telemetry.cellTemp1C, telemetry.cellTemp2C].filter((value): value is number => value !== null);
  if (values.length === 0) {
    return '--';
  }

  return values.map((value) => `${value.toFixed(0)} °C`).join(' / ');
}

export default App;
