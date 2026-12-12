#include <unity.h>

#include <string.h>

#include "RelayController.h"
#include "RelayPins.h"
#include "RelayProtocol.h"

namespace {

RelayController relays;
char response[112];

bool pinIsMapped(uint8_t pin) {
  for (uint8_t i = 0; i < RelayController::kRelayCount; ++i) {
    if (RelayHardware::kRelayPins[i] == pin) {
      return true;
    }
  }
  return false;
}

void command(const char* text) {
  processCommand(text, relays, response, sizeof(response));
}

void setUp() {
  relays.allRelaysOff();
}

void tearDown() {}

void testStartupAndChannelBoundaries() {
  bool state = true;
  for (uint8_t channel = 1; channel <= RelayController::kRelayCount;
       ++channel) {
    TEST_ASSERT_TRUE(relays.getRelayState(channel, state));
    TEST_ASSERT_FALSE(state);
  }

  TEST_ASSERT_FALSE(relays.setRelay(0, true));
  TEST_ASSERT_FALSE(relays.setRelay(16, true));
  TEST_ASSERT_FALSE(relays.setRelay(257, true));
  TEST_ASSERT_FALSE(relays.getRelayState(0, state));
  TEST_ASSERT_FALSE(relays.getRelayState(16, state));
  TEST_ASSERT_FALSE(relays.getRelayState(256, state));
}

void testRelayPinMappingAndReservedPin() {
  const uint8_t expectedPins[RelayController::kRelayCount] = {
      2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17, 10, 11, 12};

  TEST_ASSERT_EQUAL(RelayController::kRelayCount,
                    sizeof(RelayHardware::kRelayPins) /
                        sizeof(RelayHardware::kRelayPins[0]));
  for (uint8_t i = 0; i < RelayController::kRelayCount; ++i) {
    TEST_ASSERT_EQUAL_UINT8(expectedPins[i], RelayHardware::kRelayPins[i]);
  }

  TEST_ASSERT_EQUAL_UINT8(14, RelayHardware::kRelayPins[8]);  // A0
  TEST_ASSERT_EQUAL_UINT8(15, RelayHardware::kRelayPins[9]);  // A1
  TEST_ASSERT_EQUAL_UINT8(16, RelayHardware::kRelayPins[10]); // A2
  TEST_ASSERT_EQUAL_UINT8(17, RelayHardware::kRelayPins[11]); // A3
  TEST_ASSERT_EQUAL_UINT8(10, RelayHardware::kRelayPins[12]);
  TEST_ASSERT_EQUAL_UINT8(11, RelayHardware::kRelayPins[13]);
  TEST_ASSERT_EQUAL_UINT8(12, RelayHardware::kRelayPins[14]);
  TEST_ASSERT_FALSE(pinIsMapped(13));
}

void testRelayTransitionsAndAllCommands() {
  bool state = false;
  for (uint8_t channel = 1; channel <= RelayController::kRelayCount;
       ++channel) {
    TEST_ASSERT_TRUE(relays.setRelay(channel, true));
    TEST_ASSERT_TRUE(relays.getRelayState(channel, state));
    TEST_ASSERT_TRUE(state);
    TEST_ASSERT_TRUE(relays.setRelay(channel, false));
    TEST_ASSERT_TRUE(relays.getRelayState(channel, state));
    TEST_ASSERT_FALSE(state);
  }

  command("ALL ON");
  TEST_ASSERT_EQUAL_STRING("OK ALL ON", response);
  for (uint8_t channel = 1; channel <= RelayController::kRelayCount;
       ++channel) {
    TEST_ASSERT_TRUE(relays.getRelayState(channel, state));
    TEST_ASSERT_TRUE(state);
  }

  command("ALL OFF");
  TEST_ASSERT_EQUAL_STRING("OK ALL OFF", response);
  for (uint8_t channel = 1; channel <= RelayController::kRelayCount;
       ++channel) {
    TEST_ASSERT_TRUE(relays.getRelayState(channel, state));
    TEST_ASSERT_FALSE(state);
  }
}

void testSerialCommandsAndFormatting() {
  command(" \ton 1 \r");
  TEST_ASSERT_EQUAL_STRING("OK RELAY 1 ON", response);
  command("ON 15");
  TEST_ASSERT_EQUAL_STRING("OK RELAY 15 ON", response);
  command("off 15");
  TEST_ASSERT_EQUAL_STRING("OK RELAY 15 OFF", response);
  command(" status ");
  TEST_ASSERT_EQUAL_STRING(
      "OK STATUS 1=ON,2=OFF,3=OFF,4=OFF,5=OFF,6=OFF,7=OFF,8=OFF,"
      "9=OFF,10=OFF,11=OFF,12=OFF,13=OFF,14=OFF,15=OFF",
      response);
  command("PING");
  TEST_ASSERT_EQUAL_STRING("PONG", response);
}

void testInvalidCommandsAndChannels() {
  command("ON 0");
  TEST_ASSERT_EQUAL_STRING("ERROR INVALID_CHANNEL", response);
  command("OFF 16");
  TEST_ASSERT_EQUAL_STRING("ERROR INVALID_CHANNEL", response);
  command("ON 999999999999999999999");
  TEST_ASSERT_EQUAL_STRING("ERROR INVALID_CHANNEL", response);
  command("ON one");
  TEST_ASSERT_EQUAL_STRING("ERROR INVALID_COMMAND", response);
  command("ON 9X");
  TEST_ASSERT_EQUAL_STRING("ERROR INVALID_COMMAND", response);
  command("ALL");
  TEST_ASSERT_EQUAL_STRING("ERROR INVALID_COMMAND", response);
  command("PING extra");
  TEST_ASSERT_EQUAL_STRING("ERROR INVALID_COMMAND", response);
  command("UNKNOWN");
  TEST_ASSERT_EQUAL_STRING("ERROR INVALID_COMMAND", response);
}

void testLineReceiverHandlesIncompleteAndOversizedLines() {
  LineReceiver receiver;
  TEST_ASSERT_EQUAL(kNoLine, receiver.feed('P'));
  TEST_ASSERT_EQUAL(kNoLine, receiver.feed('I'));
  TEST_ASSERT_EQUAL(kNoLine, receiver.feed('N'));
  TEST_ASSERT_EQUAL(kNoLine, receiver.feed('G'));
  TEST_ASSERT_EQUAL_STRING("PING", receiver.line());
  TEST_ASSERT_EQUAL(kLineReady, receiver.feed('\n'));
  TEST_ASSERT_EQUAL_STRING("PING", receiver.line());

  for (uint8_t i = 0; i < kMaxCommandLength; ++i) {
    TEST_ASSERT_EQUAL(kNoLine, receiver.feed('X'));
  }
  TEST_ASSERT_EQUAL(kLineReady, receiver.feed('\n'));
  TEST_ASSERT_EQUAL(kMaxCommandLength, strlen(receiver.line()));

  for (uint8_t i = 0; i <= kMaxCommandLength; ++i) {
    TEST_ASSERT_EQUAL(kNoLine, receiver.feed('X'));
  }
  TEST_ASSERT_EQUAL(kNoLine, receiver.feed('P'));
  TEST_ASSERT_EQUAL(kLineTooLong, receiver.feed('\n'));

  TEST_ASSERT_EQUAL(kNoLine, receiver.feed('P'));
  TEST_ASSERT_EQUAL(kNoLine, receiver.feed('I'));
  TEST_ASSERT_EQUAL(kNoLine, receiver.feed('N'));
  TEST_ASSERT_EQUAL(kNoLine, receiver.feed('G'));
  TEST_ASSERT_EQUAL(kLineReady, receiver.feed('\n'));
  processCommand(receiver.line(), relays, response, sizeof(response));
  TEST_ASSERT_EQUAL_STRING("PONG", response);
}

void testLongCommandAndSmallResponseBufferAreSafe() {
  char longCommand[kMaxCommandLength + 2];
  memset(longCommand, 'X', sizeof(longCommand) - 1);
  longCommand[sizeof(longCommand) - 1] = '\0';
  command(longCommand);
  TEST_ASSERT_EQUAL_STRING("ERROR LINE_TOO_LONG", response);

  char shortResponse[4];
  processCommand("PING", relays, shortResponse, sizeof(shortResponse));
  TEST_ASSERT_EQUAL_STRING("PON", shortResponse);

  char shortStatus[8];
  processCommand("STATUS", relays, shortStatus, sizeof(shortStatus));
  TEST_ASSERT_EQUAL_STRING("OK STAT", shortStatus);
}

}  // namespace

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(testStartupAndChannelBoundaries);
  RUN_TEST(testRelayPinMappingAndReservedPin);
  RUN_TEST(testRelayTransitionsAndAllCommands);
  RUN_TEST(testSerialCommandsAndFormatting);
  RUN_TEST(testInvalidCommandsAndChannels);
  RUN_TEST(testLineReceiverHandlesIncompleteAndOversizedLines);
  RUN_TEST(testLongCommandAndSmallResponseBufferAreSafe);
  return UNITY_END();
}
