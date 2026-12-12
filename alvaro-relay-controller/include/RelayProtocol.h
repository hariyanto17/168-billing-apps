#ifndef RELAY_PROTOCOL_H
#define RELAY_PROTOCOL_H

#include <stddef.h>

#include "RelayController.h"

enum { kMaxCommandLength = 32 };

enum LineResult {
  kNoLine,
  kLineReady,
  kLineTooLong
};

class LineReceiver {
 public:
  LineReceiver();

  LineResult feed(char character);
  const char* line() const;

 private:
  char buffer_[kMaxCommandLength + 1];
  uint8_t length_;
  bool discarding_;
};

void processCommand(const char* command, RelayController& relays,
                    char* response, size_t responseSize);

#endif
