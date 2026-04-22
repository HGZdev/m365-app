import { buildTelemetryPollMessages, bytesToHex, mergeTelemetryFromFrame, parseFrames } from './m365Protocol';
import type { Telemetry } from '../types';

const UART_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const UART_RX_CHARACTERISTIC_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const UART_TX_CHARACTERISTIC_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
const DEVICE_NAME_PREFIXES = ['MIScooter', 'mi', 'Mi', 'Xiaomi', 'Ninebot'];

type ConnectionCallbacks = {
  onTelemetry: (updater: (current: Telemetry) => Telemetry) => void;
  onStatus: (status: string) => void;
  onError: (message: string) => void;
};

export type ScooterConnection = {
  disconnect: () => Promise<void>;
};

export async function connectToScooter(callbacks: ConnectionCallbacks): Promise<ScooterConnection> {
  if (!navigator.bluetooth) {
    throw new Error('This browser does not support Web Bluetooth. Use Chrome or Edge on desktop.');
  }

  callbacks.onStatus('Selecting Bluetooth device...');
  const device = await navigator.bluetooth.requestDevice({
    filters: DEVICE_NAME_PREFIXES.map((namePrefix) => ({ namePrefix })),
    optionalServices: [UART_SERVICE_UUID],
  });

  device.addEventListener('gattserverdisconnected', () => {
    callbacks.onStatus('Disconnected from scooter.');
  });

  callbacks.onStatus('Connecting to scooter...');
  const server = await device.gatt?.connect();

  if (!server) {
    throw new Error('Failed to open GATT connection.');
  }

  let service: BluetoothRemoteGATTService;

  try {
    service = await server.getPrimaryService(UART_SERVICE_UUID);
  } catch {
    device.gatt?.disconnect();
    throw new Error('The selected device does not look like a Xiaomi M365/M365 Pro or does not expose the expected BLE service.');
  }

  const rx = await service.getCharacteristic(UART_RX_CHARACTERISTIC_UUID);
  const tx = await service.getCharacteristic(UART_TX_CHARACTERISTIC_UUID);
  let readBuffer: Uint8Array = new Uint8Array(0);

  const handleValueChanged = (event: Event) => {
    const target = event.target as BluetoothRemoteGATTCharacteristic;
    const value = target.value;
    if (!value) {
      return;
    }

    const bytes: Uint8Array = new Uint8Array(value.byteLength);
    bytes.set(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
    readBuffer = concatUint8Arrays(readBuffer, bytes) as Uint8Array;
    const { frames, remainder } = parseFrames(readBuffer);
    readBuffer = remainder as Uint8Array;

    callbacks.onTelemetry((current) => ({
      ...current,
      rawNotificationCount: current.rawNotificationCount + 1,
      parserBufferBytes: readBuffer.byteLength,
      lastNotificationHex: bytesToHex(bytes),
    }));

    if (frames.length === 0) {
      return;
    }

    callbacks.onTelemetry((current) => frames.reduce((acc, frame) => mergeTelemetryFromFrame(acc, frame), current));
  };

  await tx.startNotifications();
  tx.addEventListener('characteristicvaluechanged', handleValueChanged);

  callbacks.onStatus('Fetching telemetry...');

  let stopped = false;
  let pollTimeout: number | null = null;

  const sendPoll = async () => {
    if (stopped) {
      return;
    }

    try {
      for (const message of buildTelemetryPollMessages()) {
        const payload = message.buffer.slice(message.byteOffset, message.byteOffset + message.byteLength);
        await rx.writeValueWithoutResponse(payload);
        await delay(80);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown BLE communication error.';
      callbacks.onError(message);
      return;
    }

    pollTimeout = window.setTimeout(() => {
      void sendPoll();
    }, 1200);
  };

  void sendPoll();

  return {
    disconnect: async () => {
      stopped = true;
      if (pollTimeout !== null) {
        window.clearTimeout(pollTimeout);
      }

      try {
        tx.removeEventListener('characteristicvaluechanged', handleValueChanged);
        await tx.stopNotifications();
      } catch {
      }

      if (device.gatt?.connected) {
        device.gatt.disconnect();
      }
    },
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function concatUint8Arrays(left: Uint8Array, right: Uint8Array): Uint8Array {
  const joined = new Uint8Array(left.length + right.length);
  joined.set(left, 0);
  joined.set(right, left.length);
  return joined;
}
