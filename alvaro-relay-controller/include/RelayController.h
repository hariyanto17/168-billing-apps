#ifndef RELAY_CONTROLLER_H
#define RELAY_CONTROLLER_H

#include <stdint.h>

class RelayController {
 public:
  enum { kRelayCount = 15 };

  RelayController();

  bool setRelay(int channel, bool state);
  bool getRelayState(int channel, bool& state) const;
  bool allRelaysOn();
  bool allRelaysOff();

 private:
  bool states_[kRelayCount];
};

#endif
