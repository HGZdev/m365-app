export type Telemetry = {
  batteryPercent: number | null;
  estimatedRemainingKm: number | null;
  speedKmh: number | null;
  averageSpeedKmh: number | null;
  totalDistanceKm: number | null;
  tripDistanceKm: number | null;
  tripDurationSeconds: number | null;
  controllerTempC: number | null;
  batteryVoltageV: number | null;
  batteryCurrentA: number | null;
  batteryRemainingMah: number | null;
  batteryHealthPercent: number | null;
  cellTemp1C: number | null;
  cellTemp2C: number | null;
  firmwareVersion: string | null;
  bmsVersion: string | null;
  lastFrameAt: number | null;
  rawNotificationCount: number;
  parsedFrameCount: number;
  parserBufferBytes: number;
  lastNotificationHex: string | null;
  lastParsedFrameHex: string | null;
};

export const emptyTelemetry = (): Telemetry => ({
  batteryPercent: null,
  estimatedRemainingKm: null,
  speedKmh: null,
  averageSpeedKmh: null,
  totalDistanceKm: null,
  tripDistanceKm: null,
  tripDurationSeconds: null,
  controllerTempC: null,
  batteryVoltageV: null,
  batteryCurrentA: null,
  batteryRemainingMah: null,
  batteryHealthPercent: null,
  cellTemp1C: null,
  cellTemp2C: null,
  firmwareVersion: null,
  bmsVersion: null,
  lastFrameAt: null,
  rawNotificationCount: 0,
  parsedFrameCount: 0,
  parserBufferBytes: 0,
  lastNotificationHex: null,
  lastParsedFrameHex: null,
});
