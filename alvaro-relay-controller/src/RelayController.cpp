#include "RelayController.h"

RelayController::RelayController() {
  for (uint8_t i = 0; i < kRelayCount; ++i) {
    states_[i] = false;
  }
}

bool RelayController::setRelay(int channel, bool state) {
  if (channel < 1 || channel > kRelayCount) {
    return false;
  }

  states_[static_cast<uint8_t>(channel - 1)] = state;
  return true;
}

bool RelayController::getRelayState(int channel, bool& state) const {
  if (channel < 1 || channel > kRelayCount) {
    return false;
  }

  state = states_[static_cast<uint8_t>(channel - 1)];
  return true;
}

bool RelayController::allRelaysOn() {
  for (uint8_t i = 0; i < kRelayCount; ++i) {
    states_[i] = true;
  }
  return true;
}

bool RelayController::allRelaysOff() {
  for (uint8_t i = 0; i < kRelayCount; ++i) {
    states_[i] = false;
  }
  return true;
}
