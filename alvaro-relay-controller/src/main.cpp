#include <Arduino.h>

#include "RelayController.h"
#include "RelayPins.h"
#include "RelayProtocol.h"

namespace {

RelayController relays;
LineReceiver lineReceiver;
char response[112];

void applyRelayStates() {
  for (uint8_t channel = 1; channel <= RelayController::kRelayCount;
       ++channel) {
    bool isOn = false;
    relays.getRelayState(channel, isOn);
    digitalWrite(RelayHardware::kRelayPins[channel - 1], isOn ? LOW : HIGH);
  }
}

}  // namespace

void setup() {
  for (uint8_t i = 0; i < RelayController::kRelayCount; ++i) {
    digitalWrite(RelayHardware::kRelayPins[i], HIGH);
    pinMode(RelayHardware::kRelayPins[i], OUTPUT);
  }

  Serial.begin(115200);
}

void loop() {
  while (Serial.available() > 0) {
    const LineResult result = lineReceiver.feed(static_cast<char>(Serial.read()));
    if (result == kLineReady) {
      processCommand(lineReceiver.line(), relays, response, sizeof(response));
      applyRelayStates();
      Serial.println(response);
    } else if (result == kLineTooLong) {
      Serial.println("ERROR LINE_TOO_LONG");
    }
  }
}
