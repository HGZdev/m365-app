import type { Telemetry } from '../types';

const HEADER_1 = 0x55;
const HEADER_2 = 0xaa;

const MASTER_TO_M365 = 0x20;
const MASTER_TO_BATTERY = 0x22;
const READ = 0x01;

const REG = {
  firmwareVersion: 0x1a,
  estimatedRemainingKm: 0x25,
  tripDuration: 0x3b,
  controllerTemp: 0x3e,
  batteryPercent: 0xb4,
  speed: 0xb5,
  averageSpeed: 0xb6,
  totalDistance: 0xb7,
  tripDistance: 0xb9,
  dashboardTemp: 0xbb,
} as const;

const BATT_REG = {
  bmsVersion: 0x17,
  remainingCapacity: 0x31,
  batteryPercent: 0x32,
  current: 0x33,
  voltage: 0x34,
  cellTemp: 0x35,
  health: 0x3b,
} as const;

type MessageOptions = {
  direction: number;
  rw: number;
  position: number;
  payload: number[];
};

export type ParsedFrame = {
  direction: number;
  rw: number;
  position: number;
  payload: Uint8Array;
  raw: Uint8Array;
};

export type ParseResult = {
  frames: ParsedFrame[];
  remainder: Uint8Array;
};

export function buildMessage({ direction, rw, position, payload }: MessageOptions): Uint8Array {
  const bodyLength = payload.length + 2;
  let checksum = direction + rw + position + bodyLength;

  for (const byte of payload) {
    checksum += byte;
  }

  checksum = checksum ^ 0xffff;

  return Uint8Array.from([
    HEADER_1,
    HEADER_2,
    bodyLength,
    direction,
    rw,
    position,
    ...payload,
    checksum & 0xff,
    (checksum >> 8) & 0xff,
  ]);
}

export function buildReadMessage(direction: number, position: number, payloadLength: number): Uint8Array {
  return buildMessage({
    direction,
    rw: READ,
    position,
    payload: [payloadLength],
  });
}

export function parseFrames(data: Uint8Array): ParseResult {
  const frames: ParsedFrame[] = [];
  let cursor = 0;

  while (cursor < data.length) {
    if (data.length - cursor < 2) {
      break;
    }

    if (data[cursor] !== HEADER_1 || data[cursor + 1] !== HEADER_2) {
      cursor += 1;
      continue;
    }

    if (data.length - cursor < 3) {
      break;
    }

    const bodyLength = data[cursor + 2];
    const frameLength = bodyLength + 6;

    if (data.length - cursor < frameLength) {
      break;
    }

    const frame = data.slice(cursor, cursor + frameLength);
    if (!isChecksumValid(frame)) {
      cursor += 1;
      continue;
    }

    const payload = frame.slice(6, frameLength - 2);
    frames.push({
      direction: frame[3],
      rw: frame[4],
      position: frame[5],
      payload,
      raw: frame,
    });

    cursor += frameLength;
  }

  return {
    frames,
    remainder: data.slice(cursor),
  };
}

export function bytesToHex(data: Uint8Array): string {
  return Array.from(data)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join(' ');
}

function isChecksumValid(frame: Uint8Array): boolean {
  let checksum = 0;

  for (let index = 2; index < frame.length - 2; index += 1) {
    checksum += frame[index];
  }

  checksum = checksum ^ 0xffff;
  const expected = checksum & 0xffff;
  const received = frame[frame.length - 2] | (frame[frame.length - 1] << 8);
  return expected === received;
}

function getInt16(payload: Uint8Array, offset = 0): number | null {
  if (payload.length < offset + 2) {
    return null;
  }

  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  return view.getInt16(offset, true);
}

function getUint16(payload: Uint8Array, offset = 0): number | null {
  if (payload.length < offset + 2) {
    return null;
  }

  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  return view.getUint16(offset, true);
}

function getUint32(payload: Uint8Array, offset = 0): number | null {
  if (payload.length < offset + 4) {
    return null;
  }

  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  return view.getUint32(offset, true);
}

function formatVersion(value: number | null): string | null {
  if (value === null) {
    return null;
  }

  const major = (value >> 8) & 0xff;
  const minor = (value >> 4) & 0x0f;
  const patch = value & 0x0f;
  return `${major}.${minor}.${patch}`;
}

export function mergeTelemetryFromFrame(telemetry: Telemetry, frame: ParsedFrame): Telemetry {
  const next = {
    ...telemetry,
    lastFrameAt: Date.now(),
    parsedFrameCount: telemetry.parsedFrameCount + 1,
    lastParsedFrameHex: bytesToHex(frame.raw),
  };

  if (frame.direction === MASTER_TO_M365 || frame.direction === 0x23) {
    switch (frame.position) {
      case REG.firmwareVersion:
        next.firmwareVersion = formatVersion(getUint16(frame.payload));
        break;
      case REG.estimatedRemainingKm: {
        const raw = getUint16(frame.payload);
        next.estimatedRemainingKm = raw === null ? next.estimatedRemainingKm : raw / 100;
        break;
      }
      case REG.tripDuration:
        next.tripDurationSeconds = getUint16(frame.payload);
        break;
      case REG.controllerTemp:
      case REG.dashboardTemp: {
        const raw = getInt16(frame.payload);
        next.controllerTempC = raw === null ? next.controllerTempC : raw / 10;
        break;
      }
      case REG.batteryPercent:
        next.batteryPercent = getUint16(frame.payload);
        break;
      case REG.speed: {
        const raw = getInt16(frame.payload);
        next.speedKmh = raw === null ? next.speedKmh : raw / 1000;
        break;
      }
      case REG.averageSpeed: {
        const raw = getInt16(frame.payload);
        next.averageSpeedKmh = raw === null ? next.averageSpeedKmh : raw / 1000;
        break;
      }
      case REG.totalDistance: {
        const raw = getUint32(frame.payload);
        next.totalDistanceKm = raw === null ? next.totalDistanceKm : raw / 1000;
        break;
      }
      case REG.tripDistance: {
        const raw = getUint16(frame.payload);
        next.tripDistanceKm = raw === null ? next.tripDistanceKm : raw / 100;
        break;
      }
    }
  }

  if (frame.direction === MASTER_TO_BATTERY || frame.direction === 0x25) {
    switch (frame.position) {
      case BATT_REG.bmsVersion:
        next.bmsVersion = formatVersion(getUint16(frame.payload));
        break;
      case BATT_REG.remainingCapacity:
        next.batteryRemainingMah = getUint16(frame.payload);
        break;
      case BATT_REG.batteryPercent:
        next.batteryPercent = getUint16(frame.payload);
        break;
      case BATT_REG.current: {
        const raw = getInt16(frame.payload);
        next.batteryCurrentA = raw === null ? next.batteryCurrentA : raw / 100;
        break;
      }
      case BATT_REG.voltage: {
        const raw = getUint16(frame.payload);
        next.batteryVoltageV = raw === null ? next.batteryVoltageV : raw / 10;
        break;
      }
      case BATT_REG.cellTemp:
        if (frame.payload.length >= 2) {
          next.cellTemp1C = frame.payload[1] - 20;
          next.cellTemp2C = frame.payload[0] - 20;
        }
        break;
      case BATT_REG.health:
        next.batteryHealthPercent = getUint16(frame.payload);
        break;
    }
  }

  return next;
}

export function buildTelemetryPollMessages(): Uint8Array[] {
  return [
    buildReadMessage(MASTER_TO_M365, REG.firmwareVersion, 0x02),
    buildReadMessage(MASTER_TO_M365, REG.estimatedRemainingKm, 0x02),
    buildReadMessage(MASTER_TO_M365, REG.tripDuration, 0x02),
    buildReadMessage(MASTER_TO_M365, REG.batteryPercent, 0x02),
    buildReadMessage(MASTER_TO_M365, REG.speed, 0x02),
    buildReadMessage(MASTER_TO_M365, REG.averageSpeed, 0x02),
    buildReadMessage(MASTER_TO_M365, REG.totalDistance, 0x04),
    buildReadMessage(MASTER_TO_M365, REG.tripDistance, 0x02),
    buildReadMessage(MASTER_TO_M365, REG.dashboardTemp, 0x02),
    buildReadMessage(MASTER_TO_BATTERY, BATT_REG.bmsVersion, 0x02),
    buildReadMessage(MASTER_TO_BATTERY, BATT_REG.remainingCapacity, 0x02),
    buildReadMessage(MASTER_TO_BATTERY, BATT_REG.batteryPercent, 0x02),
    buildReadMessage(MASTER_TO_BATTERY, BATT_REG.current, 0x02),
    buildReadMessage(MASTER_TO_BATTERY, BATT_REG.voltage, 0x02),
    buildReadMessage(MASTER_TO_BATTERY, BATT_REG.cellTemp, 0x02),
    buildReadMessage(MASTER_TO_BATTERY, BATT_REG.health, 0x02),
  ];
}
