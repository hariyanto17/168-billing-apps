import { Request, Response } from "express";
import * as whatsappService from "./services";

export const getWhatsAppStatus = async (req: Request, res: Response) => {
    const ready = whatsappService.getWhatsAppStatusService();
    res.status(200).json({ ready });
};

export const sendMessage = async (req: Request, res: Response) => {
    const { phone, message } = req.body;

    if (!phone || !message) {
        return res.status(400).json({
            success: false,
            message: "Phone and message are required",
        });
    }

    const result = await whatsappService.sendWhatsAppMessageService(phone, message);
    res.status(200).json(result);
};
