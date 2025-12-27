import { initializeSerialPort, getSerialPort } from "./config/serial.js";
import { sendRelay } from "./services/relayService.js";


// turn on relay 1 to 12 with 3 second intervals
const testRelaySequence = async () => {
    const port = getSerialPort();

    if (!port) {
        console.error("Gagal mendapatkan instance serial port.");
        return;
    }

    if (!port.isOpen) {
        console.log("Menunggu serial port terbuka...");
        await new Promise((resolve, reject) => {
            port.once('open', resolve);
            port.once('error', reject);
        });
    }

    for (let i = 1; i <= 12; i++) {
        console.log(`Turning ON relay ${i}`);
        await sendRelay(i, true);
        await new Promise((resolve) => setTimeout(resolve, 3000)); // wait 3 seconds
    }

    // turn off relay 1 to 12 with 3 second intervals
    for (let i = 1; i <= 12; i++) {
        console.log(`Turning OFF relay ${i}`);
        await sendRelay(i, false);
        await new Promise((resolve) => setTimeout(resolve, 3000)); // wait 3 seconds
    }

    console.log("Relay test sequence completed.");
}

initializeSerialPort();
testRelaySequence()