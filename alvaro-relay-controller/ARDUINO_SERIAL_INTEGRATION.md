# Arduino Serial Integration Reference

This document describes the current Arduino firmware interface for the
Alvaro Relay Controller and gives `local-be` a practical USB-serial
integration contract. Firmware behavior below is based on the source files in
this project. Hardware details supplied for the installation are identified
separately from facts the firmware can verify.

## 1. Overview

The firmware targets an Arduino Nano V3 with an ATmega328P at 16 MHz. Its
purpose is to control 15 LOW-trigger relay inputs and report the last state
commanded to each channel over USB Serial.

The intended communication path is:

```text
Node.js Local Backend -> USB Serial -> Arduino Nano -> Relay Modules
```

The firmware has no Node.js, Wi-Fi, Ethernet, or cloud component. The
`local-be` process must open the serial port and implement this protocol.

## 2. Hardware Configuration

The active pin map is centralized in `include/RelayPins.h`. Array index
`channel - 1` is the Arduino digital pin used for that logical channel.

| Logical channel | Arduino pin | Relay module | Physical input |
|---:|---|---|---|
| 1 | D2 | Module 1 | IN1 |
| 2 | D3 | Module 1 | IN2 |
| 3 | D4 | Module 1 | IN3 |
| 4 | D5 | Module 1 | IN4 |
| 5 | D6 | Module 1 | IN5 |
| 6 | D7 | Module 1 | IN6 |
| 7 | D8 | Module 1 | IN7 |
| 8 | D9 | Module 1 | IN8 |
| 9 | A0 (digital pin 14) | Module 2 | IN1 |
| 10 | A1 (digital pin 15) | Module 2 | IN2 |
| 11 | A2 (digital pin 16) | Module 2 | IN3 |
| 12 | A3 (digital pin 17) | Module 2 | IN4 |
| 13 | D10 | Module 2 | IN5 |
| 14 | D11 | Module 2 | IN6 |
| 15 | D12 | Module 2 | IN7 |
| Reserved; no logical channel | D13 | Module 2 | IN8 |

There are **15 active logical channels**. Channel 16 is not implemented.
D13 does not appear in the active pin array and is not initialized or written
by the firmware. A0–A3 are passed to `pinMode`/`digitalWrite` as digital pin
numbers 14–17.

## 3. Electrical and Relay Logic

### Firmware behavior

- The firmware assumes LOW-trigger relay inputs: `LOW` is ON and `HIGH` is
  OFF.
- Each `RelayController` state starts as OFF.
- During `setup()`, for each of the 15 mapped pins, firmware writes HIGH to
  the output latch **before** setting the pin to `OUTPUT`.
- There are no startup delays or relay-control delays in the main loop.
- The stored relay states are volatile RAM state and return to OFF after a
  reset or power cycle.

Writing HIGH before changing a pin to output reduces unintended activation
when firmware initializes that pin. It cannot control the pin during the
microcontroller reset/bootloader interval.

### Installation assumptions supplied for this project

The hardware configuration for this installation specifies two LOW-trigger
5 V relay modules, an external regulated 5 V supply for the modules, a shared
ground with the Arduino, and USB power for the Nano. These are wiring/power
assumptions, **not conditions measured or enforced by the firmware**. The
firmware does not detect missing power, an absent ground connection, or a
relay-module fault.

## 4. Serial Communication Configuration

| Setting | Implemented behavior |
|---|---|
| Connection | Arduino USB Serial |
| Baud rate | 115200 |
| Frame format | 8 data bits, no parity, 1 stop bit (Arduino default `8N1`) |
| Flow control | None configured |
| Command delimiter | Line feed (`\n`) |
| Accepted CRLF input | Yes; the `\r` is treated as whitespace before `\n` |
| Character set | ASCII command text |
| Case sensitivity | Commands are case-insensitive for ASCII letters |
| Whitespace | Leading, trailing, and inter-token ASCII whitespace is skipped |
| Maximum command length | 32 bytes before `\n`; `\r`, if present, counts |
| Response line ending | `\r\n` from Arduino `Serial.println()` |

The line receiver does not process a partial command until it receives `\n`.
Exactly 32 bytes are accepted. When a 33rd byte arrives, it discards the
remainder of that line and returns `ERROR LINE_TOO_LONG` after the next `\n`.
It then accepts a new line normally.

Each completed input line produces one response line, including empty,
malformed, and oversized lines. The firmware does not send a startup banner
or periodic status messages. A serial connection opened by the host may reset
some Nano boards; the firmware does not provide a separate readiness banner.

## 5. Command Protocol

Commands are plain ASCII text. The command name and arguments are separated
by whitespace. A host should terminate every command with `\n`; CRLF input is
also accepted.

| Command | Purpose | Exact response |
|---|---|---|
| `PING` | Connection health check | `PONG` |
| `ON 1` | Turn channel 1 ON | `OK RELAY 1 ON` |
| `OFF 1` | Turn channel 1 OFF | `OK RELAY 1 OFF` |
| `ON 15` | Turn channel 15 ON | `OK RELAY 15 ON` |
| `OFF 15` | Turn channel 15 OFF | `OK RELAY 15 OFF` |
| `ALL ON` | Turn all 15 active channels ON | `OK ALL ON` |
| `ALL OFF` | Turn all 15 active channels OFF | `OK ALL OFF` |
| `STATUS` | Report all 15 stored states | See [Status Response](#6-status-response-specification) |

Examples are exact response contents without the trailing `\r\n`.

### Channel validation and command errors

The valid channel range is **1–15**. Channel 16 is reserved/not implemented
and is rejected.

| Input condition | Response |
|---|---|
| `ON 0`, `OFF 16`, or another all-digit channel outside 1–15 | `ERROR INVALID_CHANNEL` |
| Unknown command, missing/extra arguments, or malformed channel token such as `ON one` | `ERROR INVALID_COMMAND` |
| More than 32 bytes before the newline | `ERROR LINE_TOO_LONG` |

A channel token must contain decimal digits only. Signs and non-digits produce
`ERROR INVALID_COMMAND`; digit-only out-of-range values produce
`ERROR INVALID_CHANNEL`. Leading zeroes are parsed numerically, so `ON 01`
addresses channel 1.

The firmware writes one response line per completed line. It does not include
request IDs, sequence numbers, or timestamps in responses. A backend must
therefore avoid having multiple commands in flight on the same connection.

## 6. Status Response Specification

The response starts with `OK STATUS ` and then lists all 15 channels in
ascending order as comma-separated `channel=state` pairs:

```text
OK STATUS 1=OFF,2=OFF,3=OFF,4=OFF,5=OFF,6=OFF,7=OFF,8=OFF,9=OFF,10=OFF,11=OFF,12=OFF,13=OFF,14=OFF,15=OFF
```

Each state is exactly `ON` or `OFF`. The returned state is the Arduino's
stored commanded state. It is **not physical relay feedback**: the firmware
does not read relay contacts, module indicator LEDs, or any separate
confirmation input.

## 7. Node.js Integration Guide

Install the serial packages in `local-be`:

```sh
npm install serialport @serialport/parser-readline
```

The following TypeScript example keeps a single port open, uses the firmware's
CRLF response delimiter, serializes requests, validates channels, waits for a
response rather than treating `write()` as success, and exposes basic
connection/error handling. Set `ARDUINO_PORT` for the host OS; the example
default is the macOS port used during this project's serial test.

```ts
import { SerialPort } from "serialport";
import { ReadlineParser } from "@serialport/parser-readline";

const port = new SerialPort({
  path: process.env.ARDUINO_PORT ?? "/dev/cu.usbserial-10",
  baudRate: 115200,
  autoOpen: false,
});
const lines = port.pipe(new ReadlineParser({ delimiter: "\r\n" }));

type Pending = {
  resolve: (line: string) => void;
  reject: (error: Error) => void;
};

let connected = false;
let synchronizationLost = false;
let pending: Pending | undefined;
let queue: Promise<void> = Promise.resolve();

function rejectPending(error: Error): void {
  const active = pending;
  pending = undefined;
  active?.reject(error);
}

port.on("open", () => {
  connected = true;
  synchronizationLost = false;
});

port.on("close", () => {
  connected = false;
  synchronizationLost = true;
  rejectPending(new Error("Arduino serial connection closed"));
});

port.on("error", (error: Error) => {
  synchronizationLost = true;
  rejectPending(error);
  console.error("Arduino serial error:", error);
});

lines.on("data", (line: string) => {
  const active = pending;
  if (active) {
    pending = undefined;
    active.resolve(line);
  } else {
    // Firmware has no unsolicited messages; treat this as an unexpected line.
    console.error("Unexpected Arduino response:", line);
  }
});

function sendOne(command: string, timeoutMs = 1500): Promise<string> {
  if (!connected || !port.isOpen) {
    return Promise.reject(new Error("Arduino is unavailable"));
  }
  if (synchronizationLost) {
    return Promise.reject(
      new Error("Serial state is uncertain; reconnect and PING before retrying"),
    );
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let active: Pending;
    const timer = setTimeout(() => {
      synchronizationLost = true;
      active.reject(new Error(`Arduino command timed out: ${command}`));
    }, timeoutMs);

    active = {
      resolve: (line) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(line);
      },
      reject: (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      },
    };
    pending = active;

    port.write(`${command}\n`, (error) => {
      if (error) {
        synchronizationLost = true;
        if (pending === active) pending = undefined;
        active.reject(error);
      }
    });
  });
}

function sendCommand(command: string): Promise<string> {
  const result = queue.then(() => sendOne(command));
  // Keep the queue usable after a rejected request. A timeout still marks the
  // serial protocol state uncertain; sendOne will reject until reconnection.
  queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function expectResponse(actual: string, expected: string): string {
  if (actual !== expected) {
    throw new Error(`Unexpected Arduino response: ${actual}`);
  }
  return actual;
}

export async function ping(): Promise<void> {
  expectResponse(await sendCommand("PING"), "PONG");
}

export async function setRelay(
  channel: number,
  state: "ON" | "OFF",
): Promise<void> {
  if (!Number.isInteger(channel) || channel < 1 || channel > 15) {
    throw new RangeError("Relay channel must be an integer from 1 to 15");
  }
  expectResponse(
    await sendCommand(`${state} ${channel}`),
    `OK RELAY ${channel} ${state}`,
  );
}

type RelayState = "ON" | "OFF";

export async function readStatus(): Promise<Record<number, RelayState>> {
  const response = await sendCommand("STATUS");
  if (!response.startsWith("OK STATUS ")) {
    throw new Error(`Unexpected STATUS response: ${response}`);
  }

  const entries = response.slice("OK STATUS ".length).split(",");
  if (entries.length !== 15) {
    throw new Error(`Expected 15 STATUS entries, received ${entries.length}`);
  }

  const states: Record<number, RelayState> = {};
  for (let index = 0; index < entries.length; index += 1) {
    const channel = index + 1;
    const prefix = `${channel}=`;
    const entry = entries[index];
    if (!entry.startsWith(prefix)) {
      throw new Error(`Unexpected STATUS entry: ${entry}`);
    }

    const state = entry.slice(prefix.length);
    if (state !== "ON" && state !== "OFF") {
      throw new Error(`Unexpected STATUS state: ${entry}`);
    }
    states[channel] = state;
  }
  return states;
}

export async function openArduino(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    port.open((error) => (error ? reject(error) : resolve()));
  });

  // Host-side startup grace period; this is not a firmware handshake.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await ping();
}

export async function closeArduino(): Promise<void> {
  if (!port.isOpen) return;
  await new Promise<void>((resolve, reject) => {
    port.close((error) => (error ? reject(error) : resolve()));
  });
}
```

Usage:

```ts
await openArduino();
await setRelay(1, "ON");
await setRelay(1, "OFF");
console.log(await readStatus());
await closeArduino();
```

Firmware errors such as `ERROR INVALID_CHANNEL` and
`ERROR INVALID_COMMAND` are normal response lines, not serial transport
events. This example's `expectResponse` throws for any response that does not
match the expected success reply; production code should classify those
`ERROR ...` lines explicitly.

The protocol has no request IDs. The queue is therefore important. If a
timeout or write failure occurs, a late reply could otherwise be mistaken for
the next command's response. Treat the connection as unavailable, close and
reopen it, then send `PING` before resuming the queue. Do not retry a command
immediately on the same uncertain stream.

## 8. Recommended Backend Integration Contract

These are **backend recommendations**, not capabilities supplied by the
firmware:

- Maintain one persistent serial connection in a centralized serial service.
- Do not open a new port for every API request.
- Serialize commands through one queue; only one request should be awaiting a
  response at a time.
- Apply a response timeout. A timeout does not prove that the relay command
  was not applied.
- After timeout, failed write, or disconnect, mark the controller unavailable,
  reopen the port with bounded reconnect/backoff, and verify with `PING`
  before accepting commands again.
- Validate channel values as integers from 1 through 15 before sending.
- Wait for and validate the Arduino response. Successful `port.write()` only
  reports a host-side write result; it is not the firmware acknowledgement.
- Expose a clear disconnected/unavailable state to API callers.
- If status is required after a timeout/reconnect, request `STATUS`; do not
  assume the host's last requested state is the controller's current state.

There is no firmware-level command queue, transaction ID, authentication,
retry protocol, or event stream. The Node service owns those concerns.

## 9. Error Handling

### Errors returned by the firmware

| Response | Meaning | Suggested backend handling |
|---|---|---|
| `ERROR INVALID_CHANNEL` | Channel is outside 1–15 | Return a client validation error; do not retry |
| `ERROR INVALID_COMMAND` | Command or arguments are malformed/unsupported | Treat as a backend/protocol bug; do not retry unchanged |
| `ERROR LINE_TOO_LONG` | Input line exceeded 32 bytes | Treat as a protocol/client bug; send a corrected command |

### Serial/host failures

The firmware cannot return a protocol error if it is unavailable or the serial
transport fails. Handle these separately:

- **Arduino unavailable / port cannot open:** mark the controller unavailable;
  do not report the relay command as successful.
- **USB disconnection / serial `close` or `error`:** reject any pending
  request, mark disconnected, and reconnect with bounded backoff.
- **Command timeout:** mark serial synchronization uncertain. Reopen and
  `PING` before sending another command; the timed-out command may already
  have changed the relay state.
- **Invalid channel:** validate locally and handle `ERROR INVALID_CHANNEL` if
  returned anyway.
- **Invalid command:** treat `ERROR INVALID_COMMAND` as a protocol mismatch
  or backend defect.
- **Unexpected response:** reject the request and log the line; do not assume
  it means success.
- **Failed `port.write()`:** reject the request and mark the serial connection
  uncertain/unavailable. A write callback is not the Arduino acknowledgement.

## 10. Testing and Verification

### PlatformIO build and native tests

Run from the project root:

```sh
pio run -e nanoatmega328
pio test -e native
```

The native suite covers startup state, valid/invalid channel boundaries,
channel transitions, ALL ON/OFF, exact 15-channel STATUS formatting, PING,
invalid commands, pin mapping (including D13 exclusion), and line-buffer
boundaries.

### Serial Monitor

For the currently used macOS USB adapter:

```sh
pio device monitor --port /dev/cu.usbserial-10 --baud 115200 --eol LF
```

Choose a newline line ending in other serial terminal applications. Responses
from `Serial.println()` end in CRLF.

### Manual hardware procedure

Use only relay indicator LEDs and audible clicks for initial checks. Do not
connect mains voltage or other electrical loads.

1. Connect the Nano over USB and verify the relay modules use the specified
   external regulated 5 V supply and common ground.
2. Upload the firmware and open the serial monitor at 115200 baud.
3. Send `PING`; expect `PONG`.
4. Send `STATUS`; expect 15 state entries.
5. For each channel 1–15, send `ON n` and `OFF n`; check the corresponding
   indicator/click.
6. Send `ALL ON`, then `ALL OFF`; verify all active-channel indicators.
7. Send `ON 16`; expect `ERROR INVALID_CHANNEL`.

During this session, the current firmware image was uploaded and serial
responses were checked on `/dev/cu.usbserial-10`, including PING, STATUS,
channel 1 and 15 ON/OFF, ALL ON/OFF, and rejection of channel 16. Relay
indicator LEDs and audible clicks were **not** visually or audibly verified.

## 11. Known Limitations

- Communication is USB Serial only; there is no Wi-Fi, Ethernet, or direct
  cloud communication in the firmware.
- Only channels 1–15 are active. Channel 16 does not exist in the protocol.
- D13 is reserved and unused by the firmware.
- `STATUS` reports commanded RAM state, not sensed relay-contact state.
- State is not persisted; the controller initializes all channels OFF after
  reset/restart.
- There is no boot banner, request ID, timestamp, authentication, heartbeat
  event, or unsolicited status notification.
- The firmware does not detect module power, wiring faults, or relay failure.
- The user-specified 5 V supply and common-ground setup cannot be verified in
  software.

## 12. Integration Checklist

- [ ] Configure the correct serial device path for the host OS.
- [ ] Open one persistent connection at 115200 baud with 8N1 framing.
- [ ] Send newline-terminated ASCII commands and parse CRLF response lines.
- [ ] Wait for `PONG` before marking the controller available.
- [ ] Serialize commands; do not issue overlapping requests.
- [ ] Validate channels as integers in the range 1–15.
- [ ] Match each success response to the command sent.
- [ ] Handle all three firmware error responses explicitly.
- [ ] Treat timeout, write failure, and disconnect as uncertain/unavailable;
  reconnect and PING before resuming.
- [ ] Parse STATUS as exactly 15 ordered `channel=ON|OFF` entries.
- [ ] Treat STATUS as commanded state, not physical feedback.
- [ ] Keep channels 16 and D13 unavailable in backend APIs.
- [ ] Verify relay LEDs/clicks separately during safe hardware commissioning.
- [ ] Do not connect mains or other loads during initial commissioning.
