#include "RelayProtocol.h"

#include <stdio.h>
#include <string.h>

namespace {

bool isWhitespace(char character) {
  return character == ' ' || character == '\t' || character == '\r' ||
         character == '\v' || character == '\f';
}

char toUpperAscii(char character) {
  if (character >= 'a' && character <= 'z') {
    return static_cast<char>(character - 'a' + 'A');
  }
  return character;
}

void writeResponse(char* response, size_t responseSize, const char* text) {
  if (response != NULL && responseSize > 0) {
    snprintf(response, responseSize, "%s", text);
  }
}

char* nextToken(char*& cursor) {
  while (*cursor != '\0' && isWhitespace(*cursor)) {
    ++cursor;
  }
  if (*cursor == '\0') {
    return NULL;
  }

  char* token = cursor;
  while (*cursor != '\0' && !isWhitespace(*cursor)) {
    ++cursor;
  }
  if (*cursor != '\0') {
    *cursor++ = '\0';
  }
  return token;
}

bool parseChannel(const char* token, uint8_t& channel) {
  if (token == NULL || *token == '\0') {
    return false;
  }

  uint8_t value = 0;
  for (const char* digit = token; *digit != '\0'; ++digit) {
    if (*digit < '0' || *digit > '9') {
      return false;
    }
    if (value <= RelayController::kRelayCount) {
      const uint16_t nextValue =
          static_cast<uint16_t>(value * 10 + (*digit - '0'));
      value = nextValue > RelayController::kRelayCount
                  ? RelayController::kRelayCount + 1
                  : static_cast<uint8_t>(nextValue);
    }
  }
  channel = value;
  return true;
}

void writeStatus(RelayController& relays, char* response,
                 size_t responseSize) {
  int written = snprintf(response, responseSize, "OK STATUS ");
  if (written < 0 || static_cast<size_t>(written) >= responseSize) {
    return;
  }
  size_t used = static_cast<size_t>(written);

  for (uint8_t channel = 1; channel <= RelayController::kRelayCount;
       ++channel) {
    bool state = false;
    relays.getRelayState(channel, state);
    written = snprintf(response + used, responseSize - used, "%u=%s%s",
                       channel, state ? "ON" : "OFF",
                       channel == RelayController::kRelayCount ? "" : ",");
    if (written < 0 || static_cast<size_t>(written) >= responseSize - used) {
      return;
    }
    used += static_cast<size_t>(written);
  }
}

}  // namespace

LineReceiver::LineReceiver() : length_(0), discarding_(false) {
  buffer_[0] = '\0';
}

LineResult LineReceiver::feed(char character) {
  if (character == '\n') {
    if (discarding_) {
      discarding_ = false;
      length_ = 0;
      buffer_[0] = '\0';
      return kLineTooLong;
    }
    buffer_[length_] = '\0';
    length_ = 0;
    return kLineReady;
  }

  if (discarding_) {
    return kNoLine;
  }

  if (length_ == kMaxCommandLength) {
    discarding_ = true;
    length_ = 0;
    buffer_[0] = '\0';
    return kNoLine;
  }

  buffer_[length_++] = character;
  buffer_[length_] = '\0';
  return kNoLine;
}

const char* LineReceiver::line() const {
  return buffer_;
}

void processCommand(const char* command, RelayController& relays,
                    char* response, size_t responseSize) {
  if (response == NULL || responseSize == 0) {
    return;
  }

  if (command == NULL) {
    writeResponse(response, responseSize, "ERROR INVALID_COMMAND");
    return;
  }

  const size_t commandLength = strlen(command);
  if (commandLength > kMaxCommandLength) {
    writeResponse(response, responseSize, "ERROR LINE_TOO_LONG");
    return;
  }

  char input[kMaxCommandLength + 1];
  memcpy(input, command, commandLength + 1);
  for (size_t i = 0; i < commandLength; ++i) {
    input[i] = toUpperAscii(input[i]);
  }

  char* cursor = input;
  char* verb = nextToken(cursor);
  char* argument = nextToken(cursor);
  char* extra = nextToken(cursor);

  if (verb == NULL) {
    writeResponse(response, responseSize, "ERROR INVALID_COMMAND");
    return;
  }

  if (strcmp(verb, "PING") == 0 && argument == NULL) {
    writeResponse(response, responseSize, "PONG");
    return;
  }

  if (strcmp(verb, "STATUS") == 0 && argument == NULL) {
    writeStatus(relays, response, responseSize);
    return;
  }

  if (strcmp(verb, "ALL") == 0 && extra == NULL && argument != NULL) {
    if (strcmp(argument, "ON") == 0) {
      relays.allRelaysOn();
      writeResponse(response, responseSize, "OK ALL ON");
    } else if (strcmp(argument, "OFF") == 0) {
      relays.allRelaysOff();
      writeResponse(response, responseSize, "OK ALL OFF");
    } else {
      writeResponse(response, responseSize, "ERROR INVALID_COMMAND");
    }
    return;
  }

  const bool turnOn = strcmp(verb, "ON") == 0;
  const bool turnOff = strcmp(verb, "OFF") == 0;
  if ((turnOn || turnOff) && argument != NULL && extra == NULL) {
    uint8_t channel = 0;
    if (!parseChannel(argument, channel)) {
      writeResponse(response, responseSize, "ERROR INVALID_COMMAND");
    } else if (channel < 1 || channel > RelayController::kRelayCount) {
      writeResponse(response, responseSize, "ERROR INVALID_CHANNEL");
    } else if (relays.setRelay(channel, turnOn)) {
      snprintf(response, responseSize, "OK RELAY %u %s", channel,
               turnOn ? "ON" : "OFF");
    } else {
      writeResponse(response, responseSize, "ERROR INVALID_CHANNEL");
    }
    return;
  }

  writeResponse(response, responseSize, "ERROR INVALID_COMMAND");
}
