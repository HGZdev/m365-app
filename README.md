# m365-app

A simple `React + TypeScript` web app that connects to a `Xiaomi M365 / M365 Pro` over `Web Bluetooth` and displays core telemetry.

## What It Does

- connects to the scooter from the browser
- polls core `M365` registers on a loop
- displays speed, battery percentage, voltage, current, temperatures, and distance

## Run

```bash
npm install
npm run dev
```

Then open the Vite URL in:

- `Chrome` or `Edge`
- on desktop
- over `localhost` or `HTTPS`
- with Bluetooth enabled

## Technical Notes

- the app uses native `Web Bluetooth` without an extra BLE library
- the frame format is based on the publicly documented `Ninebot/M365` protocol
- different firmware versions may return slightly different data, so some field mappings may need adjustment after testing on a real scooter

## References

- `CamiAlfa/M365-BLE-PROTOCOL`
- `salvamr/m365-ble-msg-builder`
- `maisi/M365-Power`
