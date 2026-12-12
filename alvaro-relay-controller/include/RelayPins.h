#ifndef RELAY_PINS_H
#define RELAY_PINS_H

#include <stdint.h>

#include "RelayController.h"

namespace RelayHardware {

static const uint8_t kRelayPins[RelayController::kRelayCount] = {
    2,  3,  4,  5,  6,  7,  8,  9,   // Module 1: channels 1-8
    14, 15, 16, 17,                   // Module 2: A0-A3, channels 9-12
    10, 11, 12                        // Module 2: D10-D12, channels 13-15
};

}  // namespace RelayHardware

#endif
