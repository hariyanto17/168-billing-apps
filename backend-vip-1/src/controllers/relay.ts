import { Response, Router } from "express";
import { sendRelay } from "../services/relayService";
import { RelayControllerRequest } from "../utils/interface";

const router = Router();

router.post(
  "/relays-controle",
  async (req: RelayControllerRequest, res: Response) => {
    const { relayNumber, turnOn } = req.body;

    await sendRelay(relayNumber, turnOn)
      .then(() => {
        res.status(200).json({
          message: `Relay ${relayNumber} berhasil ${turnOn ? "dihidupkan" : "dimatikan"}.`,
        });
      })
      .catch((error) => {
        console.error("   Error mengirim perintah relay:", error);
        res.status(500).json({
          message: `Gagal mengontrol relay: ${error.message}`,
        });
      });
  },
);

export default router;
